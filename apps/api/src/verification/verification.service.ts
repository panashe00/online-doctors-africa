import type { Prisma } from '@prisma/client';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IdentityService } from '../identity/identity.service';
import { practitionerTypes } from './practitioner-types';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { FILE_STORAGE, type FileStorage } from './file-storage';
import { NOTIFICATION_CHANNEL, type NotificationChannel } from './notification-channel';
import { type RequirementFieldDto, type SubmissionDto, fieldKinds } from './verification.dto';
import { transition, type VerificationAction } from './verification-machine';
import {
  VerificationRepository,
  type SubmissionRecord,
  type VerificationStore,
} from './verification.repository';

const configSchema = z.object({
  fields: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      kind: z.enum(fieldKinds),
      required: z.boolean(),
      options: z.array(z.string()).optional(),
    })
  ),
  documents: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      required: z.boolean(),
      contentTypes: z.array(z.string()),
      maxBytes: z.number().int().positive(),
    })
  ),
});
@Injectable()
export class VerificationService {
  constructor(
    private readonly repo: VerificationRepository,
    private readonly identity: IdentityService,
    @Inject(FILE_STORAGE) private readonly storage: FileStorage,
    @Inject(NOTIFICATION_CHANNEL) private readonly channels: NotificationChannel[]
  ) {}
  async approvedProfileIds(types: string[]) {
    return this.repo.read(async (store) => (await store.approvedProfiles(types)).map((p) => p.id));
  }
  async practitionerProfiles(userId: string, types: string[]) {
    return this.repo.read((store) => store.practitionerProfiles(userId, types));
  }
  async clinicalPermissions(profileId: string) {
    return this.repo.read(async (store) => {
      const profile = await store.providerProfile(profileId);
      if (!profile) return null;
      const submission = await store.profileSubmission(profileId);
      if (submission?.status !== 'approved' || !practitionerTypes.includes(profile.providerTypeId))
        return null;
      return {
        userId: profile.userId,
        canPrescribe: profile.canPrescribe,
        isDoctor: ['doctor', 'psychiatrist'].includes(profile.providerTypeId),
      };
    });
  }
  async isApprovedNurse(userId: string) {
    return this.repo.read(async (store) => store.approvedNurse(userId));
  }
  async providerType(id: string) {
    return this.repo.read(async (store) => (await store.providerProfile(id))?.providerTypeId);
  }
  async providerOwnerId(id: string) {
    return this.repo.read(async (store) => (await store.providerProfile(id))?.userId);
  }
  async profileIds(userId: string) {
    return this.repo.read(async (store) => (await store.profilesForUser(userId)).map((p) => p.id));
  }
  async types() {
    return this.repo.read(async (store) => ({
      items: (await store.types())
        .filter((t) => t.requirementSets.length)
        .map((t) => ({
          id: t.id,
          label: t.label,
          ...configSchema.parse(t.requirementSets[0]),
          recommendPrescribe: t.requirementSets[0].recommendPrescribe,
        })),
    }));
  }
  async entityPharmacySubmission(userId: string, id: string) {
    return this.repo.read(async (store) => {
      const record = await this.repo.required(store, id);
      if (record.profile.userId !== userId) throw new ForbiddenException('Verification submission access denied');
      if (record.profile.providerTypeId !== 'facility_pharmacy_department')
        throw new BadRequestException('A facility pharmacy verification submission is required');
      return { id: record.id, status: record.status };
    });
  }
  async mine(userId: string) {
    return this.repo.read(async (store) => ({
      items: (await store.mine(userId)).map((r) => this.describe(r)),
    }));
  }
  async detail(userId: string, admin: boolean, id: string) {
    return this.repo.read(async (store) => {
      const record = await this.owned(store, id, userId, admin);
      return { ...this.describe(record), ...(admin ? { values: {} } : {}) };
    });
  }
  async queue() {
    return this.repo.read(async (store) => ({
      items: (await store.queue()).map((r) => ({ ...this.describe(r), values: {} })),
    }));
  }
  async reviewed() {
    return this.repo.read(async (store) => ({
      items: (await store.reviewed()).map((r) => ({ ...this.describe(r), values: {} })),
    }));
  }
  async notifications(userId: string) {
    return this.repo.read(async (store) => ({
      items: (await store.notifications(userId)).map(({ submissionId, status }) => ({
        submissionId,
        status,
      })),
    }));
  }
  async write(
    userId: string,
    key: string | undefined,
    operation: string,
    body: unknown,
    id: string | undefined,
    action: (store: VerificationStore) => Promise<unknown>
  ) {
    if (!key || !/^[a-zA-Z0-9_-]{8,128}$/.test(key))
      throw new BadRequestException('A valid idempotency key is required');
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([operation, id, body]))
      .digest('hex');
    return this.repo.write(userId, key, fingerprint, id ?? userId, action);
  }
  async create(
    store: VerificationStore,
    userId: string,
    type: string,
    values: Record<string, unknown>
  ) {
    const providerType = await store.type(type);
    if (!providerType?.requirementSets[0]) throw new NotFoundException('Provider type not found');
    this.validateFields(configSchema.parse(providerType.requirementSets[0]).fields, values, false);
    const record = await store.create(userId, type, values);
    await store.event(record.profileId, userId, 'draft.created');
    return this.describe(record);
  }
  async update(
    store: VerificationStore,
    userId: string,
    id: string,
    values: Record<string, unknown>
  ) {
    const record = await this.editable(store, userId, id);
    this.validateFields(
      configSchema.parse(record.profile.providerType.requirementSets[0]).fields,
      values,
      false
    );
    const updated = await store.update(id, { values: values as Prisma.InputJsonValue });
    await store.event(record.profileId, userId, 'draft.updated');
    return this.describe(updated);
  }
  async upload(
    store: VerificationStore,
    userId: string,
    id: string,
    input: { requirementKey: string; contentType: string; size: number }
  ) {
    const record = await this.editable(store, userId, id);
    const requirement = configSchema
      .parse(record.profile.providerType.requirementSets[0])
      .documents.find((d) => d.key === input.requirementKey);
    if (
      !requirement ||
      !requirement.contentTypes.includes(input.contentType) ||
      input.size < 1 ||
      input.size > requirement.maxBytes
    )
      throw new BadRequestException('Document does not meet requirements');
    const key = 'pending/' + randomUUID();
    const document = await store.document(
      id,
      input.requirementKey,
      key,
      input.contentType,
      input.size
    );
    const ticket = await this.storage.upload(key, input.contentType, input.size);
    await store.event(record.profileId, userId, 'document.upload_requested');
    return { documentId: document.id, ...ticket };
  }
  async complete(store: VerificationStore, userId: string, id: string, documentId: string) {
    const record = await this.editable(store, userId, id);
    const document = await store.findDocument(documentId, id);
    if (!document || document.complete) throw new ConflictException('Document is unavailable');
    let metadata: Awaited<ReturnType<FileStorage['inspect']>>;
    try {
      metadata = await this.storage.inspect(document.objectKey);
    } catch {
      throw new BadRequestException('Uploaded document not found');
    }
    if (metadata.size !== document.size || metadata.contentType !== document.contentType)
      throw new BadRequestException('Uploaded document does not match its requirements');
    const sealedKey = 'verified/' + randomUUID();
    await this.storage.seal(document.objectKey, sealedKey, metadata.etag);
    await store.completeDocument(document.id, sealedKey);
    await store.event(record.profileId, userId, 'document.completed');
    return this.describe(await this.repo.required(store, id));
  }
  async decide(
    store: VerificationStore,
    userId: string,
    id: string,
    action: VerificationAction,
    reason?: string
  ) {
    const record =
      action === 'submit'
        ? await this.owned(store, id, userId, false)
        : await this.repo.required(store, id);
    const status = transition(record.status, action);
    if ((action === 'reject' || action === 'request_info') && !reason?.trim())
      throw new BadRequestException('A reason is required');
    if (action === 'submit') {
      const config = configSchema.parse(record.profile.providerType.requirementSets[0]);
      this.validateFields(config.fields, record.values as Record<string, unknown>, true);
      if (
        config.documents.some(
          (d) =>
            d.required &&
            !record.documents.some((doc) => doc.requirementKey === d.key && doc.complete)
        )
      )
        throw new BadRequestException('Required documents are missing');
    }
    const updated = await store.update(id, {
      status,
      ...(action === 'submit' ? { submittedAt: new Date() } : {}),
      reason: action === 'reject' || action === 'request_info' ? reason!.trim() : null,
    });
    if (action === 'approve' && practitionerTypes.includes(record.profile.providerTypeId)) {
      await this.identity.grantPractitioner(store.transaction, record.profile.userId);
    }
    if (record.profile.providerTypeId === 'facility_pharmacy_department') {
      const departmentStatus = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : action === 'request_info' ? 'pending' : undefined;
      if (departmentStatus) await store.updatePharmacyDepartment(id, departmentStatus, userId, action);
    }
    await store.event(record.profileId, userId, action);
    for (const channel of this.channels)
      await channel.send(store, record.profile.userId, id, status);
    return this.describe(updated);
  }
  async reveal(store: VerificationStore, userId: string, id: string) {
    const record = await this.repo.required(store, id);
    await store.event(record.profileId, userId, 'credentials.revealed');
    return this.describe(record);
  }
  async permissions(
    store: VerificationStore,
    userId: string,
    id: string,
    flags: { canPrescribe: boolean; canRequestLabs: boolean }
  ) {
    const record = await this.repo.required(store, id);
    if (record.status !== 'approved') throw new ConflictException('Approval is required');
    await store.permissions(record.profileId, flags);
    await store.event(record.profileId, userId, 'permissions.updated');
    return this.describe(await this.repo.required(store, id));
  }
  async download(userId: string, admin: boolean, id: string, documentId: string) {
    return this.repo.write(userId, randomUUID(), 'document.download', id, async (store) => {
      const record = await this.owned(store, id, userId, admin);
      const document = await store.findDocument(documentId, id);
      if (!document?.complete) throw new NotFoundException();
      await store.event(record.profileId, userId, 'document.downloaded');
      return { url: await this.storage.download(document.objectKey) };
    });
  }
  private async owned(store: VerificationStore, id: string, userId: string, admin: boolean) {
    const record = await this.repo.required(store, id);
    if (!admin && record.profile.userId !== userId) throw new ForbiddenException();
    return record;
  }
  private async editable(store: VerificationStore, userId: string, id: string) {
    const record = await this.owned(store, id, userId, false);
    if (record.status !== 'draft' && record.status !== 'needs_info')
      throw new ConflictException('Submission is not editable');
    return record;
  }
  private validateFields(
    fields: RequirementFieldDto[],
    values: Record<string, unknown>,
    required: boolean
  ) {
    if (Object.keys(values).some((key) => !fields.some((f) => f.key === key)))
      throw new BadRequestException('Unknown field');
    for (const field of fields) {
      const value = values[field.key];
      if (
        value === undefined ||
        value === null ||
        value === '' ||
        (Array.isArray(value) && !value.length)
      ) {
        if (required && field.required)
          throw new BadRequestException('Required fields are missing');
        continue;
      }
      const valid =
        field.kind === 'money'
          ? typeof value === 'object' &&
            value !== null &&
            'minorUnits' in value &&
            Number.isSafeInteger(value.minorUnits) &&
            Number(value.minorUnits) >= 0 &&
            'currency' in value &&
            (value.currency === 'USD' || value.currency === 'ZWG')
          : field.kind === 'number'
            ? typeof value === 'number' && Number.isFinite(value) && value >= 0
            : field.kind === 'boolean'
              ? typeof value === 'boolean'
              : field.kind === 'multiselect'
                ? Array.isArray(value) &&
                  value.every((v) => typeof v === 'string' && field.options?.includes(v))
                : typeof value === 'string' &&
                  value.length <= 5000 &&
                  (field.kind !== 'select' || !!field.options?.includes(value));
      if (!valid) throw new BadRequestException('Invalid field value');
    }
  }
  private describe(record: SubmissionRecord): SubmissionDto {
    return {
      id: record.id,
      profileId: record.profileId,
      providerTypeId: record.profile.providerTypeId,
      submittedAt: record.submittedAt?.toISOString() ?? null,
      status: record.status,
      values: record.values as Record<string, unknown>,
      reason: record.reason,
      canPrescribe: record.profile.canPrescribe,
      canRequestLabs: record.profile.canRequestLabs,
      documents: record.documents.map(({ id, requirementKey, contentType, size, complete }) => ({
        id,
        requirementKey,
        contentType,
        size,
        complete,
      })),
    };
  }
}
