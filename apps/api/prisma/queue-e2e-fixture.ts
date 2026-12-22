import { PrismaClient, Role } from '@prisma/client';
import { randomUUID } from 'node:crypto';

export async function createQueueDoctor() {
  const db = new PrismaClient();
  try {
    const suffix = randomUUID();
    const email = 'queue-doctor-' + suffix + '@example.test';
    const name = 'Queue Doctor ' + suffix;
    const specialty = await db.specialty.findFirstOrThrow();
    const user = await db.user.create({
      data: {
        email,
        roles: { create: [{ role: Role.patient }, { role: Role.doctor_allied_health }] },
      },
    });
    const profile = await db.providerProfile.create({
      data: {
        userId: user.id,
        providerTypeId: 'doctor',
        submission: { create: { status: 'approved', values: {} } },
        discoveryProfile: {
          create: {
            displayName: name,
            bio: '',
            specialtyId: specialty.id,
            availability: 'online',
            formats: ['video', 'audio', 'chat'],
            searchText: name,
            services: { create: { name: 'Consultation', minorUnits: 1000n, currency: 'USD' } },
          },
        },
      },
    });
    return { email, name, profileId: profile.id };
  } finally {
    await db.$disconnect();
  }
}
