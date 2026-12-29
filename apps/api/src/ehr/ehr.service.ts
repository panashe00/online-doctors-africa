import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { type Encounter } from '@prisma/client';
import { type AuthPrincipal } from '../identity/token.service';
import { QueueService } from '../queue/queue.service';
import { VerificationService } from '../verification/verification.service';
import { EhrKeys } from './ehr-keys';
import { FIELD_CIPHER, type FieldCipher } from './field-cipher';
import { allows, type EhrAction } from './ehr-policy';
import { EhrRepository, type AccessTarget, type EhrTx } from './ehr.repository';
import { EhrObjectStore } from './ehr-object-store';
import { prescriptionPdf } from './prescription-pdf';

type PrescriptionInput = {
  formularyItemId: string;
  dosage: string;
  frequency: string;
  duration: string;
};
type ItemInstructions = Omit<PrescriptionInput, 'formularyItemId'>;

@Injectable()
export class EhrService {
  constructor(
    private readonly repo: EhrRepository,
    private readonly keys: EhrKeys,
    @Inject(FIELD_CIPHER) private readonly cipher: FieldCipher,
    private readonly queue: QueueService,
    private readonly verification: VerificationService,
    private readonly objects: EhrObjectStore
  ) {}

  prescriptionRouting(actor: AuthPrincipal, prescriptionId: string) {
    return this.repo.prescriptionRouting(actor, prescriptionId);
  }
  pharmacyQuoteItems(actor: AuthPrincipal, prescriptionId: string) {
    return this.repo.pharmacyQuoteItems(actor, prescriptionId, this.cipher);
  }
  encryptQuoteNote(note: string, orderId: string, prescriptionItemId: string) {
    return this.cipher.encrypt(note, `quote-note:${orderId}:${prescriptionItemId}`);
  }

  private writeKey(key: string | undefined) {
    if (!key || !/^[a-zA-Z0-9_-]{8,128}$/.test(key))
      throw new BadRequestException('A valid idempotency key is required');
    return key;
  }

  private async access<T>(
    actor: AuthPrincipal,
    action: EhrAction,
    target: AccessTarget,
    operation: (
      tx: EhrTx,
      encounter: Encounter | null,
      replayId?: string
    ) => Promise<{ value: T; referenceId?: string }>,
    write?: { key: string | undefined; input: unknown }
  ) {
    const key = write ? this.writeKey(write.key) : undefined;
    return this.repo.access(
      {
        actor,
        action,
        target,
        reason:
          actor.role === 'patient'
            ? 'personal_health_record'
            : actor.role === 'nurse'
              ? 'assigned_vital_observation'
              : action.startsWith('prescription.')
                ? 'medication_management'
                : action.startsWith('grant.')
                  ? 'care_team_assignment'
                  : 'treatment_documentation',
        key,
        fingerprint: write ? this.keys.fingerprint([action, target, write.input]) : undefined,
        authorize: async (encounter, assigned) => {
          const subject = encounter ?? target.consultation;
          const provider =
            subject && actor.role === 'doctor_allied_health'
              ? await this.verification.clinicalPermissions(subject.doctorProfileId)
              : null;
          const nurse =
            assigned &&
            actor.role === 'nurse' &&
            (await this.verification.isApprovedNurse(actor.userId));
          return allows({
            role: actor.role,
            action,
            ownRecord: (subject?.patientId ?? target.ownPatientId) === actor.userId,
            treating: !!provider && provider.userId === actor.userId,
            assigned: !!nurse,
            canPrescribe: !!provider?.canPrescribe,
            isDoctor: !!provider?.isDoctor,
          });
        },
      },
      operation
    );
  }

  async encounter(actor: AuthPrincipal, key: string | undefined, consultationId: string) {
    const consultation = await this.queue.clinicalRelationship(consultationId);
    return this.access(
      actor,
      'encounter.create',
      { consultation },
      async (tx, existing, replay) => {
        if (replay) return { value: { id: replay }, referenceId: replay };
        const row =
          existing ??
          (consultation &&
            (await tx.encounter.upsert({
              where: { consultationId },
              create: consultation,
              update: {},
            })));
        if (!row) throw new NotFoundException();
        return { value: { id: row.id }, referenceId: row.id };
      },
      { key, input: consultationId }
    );
  }

