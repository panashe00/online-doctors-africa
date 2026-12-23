import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { LedgerService } from '../src/ledger/ledger.service';
import { TokenService } from '../src/identity/token.service';

describe('EHR security (integration)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let patient: { id: string; cookie: string };
  let doctor: { id: string; cookie: string };
  let other: { id: string; cookie: string };
  let nurse: { id: string; cookie: string };
  let consultationId: string;
  let profileId: string;
  let encounterId: string;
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
  function post(path: string, cookie: string, body: object, key = randomUUID()) {
    return request(app.getHttpServer())
      .post(path)
      .set('Cookie', cookie)
      .set('Origin', origin)
      .set('Idempotency-Key', key)
      .send(body);
  }
  function get(path: string, cookie: string) {
    return request(app.getHttpServer()).get(path).set('Cookie', cookie);
  }
  beforeAll(async () => {
    ({ app } = await createApp());
    await app.init();
    db = app.get(PrismaService);
    patient = await principal(Role.patient);
    doctor = await principal(Role.doctor_allied_health);
    other = await principal(Role.doctor_allied_health);
    nurse = await principal(Role.nurse);
    const profile = await db.providerProfile.create({
      data: {
        userId: doctor.id,
        providerTypeId: 'doctor',
        submission: { create: { status: 'approved', values: {} } },
      },
    });
    profileId = profile.id;
    const ledger = app.get(LedgerService);
    const command = () => ({ actor: 'ehr-test', key: randomUUID() });
    await ledger.topUp(command(), patient.id, { amount: 1000n, currency: 'USD' }, 'Test');
    const hold = await ledger.placeHold(command(), patient.id, profileId, {
      amount: 1000n,
      currency: 'USD',
    });
    const earning = await ledger.captureHold(command(), hold.reference, 1000n);
    const entry = await db.queueEntry.create({
      data: {
        doctorId: profileId,
        patientId: patient.id,
        format: 'chat',
        status: 'completed',
        currency: 'USD',
        minorUnits: 1000n,
        holdId: hold.reference,
        earningId: earning.reference,
      },
    });
    consultationId = (
      await db.consultation.create({
        data: {
          queueEntryId: entry.id,
          status: 'completed',
          startedAt: new Date(),
          endedAt: new Date(),
        },
      })
    ).id;
  });
  afterAll(async () => {
    await app?.close();
  });
  it('creates an encounter only for its treating doctor', async () => {
    await post('/ehr/encounters', other.cookie, { consultationId }).expect(403);
    const result = await post('/ehr/encounters', doctor.cookie, { consultationId }).expect(201);
    encounterId = result.body.id as string;
  });
  it('encrypts notes and audits reads while denying unrelated access', async () => {
    const key = randomUUID();
    const body = { content: 'Private clinical finding' };
    const first = await post(
      '/ehr/encounters/' + encounterId + '/notes',
      doctor.cookie,
      body,
      key
    ).expect(201);
    const replay = await post(
      '/ehr/encounters/' + encounterId + '/notes',
      doctor.cookie,
      body,
      key
    ).expect(201);
    expect(replay.body.id).toBe(first.body.id);
    const diagnosis = await post('/ehr/encounters/' + encounterId + '/notes', doctor.cookie, {
      content: 'Synthetic diagnosis',
      kind: 'diagnosis',
    }).expect(201);
    expect(diagnosis.body.id).toBeTruthy();
    await post(
      '/ehr/encounters/' + encounterId + '/notes',
      doctor.cookie,
      { content: 'different' },
      key
    ).expect(409);
    const rows = await db.$queryRaw<
      { content: string }[]
    >`SELECT content FROM clinical_notes WHERE id = ${first.body.id}::uuid`;
    expect(rows[0].content).not.toContain(body.content);
    expect(
      (await get('/ehr/encounters/' + encounterId, patient.cookie).expect(200)).body.notes[0]
        .content
    ).toBe(body.content);
    await get('/ehr/encounters/' + encounterId, other.cookie).expect(403);
    await get('/ehr/encounters/' + encounterId, nurse.cookie).expect(403);
    const audits = await db.ehrAuditLog.findMany({ where: { patientId: patient.id } });
    expect(
      audits.some(
        (a) => a.actorId === patient.id && a.action === 'record.read' && a.outcome === 'allowed'
      )
    ).toBe(true);
    expect(audits.some((a) => a.actorId === other.id && a.outcome === 'denied')).toBe(true);
    await expect(
      db.$executeRaw`DELETE FROM ehr_audit_log WHERE "patientId" = ${patient.id}::uuid`
    ).rejects.toThrow();
  });
  it('rejects prescribing without the current permission', async () => {
    await post('/ehr/encounters/' + encounterId + '/prescriptions', doctor.cookie, {
      items: [
        { formularyItemId: randomUUID(), dosage: 'test', frequency: 'test', duration: 'test' },
      ],
    }).expect(403);
    await db.providerProfile.update({ where: { id: profileId }, data: { canPrescribe: true } });
  });
  it('limits an approved assigned nurse to encounter vitals and revokes access', async () => {
    await db.providerProfile.create({
      data: {
        userId: nurse.id,
        providerTypeId: 'nurse',
        submission: { create: { status: 'approved', values: {} } },
      },
    });
    const base = '/ehr/encounters/' + encounterId;
    await get(base + '/vitals', nurse.cookie).expect(403);
    await post(base + '/nurse-grants', doctor.cookie, { nurseId: nurse.id }).expect(201);
    const assigned = await get('/ehr/assigned', nurse.cookie).expect(200);
    expect(assigned.body.items.map((row: { id: string }) => row.id)).toContain(encounterId);
    await post(base + '/vitals', nurse.cookie, {
      measurement: 'Temperature',
      value: '37',
      unit: 'C',
    }).expect(201);
    expect((await get(base + '/vitals', nurse.cookie).expect(200)).body.items).toHaveLength(1);
    await get(base, nurse.cookie).expect(403);
    await post(base + '/notes', nurse.cookie, { content: 'Forbidden' }).expect(403);
    await post(base + '/nurse-grants/revoke', doctor.cookie, { nurseId: nurse.id }).expect(201);
    await get(base + '/vitals', nurse.cookie).expect(403);
  });
  it('issues an authorized PDF and rejects unrelated downloads', async () => {
    const item = await db.formularyItem.create({
      data: { code: randomUUID(), name: 'Test formulary item' },
    });
    const base = '/ehr/encounters/' + encounterId;
    const result = await post(base + '/prescriptions', doctor.cookie, {
      items: [
        {
          formularyItemId: item.id,
          dosage: 'Test dose',
          frequency: 'Test frequency',
          duration: 'Test duration',
        },
      ],
    }).expect(201);
    const path = base + '/prescriptions/' + result.body.id + '/pdf';
    const pdf = await get(path, patient.cookie)
      .expect(200)
      .expect('Content-Type', /application\/pdf/);
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    await get(path, other.cookie).expect(403);
    await get(path, nurse.cookie).expect(403);
    await db.providerProfile.update({ where: { id: profileId }, data: { canPrescribe: false } });
    await post(base + '/prescriptions', doctor.cookie, {
      items: [{ formularyItemId: item.id, dosage: 'x', frequency: 'x', duration: 'x' }],
    }).expect(403);
  });
  it('fails closed if the audit cannot be written', async () => {
    await db.$executeRawUnsafe(
      `CREATE FUNCTION test_ehr_audit_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."actorId" = '${patient.id}'::uuid THEN RAISE EXCEPTION 'test audit failure'; END IF; RETURN NEW; END; $$`
    );
    await db.$executeRawUnsafe(
      'CREATE TRIGGER test_ehr_audit_failure BEFORE INSERT ON ehr_audit_log FOR EACH ROW EXECUTE FUNCTION test_ehr_audit_failure()'
    );
    try {
      const response = await get('/ehr/encounters/' + encounterId, patient.cookie).expect(500);
      expect(JSON.stringify(response.body)).not.toContain('Private clinical finding');
    } finally {
      await db.$executeRawUnsafe('DROP TRIGGER test_ehr_audit_failure ON ehr_audit_log');
      await db.$executeRawUnsafe('DROP FUNCTION test_ehr_audit_failure()');
    }
  });
});
