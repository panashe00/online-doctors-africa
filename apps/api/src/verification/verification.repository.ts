import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type VerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const include = {
  profile: { include: { providerType: { include: { requirementSets: true } } } },
  documents: true,
} satisfies Prisma.VerificationSubmissionInclude;
export type SubmissionRecord = Prisma.VerificationSubmissionGetPayload<{ include: typeof include }>;

export class VerificationStore {
  constructor(private readonly db: Prisma.TransactionClient) {}
  get transaction() {
    return this.db;
  }
  profileSubmission(profileId: string) {
    return this.db.verificationSubmission.findUnique({ where: { profileId } });
  }
  async approvedNurse(userId: string) {
    return !!(await this.db.providerProfile.findFirst({
      where: {
        userId,
        providerTypeId: { in: ['nurse', 'nurseAid'] },
        submission: { status: 'approved' },
        // The active nurse context is independently checked by the session guard.
      },
      select: { id: true },
    }));
  }
  providerProfile(id: string) {
    return this.db.providerProfile.findUnique({ where: { id } });
  }
  approvedProfiles(types: string[]) {
    return this.db.providerProfile.findMany({
      where: { providerTypeId: { in: types }, submission: { status: 'approved' } },
      select: { id: true },
    });
  }
  practitionerProfiles(userId: string, types: string[]) {
    return this.db.providerProfile.findMany({
      where: { userId, providerTypeId: { in: types } },
      select: { id: true, providerTypeId: true },
    });
  }
  profilesForUser(userId: string) {
    return this.db.providerProfile.findMany({ where: { userId } });
  }
  types() {
    return this.db.providerType.findMany({
      include: { requirementSets: true },
      orderBy: { id: 'asc' },
    });
  }
  type(id: string) {
    return this.db.providerType.findUnique({ where: { id }, include: { requirementSets: true } });
  }
  get(id: string) {
    return this.db.verificationSubmission.findUnique({ where: { id }, include });
  }
  mine(userId: string) {
    return this.db.verificationSubmission.findMany({
      where: { profile: { userId } },
      include,
      orderBy: { updatedAt: 'desc' },
    });
  }
  queue() {
    return this.db.verificationSubmission.findMany({
      where: { status: 'submitted' },
      include,
      orderBy: { updatedAt: 'asc' },
    });
  }
  reviewed() {
    return this.db.verificationSubmission.findMany({
      where: { status: { in: ['approved', 'rejected', 'needs_info'] } },
      include,
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
  }
  async create(userId: string, providerTypeId: string, values: Record<string, unknown>) {
    const existing = await this.db.providerProfile.findUnique({
      where: { userId_providerTypeId: { userId, providerTypeId } },
    });
    if (existing) throw new ConflictException('A profile already exists for this provider type');
    const profile = await this.db.providerProfile.create({ data: { userId, providerTypeId } });
    return this.db.verificationSubmission.create({
      data: { profileId: profile.id, values: values as Prisma.InputJsonValue },
      include,
    });
  }
  update(id: string, data: Prisma.VerificationSubmissionUpdateInput) {
    return this.db.verificationSubmission.update({ where: { id }, data, include });
  }
  permissions(profileId: string, flags: { canPrescribe: boolean; canRequestLabs: boolean }) {
    return this.db.providerProfile.update({ where: { id: profileId }, data: flags });
  }
  document(
    submissionId: string,
    requirementKey: string,
    objectKey: string,
    contentType: string,
    size: number
  ) {
    return this.db.verificationDocument.upsert({
      where: { submissionId_requirementKey: { submissionId, requirementKey } },
      create: { submissionId, requirementKey, objectKey, contentType, size },
      update: { objectKey, contentType, size, complete: false },
    });
  }
  findDocument(id: string, submissionId: string) {
    return this.db.verificationDocument.findFirst({ where: { id, submissionId } });
  }
  completeDocument(id: string, objectKey: string) {
    return this.db.verificationDocument.update({
      where: { id },
      data: { complete: true, objectKey },
    });
  }
  event(profileId: string, actorId: string, action: string) {
    return this.db.verificationEvent.create({ data: { profileId, actorId, action } });
  }
  notify(userId: string, submissionId: string, status: VerificationStatus) {
    return this.db.verificationNotification.create({ data: { userId, submissionId, status } });
  }
  notifications(userId: string) {
    return this.db.verificationNotification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }
  pharmacyDepartment(submissionId: string) {
    return this.db.entityPharmacyVerification.findFirst({ where: { submissionId } });
  }
  async updatePharmacyDepartment(submissionId: string, status: 'pending' | 'approved' | 'rejected' | 'revoked', actorId: string, action: string) {
    const link = await this.db.entityPharmacyVerification.findFirst({ where: { submissionId } });
    if (!link) return;
    await this.db.entityPharmacyVerification.update({ where: { id: link.id }, data: { status } });
    await this.db.entity.update({ where: { id: link.entityId }, data: { pharmacyDepartmentStatus: status } });
    await this.db.entityPharmacyEvent.create({ data: { entityId: link.entityId, actorId, action, status } });
  }
}

@Injectable()
export class VerificationRepository {
  constructor(private readonly db: PrismaService) {}
  async read<T>(fn: (store: VerificationStore) => Promise<T>): Promise<T> {
    return fn(new VerificationStore(this.db));
  }
  async write<T>(
    actorId: string,
    key: string,
    fingerprint: string,
    target: string,
    fn: (store: VerificationStore) => Promise<T>
  ): Promise<T> {
    return this.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'request:' + actorId + ':' + key}))::text`;
        const previous = await tx.verificationRequest.findUnique({
          where: { actorId_key: { actorId, key } },
        });
        if (previous) {
          if (previous.fingerprint !== fingerprint)
            throw new ConflictException('Idempotency key reused');
          return previous.response as T;
        }
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${'target:' + target}))::text`;
        const response = await fn(new VerificationStore(tx));
        await tx.verificationRequest.create({
          data: { actorId, key, fingerprint, response: response as Prisma.InputJsonValue },
        });
        return response;
      },
      { timeout: 15000 }
    );
  }
  async required(store: VerificationStore, id: string) {
    const record = await store.get(id);
    if (!record) throw new NotFoundException();
    return record;
  }
}
