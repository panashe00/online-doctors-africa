import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { UpdateDiscoveryProfileDto } from './discovery.dto';
import type { SearchKey } from './search-cursor';

const include = {
  specialty: true,
  languages: true,
  services: { orderBy: { name: 'asc' as const } },
  provider: { select: { providerTypeId: true } },
} satisfies Prisma.DiscoveryProfileInclude;
export type DiscoveryRecord = Prisma.DiscoveryProfileGetPayload<{ include: typeof include }>;
@Injectable()
export class DiscoveryRepository {
  constructor(private readonly db: PrismaService) {}
  options(approved: string[]) {
    return Promise.all([
      this.db.specialty.findMany({ orderBy: { label: 'asc' }, select: { id: true, label: true } }),
      this.db.providerLanguage.findMany({
        where: { profileId: { in: approved } },
        distinct: ['language'],
        orderBy: { language: 'asc' },
        select: { language: true },
      }),
    ]).then(([specialties, languages]) => ({
      specialties,
      languages: languages.map((l) => l.language),
    }));
  }
  auditReveal(actorId: string, profileId: string) {
    return this.db.discoveryAudit.create({
      data: { actorId, profileId, action: 'public_name.revealed' },
    });
  }
  specialty(id: string) {
    return this.db.specialty.findUnique({ where: { id } });
  }
  get(id: string) {
    return this.db.discoveryProfile.findUnique({ where: { profileId: id }, include });
  }
  many(ids: string[]) {
    return this.db.discoveryProfile.findMany({ where: { profileId: { in: ids } }, include });
  }
  async search(
    approved: string[],
    conditions: Prisma.Sql[],
    q: string,
    cursor: SearchKey | undefined,
    limit: number
  ) {
    if (!approved.length) return [];
    return this.db.$queryRaw<SearchKey[]>(Prisma.sql`
      WITH ranked AS (
        SELECT p."profileId" AS id,
          CASE WHEN p.availability = 'online' THEN 1 ELSE 0 END AS online,
          ${q ? Prisma.sql`round(ts_rank_cd(p."searchVector", websearch_to_tsquery('simple', ${q}))::numeric * 1000000)::integer` : Prisma.sql`0::integer`} AS rank
        FROM discovery_profiles p
        WHERE p."profileId" IN (${Prisma.join(approved.map((id) => Prisma.sql`${id}::uuid`))})
          AND ${Prisma.join(conditions, ' AND ')}
          ${q ? Prisma.sql`AND p."searchVector" @@ websearch_to_tsquery('simple', ${q})` : Prisma.empty}
      )
      SELECT id, online, rank FROM ranked
      ${
        cursor
          ? Prisma.sql`WHERE online < ${cursor.online} OR
        (online = ${cursor.online} AND rank < ${cursor.rank}::integer) OR
        (online = ${cursor.online} AND rank = ${cursor.rank}::integer AND id > ${cursor.id}::uuid)`
          : Prisma.empty
      }
      ORDER BY online DESC, rank DESC, id ASC LIMIT ${limit}
    `);
  }
  async write(
    actorId: string,
    key: string,
    fingerprint: string,
    id: string,
    body: UpdateDiscoveryProfileDto
  ) {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${actorId + ':' + key}, 0))::text`
      );
      await tx.$queryRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${'profile:' + id}, 0))::text`
      );
      const previous = await tx.discoveryWrite.findUnique({
        where: { actorId_key: { actorId, key } },
      });
      if (previous) {
        if (previous.fingerprint !== fingerprint)
          throw new ConflictException('Idempotency key conflict');
        return previous.response as unknown as ReturnType<typeof describeProfile>;
      }
      const specialty = await tx.specialty.findUniqueOrThrow({ where: { id: body.specialtyId } });
      const searchText = [
        body.displayName,
        body.bio,
        specialty.label,
        specialty.slug,
        ...body.languages,
        ...body.services.map((s) => s.name),
      ].join(' ');
      const data = {
        displayName: body.displayName,
        bio: body.bio,
        specialtyId: body.specialtyId,
        availability: body.availability,
        formats: body.formats,
        searchText,
      };
      await tx.discoveryProfile.upsert({
        where: { profileId: id },
        create: { profileId: id, ...data },
        update: data,
      });
      await tx.providerLanguage.deleteMany({ where: { profileId: id } });
      await tx.providerService.deleteMany({ where: { profileId: id } });
      await tx.providerLanguage.createMany({
        data: body.languages.map((language) => ({ profileId: id, language })),
      });
      await tx.providerService.createMany({
        data: body.services.map((s) => ({
          profileId: id,
          name: s.name,
          currency: s.fee.currency,
          minorUnits: BigInt(s.fee.minorUnits),
        })),
      });
      const profile = await tx.discoveryProfile.findUniqueOrThrow({
        where: { profileId: id },
        include,
      });
      const response = describeProfile(profile);
      await tx.discoveryAudit.create({
        data: { actorId, profileId: id, action: 'profile.updated' },
      });
      await tx.discoveryWrite.create({
        data: { actorId, key, fingerprint, response: response as unknown as Prisma.InputJsonValue },
      });
      return response;
    });
  }
}
export function describeProfile(p: DiscoveryRecord) {
  return {
    id: p.profileId,
    displayName: p.displayName,
    bio: p.bio,
    specialtyId: p.specialtyId,
    specialtyLabel: p.specialty.label,
    providerTypeId: p.provider.providerTypeId,
    availability: p.availability,
    languages: p.languages.map((l) => l.language).sort(),
    formats: p.formats as ('video' | 'audio' | 'chat' | 'inPerson')[],
    services: p.services.map((s) => ({
      id: s.id,
      name: s.name,
      fee: { minorUnits: s.minorUnits.toString(), currency: s.currency },
    })),
  };
}
