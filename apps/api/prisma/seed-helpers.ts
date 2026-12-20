import { PrismaClient, Role } from '@prisma/client';

export async function addDemoRole(
  db: PrismaClient,
  userId: string,
  role: Role,
  entityId: string | null = null
) {
  const existing = await db.userRole.findFirst({ where: { userId, role, entityId } });
  if (existing) {
    await db.userRole.update({ where: { id: existing.id }, data: { status: 'active' } });
  } else {
    await db.userRole.create({ data: { userId, role, entityId, status: 'active' } });
  }
}

export async function addDemoRoleForEmail(email: string, role: Role) {
  const db = new PrismaClient();
  try {
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    await addDemoRole(db, user.id, role);
  } finally {
    await db.$disconnect();
  }
}
