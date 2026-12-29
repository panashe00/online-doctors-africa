import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Role, type OrderStatus } from '@prisma/client';
import { createHash, createHmac, randomInt, randomUUID } from 'node:crypto';
import type { AuthPrincipal } from '../identity/session-auth.guard';
import { LedgerService } from '../ledger/ledger.service';
import { PrismaService } from '../prisma/prisma.service';
import { FIELD_CIPHER, type FieldCipher } from '../ehr/field-cipher';
import { BookingsRepository } from './bookings.repository';
import { transitionBooking } from './booking-state';
import type { CreateBookingDto } from './bookings.dto';

const paymentGraceMs = 15 * 60 * 1000;
@Injectable()
export class BookingsService {
  constructor(private readonly repo: BookingsRepository, private readonly db: PrismaService, private readonly ledger: LedgerService, @Inject(FIELD_CIPHER) private readonly cipher: FieldCipher) {}
  private key(key: string | undefined) {
    if (!key || !/^[a-zA-Z0-9_-]{8,128}$/.test(key)) throw new BadRequestException('A valid idempotency key is required');
    return key;
  }
  private codeHash(bookingId: string, code: string) {
    return createHmac('sha256', process.env.ARRIVAL_CODE_SECRET ?? 'local-arrival-code-secret').update(`${bookingId}:${code}`).digest('hex');
  }
  private async getFor(actor: AuthPrincipal, id: string) {
    const booking = await this.repo.view(id);
    if (!booking) throw new NotFoundException('Booking not found');
    const provider = await this.repo.providerUser(booking.providerId);
    if (actor.role === Role.patient && booking.patientId !== actor.userId) throw new NotFoundException('Booking not found');
    if ((actor.role === Role.nurse || actor.role === Role.doctor_allied_health) && provider?.userId !== actor.userId) throw new NotFoundException('Booking not found');
    if (actor.role === Role.platform_admin) return booking;
    if (actor.role !== Role.patient && actor.role !== Role.nurse && actor.role !== Role.doctor_allied_health) throw new ForbiddenException();
    return booking;
  }
  private async view(booking: NonNullable<Awaited<ReturnType<BookingsRepository['view']>>>, actor: AuthPrincipal, arrivalCode?: string) {
    const isProvider = actor.role === Role.nurse || actor.role === Role.doctor_allied_health;
    const canSeeAddress = booking.kind === 'home_visit' && (actor.role === Role.patient || (isProvider && ['accepted', 'en_route', 'arrival_verified', 'in_progress', 'completed'].includes(booking.status)));
    const canSeeReason = actor.role === Role.patient || isProvider;
    const tracking = actor.role === Role.patient && booking.kind === 'home_visit' && ['en_route', 'arrival_verified', 'in_progress'].includes(booking.status)
      ? await this.repo.latestTracking(booking.id)
      : undefined;
    return {
      id: booking.id, orderId: booking.orderId, kind: booking.kind, status: booking.status, providerId: booking.providerId,
      providerDisplayName: booking.provider.discoveryProfile?.displayName ?? 'Provider',
      serviceName: booking.service?.name ?? (booking.kind === 'home_visit' ? 'Home visit' : 'Appointment'),
      minorUnits: booking.order.amount.toString(), currency: booking.order.currency,
      ...(canSeeReason && booking.reasonEncrypted ? { reason: this.cipher.decrypt(booking.reasonEncrypted, `booking-reason:${booking.id}`) } : {}),
      ...(booking.preferredStartAt ? { preferredStartAt: booking.preferredStartAt.toISOString() } : {}),
      ...(booking.preferredEndAt ? { preferredEndAt: booking.preferredEndAt.toISOString() } : {}),
      ...(booking.location ? { maskedArea: booking.location.maskedArea } : {}),
      ...(canSeeAddress && booking.location ? { exactAddress: booking.location.addressCiphertext
        ? this.cipher.decrypt(booking.location.addressCiphertext, `visit-address:${booking.id}`)
        : booking.location.exactAddress ?? undefined } : {}),
      ...(arrivalCode ? { arrivalCode } : {}),
      ...(booking.paymentDeadline ? { paymentDeadline: booking.paymentDeadline.toISOString() } : {}),
      slot: booking.slot ? { startsAt: booking.slot.startsAt.toISOString(), endsAt: booking.slot.endsAt.toISOString() } : null,
      ...(tracking ? { tracking: { ...tracking, updatedAt: tracking.updatedAt.toISOString() } } : {}),
    };
  }
  async create(actor: AuthPrincipal, rawKey: string | undefined, body: CreateBookingDto) {
    this.key(rawKey);
    if (actor.role !== Role.patient) throw new ForbiddenException();
    const provider = await this.db.providerProfile.findUnique({ where: { id: body.providerId }, select: { id: true, userId: true, providerTypeId: true } });
    if (!provider || (body.kind === 'home_visit' && provider.providerTypeId !== 'nurse')) throw new NotFoundException('Provider not found');
    const service = await this.repo.service(body.serviceId, body.providerId);
    if (!service) throw new NotFoundException('Provider service not found');
    if (body.kind === 'in_person') {
      if (!body.slotId) throw new BadRequestException('An appointment slot is required');
      const slot = await this.db.bookingSlot.findUnique({ where: { id: body.slotId } });
      if (!slot || slot.providerId !== body.providerId || slot.startsAt <= new Date()) throw new BadRequestException('Appointment slot is unavailable');
    } else if (!body.exactAddress || !body.maskedArea || body.latitude === undefined || body.longitude === undefined || !body.preferredStartAt || !body.preferredEndAt) {
      throw new BadRequestException('A visit address, location and preferred time window are required');
    }
    const preferredStartAt = body.preferredStartAt ? new Date(body.preferredStartAt) : undefined;
    const preferredEndAt = body.preferredEndAt ? new Date(body.preferredEndAt) : undefined;
    if (body.kind === 'home_visit' && (!preferredStartAt || !preferredEndAt || preferredStartAt <= new Date() || preferredEndAt <= preferredStartAt)) throw new BadRequestException('Choose a future preferred time window');
    const key = rawKey!;
    const fingerprint = createHmac('sha256', process.env.EHR_FIELD_KEY ?? 'oda-local-booking-fingerprint-key').update(JSON.stringify(body)).digest('hex');
    const arrivalCode = body.kind === 'home_visit' ? String(randomInt(100000, 1000000)) : undefined;
    const bookingId = randomUUID();
    const result = await this.repo.write(actor.userId, key, fingerprint, async (tx) => {
      let holdId: string | undefined;
      if (body.kind === 'home_visit') {
        const hold = await this.ledger.placeHold({ actor: actor.userId, key: `booking-${key}` }, actor.userId, body.providerId, { amount: service.minorUnits, currency: service.currency }, tx);
        holdId = hold.reference;
      }
      const booking = await this.repo.create(tx, {
        id: bookingId, patientId: actor.userId, providerId: body.providerId, serviceId: body.serviceId, kind: body.kind,
        ...(body.slotId ? { slotId: body.slotId } : {}), amount: service.minorUnits, currency: service.currency,
        reasonEncrypted: this.cipher.encrypt(body.reason, `booking-reason:${bookingId}`),
        ...(preferredStartAt ? { preferredStartAt } : {}), ...(preferredEndAt ? { preferredEndAt } : {}),
        ...(holdId ? { holdId } : {}),
        ...(body.exactAddress ? { addressCiphertext: this.cipher.encrypt(body.exactAddress, `visit-address:${bookingId}`), area: body.maskedArea, latitude: body.latitude, longitude: body.longitude } : {}),
      });
      if (arrivalCode) await tx.arrivalCode.create({ data: { bookingId: booking.id, codeHash: this.codeHash(booking.id, arrivalCode), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) } });
      return { id: booking.id, value: undefined };
    });
    const booking = await this.getFor(actor, result.id);
    return this.view(booking, actor, arrivalCode);
  }
  async get(actor: AuthPrincipal, id: string) {
    const booking = await this.getFor(actor, id);
    await this.repo.auditRead(booking.id, actor.userId, booking.status);
    return this.view(booking, actor);
  }
  async mine(actor: AuthPrincipal) {
    if (actor.role !== Role.patient && actor.role !== Role.nurse && actor.role !== Role.doctor_allied_health) throw new ForbiddenException();
    const profile = actor.role !== Role.patient ? await this.db.providerProfile.findFirst({ where: { userId: actor.userId }, select: { id: true } }) : null;
    const rows = await this.db.booking.findMany({ where: actor.role === Role.patient ? { patientId: actor.userId } : { providerId: profile?.id }, include: { order: true, location: true, slot: true, events: true, provider: { include: { discoveryProfile: { select: { displayName: true, specialty: { select: { label: true } } } } } }, service: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
    await this.repo.auditReads(rows, actor.userId);
    return Promise.all(rows.map((row) => this.view(row, actor)));
  }
  private async assertProvider(actor: AuthPrincipal, providerId: string) {
    if (actor.role !== Role.nurse && actor.role !== Role.doctor_allied_health) throw new ForbiddenException();
    const provider = await this.repo.providerUser(providerId);
    if (!provider || provider.userId !== actor.userId) throw new NotFoundException('Booking not found');
  }
  async decide(actor: AuthPrincipal, key: string | undefined, id: string, accept: boolean) {
    this.key(key); const booking = await this.repo.view(id); if (!booking) throw new NotFoundException('Booking not found');
    await this.assertProvider(actor, booking.providerId);
    const next = accept ? 'accepted' : 'declined';
    transitionBooking(booking.status, next);
    const result = await this.repo.write(actor.userId, key!, createHash('sha256').update(`${id}:${next}`).digest('hex'), async (tx) => {
      if (accept && booking.kind === 'in_person') await this.repo.reserveRequestedSlot(tx, booking.id, booking.requestedSlotId!);
      const orderStatus = accept && booking.kind === 'in_person' ? 'awaiting_payment' : next;
      await this.repo.updateStatus(tx, booking.id, booking.orderId, actor.userId, 'requested', next as OrderStatus, accept ? 'booking.accepted' : 'booking.declined', accept ? { paymentDeadline: booking.kind === 'in_person' ? new Date(Date.now() + paymentGraceMs) : null } : {}, orderStatus as OrderStatus);
      if (!accept && booking.holdId) await this.ledger.releaseHold({ actor: actor.userId, key: `decline-${key}` }, booking.holdId, tx);
      return { id: booking.id, value: undefined };
    });
    return this.get(actor, result.id);
  }
  async enRoute(actor: AuthPrincipal, key: string | undefined, id: string) {
    this.key(key); const booking = await this.repo.view(id); if (!booking) throw new NotFoundException('Booking not found');
    await this.assertProvider(actor, booking.providerId); if (booking.kind !== 'home_visit') throw new BadRequestException('Only home visits have en-route status');
    transitionBooking(booking.status, 'en_route');
    await this.repo.write(actor.userId, key!, createHash('sha256').update(`${id}:en_route`).digest('hex'), async (tx) => {
      await this.repo.updateStatus(tx, booking.id, booking.orderId, actor.userId, booking.status, 'en_route', 'nurse.en_route');
      return { id, value: undefined };
    });
    return this.get(actor, id);
  }
  async verifyArrival(actor: AuthPrincipal, key: string | undefined, id: string, code: string) {
    this.key(key); const booking = await this.repo.view(id); if (!booking) throw new NotFoundException('Booking not found');
    await this.assertProvider(actor, booking.providerId);
    const arrivalCode = await this.db.arrivalCode.findUnique({ where: { bookingId: booking.id } });
    if (booking.status !== 'en_route' || !arrivalCode || arrivalCode.usedAt || arrivalCode.expiresAt <= new Date() || this.codeHash(booking.id, code) !== arrivalCode.codeHash) throw new BadRequestException('Arrival code is invalid');
    await this.repo.write(actor.userId, key!, createHash('sha256').update(`${id}:arrival_verified`).digest('hex'), async (tx) => {
      await this.repo.updateStatus(tx, booking.id, booking.orderId, actor.userId, 'en_route', 'arrival_verified', 'arrival.verified');
      await tx.arrivalCode.update({ where: { bookingId: booking.id }, data: { usedAt: new Date() } });
      return { id, value: undefined };
    });
    return this.get(actor, id);
  }
  async start(actor: AuthPrincipal, key: string | undefined, id: string) {
    this.key(key); const booking = await this.repo.view(id); if (!booking) throw new NotFoundException('Booking not found'); await this.assertProvider(actor, booking.providerId);
    transitionBooking(booking.status, 'in_progress');
    await this.repo.write(actor.userId, key!, createHash('sha256').update(`${id}:in_progress`).digest('hex'), async (tx) => {
      await this.repo.updateStatus(tx, booking.id, booking.orderId, actor.userId, 'arrival_verified', 'in_progress', 'visit.started'); return { id, value: undefined };
    }); return this.get(actor, id);
  }
  async complete(actor: AuthPrincipal, key: string | undefined, id: string) {
    this.key(key); const booking = await this.repo.view(id); if (!booking) throw new NotFoundException('Booking not found'); await this.assertProvider(actor, booking.providerId);
    transitionBooking(booking.status, 'completed'); if (!booking.holdId) throw new ConflictException('Visit hold is missing');
    await this.repo.write(actor.userId, key!, createHash('sha256').update(`${id}:completed`).digest('hex'), async (tx) => {
      await this.ledger.captureHold({ actor: actor.userId, key: `complete-${key}` }, booking.holdId!, booking.order.amount, tx);
      await this.repo.updateStatus(tx, booking.id, booking.orderId, actor.userId, 'in_progress', 'completed', 'visit.completed'); return { id, value: undefined };
    }); return this.get(actor, id);
  }
  async cancel(actor: AuthPrincipal, key: string | undefined, id: string) {
    this.key(key); const booking = await this.getFor(actor, id);
    if (booking.status === 'completed' || ['declined', 'cancelled', 'payment_expired'].includes(booking.status)) throw new ConflictException('Booking cannot be cancelled');
    const isPatient = actor.role === Role.patient;
    if (!isPatient && actor.role !== Role.nurse && actor.role !== Role.doctor_allied_health) throw new ForbiddenException();
    if (actor.role === Role.nurse || actor.role === Role.doctor_allied_health) await this.assertProvider(actor, booking.providerId);
    await this.repo.write(actor.userId, key!, createHash('sha256').update(`${id}:cancelled`).digest('hex'), async (tx) => {
      const afterDeparturePatient = booking.kind === 'home_visit' && booking.status === 'en_route' && isPatient;
      if (booking.holdId) {
        if (afterDeparturePatient) {
          const bps = Math.max(0, Math.min(10000, Number(process.env.HOME_VISIT_CANCEL_FEE_BPS ?? 0)));
          const fee = booking.order.amount * BigInt(bps) / 10000n;
          if (fee > 0n) await this.ledger.captureHold({ actor: actor.userId, key: `cancel-fee-${key}` }, booking.holdId, fee, tx);
        }
        const hold = await tx.ledgerHold.findUnique({ where: { id: booking.holdId } });
        if (hold?.status === 'active') await this.ledger.releaseHold({ actor: actor.userId, key: `cancel-release-${key}` }, booking.holdId, tx);
      }
      await this.repo.updateStatus(tx, booking.id, booking.orderId, actor.userId, booking.status, 'cancelled', 'booking.cancelled', { slotId: null }); return { id, value: undefined };
    }); return this.get(actor, id);
  }
  async ping(actor: AuthPrincipal, key: string | undefined, id: string, latitude: number, longitude: number) {
    this.key(key); const booking = await this.repo.view(id); if (!booking) throw new NotFoundException('Booking not found'); await this.assertProvider(actor, booking.providerId);
    if (booking.kind !== 'home_visit' || booking.status !== 'en_route') throw new BadRequestException('Location sharing is only available while en route');
    await this.repo.write(actor.userId, key!, createHmac('sha256', process.env.EHR_FIELD_KEY ?? 'oda-local-booking-fingerprint-key').update(JSON.stringify([id, latitude, longitude])).digest('hex'), async (tx) => {
      await this.repo.ping(id, booking.providerId, latitude, longitude, tx);
      await this.repo.event(tx, id, actor.userId, 'nurse.location_shared', booking.status);
      return { id, value: undefined };
    });
    return { accepted: true };
  }
  async providerPing(actor: AuthPrincipal, key: string | undefined, latitude: number, longitude: number) {
    this.key(key);
    if (actor.role !== Role.nurse) throw new ForbiddenException();
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new BadRequestException('Invalid coordinates');
    const profile = await this.db.providerProfile.findFirst({ where: { userId: actor.userId, providerTypeId: 'nurse' }, select: { id: true } });
    if (!profile) throw new NotFoundException('Nurse profile not found');
    await this.repo.writeProviderPing(actor.userId, key!, createHmac('sha256', process.env.EHR_FIELD_KEY ?? 'oda-local-booking-fingerprint-key').update(JSON.stringify([latitude, longitude])).digest('hex'), profile.id, latitude, longitude);
    return { accepted: true };
  }
  async createSlot(actor: AuthPrincipal, body: { startsAt: string; endsAt: string }) {
    if (actor.role !== Role.doctor_allied_health && actor.role !== Role.nurse) throw new ForbiddenException();
    const startsAt = new Date(body.startsAt); const endsAt = new Date(body.endsAt);
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt <= new Date() || endsAt <= startsAt) throw new BadRequestException('Invalid appointment slot window');
    const profile = await this.db.providerProfile.findFirst({ where: { userId: actor.userId }, select: { id: true } });
    if (!profile) throw new NotFoundException('Provider profile not found');
    const slot = await this.db.bookingSlot.create({ data: { providerId: profile.id, startsAt, endsAt } });
    return { id: slot.id, startsAt: slot.startsAt.toISOString(), endsAt: slot.endsAt.toISOString() };
  }
  async providerSlots(actor: AuthPrincipal, providerId: string) {
    if (actor.role !== Role.patient) throw new ForbiddenException();
    const rows = await this.db.bookingSlot.findMany({ where: { providerId, startsAt: { gt: new Date() }, requestedBookings: { none: { status: { in: ['accepted', 'confirmed'] } } } }, orderBy: { startsAt: 'asc' }, take: 50 });
    return { items: rows.map((slot) => ({ id: slot.id, startsAt: slot.startsAt.toISOString(), endsAt: slot.endsAt.toISOString() })) };
  }
  nearest(actor: AuthPrincipal, latitude: number, longitude: number, radiusMeters: number) {
    if (actor.role !== Role.patient) throw new ForbiddenException();
    if (!Number.isFinite(radiusMeters) || radiusMeters < 100 || radiusMeters > 100000) throw new BadRequestException('Invalid search radius');
    return this.repo.nearest(latitude, longitude, radiusMeters).then((items) => ({ items }));
  }
  async active(actor: AuthPrincipal) {
    if (actor.role !== Role.platform_admin) throw new ForbiddenException();
    const items = await this.db.booking.findMany({ where: { kind: 'home_visit', status: { in: ['accepted', 'en_route', 'arrival_verified', 'in_progress'] } }, include: { location: true, order: true, pings: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } }, provider: { include: { discoveryProfile: { select: { displayName: true } } } } }, orderBy: { updatedAt: 'desc' } });
    await this.repo.auditReads(items, actor.userId);
    return { items: items.map((booking) => ({ id: booking.id, status: booking.status, providerDisplayName: booking.provider.discoveryProfile?.displayName ?? 'Provider', maskedArea: booking.location?.maskedArea, preferredStartAt: booking.preferredStartAt?.toISOString(), preferredEndAt: booking.preferredEndAt?.toISOString(), trackingUpdatedAt: booking.pings[0]?.createdAt.toISOString() })) };
  }
  async expirePaymentWindows(now = new Date()) {
    const due = await this.db.booking.findMany({ where: { kind: 'in_person', status: 'accepted', paymentDeadline: { lte: now } }, select: { id: true, orderId: true, patientId: true } });
    for (const booking of due) await this.db.$transaction(async (tx) => {
      const updated = await tx.booking.updateMany({ where: { id: booking.id, status: 'accepted', paymentDeadline: { lte: now } }, data: { status: 'payment_expired', slotId: null } });
      if (!updated.count) return;
      await tx.order.update({ where: { id: booking.orderId }, data: { status: 'payment_expired' } });
      await tx.orderEvent.create({ data: { orderId: booking.orderId, actorId: booking.patientId, action: 'payment.window_expired', status: 'payment_expired' } });
      await tx.bookingEvent.create({ data: { bookingId: booking.id, actorId: booking.patientId, action: 'payment.window_expired', status: 'payment_expired' } });
    });
    return due.length;
  }
}
