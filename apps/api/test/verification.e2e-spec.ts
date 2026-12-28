import { INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';

describe('provider verification (integration)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let output: jest.SpyInstance;
  const origin = 'http://127.0.0.1:3000';
  beforeAll(async () => {
    output = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    ({ app } = await createApp());
    await app.init();
    db = app.get(PrismaService);
  });
  afterAll(async () => {
    await app?.close();
    output.mockRestore();
  });
  async function login(admin = false) {
    const identifier = randomUUID() + '@example.test';
    const challenge = await request(app.getHttpServer())
      .post('/auth/otp')
      .set('Origin', origin)
      .send({ identifier, intent: 'signup' })
      .expect(201);
    const code = String(output.mock.calls.at(-1)?.[0]).match(/\b\d{6}\b/)![0];
    const session = await request(app.getHttpServer())
      .post('/auth/verify')
      .set('Origin', origin)
      .send({ challengeId: challenge.body.challengeId, code })
      .expect(201);
    if (admin)
      await db.userRole.create({ data: { userId: session.body.userId, role: 'platform_admin' } });
    let cookie = (session.headers['set-cookie'] as unknown as string[])
      .map((v) => v.split(';')[0])
      .join('; ');
    if (admin) {
      const switched = await request(app.getHttpServer())
        .post('/auth/switch-context')
        .set('Origin', origin)
        .set('Cookie', cookie)
        .send({ role: 'platform_admin' })
        .expect(200);
      cookie = [
        cookie.split('; ').find((v) => v.startsWith('oda_refresh=')),
        ...(switched.headers['set-cookie'] as unknown as string[]).map((v) => v.split(';')[0]),
      ]
        .filter(Boolean)
        .join('; ');
    }
    return { cookie, userId: session.body.userId as string };
  }
  function write(path: string, cookie: string, body: object = {}, key = randomUUID()) {
    return request(app.getHttpServer())
      .post(path)
      .set('Origin', origin)
      .set('Cookie', cookie)
      .set('Idempotency-Key', key)
      .send(body);
  }
  it('renders a newly seeded type without type-specific code and rejects incomplete submission', async () => {
    const provider = await login();
    const types = await request(app.getHttpServer())
      .get('/verification/types')
      .set('Cookie', provider.cookie)
      .expect(200);
    expect(
      types.body.items.find((t: { id: string }) => t.id === 'physiotherapist').fields.length
    ).toBeGreaterThan(0);
    const draft = await write('/verification/submissions', provider.cookie, {
      providerTypeId: 'physiotherapist',
      values: {},
    }).expect(201);
    expect(draft.body.submittedAt).toBeNull();
    expect(draft.body.canPrescribe).toBe(false);
    expect(draft.body.canRequestLabs).toBe(false);
    await write('/verification/submissions/' + draft.body.id + '/submit', provider.cookie).expect(
      400
    );
    await write('/verification/submissions/' + draft.body.id + '/approve', provider.cookie).expect(
      403
    );
  });
  it('verifies a new provider type from data alone and supports an information request', async () => {
    const typeId = 'seed-' + randomUUID();
    await db.providerType.create({ data: { id: typeId, label: 'New provider type' } });
    await db.verificationRequirementSet.create({
      data: {
        providerTypeId: typeId,
        fields: [{ key: 'registration', label: 'Registration', kind: 'text', required: true }],
        documents: [],
      },
    });
    const provider = await login();
    const admin = await login(true);
    const draft = await write('/verification/submissions', provider.cookie, {
      providerTypeId: typeId,
      values: { registration: 'ABC' },
    }).expect(201);
    const base = '/verification/submissions/' + draft.body.id;
    const submitted = await write(base + '/submit', provider.cookie).expect(201);
    expect(Number.isFinite(Date.parse(submitted.body.submittedAt))).toBe(true);
    await write(base + '/request-info', admin.cookie, {}).expect(400);
    const requested = await write(base + '/request-info', admin.cookie, {
      reason: 'Confirm registration',
    }).expect(201);
    expect(requested.body.status).toBe('needs_info');
    await write(base + '/draft', provider.cookie, { values: { registration: 'DEF' } }).expect(201);
    await write(base + '/submit', provider.cookie).expect(201);
    const rejected = await write(base + '/reject', admin.cookie, {
      reason: 'Unable to verify',
    }).expect(201);
    expect(rejected.body.status).toBe('rejected');
    await write(base + '/submit', provider.cookie).expect(409);
    await db.verificationRequirementSet.delete({ where: { providerTypeId: typeId } });
  }, 20000);

  it('replays writes and rejects reuse of a key with a different body', async () => {
    const provider = await login();
    const key = randomUUID();
    const body = { providerTypeId: 'doctor', values: {} };
    const first = await write('/verification/submissions', provider.cookie, body, key).expect(201);
    const replay = await write('/verification/submissions', provider.cookie, body, key).expect(201);
    expect(replay.body.id).toBe(first.body.id);
    await write(
      '/verification/submissions',
      provider.cookie,
      { ...body, providerTypeId: 'nurse' },
      key
    ).expect(409);
  });
  it('submits credentials and lets only an admin review and approve', async () => {
    const provider = await login();
    const admin = await login(true);
    const draft = await write('/verification/submissions', provider.cookie, {
      providerTypeId: 'physiotherapist',
      values: {
        licenseNumber: 'test',
        yearsExperience: 2,
        qualifications: 'test',
        bio: 'test',
        formats: ['chat'],
      },
    }).expect(201);
    const id = draft.body.id as string;
    expect(
      await db.userRole.findFirst({
        where: { userId: provider.userId, role: 'doctor_allied_health' },
      })
    ).toBeNull();
    for (const requirementKey of ['license', 'identity']) {
      const content = Buffer.from('%PDF-1.4 test credential');
      const ticket = await write('/verification/submissions/' + id + '/uploads', provider.cookie, {
        requirementKey,
        contentType: 'application/pdf',
        size: content.length,
      }).expect(201);
      const upload = await fetch(ticket.body.url, {
        method: 'PUT',
        headers: ticket.body.headers,
        body: content,
      });
      expect(upload.ok).toBe(true);
      await write(
        '/verification/submissions/' + id + '/documents/' + ticket.body.documentId + '/complete',
        provider.cookie
      ).expect(201);
    }
    const submitted = await write(
      '/verification/submissions/' + id + '/submit',
      provider.cookie
    ).expect(201);
    expect(submitted.body.status).toBe('submitted');
    await write('/verification/submissions/' + id + '/submit', provider.cookie).expect(409);
    const queue = await request(app.getHttpServer())
      .get('/verification/review')
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(queue.body.items.some((item: { id: string }) => item.id === id)).toBe(true);
    const restricted = await request(app.getHttpServer())
      .get('/verification/submissions/' + id)
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(restricted.body.values).toEqual({});
    const revealed = await write(
      '/verification/submissions/' + id + '/reveal',
      admin.cookie
    ).expect(201);
    expect(revealed.body.values.licenseNumber).toBe('test');
    const approved = await write(
      '/verification/submissions/' + id + '/approve',
      admin.cookie
    ).expect(201);
    expect(approved.body.status).toBe('approved');
    expect(approved.body.canPrescribe).toBe(false);
    expect(
      await db.userRole.findFirst({
        where: {
          userId: provider.userId,
          role: 'doctor_allied_health',
          status: 'active',
          entityId: null,
        },
      })
    ).toBeTruthy();
    const current = await request(app.getHttpServer())
      .get('/verification/submissions/' + id)
      .set('Cookie', provider.cookie)
      .expect(200);
    expect(current.body.status).toBe('approved');
    const notices = await request(app.getHttpServer())
      .get('/verification/notifications')
      .set('Cookie', provider.cookie)
      .expect(200);
    expect(notices.body.items.some((n: { status: string }) => n.status === 'approved')).toBe(true);
    const reviewed = await request(app.getHttpServer())
      .get('/verification/reviewed')
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(reviewed.body.items.some((s: { id: string }) => s.id === id)).toBe(true);
    await write('/verification/submissions/' + id + '/permissions', admin.cookie, {
      canPrescribe: true,
      canRequestLabs: false,
    }).expect(201);
    const event = await db.verificationEvent.findFirstOrThrow({
      where: {
        profileId: (await db.verificationSubmission.findUniqueOrThrow({ where: { id } })).profileId,
      },
    });
    await expect(
      db.verificationEvent.update({ where: { id: event.id }, data: { action: 'changed' } })
    ).rejects.toThrow();
    await expect(db.verificationEvent.delete({ where: { id: event.id } })).rejects.toThrow();
    expect(
      await db.verificationEvent.count({
        where: {
          profileId: (await db.verificationSubmission.findUniqueOrThrow({ where: { id } }))
            .profileId,
        },
      })
    ).toBeGreaterThanOrEqual(5);
    const switched = await request(app.getHttpServer())
      .post('/auth/switch-context')
      .set('Origin', origin)
      .set('Cookie', provider.cookie)
      .send({ role: 'doctor_allied_health' })
      .expect(200);
    expect(switched.body.activeContext.role).toBe('doctor_allied_health');
    const access = (switched.headers['set-cookie'] as unknown as string[])
      .map((v) => v.split(';')[0])
      .join('; ');
    const profiles = await request(app.getHttpServer())
      .get('/discovery/me/profiles')
      .set('Cookie', access)
      .expect(200);
    expect(
      profiles.body.items.some(
        (p: { providerTypeId: string }) => p.providerTypeId === 'physiotherapist'
      )
    ).toBe(true);
  });
});
