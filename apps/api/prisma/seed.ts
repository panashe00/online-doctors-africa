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
