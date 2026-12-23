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
    'record.read',
    'vital.read',
    'vital.create',
    'note.create',
    'attachment.read',
    'prescription.read',
    'prescription.create',
    'grant.create',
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
            canPrescribe: true,
          })
        ).toBe(false);
      });
    }
  }
  test('treating doctors require the current prescribing flag', () => {
    expect(
      allows({
        role: 'doctor_allied_health',
        action: 'prescription.create',
        ownRecord: false,
        treating: true,
        assigned: false,
        canPrescribe: false,
      })
    ).toBe(false);
  });
  test('unknown actions and roles are denied', () => {
    expect(
      allows({
        role: 'patient',
        action: 'unknown',
        ownRecord: true,
        treating: true,
        assigned: true,
        canPrescribe: true,
      })
    ).toBe(false);
    expect(
      allows({
        role: 'unknown',
        action: 'record.read',
        ownRecord: true,
        treating: true,
        assigned: true,
        canPrescribe: true,
      })
    ).toBe(false);
  });
});
