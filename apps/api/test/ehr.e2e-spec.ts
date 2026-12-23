import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { EhrObjectStore } from '../src/ehr/ehr-object-store';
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
    const content = [...pdf.body.toString('latin1').matchAll(/<([0-9a-f]+)>/gi)]
      .map((match) => Buffer.from(match[1], 'hex').toString())
      .join('');
    expect(content).toContain(patient.id);
    expect(content).toContain(doctor.id);
    expect(
      await db.ehrAuditLog.findFirst({
        where: {
          actorId: patient.id,
          action: 'prescription.read',
          targetId: result.body.id,
          outcome: 'allowed',
        },
      })
    ).toBeTruthy();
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
  it('lists only the treating provider history after consultation completion', async () => {
    const history = await get('/ehr/treating', doctor.cookie).expect(200);
    expect(
      history.body.items.map((item: { consultationId: string }) => item.consultationId)
    ).toContain(consultationId);
    const unrelated = await get('/ehr/treating', other.cookie).expect(200);
    expect(unrelated.body.items).toHaveLength(0);
    await get('/ehr/treating', patient.cookie).expect(403);
  });
  it('denies another patient and serializes concurrent note retries', async () => {
    const stranger = await principal(Role.patient);
    const base = '/ehr/encounters/' + encounterId;
    await get(base, stranger.cookie).expect(403);
    const key = randomUUID();
    const results = await Promise.all(
      Array.from({ length: 4 }, () =>
        post(base + '/notes', doctor.cookie, { content: 'Concurrent synthetic note' }, key)
      )
    );
    expect(results.map((r) => r.status)).toEqual([201, 201, 201, 201]);
    expect(new Set(results.map((r) => r.body.id)).size).toBe(1);
    expect(await db.clinicalNote.count({ where: { id: results[0].body.id } })).toBe(1);
  });
  it('encrypts attachments in storage and audits authorized downloads', async () => {
    const base = '/ehr/encounters/' + encounterId;
    const bytes = Buffer.from('%PDF-1.4 synthetic attachment');
    const uploaded = await request(app.getHttpServer())
      .post(base + '/attachments')
      .set('Cookie', patient.cookie)
      .set('Origin', origin)
      .set('Idempotency-Key', randomUUID())
      .attach('file', bytes, { filename: 'record.pdf', contentType: 'application/pdf' })
      .expect(201);
    const id = uploaded.body.id as string;
    const attachment = await db.ehrAttachment.findUniqueOrThrow({ where: { id } });
    const stored = await app.get(EhrObjectStore).get(attachment.objectKey);
    expect(stored).not.toContain(bytes.toString('base64'));
    expect(stored).not.toContain('synthetic attachment');
    const downloaded = await get(base + '/attachments/' + id, patient.cookie).expect(200);
    expect(downloaded.body).toEqual(bytes);
    await get(base + '/attachments/' + id, other.cookie).expect(403);
    const audit = await db.ehrAuditLog.findFirst({
      where: { actorId: patient.id, action: 'attachment.read', targetId: id, outcome: 'allowed' },
    });
    expect(audit).toBeTruthy();
  });
  it('rolls back clinical writes when auditing fails', async () => {
    const before = await db.clinicalNote.count({ where: { encounterId } });
    await db.$executeRawUnsafe(
      `CREATE FUNCTION test_ehr_write_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."actorId" = '${doctor.id}'::uuid THEN RAISE EXCEPTION 'test audit failure'; END IF; RETURN NEW; END; $$`
    );
    await db.$executeRawUnsafe(
      'CREATE TRIGGER test_ehr_write_failure BEFORE INSERT ON ehr_audit_log FOR EACH ROW EXECUTE FUNCTION test_ehr_write_failure()'
    );
    try {
      await post('/ehr/encounters/' + encounterId + '/notes', doctor.cookie, {
        content: 'Must roll back',
      }).expect(500);
      expect(await db.clinicalNote.count({ where: { encounterId } })).toBe(before);
    } finally {
      await db.$executeRawUnsafe('DROP TRIGGER test_ehr_write_failure ON ehr_audit_log');
      await db.$executeRawUnsafe('DROP FUNCTION test_ehr_write_failure()');
    }
  });

  it('records the actor, patient and reason for every exercised EHR action', async () => {
    await get('/ehr/formulary?q=Test', doctor.cookie).expect(200);
    const rows = await db.ehrAuditLog.findMany({
      where: { patientId: patient.id, outcome: 'allowed' },
      select: { action: true, actorId: true, reason: true },
    });
    const actions = new Set(rows.map((row) => row.action));
    for (const action of [
      'encounter.create',
      'record.read',
      'note.create',
      'vital.create',
      'vital.read',
      'attachment.create',
      'attachment.read',
      'prescription.create',
      'prescription.read',
      'grant.create',
      'grant.revoke',
    ])
      expect(actions.has(action)).toBe(true);
    expect(rows.every((row) => row.actorId && row.reason)).toBe(true);
    expect(
      await db.ehrAuditLog.findFirst({
        where: { actorId: doctor.id, action: 'formulary.search', outcome: 'allowed' },
      })
    ).toBeTruthy();
  });

  it('limits treating allied professionals to reading and authorized prescribing', async () => {
    await db.providerProfile.update({
      where: { id: profileId },
      data: { providerTypeId: 'physiotherapist', canPrescribe: true },
    });
    try {
      const base = '/ehr/encounters/' + encounterId;
      const record = await get(base, doctor.cookie).expect(200);
      expect(record.body.canWriteClinical).toBe(false);
      expect(record.body.canPrescribe).toBe(true);
      await post(base + '/notes', doctor.cookie, { content: 'Forbidden' }).expect(403);
      await post(base + '/vitals', doctor.cookie, {
        measurement: 'Pulse',
        value: '70',
        unit: 'bpm',
      }).expect(403);
      await post(base + '/nurse-grants', doctor.cookie, { nurseId: nurse.id }).expect(403);
    } finally {
      await db.providerProfile.update({
        where: { id: profileId },
        data: { providerTypeId: 'doctor', canPrescribe: false },
      });
    }
  });
});
