import { allows, ehrActions } from './ehr-policy';

const permitted: Record<string, readonly string[]> = {
  patient: [
    'record.read',
    'vital.read',
    'attachment.read',
    'attachment.create',
    'prescription.read',
  ],
  doctor_allied_health: [
    'encounter.create',
    'record.read',
    'vital.read',
    'vital.create',
    'note.create',
    'attachment.read',
    'prescription.read',
    'prescription.create',
    'grant.create',
    'grant.revoke',
  ],
  nurse: ['vital.read', 'vital.create'],
  entity_admin: [],
  platform_admin: [],
};
describe('EHR authorization matrix', () => {
  for (const [role, actions] of Object.entries(permitted)) {
    for (const action of ehrActions) {
      test(role + ' ' + action, () => {
        expect(
          allows({
            role,
            action,
            ownRecord: true,
            treating: true,
            assigned: true,
            isDoctor: true,
            canPrescribe: true,
          })
        ).toBe(actions.includes(action));
        expect(
          allows({
            role,
            action,
            ownRecord: false,
            treating: false,
            assigned: false,
            isDoctor: true,
            canPrescribe: true,
          })
        ).toBe(false);
      });
    }
  }
  test('prescribing requires the current flag', () => {
    expect(
      allows({
        role: 'doctor_allied_health',
        action: 'prescription.create',
        ownRecord: false,
        treating: true,
        assigned: false,
        isDoctor: true,
        canPrescribe: false,
      })
    ).toBe(false);
  });
  test('unknown actions and roles are denied', () => {
    const facts = {
      ownRecord: true,
      treating: true,
      assigned: true,
      isDoctor: true,
      canPrescribe: true,
    };
    expect(allows({ ...facts, role: 'patient', action: 'unknown' })).toBe(false);
    expect(allows({ ...facts, role: 'unknown', action: 'record.read' })).toBe(false);
  });
  test('a treating allied professional cannot write doctor clinical entries or assign nurses', () => {
    const facts = {
      role: 'doctor_allied_health',
      ownRecord: false,
      treating: true,
      assigned: false,
      canPrescribe: true,
      isDoctor: false,
    };
    for (const action of ['note.create', 'vital.create', 'grant.create', 'grant.revoke'])
      expect(allows({ ...facts, action })).toBe(false);
    expect(allows({ ...facts, action: 'record.read' })).toBe(true);
    expect(allows({ ...facts, action: 'prescription.create' })).toBe(true);
  });
});
