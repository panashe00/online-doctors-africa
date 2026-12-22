import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { TokenService } from '../src/identity/token.service';
import { LedgerService } from '../src/ledger/ledger.service';
import { QueueService } from '../src/queue/queue.service';
import { QueueClock } from '../src/queue/queue-time';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

describe('consultation queue (integration)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let doctor: { id: string; cookie: string };
  let patient: { id: string; cookie: string };
  let doctorId: string;
  const origin = 'http://127.0.0.1:3000';
  async function principal(role: Role) {
    const user = await db.user.create({
      data: { email: randomUUID() + '@example.test', roles: { create: { role } } },
    });
    const session = await db.session.create({
      data: { userId: user.id, activeRole: role, expiresAt: new Date(Date.now() + 3600000) },
    });
    return {
      id: user.id,
      cookie:
        'oda_access=' +
        app
          .get(TokenService)
          .issue({ userId: user.id, sessionId: session.id, role, entityId: null }),
    };
  }
  beforeAll(async () => {
    ({ app } = await createApp());
    await app.init();
    db = app.get(PrismaService);
    doctor = await principal(Role.doctor_allied_health);
    patient = await principal(Role.patient);
    const profile = await db.providerProfile.create({
      data: {
        userId: doctor.id,
        providerTypeId: 'doctor',
        submission: { create: { status: 'approved', values: {} } },
      },
    });
    doctorId = profile.id;
    const specialty = await db.specialty.create({ data: { slug: randomUUID(), label: 'Test' } });
    await db.discoveryProfile.create({
      data: {
        profileId: doctorId,
        displayName: 'Demo',
        bio: '',
        specialtyId: specialty.id,
        availability: 'online',
        formats: ['chat'],
        services: { create: { name: 'Consult', minorUnits: 1000n, currency: 'USD' } },
      },
    });
    await app
      .get(LedgerService)
      .topUp(
        { actor: 'queue-test', key: randomUUID() },
        patient.id,
        { amount: 3000n, currency: 'USD' },
        'Test'
      );
  });
  afterAll(async () => {
    await app?.close();
  });
  function post(path: string, cookie: string, key: string, body: object = {}) {
    return request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', origin)
      .set('Idempotency-Key', key)
      .send(body);
  }
  it('serializes joins and acceptance, then finalizes the captured fee once', async () => {
    const body = { doctorId, serviceName: 'Consult', currency: 'USD', format: 'chat' };
    const key = randomUUID();
    const joins = await Promise.all([
      post('/queue/join', patient.cookie, key, body),
      post('/queue/join', patient.cookie, key, body),
    ]);
    expect(joins.map((r) => r.status)).toEqual([201, 201]);
    expect(joins[0].body.id).toBe(joins[1].body.id);
    const id = joins[0].body.id as string;
    const earningId = (await db.queueEntry.findUniqueOrThrow({ where: { id } })).earningId;
    expect((await db.ledgerEarning.findUniqueOrThrow({ where: { id: earningId } })).status).toBe(
      'pending'
    );
    const accepts = await Promise.all([
      post('/queue/entries/' + id + '/accept', doctor.cookie, randomUUID()),
      post('/queue/entries/' + id + '/accept', doctor.cookie, randomUUID()),
    ]);
    expect(accepts.map((r) => r.status).sort()).toEqual([201, 409]);
    await post('/queue/entries/' + id + '/start', patient.cookie, randomUUID()).expect(201);
    await post('/queue/entries/' + id + '/complete', doctor.cookie, randomUUID()).expect(201);
    expect((await db.ledgerEarning.findUniqueOrThrow({ where: { id: earningId } })).status).toBe(
      'finalized'
    );
  });
  it('refunds exactly once after one retry and ignores late answers', async () => {
    const joined = await post('/queue/join', patient.cookie, randomUUID(), {
      doctorId,
      serviceName: 'Consult',
      currency: 'USD',
      format: 'chat',
    }).expect(201);
    const id = joined.body.id as string;
    await post('/queue/entries/' + id + '/accept', doctor.cookie, randomUUID()).expect(201);
    const clock = app.get(QueueClock);
    const spy = jest.spyOn(clock, 'now');
    try {
      for (const expected of ['grace', 'ringing', 'interrupted']) {
        const entry = await db.queueEntry.findUniqueOrThrow({ where: { id } });
        spy.mockReturnValue(entry.deadline!);
        await app.get(QueueService).expire(id);
        expect((await db.queueEntry.findUniqueOrThrow({ where: { id } })).status).toBe(expected);
      }
      await app.get(QueueService).expire(id);
      const entry = await db.queueEntry.findUniqueOrThrow({ where: { id } });
      expect(
        (await db.ledgerEarning.findUniqueOrThrow({ where: { id: entry.earningId } })).status
      ).toBe('cancelled');
      expect(
        await db.journalEntry.count({ where: { kind: 'cancel', reference: entry.earningId } })
      ).toBe(1);
      expect(await db.callSession.count({ where: { consultation: { queueEntryId: id } } })).toBe(2);
      await post('/queue/entries/' + id + '/start', patient.cookie, randomUUID()).expect(409);
    } finally {
      spy.mockRestore();
    }
  });
  it('refunds when the doctor never responds and rejects duplicate active joins', async () => {
    const joined = await post('/queue/join', patient.cookie, randomUUID(), {
      doctorId,
      serviceName: 'Consult',
      currency: 'USD',
      format: 'chat',
    }).expect(201);
    const id = joined.body.id as string;
    await post('/queue/join', patient.cookie, randomUUID(), {
      doctorId,
      serviceName: 'Consult',
      currency: 'USD',
      format: 'chat',
    }).expect(409);
    const entry = await db.queueEntry.findUniqueOrThrow({ where: { id } });
    const spy = jest.spyOn(app.get(QueueClock), 'now').mockReturnValue(entry.deadline!);
    try {
      await app.get(QueueService).expire(id);
      expect(
        (await db.ledgerEarning.findUniqueOrThrow({ where: { id: entry.earningId } })).status
      ).toBe('cancelled');
    } finally {
      spy.mockRestore();
    }
  });
  it('rejects access to another patient and read-only administrators cannot accept', async () => {
    const other = await principal(Role.patient);
    const admin = await principal(Role.platform_admin);
    await request(app.getHttpServer())
      .get('/queue/doctors/' + doctorId)
      .set('Cookie', other.cookie)
      .expect(403);
    await request(app.getHttpServer())
      .get('/queue/doctors/' + doctorId)
      .set('Cookie', admin.cookie)
      .expect(200);
    const joined = await post('/queue/join', patient.cookie, randomUUID(), {
      doctorId,
      serviceName: 'Consult',
      currency: 'USD',
      format: 'chat',
    }).expect(201);
    await request(app.getHttpServer())
      .get('/queue/entries/' + joined.body.id)
      .set('Cookie', other.cookie)
      .expect(403);
    await post('/queue/entries/' + joined.body.id + '/accept', admin.cookie, randomUUID()).expect(
      403
    );
    await post('/queue/entries/' + joined.body.id + '/cancel', patient.cookie, randomUUID()).expect(
      201
    );
  });
  it('refunds an abandoned active consultation and rejects late completion', async () => {
    const joined = await post('/queue/join', patient.cookie, randomUUID(), {
      doctorId,
      serviceName: 'Consult',
      currency: 'USD',
      format: 'chat',
    }).expect(201);
    const id = joined.body.id as string;
    await post('/queue/entries/' + id + '/accept', doctor.cookie, randomUUID()).expect(201);
    await post('/queue/entries/' + id + '/start', patient.cookie, randomUUID()).expect(201);
    const entry = await db.queueEntry.findUniqueOrThrow({ where: { id } });
    const spy = jest.spyOn(app.get(QueueClock), 'now').mockReturnValue(entry.deadline!);
    try {
      await app.get(QueueService).expire(id);
      expect(
        (await db.ledgerEarning.findUniqueOrThrow({ where: { id: entry.earningId } })).status
      ).toBe('cancelled');
      await post('/queue/entries/' + id + '/complete', doctor.cookie, randomUUID()).expect(409);
    } finally {
      spy.mockRestore();
    }
  });

  it('orders concurrent patients and rebuilds the Redis projection after key loss', async () => {
    const second = await principal(Role.patient);
    await app
      .get(LedgerService)
      .topUp(
        { actor: 'queue-test', key: randomUUID() },
        second.id,
        { amount: 1000n, currency: 'USD' },
        'Test'
      );
    const body = { doctorId, serviceName: 'Consult', currency: 'USD', format: 'chat' };
    const joins = await Promise.all([
      post('/queue/join', patient.cookie, randomUUID(), body),
      post('/queue/join', second.cookie, randomUUID(), body),
    ]);
    expect(joins.map((r) => r.status)).toEqual([201, 201]);
    expect(joins.map((r) => r.body.position).sort()).toEqual([1, 2]);
    const redis = new Redis(app.get(ConfigService).getOrThrow<string>('REDIS_URL'));
    try {
      await redis.del('oda:queue:' + doctorId);
      const listed = await request(app.getHttpServer())
        .get('/queue/doctors/' + doctorId)
        .set('Cookie', doctor.cookie)
        .expect(200);
      expect(listed.body.items.map((e: { position: number }) => e.position)).toEqual([1, 2]);
      expect(await redis.zcard('oda:queue:' + doctorId)).toBe(2);
    } finally {
      await redis.quit();
    }
    await post(
      '/queue/entries/' + joins[0].body.id + '/cancel',
      patient.cookie,
      randomUUID()
    ).expect(201);
    await post(
      '/queue/entries/' + joins[1].body.id + '/cancel',
      second.cookie,
      randomUUID()
    ).expect(201);
  });
  it('does not let an offline doctor accept a waiting patient', async () => {
    const joined = await post('/queue/join', patient.cookie, randomUUID(), {
      doctorId,
      serviceName: 'Consult',
      currency: 'USD',
      format: 'chat',
    }).expect(201);
    await db.discoveryProfile.update({
      where: { profileId: doctorId },
      data: { availability: 'offline' },
    });
    try {
      await post(
        '/queue/entries/' + joined.body.id + '/accept',
        doctor.cookie,
        randomUUID()
      ).expect(409);
    } finally {
      await db.discoveryProfile.update({
        where: { profileId: doctorId },
        data: { availability: 'online' },
      });
      await post(
        '/queue/entries/' + joined.body.id + '/cancel',
        patient.cookie,
        randomUUID()
      ).expect(201);
    }
  });
});
