import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, type Encounter } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { type AuthPrincipal } from '../identity/token.service';

export type EhrTx = Prisma.TransactionClient;
export type AccessTarget = {
  encounterId?: string;
  resourceId?: string;
  consultation?: { consultationId: string; patientId: string; doctorProfileId: string } | null;
  ownPatientId?: string;
};
type Access = {
  actor: AuthPrincipal;
  action: string;
  reason: string;
  target: AccessTarget;
  key?: string;
  fingerprint?: string;
  authorize: (encounter: Encounter | null, assigned: boolean) => Promise<boolean>;
};

@Injectable()
export class EhrRepository {
  constructor(private readonly db: PrismaService) {}

  async access<T>(
    request: Access,
    operation: (
      tx: EhrTx,
      encounter: Encounter | null,
      replayId?: string
    ) => Promise<{ value: T; referenceId?: string }>
  ): Promise<T> {
    if (request.key !== undefined && !/^[a-zA-Z0-9_-]{8,128}$/.test(request.key))
      throw new BadRequestException('A valid idempotency key is required');
    let auditPatientId: string | null = null;
    let result;
    try {
      result = await this.db.$transaction(
        async (tx) => {
          if (request.key) {
            const lock = 'ehr:' + request.actor.userId + ':' + request.key;
            await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock}, 0))::text`;
          }
          const encounter = request.target.encounterId
            ? await tx.encounter.findUnique({ where: { id: request.target.encounterId } })
            : request.target.consultation
              ? await tx.encounter.findUnique({
                  where: { consultationId: request.target.consultation.consultationId },
                })
              : null;
          const subject = encounter ?? request.target.consultation ?? null;
          const patientId = subject?.patientId ?? request.target.ownPatientId ?? null;
          auditPatientId = patientId;
          const grant =
            encounter && request.actor.role === 'nurse'
              ? await tx.accessGrant.findUnique({
                  where: {
                    encounterId_nurseId: {
                      encounterId: encounter.id,
                      nurseId: request.actor.userId,
                    },
                  },
                })
              : null;
          const allowed = await request.authorize(encounter, !!grant && !grant.revokedAt);
          const audit = (outcome: string, targetId?: string) =>
            tx.ehrAuditLog.create({
              data: {
                actorId: request.actor.userId,
                patientId,
                action: request.action,
                reason: request.reason,
                outcome,
                targetId:
                  targetId ??
                  request.target.resourceId ??
                  encounter?.id ??
                  request.target.encounterId ??
                  null,
              },
            });
          if (!allowed) {
            await audit('denied');
            return { denied: true as const };
          }
          const previous = request.key
            ? await tx.ehrWriteRequest.findUnique({
                where: { actorId_key: { actorId: request.actor.userId, key: request.key } },
              })
            : null;
          if (previous && previous.fingerprint !== request.fingerprint) {
            await audit('conflict');
            return { conflict: true as const };
          }
          const output = await operation(tx, encounter, previous?.referenceId);
          if (request.key && !previous) {
            if (!output.referenceId || !request.fingerprint)
              throw new Error('Missing write reference');
            await tx.ehrWriteRequest.create({
              data: {
                actorId: request.actor.userId,
                key: request.key,
                fingerprint: request.fingerprint,
                referenceId: output.referenceId,
              },
            });
          }
          await audit(previous ? 'replayed' : 'allowed', output.referenceId);
          return { value: output.value };
        },
        { timeout: 20000 }
      );
    } catch (error) {
      await this.db.ehrAuditLog.create({
        data: {
          actorId: request.actor.userId,
          patientId: auditPatientId,
          action: request.action,
          reason: request.reason,
          outcome: 'failed',
          targetId: request.target.encounterId ?? null,
        },
      });
      throw error;
    }
    if ('denied' in result) throw new ForbiddenException('Access denied');
    if ('conflict' in result) throw new ConflictException('Idempotency key conflict');
    return result.value;
  }
}
