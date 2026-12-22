import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { TokenService } from '../src/identity/token.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('provider discovery (integration)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let output: jest.SpyInstance;
  const origin = 'http://127.0.0.1:3000';
  const ids: string[] = [];
  let specialtyId: string;
  beforeAll(async () => {
    output = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    ({ app } = await createApp());
    await app.init();
    db = app.get(PrismaService);
    const specialty = await db.specialty.create({
      data: { slug: 'test-' + randomUUID(), label: 'Test Cardiology' },
    });
    specialtyId = specialty.id;
    for (const status of ['approved', 'approved', 'approved', 'submitted'] as const) {
      const user = await db.user.create({
        data: {
          email: randomUUID() + '@example.test',
          roles: { create: { role: 'doctor_allied_health' } },
        },
      });
      const profile = await db.providerProfile.create({
        data: {
          userId: user.id,
          providerTypeId: 'doctor',
          submission: { create: { status, values: {} } },
        },
      });
      ids.push(profile.id);
      await db.discoveryProfile.create({
        data: {
          profileId: profile.id,
          displayName: 'Test Cardiology',
          bio: 'Cardiology care',
          specialtyId,
          availability: 'online',
          formats: ['video'],
          searchText: 'Test Cardiology care',
          languages: {
            create:
              status === 'submitted'
                ? [{ language: 'en' }, { language: 'zz' }]
                : [{ language: 'en' }],
          },
          services: { create: [{ name: 'Consult', minorUnits: 1500n, currency: 'USD' }] },
        },
      });
    }
  });
  afterAll(async () => {
    if (db) {
      await db.discoveryAudit.deleteMany({ where: { profileId: { in: ids } } });
      await db.discoveryWrite.deleteMany({
        where: {
          actorId: {
            in: (
              await db.providerProfile.findMany({
                where: { id: { in: ids } },
                select: { userId: true },
              })
            ).map((p) => p.userId),
          },
        },
      });
      await db.discoveryProfile.deleteMany({ where: { profileId: { in: ids } } });
      await db.verificationSubmission.deleteMany({ where: { profileId: { in: ids } } });
      const profiles = await db.providerProfile.findMany({ where: { id: { in: ids } } });
      await db.providerProfile.deleteMany({ where: { id: { in: ids } } });
      await db.userRole.deleteMany({ where: { userId: { in: profiles.map((p) => p.userId) } } });
      await db.user.deleteMany({ where: { id: { in: profiles.map((p) => p.userId) } } });
      if (specialtyId) await db.specialty.delete({ where: { id: specialtyId } });
    }
    await app?.close();
    output?.mockRestore();
  });
  it('does not expose languages used only by unapproved providers in filter options', async () => {
    const result = await request(app.getHttpServer()).get('/discovery/filters').expect(200);
    const languages = result.body.filters.find(
      (f: { key: string }) => f.key === 'language'
    ).options;
    expect(languages.map((o: { value: string }) => o.value)).not.toContain('zz');
  });
  it('filters approved results and paginates ties without duplicates', async () => {
    const params = {
      specialty: specialtyId,
      q: 'cardiology',
      language: 'en',
      currency: 'USD',
      minFee: '1000',
      maxFee: '2000',
      online: 'true',
      limit: '2',
    };
    const first = await request(app.getHttpServer())
      .get('/discovery/providers')
      .query(params)
      .expect(200);
    expect(first.body.items).toHaveLength(2);
    expect(first.body.nextCursor).toBeTruthy();
    const second = await request(app.getHttpServer())
      .get('/discovery/providers')
      .query({ ...params, cursor: first.body.nextCursor })
      .expect(200);
    expect(
      [...first.body.items, ...second.body.items].map((p: { id: string }) => p.id).sort()
    ).toEqual(ids.slice(0, 3).sort());
    await request(app.getHttpServer())
      .get('/discovery/providers/' + ids[3])
      .expect(404);
    await request(app.getHttpServer())
      .get('/discovery/providers')
      .query({ ...params, q: 'other', cursor: first.body.nextCursor })
      .expect(400);
  });
  it('rejects cross-currency fee ranges without a currency and reversed ranges', async () => {
    await request(app.getHttpServer())
      .get('/discovery/providers')
      .query({ minFee: '100' })
      .expect(400);
    await request(app.getHttpServer())
      .get('/discovery/providers')
      .query({ currency: 'USD', minFee: '200', maxFee: '100' })
      .expect(400);
  });
  it('ranks more relevant text ahead of weaker matches', async () => {
    await db.discoveryProfile.update({
      where: { profileId: ids[1] },
      data: { searchText: 'cardiology cardiology cardiology' },
    });
    const result = await request(app.getHttpServer())
      .get('/discovery/providers')
      .query({ specialty: specialtyId, q: 'cardiology' })
      .expect(200);
    expect(result.body.items[0].id).toBe(ids[1]);
  });
  it('enforces ownership and replays equivalent profile updates', async () => {
    const owner = await db.providerProfile.findUniqueOrThrow({ where: { id: ids[0] } });
    const session = await db.session.create({
      data: {
        userId: owner.userId,
        activeRole: 'doctor_allied_health',
        expiresAt: new Date(Date.now() + 600000),
      },
    });
    const token = app.get(TokenService).issue({
      userId: owner.userId,
      sessionId: session.id,
      role: 'doctor_allied_health',
      entityId: null,
    });
    const cookie = 'oda_access=' + token;
    const body = {
      displayName: 'Updated provider',
      bio: 'Public bio',
      specialtyId,
      availability: 'offline',
      languages: ['en'],
      formats: ['video'],
      services: [{ name: 'Consult', fee: { minorUnits: '1500', currency: 'USD' } }],
    };
    const key = randomUUID();
    const send = (id: string, value = body) =>
      request(app.getHttpServer())
        .patch('/discovery/me/profiles/' + id)
        .set('Origin', origin)
        .set('Cookie', cookie)
        .set('Idempotency-Key', key)
        .send(value);
    await send(ids[1]).expect(403);
    const first = await send(ids[0]).expect(200);
    expect(first.body.displayName).toBe(body.displayName);
    expect((await send(ids[0]).expect(200)).body).toEqual(first.body);
    await send(ids[0], { ...body, bio: 'Different' }).expect(409);
    expect(
      await db.discoveryAudit.count({ where: { profileId: ids[0], action: 'profile.updated' } })
    ).toBe(1);
    await db.session.delete({ where: { id: session.id } });
  });
  it('requires authentication to edit profiles', async () => {
    await request(app.getHttpServer())
      .patch('/discovery/me/profiles/' + ids[0])
      .set('Origin', origin)
      .send({})
      .expect(401);
  });
});
