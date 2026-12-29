import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { practitionerTypes } from '../verification/practitioner-types';
import { VerificationService } from '../verification/verification.service';
import { DiscoveryRepository, describeProfile } from './discovery.repository';
import { SearchFilter, type FilterInput } from './search-filter';
import { DiscoveryService as NestDiscoveryService } from '@nestjs/core';
import { decodeCursor, encodeCursor } from './search-cursor';
import {
  availabilityValues,
  discoveryCurrencies,
  formats,
  type UpdateDiscoveryProfileDto,
} from './discovery.dto';

const publicProviderTypes = [...practitionerTypes, 'nurse'];

const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(120),
  bio: z.string().trim().max(2000),
  specialtyId: z.string().uuid(),
  availability: z.enum(availabilityValues),
  languages: z
    .array(z.string().regex(/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/))
    .max(20)
    .refine((a) => new Set(a).size === a.length),
  formats: z
    .array(z.enum(formats))
    .max(4)
    .refine((a) => new Set(a).size === a.length),
  services: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        fee: z.object({
          currency: z.enum(discoveryCurrencies),
          minorUnits: z.string().regex(/^[0-9]{1,15}$/),
        }),
      })
    )
    .max(30),
});
@Injectable()
export class DiscoveryService {
  constructor(
    private readonly repo: DiscoveryRepository,
    private readonly verification: VerificationService,
    private readonly discovery: NestDiscoveryService
  ) {}
  private get filters(): SearchFilter[] {
    return this.discovery
      .getProviders()
      .flatMap((p) => (p.instance instanceof SearchFilter ? [p.instance] : []));
  }
  async availableForQueue(id: string) {
    const approved = await this.verification.approvedProfileIds(practitionerTypes);
    if (!approved.includes(id)) return false;
    return (await this.repo.get(id))?.availability === 'online';
  }
  async bookingOffer(
    id: string,
    name: string,
    currency: 'USD' | 'ZWG',
    format: 'video' | 'audio' | 'chat'
  ) {
    const approved = await this.verification.approvedProfileIds(practitionerTypes);
    if (!approved.includes(id)) throw new NotFoundException('Provider unavailable');
    const profile = await this.repo.get(id);
    const service = profile?.services.find((s) => s.name === name && s.currency === currency);
    if (
      !profile ||
      profile.availability !== 'online' ||
      !profile.formats.includes(format) ||
      !service ||
      service.minorUnits <= 0n
    )
      throw new NotFoundException('Service unavailable');
    return { amount: service.minorUnits, currency: service.currency };
  }
  async config() {
    const approved = await this.verification.approvedProfileIds(publicProviderTypes);
    const options = await this.repo.options(approved);
    return { filters: this.filters.map((f) => f.config(options)) };
  }
  async search(raw: Record<string, unknown>) {
    const schema = z
      .object({
        q: z.string().max(200).optional(),
        cursor: z.string().max(1000).optional(),
        limit: z
          .string()
          .regex(/^(?:[1-9]|[1-4][0-9]|50)$/)
          .optional(),
        ...(Object.assign({}, ...this.filters.map((f) => f.schema)) as z.ZodRawShape),
      })
      .strict();
    const parsed = schema.safeParse(raw);
    if (!parsed.success) throw new BadRequestException('Invalid search filters');
    const input = parsed.data as FilterInput;
    const q = input.q?.trim() ?? '';
    const limit = Number(input.limit ?? 20);
    const conditions = this.filters.map((f) => f.condition(input));
    const signature = createHash('sha256')
      .update(
        JSON.stringify(
          Object.entries({ ...input, q, cursor: undefined, limit: undefined })
            .filter(([, v]) => v !== undefined)
            .sort(([a], [b]) => a.localeCompare(b))
        )
      )
      .digest('hex');
    const cursor = input.cursor ? decodeCursor(input.cursor, signature) : undefined;
    const approved = await this.verification.approvedProfileIds(publicProviderTypes);
    const keys = await this.repo.search(approved, conditions, q, cursor, limit + 1);
    const page = keys.slice(0, limit);
    const records = await this.repo.many(page.map((k) => k.id));
    const byId = new Map(records.map((p) => [p.profileId, describeProfile(p)]));
    return {
      items: page.flatMap((k) => (byId.has(k.id) ? [byId.get(k.id)!] : [])),
      nextCursor:
        keys.length > limit && page.length ? encodeCursor(page[page.length - 1], signature) : null,
    };
  }
  async publicProfile(id: string) {
    if (!(await this.verification.approvedProfileIds(publicProviderTypes)).includes(id))
      throw new NotFoundException();
    const profile = await this.repo.get(id);
    if (!profile) throw new NotFoundException();
    return describeProfile(profile);
  }
  async reveal(userId: string, id: string) {
    await this.publicProfile(id);
    await this.repo.auditReveal(userId, id);
    return { ok: true };
  }
  async mine(userId: string) {
    const owned = await this.verification.practitionerProfiles(userId, practitionerTypes);
    const records = await this.repo.many(owned.map((p) => p.id));
    const byId = new Map(records.map((p) => [p.profileId, describeProfile(p)]));
    return {
      items: owned.map((p) => ({
        id: p.id,
        providerTypeId: p.providerTypeId,
        profile: byId.get(p.id) ?? null,
      })),
    };
  }
  async update(
    userId: string,
    id: string,
    key: string | undefined,
    input: UpdateDiscoveryProfileDto
  ) {
    if (!key || !/^[a-zA-Z0-9_-]{8,128}$/.test(key))
      throw new BadRequestException('A valid idempotency key is required');
    const owned = await this.verification.practitionerProfiles(userId, practitionerTypes);
    if (!owned.some((p) => p.id === id)) throw new ForbiddenException();
    const parsed = profileSchema.safeParse(input);
    if (!parsed.success) throw new BadRequestException('Invalid profile');
    if (!(await this.repo.specialty(parsed.data.specialtyId)))
      throw new BadRequestException('Unknown specialty');
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([id, parsed.data]))
      .digest('hex');
    return this.repo.write(userId, key, fingerprint, id, parsed.data);
  }
}
