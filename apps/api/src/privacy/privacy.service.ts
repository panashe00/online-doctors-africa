import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConsentDecision, ConsentPurpose, DataSubjectRequestStatus, DataSubjectRequestType } from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthPrincipal } from '../identity/token.service';

const allowedTransitions: Record<DataSubjectRequestStatus, readonly DataSubjectRequestStatus[]> = {
  received: ['reviewing'],
  reviewing: ['fulfilled', 'rejected'],
  fulfilled: [],
  rejected: [],
};

@Injectable()
export class PrivacyService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService
  ) {}

  policy() {
    return {
      consentNoticeText: this.config.get<string>('CONSENT_NOTICE_TEXT') ?? '',
      consentNoticeVersion: this.config.get<string>('CONSENT_NOTICE_VERSION') ?? 'unapproved-development',
      minorConsentPolicy: this.config.get<string>('MINOR_CONSENT_POLICY') ?? 'disabled',
      hostingRegion: this.config.get<string>('HOSTING_REGION') ?? 'local',
      retentionPeriodsDays: JSON.parse(this.config.get<string>('PRIVACY_RETENTION_CONFIG_JSON') ?? '{}') as Record<string, number>,
    };
  }

  async consent(userId: string, purpose: ConsentPurpose, decision: ConsentDecision, key: string) {
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(key ?? '')) throw new BadRequestException('A valid idempotency key is required');
    const policy = this.policy();
    if (!policy.consentNoticeText.trim()) throw new BadRequestException('Consent notice is not configured');
    const fingerprint = createHash('sha256').update(JSON.stringify([purpose, decision, policy.consentNoticeVersion])).digest('hex');
    return this.prisma.$transaction(async (tx) => {
      const previous = await tx.consentCommand.findUnique({ where: { userId_key: { userId, key } } });
      if (previous) {
        if (previous.fingerprint !== fingerprint) throw new BadRequestException('Idempotency key reused with different consent');
        return tx.consentEvent.findUniqueOrThrow({
          where: { id: previous.eventId }, select: { id: true, purpose: true, decision: true, noticeVersion: true, createdAt: true },
        });
      }
      const event = await tx.consentEvent.create({
        data: { userId, purpose, decision, noticeVersion: policy.consentNoticeVersion, noticeText: policy.consentNoticeText },
        select: { id: true, purpose: true, decision: true, noticeVersion: true, createdAt: true },
      });
      await tx.privacyAudit.create({ data: { actorId: userId, subjectId: event.id, action: `consent.${decision}.${purpose}` } });
      await tx.consentCommand.create({ data: { userId, key, fingerprint, eventId: event.id } });
      return event;
    });
  }

  async consents(userId: string) {
    const items = await this.prisma.consentEvent.findMany({
      where: { userId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100,
      select: { id: true, purpose: true, decision: true, noticeVersion: true, createdAt: true },
    });
    return { items };
  }

  async createRequest(userId: string, type: DataSubjectRequestType) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.dataSubjectRequest.create({ data: { userId, type } });
      const event = await tx.dataSubjectRequestEvent.create({ data: { requestId: request.id, actorId: userId, status: 'received' } });
      await tx.privacyAudit.create({ data: { actorId: userId, subjectId: request.id, action: 'data_subject_request.received' } });
      return { id: request.id, type: request.type, status: event.status, createdAt: request.createdAt, updatedAt: event.createdAt };
    });
  }

  async listRequests(userId?: string) {
    const requests = await this.prisma.dataSubjectRequest.findMany({
      ...(userId ? { where: { userId } } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      include: { events: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 } },
    });
    return { items: requests.map((request) => ({
      id: request.id,
      type: request.type,
      status: request.events[0]?.status ?? 'received',
      createdAt: request.createdAt,
      updatedAt: request.events[0]?.createdAt ?? request.createdAt,
    })) };
  }

  async transitionRequest(id: string, actor: AuthPrincipal, status: DataSubjectRequestStatus) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.$queryRaw<Array<{ id: string; type: DataSubjectRequestType; createdAt: Date }>>`
        SELECT "id", "type", "createdAt" FROM "data_subject_requests" WHERE "id" = ${id}::uuid FOR UPDATE
      `;
      if (!request[0]) throw new NotFoundException('Data subject request not found');
      const latest = await tx.dataSubjectRequestEvent.findFirst({ where: { requestId: id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
      const previous = latest?.status ?? 'received';
      if (!allowedTransitions[previous].includes(status)) throw new BadRequestException(`Cannot transition request from ${previous} to ${status}`);
      const event = await tx.dataSubjectRequestEvent.create({ data: { requestId: id, actorId: actor.userId, status } });
      await tx.privacyAudit.create({ data: { actorId: actor.userId, subjectId: id, action: `data_subject_request.${status}` } });
      return { id, type: request[0].type, status: event.status, createdAt: request[0].createdAt, updatedAt: event.createdAt };
    });
  }
}
