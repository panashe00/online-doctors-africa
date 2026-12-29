import { createHash } from 'node:crypto';
import { PrismaClient, type LedgerCurrency } from '@prisma/client';
import { addDemoRole } from './seed-helpers';
import { Role } from '@prisma/client';

function stableId(value: string) {
  const hex = createHash('sha256')
    .update('oda-discovery:' + value)
    .digest('hex')
    .slice(0, 32)
    .split('');
  hex[12] = '4';
  hex[16] = '8';
  const s = hex.join('');
  return [s.slice(0, 8), s.slice(8, 12), s.slice(12, 16), s.slice(16, 20), s.slice(20)].join('-');
}
const specialties = [
  ['general-practice', 'General practice', 'doctor'],
  ['cardiology', 'Cardiology', 'doctor'],
  ['dermatology', 'Dermatology', 'doctor'],
  ['psychiatry', 'Psychiatry', 'psychiatrist'],
  ['physiotherapy', 'Physiotherapy', 'physiotherapist'],
  ['nutrition', 'Nutrition', 'nutritionist'],
  ['psychology', 'Psychology', 'psychologist'],
  ['pediatrics', 'Pediatrics', 'doctor'],
] as const;
const names = [
  'Amara Moyo',
  'Tariro Dube',
  'Rudo Ncube',
  'Farai Chirwa',
  'Nyasha Sibanda',
  'Tendai Mutasa',
  'Chipo Banda',
  'Kudzai Ndlovu',
  'Tinashe Zulu',
  'Rutendo Maseko',
  'Tatenda Phiri',
  'Anesu Mpofu',
  'Ropafadzo Mhlanga',
  'Vimbai Gumbo',
  'Simba Nyathi',
  'Tafadzwa Hove',
  'Lindiwe Mlambo',
  'Munyaradzi Zhou',
  'Shamiso Mavhunga',
  'Blessing Madzimure',
  'Nokuthula Dlamini',
  'Panashe Gutu',
  'Takudzwa Chikore',
  'Faith Nkomo',
  'Dumisani Ncube',
  'Precious Moyo',
  'Tawanda Nyoni',
  'Rumbidzai Sithole',
  'Prince Mutero',
  'Joyce Chuma',
  'Zanele Khumalo',
  'Memory Mupfumi',
];
export async function seedDiscovery(db: PrismaClient) {
  for (const [slug, label] of specialties) {
    await db.specialty.upsert({
      where: { slug },
      create: { id: stableId(slug), slug, label },
      update: {},
    });
  }
  const nurseEmail = 'nurse@demo.oda.test';
  const nurseUser = await db.user.upsert({ where: { email: nurseEmail }, create: { id: stableId(nurseEmail), email: nurseEmail }, update: {} });
  await addDemoRole(db, nurseUser.id, Role.nurse);
  const nurseProfile = await db.providerProfile.upsert({
    where: { userId_providerTypeId: { userId: nurseUser.id, providerTypeId: 'nurse' } },
    create: { id: stableId(nurseEmail + ':profile'), userId: nurseUser.id, providerTypeId: 'nurse' },
    update: {},
  });
  await db.verificationSubmission.upsert({ where: { profileId: nurseProfile.id }, create: { profileId: nurseProfile.id, status: 'approved', values: {}, submittedAt: new Date('2026-12-01T00:00:00Z') }, update: {} });
  const nurseSpecialty = await db.specialty.findUniqueOrThrow({ where: { slug: 'general-practice' } });
  await db.discoveryProfile.upsert({
    where: { profileId: nurseProfile.id },
    create: { profileId: nurseProfile.id, displayName: 'Nurse Demo', bio: 'Home visit nursing services for demo bookings.', specialtyId: nurseSpecialty.id, availability: 'online', formats: ['inPerson'], searchText: 'Nurse Demo home visit nursing' },
    update: { displayName: 'Nurse Demo', bio: 'Home visit nursing services for demo bookings.', availability: 'online', formats: ['inPerson'], searchText: 'Nurse Demo home visit nursing' },
  });
  const nurseServiceId = stableId(nurseEmail + ':home-visit-service');
  await db.providerService.upsert({ where: { id: nurseServiceId }, create: { id: nurseServiceId, profileId: nurseProfile.id, name: 'Home nursing visit', minorUnits: 3500n, currency: 'USD' }, update: { profileId: nurseProfile.id, name: 'Home nursing visit', minorUnits: 3500n, currency: 'USD' } });
  const demoSlotId = stableId(nurseEmail + ':demo-slot');
  const demoSlot = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await db.bookingSlot.upsert({ where: { id: demoSlotId }, create: { id: demoSlotId, providerId: nurseProfile.id, startsAt: demoSlot, endsAt: new Date(demoSlot.getTime() + 60 * 60 * 1000) }, update: { providerId: nurseProfile.id, startsAt: demoSlot, endsAt: new Date(demoSlot.getTime() + 60 * 60 * 1000) } });
  await db.$executeRaw`INSERT INTO location_pings(provider_id, location) VALUES (${nurseProfile.id}::uuid, ST_SetSRID(ST_MakePoint(31.05, -17.82), 4326)::geography)`;
  for (const [i, name] of [...names, 'Kundai Demo'].entries()) {
    const [slug, label, type] = specialties[i % specialties.length];
    const specialty = await db.specialty.findUniqueOrThrow({ where: { slug } });
    const email =
      i === names.length
        ? 'doctor_allied_health@demo.oda.test'
        : 'discovery-' + (i + 1) + '@demo.oda.test';
    const user = await db.user.upsert({
      where: { email },
      create: { id: stableId(email), email },
      update: {},
    });
    await addDemoRole(db, user.id, Role.doctor_allied_health);
    const profile = await db.providerProfile.upsert({
      where: { userId_providerTypeId: { userId: user.id, providerTypeId: type } },
      create: { id: stableId(email + ':profile'), userId: user.id, providerTypeId: type },
      update: {},
    });
    await db.verificationSubmission.upsert({
      where: { profileId: profile.id },
      create: {
        profileId: profile.id,
        status: 'approved',
        values: {},
        submittedAt: new Date('2026-12-01T00:00:00Z'),
      },
      update: {},
    });
    const languages = [['en', 'sn'], ['en', 'nd'], ['en'], ['en', 'sn', 'nd']][i % 4];
    const service = label + ' consultation';
    const displayName = type === 'doctor' || type === 'psychiatrist' ? 'Dr ' + name : name;
    const bio = 'Provides ' + label.toLowerCase() + ' consultations and follow-up care.';
    const currency: LedgerCurrency = i % 3 === 0 ? 'ZWG' : 'USD';
    if (!(await db.discoveryProfile.findUnique({ where: { profileId: profile.id } }))) {
      await db.discoveryProfile.create({
        data: {
          profileId: profile.id,
          displayName,
          bio,
          specialtyId: specialty.id,
          availability: i % 4 === 0 ? 'offline' : 'online',
          formats: i % 2 ? ['video', 'chat'] : ['video', 'audio', 'inPerson'],
          searchText: [displayName, bio, label, slug, ...languages, service].join(' '),
          languages: { create: languages.map((language) => ({ language })) },
          services: {
            create: [{ name: service, minorUnits: BigInt((20 + i * 3) * 100), currency }],
          },
        },
      });
    }
    if (i === names.length) {
      await db.discoveryProfile.update({
        where: { profileId: profile.id },
        data: { availability: 'online', formats: ['video', 'audio', 'chat'] },
      });
    }
  }
}
