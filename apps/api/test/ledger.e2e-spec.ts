import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import fc from 'fast-check';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { LedgerService } from '../src/ledger/ledger.service';
import { LedgerRepository } from '../src/ledger/ledger.repository';
import { PermissionRegistry } from '../src/identity/permissions';
import { TokenService } from '../src/identity/token.service';

describe('ledger (integration)', () => {
  let app: INestApplication;
  let db: PrismaService;
  const origin = 'http://127.0.0.1:3000';
  beforeAll(async () => {
    ({ app } = await createApp());
    await app.init();
    db = app.get(PrismaService);
  });
  afterAll(async () => {
    await app?.close();
  });
  async function principal(role: Role) {
    const user = await db.user.create({ data: { email: randomUUID() + '@example.test' } });
    await db.userRole.create({ data: { userId: user.id, role } });
    const session = await db.session.create({
      data: {
        userId: user.id,
        activeRole: role,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const token = app
      .get(TokenService)
      .issue({ userId: user.id, sessionId: session.id, role, entityId: null });
    return { id: user.id, cookie: 'oda_access=' + token };
  }
  it('returns an empty wallet in both currencies for the signed-in patient', async () => {
    const patient = await principal(Role.patient);
    const result = await request(app.getHttpServer())
      .get('/ledger/wallet')
      .set('Cookie', patient.cookie)
      .expect(200);
    expect(result.body.balances).toEqual([
      { currency: 'USD', available: '0', held: '0', pending: '0' },
      { currency: 'ZWG', available: '0', held: '0', pending: '0' },
    ]);
  });
  it('limits entity earnings to the active authorized entity context', async () => {
    const user = await db.user.create({ data: { email: randomUUID() + '@example.test' } });
    const entityId = randomUUID();
    const otherEntity = randomUUID();
    await db.userRole.createMany({
      data: [
        { userId: user.id, role: Role.entity_admin, entityId },
        { userId: user.id, role: Role.entity_admin, entityId: otherEntity },
      ],
    });
    const session = await db.session.create({
      data: {
        userId: user.id,
        activeRole: Role.entity_admin,
        activeEntity: entityId,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    const token = app.get(TokenService).issue({
      userId: user.id,
      sessionId: session.id,
      role: Role.entity_admin,
      entityId,
    });
    const repo = app.get(LedgerRepository);
    await repo.write('entity-test', randomUUID(), 'test', 'test', undefined, async (store) => {
      const clearing = {
        ownerType: 'platform' as const,
        ownerId: 'platform',
        type: 'gateway_clearing' as const,
        currency: 'USD' as const,
      };
      const pending = {
        ownerType: 'entity' as const,
        ownerId: entityId,
        type: 'entity_pending' as const,
        currency: 'USD' as const,
      };
      const available = { ...pending, type: 'entity_available' as const };
      const locked = await store.lockAccounts([clearing, pending, available]);
      const reference = await store.post('test_entity_sale', 'USD', randomUUID(), [
        { accountId: locked(clearing).id, amount: -5000n },
        { accountId: locked(pending).id, amount: 4000n },
        { accountId: locked(available).id, amount: 1000n },
      ]);
      return { reference };
    });
    const principalContext = {
      userId: user.id,
      sessionId: session.id,
      role: Role.entity_admin,
      entityId,
    };
    expect(app.get(PermissionRegistry).allows('entity:earnings:withdraw', principalContext)).toBe(
      true
    );
    expect(
      app
        .get(PermissionRegistry)
        .allows('entity:earnings:withdraw', { ...principalContext, entityId: null })
    ).toBe(false);
    const result = await request(app.getHttpServer())
      .get('/ledger/entity-earnings')
      .set('Cookie', 'oda_access=' + token)
      .expect(200);
    expect(result.body.balances[0]).toEqual({
      currency: 'USD',
      available: '1000',
      held: '0',
      pending: '4000',
    });
    expect(result.body.history).toHaveLength(1);
    expect(result.body.history[0].minorUnits).toBe('5000');
    expect((await app.get(LedgerService).view(otherEntity, 'entity')).balances[0].available).toBe(
      '0'
    );
    expect((await app.get(LedgerService).view(entityId, 'provider')).balances[0].available).toBe(
      '0'
    );
    const forgedContext = app.get(TokenService).issue({
      userId: user.id,
      sessionId: session.id,
      role: Role.entity_admin,
      entityId: otherEntity,
    });
    await request(app.getHttpServer())
      .get('/ledger/entity-earnings')
      .set('Cookie', 'oda_access=' + forgedContext)
      .expect(401);
    const patient = await principal(Role.patient);
    await request(app.getHttpServer())
      .get('/ledger/entity-earnings')
      .set('Cookie', patient.cookie)
      .expect(403);
  });
  it('audits authorized adjustment recipient reveals and rejects other roles', async () => {
    const admin = await principal(Role.platform_admin);
    const patient = await principal(Role.patient);
    const key = randomUUID();
    const reveal = () =>
      request(app.getHttpServer())
        .post('/ledger/adjustment-recipient-reveal')
        .set('Origin', process.env.WEB_ORIGIN!)
        .set('Cookie', admin.cookie)
        .set('idempotency-key', key)
        .send({ ownerId: patient.id });
    await reveal().expect(201);
    await reveal().expect(201);
    expect(
      await db.ledgerAudit.count({
        where: { operation: 'recipient_reveal', reference: patient.id },
      })
    ).toBe(1);
    await request(app.getHttpServer())
      .post('/ledger/adjustment-recipient-reveal')
      .set('Origin', process.env.WEB_ORIGIN!)
      .set('Cookie', patient.cookie)
      .set('idempotency-key', randomUUID())
      .send({ ownerId: patient.id })
      .expect(403);
  });
  const command = () => ({ actor: 'integration', key: randomUUID() });
  async function fixture() {
    const patient = await principal(Role.patient);
    const providerUser = await principal(Role.doctor_allied_health);
    const provider = await db.providerProfile.create({
      data: { userId: providerUser.id, providerTypeId: 'doctor' },
    });
    await db.commissionPolicyRecord.upsert({
      where: { id: 'default' },
      create: { id: 'default', basisPoints: 1000 },
      update: {},
    });
    return { patient, provider, providerUser, ledger: app.get(LedgerService) };
  }
  it('captures a consultation into pending and finalizes the 90/10 split', async () => {
    const { patient, provider, providerUser, ledger } = await fixture();
    const value = { currency: 'USD' as const, amount: 10000n };
    await ledger.topUp(command(), patient.id, value, 'Test funding');
    const hold = await ledger.placeHold(command(), patient.id, provider.id, value);
    const earning = await ledger.captureHold(command(), hold.reference, 10000n);
    const before = await ledger.view(providerUser.id, 'provider');
    expect(before.history).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'capture', status: 'pending' })])
    );
    expect(before.balances[0]).toEqual({
      currency: 'USD',
      available: '0',
      held: '0',
      pending: '9000',
    });
    const final = await ledger.finalizeProviderEarnings(command(), earning.reference);
    expect((await ledger.view(providerUser.id, 'provider')).history).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'capture', status: 'finalized' })])
    );
    const lines = await db.ledgerLine.findMany({
      where: { journalId: final.reference },
      include: { account: true },
    });
    expect(Object.fromEntries(lines.map((l) => [l.account.type, l.amount]))).toEqual({
      provider_pending: -9000n,
      provider_available: 9000n,
      platform_revenue: 1000n,
      platform_deferred: -1000n,
    });
    expect((await ledger.view(providerUser.id, 'provider')).balances[0]).toEqual({
      currency: 'USD',
      available: '9000',
      held: '0',
      pending: '0',
    });
    expect(await ledger.reconcile()).toEqual([]);
    await expect(ledger.finalizeProviderEarnings(command(), earning.reference)).rejects.toThrow();
  });
  it('does not attach earning status to unrelated journals sharing a reference', async () => {
    const { patient, provider, providerUser, ledger } = await fixture();
    await ledger.topUp(command(), patient.id, { currency: 'USD', amount: 100n }, 'Test funding');
    const hold = await ledger.placeHold(command(), patient.id, provider.id, {
      currency: 'USD',
      amount: 100n,
    });
    const earning = await ledger.captureHold(command(), hold.reference, 100n);
    await app
      .get(LedgerRepository)
      .write('correction-test', randomUUID(), 'test', 'test', undefined, async (store) => {
        const from = {
          ownerType: 'platform' as const,
          ownerId: 'platform',
          type: 'gateway_clearing' as const,
          currency: 'USD' as const,
        };
        const to = {
          ownerType: 'user' as const,
          ownerId: providerUser.id,
          type: 'provider_pending' as const,
          currency: 'USD' as const,
        };
        const locked = await store.lockAccounts([from, to]);
        return {
          reference: await store.post('seed_correction', 'USD', earning.reference, [
            { accountId: locked(from).id, amount: -1n },
            { accountId: locked(to).id, amount: 1n },
          ]),
        };
      });
    const history = (await ledger.view(providerUser.id, 'provider')).history;
    expect(history.find((item) => item.kind === 'seed_correction')).not.toHaveProperty('status');
  });
  it('prevents parallel double spending and replays concurrent identical keys once', async () => {
    const { patient, ledger } = await fixture();
    const recipients = await Promise.all([principal(Role.patient), principal(Role.patient)]);
    const value = { currency: 'USD' as const, amount: 10000n };
    const funding = command();
    const results = await Promise.all([
      ledger.topUp(funding, patient.id, value, 'Test funding'),
      ledger.topUp(funding, patient.id, value, 'Test funding'),
    ]);
    expect(results[0]).toEqual(results[1]);
    await expect(
      ledger.topUp(funding, patient.id, { ...value, amount: 1n }, 'Test funding')
    ).rejects.toThrow();
    const spends = await Promise.allSettled(
      recipients.map((r) =>
        ledger.transfer(command(), patient.id, r.id, { ...value, amount: 8000n })
      )
    );
    expect(spends.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(spends.filter((r) => r.status === 'rejected')).toHaveLength(1);
    expect((await ledger.view(patient.id, 'patient')).balances[0].available).toBe('2000');
    expect(await ledger.reconcile()).toEqual([]);
  });
  it('keeps the remainder reserved on partial capture and compensates cancellation', async () => {
    const { patient, provider, providerUser, ledger } = await fixture();
    const value = { currency: 'ZWG' as const, amount: 10000n };
    await ledger.topUp(command(), patient.id, value, 'Test funding');
    const hold = await ledger.placeHold(command(), patient.id, provider.id, value);
    const earning = await ledger.captureHold(command(), hold.reference, 4000n);
    expect((await ledger.view(patient.id, 'patient')).balances[1]).toEqual({
      currency: 'ZWG',
      available: '0',
      held: '6000',
      pending: '0',
    });
    await expect(ledger.captureHold(command(), hold.reference, 6001n)).rejects.toThrow();
    await ledger.releaseHold(command(), hold.reference);
    await ledger.cancelProviderEarnings(command(), earning.reference);
    expect((await ledger.view(providerUser.id, 'provider')).history).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'capture', status: 'cancelled' })])
    );
    expect((await ledger.view(patient.id, 'patient')).balances[1].available).toBe('10000');
    expect((await ledger.view(providerUser.id, 'provider')).balances[1].pending).toBe('0');
    expect(await ledger.reconcile()).toEqual([]);
  });
  it('rejects unauthorized reads and adjustments and requires a reason and key', async () => {
    const patient = await principal(Role.patient);
    const admin = await principal(Role.platform_admin);
    const body = {
      ownerId: patient.id,
      currency: 'USD',
      minorUnits: '100',
      direction: 'credit',
      reason: 'Correction',
    };
    await request(app.getHttpServer())
      .get('/ledger/explorer')
      .set('Cookie', patient.cookie)
      .expect(403);
    await request(app.getHttpServer())
      .post('/ledger/adjustments')
      .set('Origin', origin)
      .set('Cookie', patient.cookie)
      .set('Idempotency-Key', randomUUID())
      .send(body)
      .expect(403);
    await request(app.getHttpServer())
      .post('/ledger/adjustments')
      .set('Origin', origin)
      .set('Cookie', admin.cookie)
      .send(body)
      .expect(400);
    await request(app.getHttpServer())
      .post('/ledger/adjustments')
      .set('Origin', origin)
      .set('Cookie', admin.cookie)
      .set('Idempotency-Key', randomUUID())
      .send({ ...body, reason: '' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/ledger/adjustments')
      .set('Origin', origin)
      .set('Cookie', admin.cookie)
      .set('Idempotency-Key', randomUUID())
      .send({ ...body, ownerId: randomUUID() })
      .expect(404);
    await request(app.getHttpServer())
      .post('/ledger/adjustments')
      .set('Origin', origin)
      .set('Cookie', admin.cookie)
      .set('Idempotency-Key', randomUUID())
      .send(body)
      .expect(201);
  });
  it('prevents journal mutation and later line insertion', async () => {
    const { patient, ledger } = await fixture();
    const result = await ledger.topUp(
      command(),
      patient.id,
      { currency: 'USD', amount: 100n },
      'Test funding'
    );
    const line = await db.ledgerLine.findFirstOrThrow({ where: { journalId: result.reference } });
    await expect(
      db.ledgerLine.update({ where: { id: line.id }, data: { amount: 5n } })
    ).rejects.toThrow();
    await expect(db.ledgerLine.delete({ where: { id: line.id } })).rejects.toThrow();
    await expect(db.journalEntry.delete({ where: { id: result.reference } })).rejects.toThrow();
    await expect(
      db.ledgerLine.create({
        data: {
          journalId: result.reference,
          accountId: line.accountId,
          currency: 'USD',
          amount: 1n,
        },
      })
    ).rejects.toThrow();
  });

  it('shows administrators the balanced lines of a journal without owner identifiers', async () => {
    const { patient, ledger } = await fixture();
    const admin = await principal(Role.platform_admin);
    const journal = await ledger.topUp(
      command(),
      patient.id,
      { currency: 'USD', amount: 1234n },
      'Test funding'
    );
    const response = await request(app.getHttpServer())
      .get('/ledger/journals/' + journal.reference)
      .set('Cookie', admin.cookie)
      .expect(200);
    expect(response.body.lines).toEqual(
      expect.arrayContaining([
        { accountType: 'gateway_clearing', minorUnits: '-1234' },
        { accountType: 'patient_wallet', minorUnits: '1234' },
      ])
    );
    await request(app.getHttpServer())
      .get('/ledger/journals/' + journal.reference)
      .set('Cookie', patient.cookie)
      .expect(403);
  });
  it('rejects transfers and holds for nonexistent patients', async () => {
    const { patient, provider, ledger } = await fixture();
    const value = { currency: 'USD' as const, amount: 1000n };
    await ledger.topUp(command(), patient.id, value, 'Test funding');
    await expect(ledger.transfer(command(), patient.id, randomUUID(), value)).rejects.toThrow();
    await expect(ledger.placeHold(command(), randomUUID(), provider.id, value)).rejects.toThrow();
    expect((await ledger.view(patient.id, 'patient')).balances[0].available).toBe('1000');
  });
  it('uses and snapshots a provider-specific commission rate', async () => {
    const { patient, provider, providerUser, ledger } = await fixture();
    const type = 'rate-' + randomUUID();
    await db.providerType.create({ data: { id: type, label: 'Test type' } });
    await db.providerProfile.update({ where: { id: provider.id }, data: { providerTypeId: type } });
    await db.commissionPolicyRecord.create({ data: { id: type, basisPoints: 2500 } });
    const value = { currency: 'USD' as const, amount: 1000n };
    await ledger.topUp(command(), patient.id, value, 'Test funding');
    const hold = await ledger.placeHold(command(), patient.id, provider.id, value);
    const result = await ledger.captureHold(command(), hold.reference, value.amount);
    await db.commissionPolicyRecord.update({ where: { id: type }, data: { basisPoints: 5000 } });
    const earning = await db.ledgerEarning.findUniqueOrThrow({ where: { id: result.reference } });
    expect(earning.commission).toBe(250n);
    expect(earning.commissionBps).toBe(2500);
    await ledger.finalizeProviderEarnings(command(), result.reference);
    expect((await ledger.view(providerUser.id, 'provider')).balances[0].available).toBe('750');
  }, 20000);
  it('rejects an unbalanced journal at commit', async () => {
    const { patient, ledger } = await fixture();
    await ledger.topUp(command(), patient.id, { currency: 'USD', amount: 100n }, 'Test funding');
    const account = await db.ledgerAccount.findFirstOrThrow({ where: { ownerId: patient.id } });
    await expect(
      db.$transaction(async (tx) => {
        const journal = await tx.journalEntry.create({
          data: { kind: 'invalid', currency: 'USD', reference: randomUUID() },
        });
        await tx.ledgerLine.create({
          data: { journalId: journal.id, accountId: account.id, currency: 'USD', amount: 1n },
        });
      })
    ).rejects.toThrow();
  });
  it('replays equivalent requests regardless of object property order', async () => {
    const { patient, ledger } = await fixture();
    const key = command();
    const first = await ledger.topUp(
      key,
      patient.id,
      { currency: 'USD', amount: 100n },
      'Test funding'
    );
    const replay = await ledger.topUp(
      key,
      patient.id,
      { amount: 100n, currency: 'USD' },
      'Test funding'
    );
    expect(replay).toEqual(first);
  });
  it('creates a new wallet safely under simultaneous funding', async () => {
    const { patient, ledger } = await fixture();
    await Promise.all(
      Array.from({ length: 8 }, () =>
        ledger.topUp(command(), patient.id, { currency: 'USD', amount: 100n }, 'Test funding')
      )
    );
    expect((await ledger.view(patient.id, 'patient')).balances[0].available).toBe('800');
  });

  it('reports a cached balance discrepancy during reconciliation', async () => {
    const { patient, ledger } = await fixture();
    await ledger.topUp(command(), patient.id, { currency: 'USD', amount: 100n }, 'Test funding');
    const account = await db.ledgerAccount.findFirstOrThrow({ where: { ownerId: patient.id } });
    await db.accountBalance.update({
      where: { accountId: account.id },
      data: { balance: { increment: 1n } },
    });
    try {
      expect(await ledger.reconcile()).toContainEqual({
        id: account.id,
        balance: 101n,
        posted: 100n,
      });
    } finally {
      await db.accountBalance.update({
        where: { accountId: account.id },
        data: { balance: { decrement: 1n } },
      });
    }
  });
  it('preserves balances when arbitrary funding requests are replayed', async () => {
    const ledger = app.get(LedgerService);
    await fc.assert(
      fc.asyncProperty(fc.bigInt({ min: 1n, max: 1000000n }), async (amount) => {
        const patient = await principal(Role.patient);
        const key = command();
        const value = { currency: 'USD' as const, amount };
        const first = await ledger.topUp(key, patient.id, value, 'Property funding');
        const again = await ledger.topUp(key, patient.id, value, 'Property funding');
        expect(again).toEqual(first);
        expect((await ledger.view(patient.id, 'patient')).balances[0].available).toBe(
          amount.toString()
        );
        expect(await db.ledgerLine.count({ where: { journalId: first.reference } })).toBe(2);
      }),
      { numRuns: 8 }
    );
  });
  it('rejects updates to ledger account records even when the value is unchanged', async () => {
    const { patient, ledger } = await fixture();
    await ledger.topUp(command(), patient.id, { currency: 'USD', amount: 100n }, 'Test funding');
    const account = await db.ledgerAccount.findFirstOrThrow({ where: { ownerId: patient.id } });
    await expect(
      db.ledgerAccount.update({ where: { id: account.id }, data: { ownerId: account.ownerId } })
    ).rejects.toThrow();
    await expect(db.ledgerAccount.delete({ where: { id: account.id } })).rejects.toThrow();
  });
});
