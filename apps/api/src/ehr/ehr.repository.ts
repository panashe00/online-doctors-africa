import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma, type Encounter } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { type AuthPrincipal } from '../identity/token.service';
import type { FieldCipher } from './field-cipher';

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

  async prescriptionRouting(actor: AuthPrincipal, prescriptionId: string) {
    return this.db.$transaction(async (tx) => {
      const prescription = await tx.prescription.findUnique({
        where: { id: prescriptionId },
        select: { id: true, prescriberId: true, encounter: { select: { id: true, patientId: true } } },
      });
      const allowed = actor.role === 'patient' && prescription?.encounter.patientId === actor.userId;
      await tx.ehrAuditLog.create({
        data: {
          actorId: actor.userId,
          patientId: prescription?.encounter.patientId ?? null,
          action: 'prescription.route',
          reason: 'patient_pharmacy_selection',
          outcome: allowed ? 'allowed' : 'denied',
          targetId: prescriptionId,
        },
      });
      if (!allowed || !prescription) throw new ForbiddenException('Prescription routing access denied');
      return { prescriptionId: prescription.id, patientId: prescription.encounter.patientId, prescriberId: prescription.prescriberId };
    });
  }

  async pharmacyQuoteItems(actor: AuthPrincipal, prescriptionId: string, cipher: FieldCipher) {
    return this.db.$transaction(async (tx) => {
      const prescription = await tx.prescription.findUnique({
        where: { id: prescriptionId },
        include: { encounter: true, items: { include: { formularyItem: true } } },
      });
      const entity = actor.entityId ? await tx.entity.findUnique({ where: { id: actor.entityId } }) : null;
      const entityCanFulfil = entity?.type === 'pharmacy' || (['hospital', 'clinic'].includes(entity?.type ?? '') && entity?.pharmacyDepartmentStatus === 'approved');
      const allowed = actor.role === 'entity_admin' && !!actor.entityId && entityCanFulfil && !!prescription;
      await tx.ehrAuditLog.create({
        data: {
          actorId: actor.userId,
          patientId: prescription?.encounter.patientId ?? null,
          action: 'prescription.pharmacy_quote.read',
          reason: 'routed_prescription_quote',
          outcome: allowed ? 'allowed' : 'denied',
          targetId: prescriptionId,
        },
      });
      if (!allowed || !prescription) throw new ForbiddenException('Prescription quote access denied');
      return prescription.items.map((item) => ({
        prescriptionItemId: item.id,
        name: item.formularyItem.name,
        ...JSON.parse(cipher.decrypt(item.instructions, 'prescription-item:' + item.id)) as { dosage: string; frequency: string; duration: string },
      }));
    });
  }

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