  list(actor: AuthPrincipal) {
    return this.access(
      actor,
      'record.read',
      { ownPatientId: actor.role === 'patient' ? actor.userId : undefined },
      async (tx) => {
        const rows = await tx.encounter.findMany({
          where: { patientId: actor.userId },
          orderBy: { createdAt: 'desc' },
        });
        return {
          value: {
            items: rows.map(({ id, consultationId, createdAt }) => ({
              id,
              consultationId,
              createdAt: createdAt.toISOString(),
            })),
          },
        };
      }
    );
  }

  treating(actor: AuthPrincipal) {
    return this.repo.access(
      {
        actor,
        action: 'record.read',
        reason: 'treatment_history',
        target: {},
        authorize: async () => actor.role === 'doctor_allied_health',
      },
      async () => {
        const ids = await this.verification.profileIds(actor.userId);
        const permissions = await Promise.all(
          ids.map((id) => this.verification.clinicalPermissions(id))
        );
        const rows = await this.queue.clinicalHistory(
          ids.filter((_, index) => !!permissions[index])
        );
        return {
          value: {
            items: rows.map((row) => ({
              id: row.id,
              consultationId: row.id,
              createdAt: row.startedAt!.toISOString(),
            })),
          },
        };
      }
    );
  }

  assigned(actor: AuthPrincipal) {
    return this.repo.access(
      {
        actor,
        action: 'vital.read',
        reason: 'assigned_encounters',
        target: {},
        authorize: async () =>
          actor.role === 'nurse' && (await this.verification.isApprovedNurse(actor.userId)),
      },
      async (tx) => {
        const grants = await tx.accessGrant.findMany({
          where: { nurseId: actor.userId, revokedAt: null },
          include: { encounter: true },
        });
        return {
          value: {
            items: grants.map(({ encounter }) => ({
              id: encounter.id,
              consultationId: encounter.consultationId,
              createdAt: encounter.createdAt.toISOString(),
            })),
          },
        };
      }
    );
  }

