import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { TokenService } from '../src/identity/token.service';
import { seedPaymentMethods } from '../prisma/payment-seed';

describe('entities and orders (integration)', () => {
  let app: INestApplication;
  let db: PrismaService;
  const origin = 'http://127.0.0.1:3000';
  beforeAll(async () => {
    ({ app } = await createApp());
    await app.init();
    db = app.get(PrismaService);
    await seedPaymentMethods(db);
  });
  afterAll(async () => app?.close());

  async function actor(role: Role, entityId: string | null = null) {
    const user = await db.user.create({ data: { email: randomUUID() + '@example.test' } });
    await db.userRole.create({ data: { userId: user.id, role, entityId } });
    const session = await db.session.create({
      data: {
        userId: user.id,
        activeRole: role,
        activeEntity: entityId,
        expiresAt: new Date(Date.now() + 3600000),
      },
    });
    return {
      id: user.id,
      cookie:
        'oda_access=' +
        app.get(TokenService).issue({ userId: user.id, sessionId: session.id, role, entityId }),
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

  it('lists pending Partner invitations for a provider and accepts one', async () => {
    const entity = await db.entity.create({
      data: {
        type: 'clinic',
        name: 'Invitation Clinic',
        registeredName: 'Invitation Clinic Trust',
      },
    });
    const admin = await actor(Role.entity_admin, entity.id);
    const provider = await actor(Role.doctor_allied_health);
    const profile = await db.providerProfile.create({
      data: {
        userId: provider.id,
        providerTypeId: 'doctor',
        submission: { create: { status: 'approved', values: {} } },
      },
    });
    const invitation = await post('/entities/' + entity.id + '/affiliations', admin.cookie, {
      targetType: 'provider',
      targetId: provider.id,
      type: 'partner',
    }).expect(201);
    const inbox = await request(app.getHttpServer())
      .get('/entities/affiliations/mine')
      .set('Cookie', provider.cookie)
      .expect(200);
    expect(inbox.body.items).toContainEqual(
      expect.objectContaining({
        id: invitation.body.id,
        targetUserId: provider.id,
        status: 'pending',
        type: 'partner',
      })
    );
    await post(
      '/entities/affiliations/' + invitation.body.id + '/accept',
      provider.cookie,
      {}
    ).expect(201);
    expect(
      (await db.affiliation.findUniqueOrThrow({ where: { id: invitation.body.id } })).status
    ).toBe('active');
    expect(profile.userId).toBe(provider.id);

    const targetEntity = await db.entity.create({
      data: { type: 'lab', name: 'Invitation Lab', registeredName: 'Invitation Lab Ltd' },
    });
    const targetAdmin = await actor(Role.entity_admin, targetEntity.id);
    const entityInvitation = await post('/entities/' + entity.id + '/affiliations', admin.cookie, {
      targetType: 'entity',
      targetId: targetEntity.id,
      type: 'partner',
    }).expect(201);
    const entityInbox = await request(app.getHttpServer())
      .get('/entities/affiliations/mine')
      .set('Cookie', targetAdmin.cookie)
      .expect(200);
    expect(entityInbox.body.items).toContainEqual(
      expect.objectContaining({ id: entityInvitation.body.id, targetEntityId: targetEntity.id })
    );
  });

  it('denies cross-entity product management and marks a paid order after Stage 4 payment succeeds', async () => {
    const entityA = await db.entity.create({
      data: { type: 'pharmacy', name: 'A Pharmacy', registeredName: 'A Pharmacy Ltd' },
    });
    const entityB = await db.entity.create({
      data: { type: 'pharmacy', name: 'B Pharmacy', registeredName: 'B Pharmacy Ltd' },
    });
    const admin = await actor(Role.entity_admin, entityA.id);
    const patient = await actor(Role.patient);
    const product = await post('/entities/' + entityA.id + '/products', admin.cookie, {
      name: 'Sterile gauze',
      description: 'Single pack',
      category: 'first_aid',
      amount: '700',
      currency: 'USD',
      quantity: 4,
    }).expect(201);
    await post('/entities/' + entityB.id + '/products', admin.cookie, {
      name: 'Out of scope',
      description: 'Must be denied',
      category: 'other',
      amount: '100',
      currency: 'USD',
      quantity: 1,
    }).expect(403);
    const staff = await actor(Role.patient);
    const invite = await post('/entities/' + entityA.id + '/staff', admin.cookie, {
      userId: staff.id,
      role: 'staff',
    }).expect(201);
    await post('/entities/staff/' + invite.body.id + '/accept', staff.cookie, {}).expect(201);
    expect(
      await db.userRole.findFirst({
        where: {
          userId: staff.id,
          role: Role.entity_admin,
          entityId: entityA.id,
          status: 'active',
        },
      })
    ).toBeTruthy();
    const orderResponse = await post('/orders', patient.cookie, {
      type: 'product_purchase',
      entityId: entityA.id,
      items: [{ productId: product.body.id, quantity: 2 }],
      fulfillment: 'pickup',
    });
    expect(orderResponse.status).toBe(201);
    const order = orderResponse;
    expect(order.body.status).toBe('awaiting_payment');
    const paid = await post('/orders/' + order.body.id + '/pay', patient.cookie, {
      method: 'fake_single',
      currency: 'USD',
      minorUnits: '1400',
      fields: { scenario: 'success' },
    }).expect(201);
    expect(paid.body.order.status).toBe('paid');
    expect(paid.body.payment.status).toBe('succeeded');
    expect(
      (await db.inventoryItem.findFirstOrThrow({ where: { productId: product.body.id } })).quantity
    ).toBe(2);
  });

  it('routes a patient prescription to an affiliated pharmacy, accepts its quote, and pays the order', async () => {
    const patient = await actor(Role.patient);
    const doctor = await actor(Role.doctor_allied_health);
    const profile = await db.providerProfile.create({
      data: {
        userId: doctor.id,
        providerTypeId: 'doctor',
        canPrescribe: true,
        submission: { create: { status: 'approved', values: {} } },
      },
    });
    const encounter = await db.encounter.create({
      data: { consultationId: randomUUID(), patientId: patient.id, doctorProfileId: profile.id },
    });
    const formulary = await db.formularyItem.create({
      data: { code: randomUUID(), name: 'Synthetic vitamin tablet' },
    });
    const prescriptionResponse = await post(
      '/ehr/encounters/' + encounter.id + '/prescriptions',
      doctor.cookie,
      {
        items: [
          {
            formularyItemId: formulary.id,
            dosage: 'one',
            frequency: 'daily',
            duration: 'three days',
          },
        ],
        instructions: 'Synthetic test instructions',
      }
    ).expect(201);
    const pharmacy = await db.entity.create({
      data: { type: 'pharmacy', name: 'Partner Pharmacy', registeredName: 'Partner Pharmacy Ltd' },
    });
    const pharmacyAdmin = await actor(Role.entity_admin, pharmacy.id);
    await db.entityMember.create({
      data: { entityId: pharmacy.id, userId: pharmacyAdmin.id, role: 'admin', status: 'active' },
    });
    await db.affiliation.create({
      data: {
        sourceEntityId: pharmacy.id,
        targetUserId: doctor.id,
        invitedByUserId: pharmacyAdmin.id,
        type: 'partner',
        status: 'active',
      },
    });

    const pharmacies = await request(app.getHttpServer())
      .get('/orders/pharmacies')
      .query({ prescriptionId: prescriptionResponse.body.id })
      .set('Cookie', patient.cookie)
      .expect(200);
    expect(pharmacies.body.items[0]).toMatchObject({ id: pharmacy.id, recommended: true });
    const order = await post('/orders', patient.cookie, {
      type: 'prescription_fulfilment',
      entityId: pharmacy.id,
      prescriptionId: prescriptionResponse.body.id,
      fulfillment: 'pickup',
    }).expect(201);
    expect(order.body.status).toBe('quote_pending');
    const quoteItems = await request(app.getHttpServer())
      .get('/orders/' + order.body.id + '/quote-items')
      .set('Cookie', pharmacyAdmin.cookie)
      .expect(200);
    expect(quoteItems.body.items[0].name).toBe('Synthetic vitamin tablet');
    const quote = await post('/orders/' + order.body.id + '/quote', pharmacyAdmin.cookie, {
      currency: 'USD',
      items: [
        {
          prescriptionItemId: quoteItems.body.items[0].prescriptionItemId,
          minorUnits: '1800',
          availability: 'in_stock',
          substitutionNotes: 'Synthetic note',
        },
      ],
    }).expect(201);
    expect(quote.body.status).toBe('quoted');
    expect(quote.body.entityName).toBeTruthy();
    expect(quote.body.quote).toMatchObject({
      status: 'quoted',
      minorUnits: '1800',
      currency: 'USD',
    });
    expect(quote.body.quote.items).toHaveLength(1);
    const accepted = await post(
      '/orders/' + order.body.id + '/accept-quote',
      patient.cookie,
      {}
    ).expect(201);
    expect(accepted.body.status).toBe('awaiting_payment');
    const paid = await post('/orders/' + order.body.id + '/pay', patient.cookie, {
      method: 'fake_single',
      currency: 'USD',
      minorUnits: '1800',
      fields: { scenario: 'success' },
    }).expect(201);
    expect(paid.body.order.status).toBe('paid');
    expect(paid.body.payment.status).toBe('succeeded');
    const savedQuote = await db.pharmacyQuote.findFirst({
      where: { orderId: order.body.id },
      include: { items: true },
    });
    expect(savedQuote).toMatchObject({ status: 'paid', amount: 1800n });
    expect(savedQuote!.items[0].substitutionNotes).not.toContain('Synthetic note');
  });

  it('keeps facility pharmacy routing disabled until platform admin approves its pharmacy licence', async () => {
    const facility = await db.entity.create({
      data: { type: 'clinic', name: 'Facility Clinic', registeredName: 'Facility Clinic Ltd' },
    });
    const admin = await actor(Role.entity_admin, facility.id);
    const applicantProfile = await db.providerProfile.create({
      data: {
        userId: admin.id,
        providerTypeId: 'facility_pharmacy_department',
        submission: {
          create: {
            status: 'submitted',
            values: { facilityName: 'Facility Clinic', licenseNumber: 'LIC-9001' },
            submittedAt: new Date(),
          },
        },
      },
      include: { submission: true },
    });
    const submissionId = applicantProfile.submission!.id;
    await post('/entities/' + facility.id + '/pharmacy-department/verification', admin.cookie, {
      submissionId,
    }).expect(201);
    expect(
      (await db.entity.findUniqueOrThrow({ where: { id: facility.id } })).pharmacyDepartmentStatus
    ).toBe('pending');
    const platform = await actor(Role.platform_admin);
    await post(
      '/verification/submissions/' + submissionId + '/approve',
      platform.cookie,
      {}
    ).expect(201);
    expect(
      (await db.entity.findUniqueOrThrow({ where: { id: facility.id } })).pharmacyDepartmentStatus
    ).toBe('approved');
    expect(await db.entityPharmacyEvent.count({ where: { entityId: facility.id } })).toBe(2);
  });
});
