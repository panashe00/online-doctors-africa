import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { PaymentsService } from '../src/payments/payments.service';
import { FakeProvider } from '../src/payments/fake-provider';
import { TokenService } from '../src/identity/token.service';
import { seedPaymentMethods } from '../prisma/payment-seed';

describe('payments (integration)', () => {
  let app: INestApplication;
  let db: PrismaService;
  const origin = 'http://127.0.0.1:3000';
  let cookie: string;
  let owner: string;
  beforeAll(async () => {
    ({ app } = await createApp());
    await app.init();
    db = app.get(PrismaService);
    await seedPaymentMethods(db);
  });
  beforeEach(async () => {
    const user = await db.user.create({ data: { email: randomUUID() + '@example.test' } });
    owner = user.id;
    await db.userRole.create({ data: { userId: owner, role: Role.patient } });
    const session = await db.session.create({
      data: { userId: owner, activeRole: Role.patient, expiresAt: new Date(Date.now() + 3600000) },
    });
    cookie =
      'oda_access=' +
      app.get(TokenService).issue({
        userId: owner,
        sessionId: session.id,
        role: Role.patient,
        entityId: null,
      });
  });
  afterAll(async () => {
    await app?.close();
  });
  function start(scenario: string, method = 'fake_single', key = randomUUID()) {
    return request(app.getHttpServer())
      .post('/payments/top-ups')
      .set('Cookie', cookie)
      .set('Origin', origin)
      .set('Idempotency-Key', key)
      .send({ method, currency: 'USD', minorUnits: '1250', fields: { scenario } });
  }
  async function balance() {
    const result = await request(app.getHttpServer())
      .get('/ledger/wallet')
      .set('Cookie', cookie)
      .expect(200);
    return result.body.balances[0].available;
  }
  function callback(reference: string, eventKey: string, status = 'succeeded') {
    return request(app.getHttpServer())
      .post('/payments/webhooks/fake')
      .send({ orderReference: reference, eventKey, status });
  }
  async function reference(id: string) {
    return (await db.paymentAttempt.findFirstOrThrow({ where: { intentId: id } })).orderReference;
  }
  async function poll(id: string) {
    return app.get(PaymentsService).reconcile(id);
  }
  it('never credits a forged success callback when status remains pending', async () => {
    const result = await start('timeout').expect(201);
    await callback(await reference(result.body.id), randomUUID()).expect(201);
    expect(await balance()).toBe('0');
    expect(
      (await db.paymentIntent.findUniqueOrThrow({ where: { id: result.body.id } })).status
    ).toBe('pending');
  });
  it('deduplicates callbacks and credits exactly once', async () => {
    const result = await start('delayed_success').expect(201);
    const ref = await reference(result.body.id);
    await db.paymentAttempt.update({
      where: { orderReference: ref },
      data: { createdAt: new Date(0) },
    });
    const event = randomUUID();
    await callback(ref, event).expect(201);
    await callback(ref, event).expect(201);
    await callback(ref, randomUUID(), 'failed').expect(201);
    expect(await balance()).toBe('1250');
    expect(await db.webhookEvent.count({ where: { provider: 'fake', eventKey: event } })).toBe(1);
  });
  it('retries an event after a provider status lookup failure', async () => {
    const result = await start('timeout').expect(201);
    const ref = await reference(result.body.id);
    const event = randomUUID();
    jest.spyOn(app.get(FakeProvider), 'getStatus').mockRejectedValueOnce(new Error('temporary provider error'));

    await callback(ref, event).expect(500);
    expect(await db.webhookEvent.findUniqueOrThrow({ where: { provider_eventKey: { provider: 'fake', eventKey: event } } })).toMatchObject({ outcome: 'processing' });

    await callback(ref, event).expect(201);
    expect(await db.webhookEvent.findUniqueOrThrow({ where: { provider_eventKey: { provider: 'fake', eventKey: event } } })).toMatchObject({ outcome: 'pending' });
    expect(await balance()).toBe('0');
  });
  it('credits once when callbacks race with reconciliation', async () => {
    const result = await start('delayed_success').expect(201);
    const ref = await reference(result.body.id);
    await db.paymentAttempt.update({
      where: { orderReference: ref },
      data: { createdAt: new Date(0) },
    });
    await Promise.all([
      callback(ref, randomUUID()).expect(201),
      callback(ref, randomUUID()).expect(201),
      poll(result.body.id),
    ]);
    expect(await balance()).toBe('1250');
  });
  it('recovers a lost webhook by polling', async () => {
    const result = await start('delayed_success').expect(201);
    const ref = await reference(result.body.id);
    await db.paymentAttempt.update({
      where: { orderReference: ref },
      data: { createdAt: new Date(0) },
    });
    await poll(result.body.id);
    expect(await balance()).toBe('1250');
  });
  it('expires pending payments without crediting them on late callbacks', async () => {
    const result = await start('timeout').expect(201);
    await db.paymentIntent.update({
      where: { id: result.body.id },
      data: { expiresAt: new Date(0) },
    });
    await poll(result.body.id);
    await callback(await reference(result.body.id), randomUUID()).expect(201);
    expect(
      (await db.paymentIntent.findUniqueOrThrow({ where: { id: result.body.id } })).status
    ).toBe('expired');
    expect(await balance()).toBe('0');
  });
  it('recovers a payment by its original key for its owner only', async () => {
    const key = randomUUID();
    const started = await start('timeout', 'fake_single', key).expect(201);
    const recovered = await request(app.getHttpServer())
      .get('/payments/requests/' + key)
      .set('Cookie', cookie)
      .expect(200);
    expect(recovered.body.id).toBe(started.body.id);
    expect(recovered.body.status).toBe('pending');
    await request(app.getHttpServer())
      .get('/payments/requests/' + randomUUID())
      .set('Cookie', cookie)
      .expect(404);
    const other = await db.user.create({ data: { email: randomUUID() + '@example.test' } });
    await db.userRole.create({ data: { userId: other.id, role: Role.patient } });
    const session = await db.session.create({
      data: {
        userId: other.id,
        activeRole: Role.patient,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const token = app.get(TokenService).issue({
      userId: other.id,
      sessionId: session.id,
      role: Role.patient,
      entityId: null,
    });
    await request(app.getHttpServer())
      .get('/payments/requests/' + key)
      .set('Cookie', 'oda_access=' + token)
      .expect(404);
  });
  it('replays equivalent requests and rejects conflicting idempotency keys', async () => {
    const key = randomUUID();
    const first = await start('success', 'fake_single', key).expect(201);
    const replay = await start('success', 'fake_single', key).expect(201);
    expect(replay.body.id).toBe(first.body.id);
    await start('failure', 'fake_single', key).expect(409);
    expect(await balance()).toBe('1250');
  });
  it('confirms a two-leg payment before crediting', async () => {
    const result = await start('pending_confirmation', 'fake_confirm').expect(201);
    expect(result.body.status).toBe('requires_confirmation');
    expect(await balance()).toBe('0');
    const confirmed = await request(app.getHttpServer())
      .post('/payments/' + result.body.id + '/confirm')
      .set('Cookie', cookie)
      .set('Origin', origin)
      .set('Idempotency-Key', randomUUID())
      .expect(201);
    expect(confirmed.body.status).toBe('succeeded');
    expect(await balance()).toBe('1250');
  });
});