  private async prescriptionData(tx: EhrTx, encounterId: string, id?: string) {
    const rows = await tx.prescription.findMany({
      where: { encounterId, ...(id ? { id } : {}) },
      include: { items: { include: { formularyItem: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      instructions: this.cipher.decrypt(row.instructions, 'prescription:' + row.id),
      items: row.items.map((item) => ({
        name: item.formularyItem.name,
        formularyItemId: item.formularyItemId,
        ...(JSON.parse(
          this.cipher.decrypt(item.instructions, 'prescription-item:' + item.id)
        ) as ItemInstructions),
      })),
    }));
  }

  record(actor: AuthPrincipal, id: string) {
    return this.access(actor, 'record.read', { encounterId: id }, async (tx, encounter) => {
      const notes = await tx.clinicalNote.findMany({
        where: { encounterId: id },
        orderBy: { createdAt: 'asc' },
      });
      const vitals = await tx.vital.findMany({
        where: { encounterId: id },
        orderBy: { createdAt: 'asc' },
      });
      const prescriptions = await this.prescriptionData(tx, id);
      const attachments = await tx.ehrAttachment.findMany({
        where: { encounterId: id },
        orderBy: { createdAt: 'asc' },
      });
      const permissions =
        actor.role === 'doctor_allied_health'
          ? await this.verification.clinicalPermissions(encounter!.doctorProfileId)
          : null;
      return {
        value: {
          id,
          consultationId: encounter!.consultationId,
          canWriteClinical: !!permissions?.isDoctor,
          canPrescribe:
            actor.role === 'doctor_allied_health' &&
            !!(await this.verification.clinicalPermissions(encounter!.doctorProfileId))
              ?.canPrescribe,
          notes: notes.map((n) => ({
            id: n.id,
            kind: n.kind,
            createdAt: n.createdAt.toISOString(),
            content: this.cipher.decrypt(n.content, 'note:' + n.id),
          })),
          vitals: vitals.map((v) => ({
            id: v.id,
            createdAt: v.createdAt.toISOString(),
            content: JSON.parse(this.cipher.decrypt(v.content, 'vital:' + v.id)) as Record<
              string,
              string
            >,
          })),
          prescriptions,
          attachments: attachments.map((a) => ({
            id: a.id,
            createdAt: a.createdAt.toISOString(),
            ...(JSON.parse(this.cipher.decrypt(a.metadata, 'attachment-meta:' + a.id)) as {
              name: string;
              contentType: string;
            }),
          })),
        },
      };
    });
  }

  vitals(actor: AuthPrincipal, id: string) {
    return this.access(actor, 'vital.read', { encounterId: id }, async (tx) => {
      const rows = await tx.vital.findMany({
        where: { encounterId: id },
        orderBy: { createdAt: 'asc' },
      });
      return {
        value: {
          items: rows.map((v) => ({
            id: v.id,
            createdAt: v.createdAt.toISOString(),
            content: JSON.parse(this.cipher.decrypt(v.content, 'vital:' + v.id)) as Record<
              string,
              string
            >,
          })),
        },
      };
    });
  }

  note(
    actor: AuthPrincipal,
    id: string,
    key: string | undefined,
    content: string,
    kind: 'note' | 'diagnosis' = 'note'
  ) {
    return this.access(
      actor,
      'note.create',
      { encounterId: id },
      async (tx, _encounter, replay) => {
        if (replay) return { value: { id: replay }, referenceId: replay };
        const noteId = randomUUID();
        await tx.clinicalNote.create({
          data: {
            id: noteId,
            encounterId: id,
            authorId: actor.userId,
            kind,
            content: this.cipher.encrypt(content, 'note:' + noteId),
          },
        });
        return { value: { id: noteId }, referenceId: noteId };
      },
      { key, input: [kind, content] }
    );
  }

  vital(
    actor: AuthPrincipal,
    id: string,
    key: string | undefined,
    content: Record<string, string>
  ) {
    return this.access(
      actor,
      'vital.create',
      { encounterId: id },
      async (tx, _encounter, replay) => {
        if (replay) return { value: { id: replay }, referenceId: replay };
        const vitalId = randomUUID();
        await tx.vital.create({
          data: {
            id: vitalId,
            encounterId: id,
            authorId: actor.userId,
            content: this.cipher.encrypt(JSON.stringify(content), 'vital:' + vitalId),
          },
        });
        return { value: { id: vitalId }, referenceId: vitalId };
      },
      { key, input: content }
    );
  }

  async attach(
    actor: AuthPrincipal,
    id: string,
    key: string | undefined,
    file: { name: string; contentType: string; bytes: Buffer }
  ) {
    const signatures: Record<string, number[]> = {
      'application/pdf': [0x25, 0x50, 0x44, 0x46, 0x2d],
      'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
      'image/jpeg': [0xff, 0xd8, 0xff],
    };
    const signature = signatures[file.contentType];
    if (
      !signature ||
      !file.bytes.length ||
      file.bytes.length > 5_000_000 ||
      !signature.every((byte, index) => file.bytes[index] === byte)
    )
      throw new BadRequestException('Unsupported attachment');
    let uploaded: string | undefined;
    try {
      return await this.access(
        actor,
        'attachment.create',
        { encounterId: id },
        async (tx, _encounter, replay) => {
          if (replay) return { value: { id: replay }, referenceId: replay };
          const attachmentId = randomUUID();
          const objectKey = 'ehr/' + attachmentId;
          const metadata = { name: file.name.slice(0, 200), contentType: file.contentType };
          await this.objects.put(
            objectKey,
            this.cipher.encrypt(file.bytes.toString('base64'), 'attachment:' + attachmentId)
          );
          uploaded = objectKey;
          await tx.ehrAttachment.create({
            data: {
              id: attachmentId,
              encounterId: id,
              authorId: actor.userId,
              objectKey,
              metadata: this.cipher.encrypt(
                JSON.stringify(metadata),
                'attachment-meta:' + attachmentId
              ),
            },
          });
          return { value: { id: attachmentId }, referenceId: attachmentId };
        },
        { key, input: [file.name, file.contentType, file.bytes.toString('base64')] }
      );
    } catch (error) {
      if (uploaded) await this.objects.remove(uploaded).catch(() => undefined);
      throw error;
    }
  }

  attachment(actor: AuthPrincipal, encounterId: string, attachmentId: string) {
    return this.access(
      actor,
      'attachment.read',
      { encounterId, resourceId: attachmentId },
      async (tx) => {
        const row = await tx.ehrAttachment.findFirst({ where: { id: attachmentId, encounterId } });
        if (!row) throw new NotFoundException();
        const metadata = JSON.parse(
          this.cipher.decrypt(row.metadata, 'attachment-meta:' + row.id)
        ) as { name: string; contentType: string };
        const encrypted = await this.objects.get(row.objectKey);
        return {
          value: {
            ...metadata,
            bytes: Buffer.from(this.cipher.decrypt(encrypted, 'attachment:' + row.id), 'base64'),
          },
        };
      }
    );
  }

  grant(
    actor: AuthPrincipal,
    id: string,
    key: string | undefined,
    nurseId: string,
    revoke: boolean
  ) {
    return this.access(
      actor,
      revoke ? 'grant.revoke' : 'grant.create',
      { encounterId: id },
      async (tx, _encounter, replay) => {
        if (replay) return { value: { id: replay }, referenceId: replay };
        if (!revoke && !(await this.verification.isApprovedNurse(nurseId)))
          throw new BadRequestException('Approved nurse required');
        const row = await tx.accessGrant.upsert({
          where: { encounterId_nurseId: { encounterId: id, nurseId } },
          create: {
            encounterId: id,
            nurseId,
            grantedBy: actor.userId,
            revokedAt: revoke ? new Date() : null,
          },
          update: { revokedAt: revoke ? new Date() : null, grantedBy: actor.userId },
        });
        return { value: { id: row.id }, referenceId: row.id };
      },
      { key, input: [nurseId, revoke] }
    );
  }

  prescribe(
    actor: AuthPrincipal,
    id: string,
    key: string | undefined,
    items: PrescriptionInput[],
    instructions: string
  ) {
    return this.access(
      actor,
      'prescription.create',
      { encounterId: id },
      async (tx, _encounter, replay) => {
        if (replay) return { value: { id: replay }, referenceId: replay };
        const found = await tx.formularyItem.findMany({
          where: { id: { in: items.map((i) => i.formularyItemId) }, active: true },
        });
        if (found.length !== new Set(items.map((i) => i.formularyItemId)).size)
          throw new BadRequestException('Invalid formulary item');
        const prescriptionId = randomUUID();
        await tx.prescription.create({
          data: {
            id: prescriptionId,
            encounterId: id,
            prescriberId: actor.userId,
            instructions: this.cipher.encrypt(instructions, 'prescription:' + prescriptionId),
            items: {
              create: items.map(({ formularyItemId, ...details }) => {
                const itemId = randomUUID();
                return {
                  id: itemId,
                  formularyItemId,
                  instructions: this.cipher.encrypt(
                    JSON.stringify(details),
                    'prescription-item:' + itemId
                  ),
                };
              }),
            },
          },
        });
        return { value: { id: prescriptionId }, referenceId: prescriptionId };
      },
      { key, input: [items, instructions] }
    );
  }

  pdf(actor: AuthPrincipal, encounterId: string, prescriptionId: string) {
    return this.access(
      actor,
      'prescription.read',
      { encounterId, resourceId: prescriptionId },
      async (tx, encounter) => {
        const [row] = await this.prescriptionData(tx, encounterId, prescriptionId);
        if (!row) throw new NotFoundException();
        const prescriber = await tx.prescription.findUniqueOrThrow({
          where: { id: prescriptionId },
          select: { prescriberId: true },
        });
        return {
          value: await prescriptionPdf({
            ...row,
            patientId: encounter!.patientId,
            prescriberId: prescriber.prescriberId,
          }),
        };
      }
    );
  }

  formulary(actor: AuthPrincipal, query: string) {
    // Catalog searches do not disclose patient data but still use the audited boundary.
    return this.repo.access(
      {
        actor,
        action: 'formulary.search',
        reason: 'medication_lookup',
        target: {},
        authorize: async () => actor.role === 'doctor_allied_health',
      },
      async (tx) => ({
        value: {
          items: await tx.formularyItem.findMany({
            where: { active: true, name: { contains: query, mode: 'insensitive' } },
            select: { id: true, name: true, code: true },
            orderBy: { name: 'asc' },
            take: 20,
          }),
        },
      })
    );
  }
}
