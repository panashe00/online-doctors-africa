export const ehrActions = [
  'encounter.create',
  'record.read',
  'vital.read',
  'vital.create',
  'note.create',
  'attachment.create',
  'attachment.read',
  'prescription.read',
  'prescription.create',
  'grant.create',
  'grant.revoke',
] as const;
export type EhrAction = (typeof ehrActions)[number];
export type PolicyFacts = {
  role: string;
  action: string;
  ownRecord: boolean;
  treating: boolean;
  assigned: boolean;
  canPrescribe: boolean;
  isDoctor: boolean;
};
type Rule = (facts: PolicyFacts) => boolean;
const owner: Rule = (f) => f.ownRecord;
const treating: Rule = (f) => f.treating;
const assigned: Rule = (f) => f.assigned;
const doctor: Rule = (f) => f.treating && f.isDoctor;
const prescribe: Rule = (f) => f.treating && f.canPrescribe;

const rules: Record<string, Partial<Record<EhrAction, Rule>>> = {
  patient: {
    'record.read': owner,
    'vital.read': owner,
    'attachment.read': owner,
    'attachment.create': owner,
    'prescription.read': owner,
  },
  doctor_allied_health: {
    'encounter.create': treating,
    'record.read': treating,
    'vital.read': treating,
    'vital.create': doctor,
    'note.create': doctor,
    'attachment.read': treating,
    'prescription.read': treating,
    'prescription.create': prescribe,
    'grant.create': doctor,
    'grant.revoke': doctor,
  },
  nurse: { 'vital.read': assigned, 'vital.create': assigned },
};

export function allows(facts: PolicyFacts): boolean {
  if (!ehrActions.includes(facts.action as EhrAction)) return false;
  return rules[facts.role]?.[facts.action as EhrAction]?.(facts) ?? false;
}
