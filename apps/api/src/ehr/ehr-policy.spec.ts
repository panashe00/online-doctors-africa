type Policy = {
  allows: (facts: {
    role: string;
    action: string;
    ownRecord: boolean;
    treating: boolean;
    assigned: boolean;
    canPrescribe: boolean;
  }) => boolean;
};
let policy: Policy | undefined;
try {
  policy = require('./ehr-policy') as Policy;
} catch {
  // The policy is introduced by the first implementation cycle.
}

const base = { ownRecord: false, treating: false, assigned: false, canPrescribe: false };
describe('EHR access policy', () => {
  test.each([
    ['patient', 'record.read', { ownRecord: true }, true],
    ['patient', 'record.read', {}, false],
    ['patient', 'note.create', { ownRecord: true }, false],
    ['patient', 'prescription.read', { ownRecord: true }, true],
    ['patient', 'attachment.create', { ownRecord: true }, true],
    ['doctor_allied_health', 'record.read', { treating: true }, true],
    ['doctor_allied_health', 'record.read', {}, false],
    ['doctor_allied_health', 'note.create', { treating: true }, true],
    ['doctor_allied_health', 'vital.create', { treating: true }, true],
    ['doctor_allied_health', 'prescription.create', { treating: true }, false],
    ['doctor_allied_health', 'prescription.create', { treating: true, canPrescribe: true }, true],
    ['doctor_allied_health', 'prescription.create', { canPrescribe: true }, false],
    ['nurse', 'vital.read', { assigned: true }, true],
    ['nurse', 'vital.create', { assigned: true }, true],
    ['nurse', 'vital.read', {}, false],
    ['nurse', 'record.read', { assigned: true }, false],
    ['nurse', 'note.create', { assigned: true }, false],
    ['nurse', 'prescription.read', { assigned: true }, false],
    ['platform_admin', 'record.read', { ownRecord: true, treating: true }, false],
    ['entity_admin', 'record.read', { treating: true }, false],
  ])('%s %s with %j', (role, action, facts, expected) => {
    expect(policy?.allows({ ...base, role, action, ...facts })).toBe(expected);
  });
});
