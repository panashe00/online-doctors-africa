import { INestApplication } from '@nestjs/common';
import { Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';
import { TokenService } from '../src/identity/token.service';
import { LedgerService } from '../src/ledger/ledger.service';

describe('bookings (integration)', () => {
  let app: INestApplication;
  let db: PrismaService;
  const origin = 'http://127.0.0.1:3000';
  beforeAll(async () => { ({ app } = await createApp()); await app.init(); db = app.get(PrismaService); });
  afterAll(async () => app?.close());
  async function actor(role: Role) {
    const user = await db.user.create({ data: { email: `${randomUUID()}@example.test` } });
    await db.userRole.create({ data: { userId: user.id, role } });
    const session = await db.session.create({ data: { userId: user.id, activeRole: role, expiresAt: new Date(Date.now() + 3600000) } });
    return { id: user.id, cookie: 'oda_access=' + app.get(TokenService).issue({ userId: user.id, sessionId: session.id, role, entityId: null }) };
  }
  function post(path: string, cookie: string, body: object, key = randomUUID()) {
    return request(app.getHttpServer()).post(path).set('Cookie', cookie).set('Origin', origin).set('Idempotency-Key', key).send(body);
  }
  async function nurse() {
    const user = await actor(Role.nurse);
    const profile = await db.providerProfile.create({ data: { userId: user.id, providerTypeId: 'nurse', submission: { create: { status: 'approved', values: {} } } } });
    const specialty = await db.specialty.create({ data: { slug: randomUUID(), label: 'Synthetic home care' } });
    await db.discoveryProfile.create({ data: { profileId: profile.id, displayName: 'Synthetic nurse', bio: 'Synthetic test profile', specialtyId: specialty.id, searchText: 'Synthetic nurse home visit nursing' } });
    const service = await db.providerService.create({ data: { profileId: profile.id, name: 'Home visit', minorUnits: 500n, currency: 'USD' } });
    return { ...user, profileId: profile.id, serviceId: service.id };
  }
  async function fund(patientId: string) {
    await app.get(LedgerService).topUp({ actor: patientId, key: randomUUID() }, patientId, { amount: 3000n, currency: 'USD' }, 'Synthetic booking test funding');
  }

  it('allows only one provider to claim a requested capacity-one appointment slot', async () => {
    const patientA = await actor(Role.patient); const patientB = await actor(Role.patient); const provider = await nurse();
    const slot = await db.bookingSlot.create({ data: { providerId: provider.profileId, startsAt: new Date(Date.now() + 86400000), endsAt: new Date(Date.now() + 90000000) } });
    const body = { kind: 'in_person', providerId: provider.profileId, serviceId: provider.serviceId, slotId: slot.id };
    const first = await post('/bookings', patientA.cookie, body).expect(201);
    const second = await post('/bookings', patientB.cookie, body).expect(201);
    const claims = await Promise.allSettled([
      post(`/bookings/${first.body.id}/accept`, provider.cookie, {}).then((r) => r.status),
      post(`/bookings/${second.body.id}/accept`, provider.cookie, {}).then((r) => r.status),
    ]);
    const responses = claims.filter((item): item is PromiseFulfilledResult<number> => item.status === 'fulfilled').map((item) => item.value).sort();
    expect(responses).toEqual([201, 409]);
    const confirmed = await db.booking.findMany({ where: { requestedSlotId: slot.id, slotId: slot.id } });
    expect(confirmed).toHaveLength(1);
  });

  it('holds wallet funds on a home visit request, masks the location, and captures only after completion', async () => {
    const patient = await actor(Role.patient); const provider = await nurse(); await fund(patient.id);
    const created = await post('/bookings', patient.cookie, { kind: 'home_visit', providerId: provider.profileId, serviceId: provider.serviceId, exactAddress: '44 Synthetic Lane', maskedArea: 'Central district', latitude: -17.82, longitude: 31.05 }).expect(201);
    expect(created.body.arrivalCode).toMatch(/^\d{6}$/);
    expect(created.body.exactAddress).toBe('44 Synthetic Lane');
    const hidden = await request(app.getHttpServer()).get(`/bookings/${created.body.id}`).set('Cookie', provider.cookie).expect(200);
    expect(hidden.body.maskedArea).toBe('Central district'); expect(hidden.body.exactAddress).toBeUndefined();
    const held = await app.get(LedgerService).view(patient.id, 'patient');
    expect(held.balances.find((row) => row.currency === 'USD')?.held).toBe('500');
    await post(`/bookings/${created.body.id}/accept`, provider.cookie, {}).expect(201);
    const accepted = await request(app.getHttpServer()).get(`/bookings/${created.body.id}`).set('Cookie', provider.cookie).expect(200);
    expect(accepted.body.exactAddress).toBe('44 Synthetic Lane');
    await post(`/bookings/${created.body.id}/en-route`, provider.cookie, {}).expect(201);
    await post(`/bookings/${created.body.id}/arrival`, provider.cookie, { code: created.body.arrivalCode }).expect(201);
    await post(`/bookings/${created.body.id}/start`, provider.cookie, {}).expect(201);
    await post(`/bookings/${created.body.id}/complete`, provider.cookie, {}).expect(201);
    const after = await app.get(LedgerService).view(patient.id, 'patient');
    expect(after.balances.find((row) => row.currency === 'USD')?.held).toBe('0');
    expect(await db.ledgerEarning.count({ where: { patientId: patient.id, gross: 500n } })).toBe(1);
  });

  it('releases the home visit hold after a nurse declines', async () => {
    const patient = await actor(Role.patient); const provider = await nurse(); await fund(patient.id);
    const created = await post('/bookings', patient.cookie, { kind: 'home_visit', providerId: provider.profileId, serviceId: provider.serviceId, exactAddress: '7 Test Road', maskedArea: 'West district', latitude: -17.8, longitude: 31.0 }).expect(201);
    await post(`/bookings/${created.body.id}/decline`, provider.cookie, {}).expect(201);
    const wallet = await app.get(LedgerService).view(patient.id, 'patient');
    expect(wallet.balances.find((row) => row.currency === 'USD')?.held).toBe('0');
  });

  it('releases an accepted in-person slot when its payment grace window expires', async () => {
    const patient = await actor(Role.patient); const provider = await nurse();
    const slot = await db.bookingSlot.create({ data: { providerId: provider.profileId, startsAt: new Date(Date.now() + 86400000), endsAt: new Date(Date.now() + 90000000) } });
    const created = await post('/bookings', patient.cookie, { kind: 'in_person', providerId: provider.profileId, serviceId: provider.serviceId, slotId: slot.id }).expect(201);
    await post(`/bookings/${created.body.id}/accept`, provider.cookie, {}).expect(201);
    await db.booking.update({ where: { id: created.body.id }, data: { paymentDeadline: new Date(Date.now() - 1000) } });
    await app.get((await import('../src/orders/bookings.service')).BookingsService).expirePaymentWindows();
    const booking = await db.booking.findUniqueOrThrow({ where: { id: created.body.id } });
    expect(booking.status).toBe('payment_expired'); expect(booking.slotId).toBeNull();
  });

  it('confirms an accepted in-person booking after successful payment', async () => {
    const patient = await actor(Role.patient); const provider = await nurse();
    const slot = await db.bookingSlot.create({ data: { providerId: provider.profileId, startsAt: new Date(Date.now() + 86400000), endsAt: new Date(Date.now() + 90000000) } });
    const created = await post('/bookings', patient.cookie, { kind: 'in_person', providerId: provider.profileId, serviceId: provider.serviceId, slotId: slot.id }).expect(201);
    await post(`/bookings/${created.body.id}/accept`, provider.cookie, {}).expect(201);
    const paid = await post(`/orders/${created.body.orderId}/pay`, patient.cookie, { method: 'fake_single', currency: 'USD', minorUnits: '500', fields: { scenario: 'success' } }).expect(201);
    expect(paid.body.order.status).toBe('confirmed');
    expect((await db.booking.findUniqueOrThrow({ where: { id: created.body.id } })).status).toBe('confirmed');
  });

  it('returns the nearest seeded nurse from a spatial location ping', async () => {
    const patient = await actor(Role.patient); const provider = await nurse();
    await post('/bookings/availability-location', provider.cookie, { latitude: 45.0001, longitude: 90.0001 }).expect(201);
    const nearest = await request(app.getHttpServer()).get('/bookings/nearest?latitude=45&longitude=90&radiusMeters=100').set('Cookie', patient.cookie).expect(200);
    expect(nearest.body.items[0].providerId).toBe(provider.profileId);
  });
  it('includes approved nurses in patient provider discovery for booking', async () => {
    const patient = await actor(Role.patient); const provider = await nurse();
    const result = await request(app.getHttpServer()).get('/discovery/providers?q=Synthetic%20nurse').set('Cookie', patient.cookie).expect(200);
    expect(result.body.items.some((item: { id: string }) => item.id === provider.profileId)).toBe(true);
  });
});
