import { PrismaClient, Role } from '@prisma/client';
import { addDemoRole } from './seed-helpers';
import { seedVerification } from './verification-seed';

const db = new PrismaClient();
const demoRoles = Object.values(Role);
const demoEntityId = '10000000-0000-4000-8000-000000000001';

async function main(): Promise<void> {
  await seedVerification(db);
  for (const role of demoRoles) {
    const email = `${role}@demo.oda.test`;
    const user = await db.user.upsert({ where: { email }, update: {}, create: { email } });
    await addDemoRole(db, user.id, Role.patient);
    await addDemoRole(db, user.id, role, role === Role.entity_admin ? demoEntityId : null);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
