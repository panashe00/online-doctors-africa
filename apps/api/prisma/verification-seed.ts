import { PrismaClient } from '@prisma/client';

const field = (key: string, kind = 'text', options?: string[]) => ({
  key,
  label: key,
  kind,
  required: true,
  ...(options ? { options } : {}),
});
const document = (key: string) => ({
  key,
  label: key,
  required: key !== 'photo',
  contentTypes: ['application/pdf', 'image/jpeg', 'image/png'],
  maxBytes: 10_000_000,
});
const practitioner = [
  field('licenseNumber'),
  field('yearsExperience', 'number'),
  field('qualifications', 'textarea'),
  { ...field('specialty'), required: false },
  { ...field('fee', 'money'), required: false },
  field('bio', 'textarea'),
  field('formats', 'multiselect', ['video', 'audio', 'chat', 'inPerson']),
];
export const verificationSeeds = [
  {
    id: 'doctor',
    label: 'Doctor',
    fields: practitioner,
    documents: ['license', 'identity', 'photo'],
    recommendPrescribe: true,
  },
  {
    id: 'psychiatrist',
    label: 'Psychiatrist',
    fields: practitioner,
    documents: ['license', 'identity', 'photo'],
    recommendPrescribe: true,
  },
  {
    id: 'physiotherapist',
    label: 'Physiotherapist',
    fields: practitioner,
    documents: ['license', 'identity', 'photo'],
    recommendPrescribe: false,
  },
  {
    id: 'nutritionist',
    label: 'Nutritionist',
    fields: practitioner,
    documents: ['license', 'identity', 'photo'],
    recommendPrescribe: false,
  },
  {
    id: 'psychologist',
    label: 'Psychologist',
    fields: practitioner,
    documents: ['license', 'identity', 'photo'],
    recommendPrescribe: false,
  },
  {
    id: 'nurse',
    label: 'Nurse',
    fields: [
      field('licenseNumber'),
      field('serviceArea'),
      field('services', 'textarea'),
      { ...field('fee', 'money'), required: false },
    ],
    documents: ['license', 'identity', 'photo'],
    recommendPrescribe: false,
  },
  {
    id: 'nurseAid',
    label: 'Nurse aid',
    fields: [
      field('licenseNumber'),
      field('serviceArea'),
      field('services', 'textarea'),
      { ...field('fee', 'money'), required: false },
    ],
    documents: ['license', 'identity', 'photo'],
    recommendPrescribe: false,
  },
  ...['hospital', 'clinic', 'pharmacy'].map((id) => ({
    id,
    label: id[0].toUpperCase() + id.slice(1),
    fields: [
      ...(id === 'pharmacy'
        ? [
            { ...field('deliveryRadius', 'number'), required: false },
            { ...field('pickupOnly', 'boolean'), required: false },
          ]
        : [{ ...field('departments', 'textarea'), required: false }]),
      field('facilityName'),
      field('registeredName'),
      field('registrationNumber'),
      field('address'),
      field('contactName'),
      field('contactPhone'),
      field('contactEmail'),
    ],
    documents: id === 'pharmacy' ? ['registration'] : ['registration', 'photo'],
    recommendPrescribe: false,
  })),
  {
    id: 'facility_pharmacy_department',
    label: 'Facility pharmacy department',
    fields: [field('facilityName'), field('licenseNumber')],
    documents: ['pharmacyLicense'],
    recommendPrescribe: false,
  },
];
export async function seedVerification(db: PrismaClient) {
  for (const item of verificationSeeds) {
    await db.providerType.upsert({
      where: { id: item.id },
      create: { id: item.id, label: item.label },
      update: { label: item.label },
    });
    const config = {
      fields: item.fields,
      documents: item.documents.map(document),
      recommendPrescribe: item.recommendPrescribe,
    };
    await db.verificationRequirementSet.upsert({
      where: { providerTypeId: item.id },
      create: { providerTypeId: item.id, ...config },
      update: config,
    });
  }
}
