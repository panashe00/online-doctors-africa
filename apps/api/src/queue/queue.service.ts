import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type QueueEntry, type QueueStatus } from '@prisma/client';
import type { ConsultationFormat } from '@oda/contracts/queue';
import { createHash } from 'node:crypto';
import { DiscoveryService } from '../discovery/discovery.service';
import { LedgerService } from '../ledger/ledger.service';
import { RedisService } from '../redis/redis.service';
import { type AuthPrincipal } from '../identity/token.service';
import { VerificationService } from '../verification/verification.service';
import { QueueRepository, type QueueTransaction } from './queue.repository';
import { transition } from './queue-state';
import { nextDeadlineAction, QueueClock, queueWindows } from './queue-time';
import { REALTIME_SESSION_PROVIDER, type RealtimeSessionProvider } from './realtime-session';
import { QueueUpdates } from './queue-updates';

export type JoinInput = {
  doctorId: string;
  serviceName: string;
  currency: 'USD' | 'ZWG';
  format: ConsultationFormat;
};
@Injectable()
export class QueueService {
  constructor(
    private readonly repo: QueueRepository,
    private readonly ledger: LedgerService,
    private readonly discovery: DiscoveryService,
    private readonly verification: VerificationService,
    private readonly redis: RedisService,
    private readonly clock: QueueClock,
    private readonly updates: QueueUpdates,
    @Inject(REALTIME_SESSION_PROVIDER) private readonly realtime: RealtimeSessionProvider
  ) {}
  private fingerprint(input: unknown) {
    return createHash('sha256').update(JSON.stringify(input)).digest('hex');
  }
  private key(key: string) {
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(key ?? ''))
      throw new BadRequestException('Idempotency key required');
  }
  private async lock(tx: QueueTransaction, doctorId: string) {
    await this.repo.lock(tx, 'doctor-queue:' + doctorId);
  }
  private async move(
    tx: QueueTransaction,
    entry: QueueEntry,
    to: QueueStatus,
    reason: string,
    actorId: string | null,
    deadline: Date | null = null,
    attempt = entry.attempt
  ) {
    try {
      transition(entry.status, to);
    } catch {
      throw new ConflictException('Illegal queue transition');
    }
    const consultation = await tx.consultation.findUnique({ where: { queueEntryId: entry.id } });
    await tx.queueEntry.update({
      where: { id: entry.id },
      data: { status: to, deadline, attempt },
    });
    if (consultation)
      await tx.consultation.update({
        where: { id: consultation.id },
        data: {
          status: to,
          ...(to === 'in_progress' ? { startedAt: this.clock.now() } : {}),
          ...(['completed', 'interrupted'].includes(to) ? { endedAt: this.clock.now() } : {}),
        },
      });
    await tx.consultationEvent.create({
      data: {
        queueEntryId: entry.id,
        consultationId: consultation?.id,
        actorId,
        fromStatus: entry.status,
        toStatus: to,
        reason,
      },
    });
  }
  private async promote(tx: QueueTransaction, doctorId: string) {
    const entries = await this.repo.active(doctorId, tx);
    if (entries.some((e) => e.status !== 'waiting')) return;
    const first = entries[0];
    if (first)
      await this.move(
        tx,
        first,
        'ready',
        'queue.ready',
        null,
        new Date(this.clock.now().getTime() + queueWindows.ready)
      );
  }
  private command(entryId: string, operation: string) {
    return { actor: 'queue', key: operation + '_' + entryId };
  }
  async join(principal: AuthPrincipal, key: string, input: JoinInput) {
    this.key(key);
    if (principal.role !== 'patient') throw new ForbiddenException();
    const result = await this.repo.write(
      principal.userId,
      key,
      this.fingerprint(['join', input]),
      async (tx) => {
        await this.repo.lock(tx, 'patient-queue:' + principal.userId);
        await this.lock(tx, input.doctorId);
        const previous = await tx.queueEntry.findFirst({
          where: {
            patientId: principal.userId,
            status: { in: ['waiting', 'ready', 'ringing', 'grace', 'in_progress'] },
          },
        });
        if (previous) throw new ConflictException('Patient already has an active queue entry');
        const offer = await this.discovery.bookingOffer(
          input.doctorId,
          input.serviceName,
          input.currency,
          input.format
        );
        const { reference: holdId } = await this.ledger.placeHold(
          { actor: 'queue', key: 'hold_' + key + '_' + principal.userId },
          principal.userId,
          input.doctorId,
          offer,
          tx
        );
        const { reference: earningId } = await this.ledger.captureHold(
          { actor: 'queue', key: 'capture_' + key + '_' + principal.userId },
          holdId,
          offer.amount,
          tx
        );
        const current = await this.repo.active(input.doctorId, tx);
        const createdAt = new Date(
          Math.max(this.clock.now().getTime(), (current.at(-1)?.createdAt.getTime() ?? 0) + 1)
        );
        const entry = await tx.queueEntry.create({
          data: {
            createdAt,
            doctorId: input.doctorId,
            patientId: principal.userId,
            format: input.format,
            status: 'waiting',
            currency: offer.currency,
            minorUnits: offer.amount,
            holdId,
            earningId,
            deadline: new Date(this.clock.now().getTime() + queueWindows.waiting),
          },
        });
        await tx.consultationEvent.create({
          data: {
            queueEntryId: entry.id,
            actorId: principal.userId,
            toStatus: 'waiting',
            reason: 'queue.joined',
          },
        });
        await this.promote(tx, input.doctorId);
        return { id: entry.id, doctorId: input.doctorId };
      }
    );
    this.updates.publish(result.doctorId);
    return this.detail(principal, result.id);
  }
  async action(
    principal: AuthPrincipal,
    id: string,
    key: string,
    action: 'accept' | 'start' | 'complete' | 'cancel'
  ) {
    this.key(key);
    const result = await this.repo.write(
      principal.userId,
      key,
      this.fingerprint([action, id]),
      async (tx) => {
        const initial = await this.repo.entry(id, tx);
        if (!initial) throw new NotFoundException();
        await this.lock(tx, initial.doctorId);
        const entry = (await this.repo.entry(id, tx))!;
        const doctor =
          principal.role === 'doctor_allied_health' &&
          (await this.verification.providerOwnerId(entry.doctorId)) === principal.userId;
        const patient = principal.role === 'patient' && entry.patientId === principal.userId;
        if (action === 'accept' || action === 'complete' ? !doctor : !patient)
          throw new ForbiddenException();
        if (entry.deadline && entry.deadline <= this.clock.now())
          throw new ConflictException('Response window expired');
        if (action === 'accept') {
          if (!(await this.discovery.availableForQueue(entry.doctorId)))
            throw new ConflictException('Doctor is offline');
          if (entry.status !== 'ready') throw new ConflictException('Queue entry is not ready');
          const consultation = await tx.consultation.create({
            data: { queueEntryId: id, status: 'ringing' },
          });
          const room = await this.realtime.create(consultation.id, 1, entry.format);
          await tx.callSession.create({
            data: { consultationId: consultation.id, attempt: 1, roomRef: room.roomRef },
          });
          await this.move(
            tx,
            entry,
            'ringing',
            'doctor.called',
            principal.userId,
            new Date(this.clock.now().getTime() + queueWindows.ring),
            1
          );
        } else if (action === 'start') {
          if (entry.status !== 'ringing') throw new ConflictException('Call is not ringing');
          await this.move(
            tx,
            entry,
            'in_progress',
            'patient.answered',
            principal.userId,
            new Date(this.clock.now().getTime() + queueWindows.session)
          );
        } else if (action === 'complete') {
          if (entry.status !== 'in_progress')
            throw new ConflictException('Consultation is not active');
          await this.ledger.finalizeProviderEarnings(
            this.command(id, 'finalize'),
            entry.earningId,
            tx
          );
          await this.move(tx, entry, 'completed', 'consultation.completed', principal.userId);
          await this.promote(tx, entry.doctorId);
        } else {
          if (!['waiting', 'ready', 'ringing', 'grace', 'in_progress'].includes(entry.status))
            throw new ConflictException('Queue entry is terminal');
          const to =
            entry.status === 'waiting' || entry.status === 'ready' ? 'cancelled' : 'interrupted';
          await this.ledger.cancelProviderEarnings(this.command(id, 'refund'), entry.earningId, tx);
          await this.move(tx, entry, to, 'patient.cancelled', principal.userId);
          await this.promote(tx, entry.doctorId);
        }
        return { doctorId: entry.doctorId };
      }
    );
    this.updates.publish(result.doctorId);
    return this.detail(principal, id);
  }
  async expire(id: string) {
    const doctorId = await this.repo.transaction(async (tx) => {
      const initial = await this.repo.entry(id, tx);
      if (!initial) return null;
      await this.lock(tx, initial.doctorId);
      const entry = (await this.repo.entry(id, tx))!;
      const next = nextDeadlineAction(
        entry.status,
        entry.attempt,
        entry.deadline,
        this.clock.now()
      );
      if (!next) return null;
      if (next === 'grace') {
        await this.move(
          tx,
          entry,
          'grace',
          'call.grace',
          null,
          new Date(this.clock.now().getTime() + queueWindows.grace)
        );
      } else if (next === 'ringing') {
        const consultation = await tx.consultation.findUniqueOrThrow({
          where: { queueEntryId: id },
        });
        const room = await this.realtime.create(consultation.id, 2, entry.format);
        await tx.callSession.create({
          data: { consultationId: consultation.id, attempt: 2, roomRef: room.roomRef },
        });
        await this.move(
          tx,
          entry,
          'ringing',
          'call.retried',
          null,
          new Date(this.clock.now().getTime() + queueWindows.ring),
          2
        );
      } else {
        await this.ledger.cancelProviderEarnings(this.command(id, 'refund'), entry.earningId, tx);
        await this.move(tx, entry, 'interrupted', 'queue.timeout', null);
        await this.promote(tx, entry.doctorId);
      }
      return entry.doctorId;
    });
    if (doctorId) this.updates.publish(doctorId);
  }
  async recover() {
    for (const entry of await this.repo.due(this.clock.now())) await this.expire(entry.id);
  }
  clinicalHistory(profileIds: string[]) {
    return this.repo.clinicalHistory(profileIds);
  }
  async clinicalRelationship(id: string) {
    const consultation = await this.repo.clinicalRelationship(id);
    if (
      !consultation?.startedAt ||
      !['in_progress', 'completed', 'interrupted'].includes(consultation.status)
    )
      return null;
    return {
      consultationId: id,
      patientId: consultation.entry.patientId,
      doctorProfileId: consultation.entry.doctorId,
    };
  }
  async canRead(principal: AuthPrincipal, doctorId: string) {
    if (principal.role === 'platform_admin') return true;
    if (principal.role === 'doctor_allied_health')
      return (await this.verification.providerOwnerId(doctorId)) === principal.userId;
    if (principal.role === 'patient')
      return (await this.repo.active(doctorId)).some((e) => e.patientId === principal.userId);
    return false;
  }
  async list(principal: AuthPrincipal, doctorId: string) {
    if (!(await this.canRead(principal, doctorId)) || principal.role === 'patient')
      throw new ForbiddenException();
    const entries = await this.ordered(doctorId);
    return { items: entries.map((e, i) => this.describe(e, i + 1)) };
  }
  private async ordered(doctorId: string) {
    const entries = await this.repo.active(doctorId);
    try {
      const ids = await this.redis.queueOrder(
        doctorId,
        entries.map((e) => ({ id: e.id, score: e.createdAt.getTime() }))
      );
      const byId = new Map(entries.map((e) => [e.id, e]));
      if (ids.length === entries.length && ids.every((id) => byId.has(id)))
        return ids.map((id) => byId.get(id)!);
    } catch {
      /* Postgres remains authoritative when Redis is unavailable. */
    }
    return entries;
  }
  private describe(
    entry: QueueEntry & { consultation?: { id: string } | null },
    position: number | null
  ) {
    return {
      id: entry.id,
      doctorId: entry.doctorId,
      consultationId: entry.consultation?.id ?? null,
      status: entry.status,
      format: entry.format,
      fee: { minorUnits: entry.minorUnits.toString(), currency: entry.currency },
      position,
      deadline: entry.deadline?.toISOString() ?? null,
    };
  }
  async detail(principal: AuthPrincipal, id: string) {
    const entry = await this.repo.entry(id);
    if (!entry) throw new NotFoundException();
    if (
      !(principal.role === 'patient' && entry.patientId === principal.userId) &&
      !(principal.role !== 'patient' && (await this.canRead(principal, entry.doctorId)))
    )
      throw new ForbiddenException();
    const entries = await this.ordered(entry.doctorId);
    const index = entries.findIndex((e) => e.id === id);
    return this.describe(entry, index < 0 ? null : index + 1);
  }
  async admin(principal: AuthPrincipal) {
    if (principal.role !== 'platform_admin') throw new ForbiddenException();
    const entries = await this.repo.allActive();
    const positions = new Map<string, number>();
    return {
      items: entries.map((e) => {
        const position = (positions.get(e.doctorId) ?? 0) + 1;
        positions.set(e.doctorId, position);
        return this.describe(e, position);
      }),
    };
  }
  async mine(principal: AuthPrincipal) {
    if (principal.role === 'patient') {
      const entry = await this.repo.patient(principal.userId);
      return { items: entry ? [await this.detail(principal, entry.id)] : [] };
    }
    if (principal.role === 'doctor_allied_health') {
      const ids = await this.verification.profileIds(principal.userId);
      const lists = await Promise.all(ids.map((id) => this.list(principal, id)));
      return {
        items: lists.flatMap((l) => l.items),
        wakeUp: (
          await Promise.all(
            ids.map(
              async (id) =>
                lists[ids.indexOf(id)].items.some((e) => e.status === 'ready') &&
                (await this.discovery.availableForQueue(id))
            )
          )
        ).some(Boolean),
      };
    }
    throw new ForbiddenException();
  }
}
