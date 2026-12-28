export type PharmacyDepartmentStatus = 'none' | 'pending' | 'approved' | 'rejected' | 'revoked';
export type PharmacyDepartmentAction = 'submit' | 'approve' | 'reject' | 'revoke';
const transitions: Record<PharmacyDepartmentStatus, Partial<Record<PharmacyDepartmentAction, PharmacyDepartmentStatus>>> = {
  none: { submit: 'pending' },
  pending: { approve: 'approved', reject: 'rejected' },
  approved: { revoke: 'revoked' },
  rejected: { submit: 'pending' },
  revoked: { submit: 'pending' },
};
export function transitionPharmacyDepartment(current: PharmacyDepartmentStatus, action: PharmacyDepartmentAction) {
  const next = transitions[current][action];
  if (!next) throw new Error('Illegal pharmacy verification transition');
  return next;
}
