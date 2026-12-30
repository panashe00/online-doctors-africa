import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { TokenService } from '../src/identity/token.service';
import { RedisService } from '../src/redis/redis.service';

describe('privacy (integration)', () => {
  let app: INestApplication;
  let db: PrismaService;
  const origin = 'http://127.0.0.1:3000';

  beforeAll(async () => {
    ({ app } = await createApp());
    await app.init();
    db = app.get(PrismaService);
    const config = app.get(ConfigService);
    config.set('CONSENT_NOTICE_TEXT', 'Synthetic test consent notice');
    config.set('CONSENT_NOTICE_VERSION', 'test-v1');
  });
  afterAll(async () => { await app?.close(); });

  async function actor(role: Role) {
    const user = await db.user.create({ data: { email: `${randomUUID()}@example.test` } });
    await db.userRole.create({ data: { userId: user.id, role } });
    const session = await db.session.create({ data: { userId: user.id, activeRole: role, expiresAt: new Date(Date.now() + 3600000) } });
    const token = app.get(TokenService).issue({ userId: user.id, sessionId: session.id, role, entityId: null });
    return { id: user.id, cookie: `oda_access=${token}` };
  }

  it('captures versioned consent, isolates account history, and keeps history append-only', async () => {
    const patient = await actor(Role.patient);
    const other = await actor(Role.patient);
    const consentKey = randomUUID();
    const savedResponse = await request(app.getHttpServer()).post('/privacy/consents')
      .set('Cookie', patient.cookie).set('Origin', origin)
      .set('Idempotency-Key', consentKey)
      .send({ purpose: 'health_data', decision: 'granted' });
    if (savedResponse.status !== 201) throw new Error(`Consent failed: ${JSON.stringify(savedResponse.body)}`);
    const saved = savedResponse;
    expect(saved.body).toMatchObject({ purpose: 'health_data', decision: 'granted', noticeVersion: 'test-v1' });
    expect((await request(app.getHttpServer()).get('/privacy/consents').set('Cookie', patient.cookie).expect(200)).body.items).toHaveLength(1);
    expect((await request(app.getHttpServer()).get('/privacy/consents').set('Cookie', other.cookie).expect(200)).body.items).toHaveLength(0);
    const replay = await request(app.getHttpServer()).post('/privacy/consents')
      .set('Cookie', patient.cookie).set('Origin', origin).set('Idempotency-Key', consentKey)
      .send({ purpose: 'health_data', decision: 'granted' }).expect(201);
    expect(replay.body.id).toBe(saved.body.id);
    await request(app.getHttpServer()).post('/privacy/consents')
      .set('Cookie', patient.cookie).set('Origin', origin).set('Idempotency-Key', consentKey)
      .send({ purpose: 'health_data', decision: 'withdrawn' }).expect(400);
    await expect(db.consentEvent.update({ where: { id: saved.body.id }, data: { noticeText: 'changed' } })).rejects.toThrow('append-only');
    expect(await db.privacyAudit.count({ where: { subjectId: saved.body.id, action: 'consent.granted.health_data' } })).toBe(1);
  });

  it('records requests, restricts the admin queue, and enforces legal status transitions', async () => {
    const patient = await actor(Role.patient);
    const outsider = await actor(Role.patient);
    const admin = await actor(Role.platform_admin);
    const created = await request(app.getHttpServer()).post('/privacy/data-subject-requests')
      .set('Cookie', patient.cookie).set('Origin', origin).send({ type: 'access' }).expect(201);
    expect(created.body.status).toBe('received');
    expect((await request(app.getHttpServer()).get('/privacy/data-subject-requests').set('Cookie', outsider.cookie).expect(200)).body.items).toHaveLength(0);
    await request(app.getHttpServer()).get('/privacy/admin/data-subject-requests').set('Cookie', outsider.cookie).expect(403);
    await request(app.getHttpServer()).patch(`/privacy/admin/data-subject-requests/${created.body.id}/status`)
      .set('Cookie', admin.cookie).set('Origin', origin).send({ status: 'reviewing' }).expect(200);
    await request(app.getHttpServer()).patch(`/privacy/admin/data-subject-requests/${created.body.id}/status`)
      .set('Cookie', admin.cookie).set('Origin', origin).send({ status: 'fulfilled' }).expect(200);
    await request(app.getHttpServer()).patch(`/privacy/admin/data-subject-requests/${created.body.id}/status`)
      .set('Cookie', admin.cookie).set('Origin', origin).send({ status: 'reviewing' }).expect(400);
    expect(await db.dataSubjectRequestEvent.count({ where: { requestId: created.body.id } })).toBe(3);
    expect(await db.privacyAudit.count({ where: { subjectId: created.body.id } })).toBe(3);
  });

  it('sets security headers, rejects disallowed mutation origins, and limits oversized payloads', async () => {
    const health = await request(app.getHttpServer()).get('/health').expect(200);
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-frame-options']).toBe('SAMEORIGIN');
    await request(app.getHttpServer()).post('/auth/logout').set('Origin', 'https://outside.example').expect(403);
    await request(app.getHttpServer()).post('/auth/otp').set('Origin', origin)
      .set('Content-Type', 'application/json').send({ identifier: 'a'.repeat(1_100_000), intent: 'signup' }).expect(413);
  });

  it('blocks a Redis-backed client after the configured limit', async () => {
    const redis = app.get(RedisService);
    const key = randomUUID();
    expect((await redis.incrementRateLimit(key, 60_000, 2, 30_000)).isBlocked).toBe(false);
    expect((await redis.incrementRateLimit(key, 60_000, 2, 30_000)).isBlocked).toBe(false);
    const blocked = await redis.incrementRateLimit(key, 60_000, 2, 30_000);
    expect(blocked.isBlocked).toBe(true);
    expect(blocked.timeToBlockExpire).toBeGreaterThan(0);
  });
});
