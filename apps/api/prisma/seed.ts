import { PrismaClient, Role } from '@prisma/client';
import { addDemoRole } from './seed-helpers';
import { seedPaymentMethods } from './payment-seed';
import { seedLedger } from './ledger-seed';
import { seedDiscovery } from './discovery-seed';
import { seedEhr } from './ehr-seed';
import { seedVerification } from './verification-seed';

const db = new PrismaClient();
const demoRoles = Object.values(Role);
const demoEntityId = '10000000-0000-4000-8000-000000000001';
const demoPharmacyId = '10000000-0000-4000-8000-000000000002';

async function main(): Promise<void> {
  await seedVerification(db);
  await seedPaymentMethods(db);
  await seedDiscovery(db);
  const users = new Map<Role, string>();
  for (const role of demoRoles) {
    const email = `${role}@demo.oda.test`;
    const user = await db.user.upsert({ where: { email }, update: {}, create: { email } });
    users.set(role, user.id);
    await addDemoRole(db, user.id, Role.patient);
    await addDemoRole(db, user.id, role, role === Role.entity_admin ? demoEntityId : null);
  }
  await db.entity.upsert({
    where: { id: demoEntityId },
    create: { id: demoEntityId, type: 'clinic', name: 'Harare Community Clinic', registeredName: 'Harare Community Clinic Trust' },
    update: { type: 'clinic', name: 'Harare Community Clinic', registeredName: 'Harare Community Clinic Trust' },
  });
  await db.entityMember.upsert({
    where: { entityId_userId: { entityId: demoEntityId, userId: users.get(Role.entity_admin)! } },
    create: { entityId: demoEntityId, userId: users.get(Role.entity_admin)!, role: 'admin', status: 'active' },
    update: { role: 'admin', status: 'active' },
  });
  await db.entity.upsert({
    where: { id: demoPharmacyId },
    create: { id: demoPharmacyId, type: 'pharmacy', name: 'Sunshine Pharmacy', registeredName: 'Sunshine Pharmacy (Pvt) Ltd' },
    update: { type: 'pharmacy', name: 'Sunshine Pharmacy', registeredName: 'Sunshine Pharmacy (Pvt) Ltd' },
  });
  const labService = '20000000-0000-4000-8000-000000000001';
  await db.entityService.upsert({
    where: { id: labService },
    create: { id: labService, entityId: demoEntityId, name: 'Basic blood panel', description: 'Routine laboratory panel', amount: 2500n, currency: 'USD', durationMin: 20, capacity: 4 },
    update: { entityId: demoEntityId, name: 'Basic blood panel', description: 'Routine laboratory panel', amount: 2500n, currency: 'USD', durationMin: 20, capacity: 4, active: true },
  });
  const productId = '20000000-0000-4000-8000-000000000002';
  await db.product.upsert({
    where: { id: productId },
    create: { id: productId, entityId: demoPharmacyId, name: 'Bandage pack', description: 'Sterile bandages', category: 'first_aid', amount: 500n, currency: 'USD' },
    update: { entityId: demoPharmacyId, name: 'Bandage pack', description: 'Sterile bandages', category: 'first_aid', amount: 500n, currency: 'USD', active: true },
  });
  await db.inventoryItem.upsert({ where: { productId }, create: { productId, quantity: 25 }, update: { quantity: 25 } });
  await db.affiliation.upsert({
    where: { id: '30000000-0000-4000-8000-000000000001' },
    create: { id: '30000000-0000-4000-8000-000000000001', sourceEntityId: demoPharmacyId, targetUserId: users.get(Role.doctor_allied_health)!, invitedByUserId: users.get(Role.entity_admin)!, type: 'partner', status: 'active' },
    update: { status: 'active' },
  });
  await seedLedger(
    db,
    users.get(Role.patient)!,
    users.get(Role.doctor_allied_health)!,
    demoEntityId
  );
  await seedEhr(db, users.get(Role.patient)!, users.get(Role.doctor_allied_health)!);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
