export type AffiliationStatus = 'pending' | 'active' | 'declined' | 'revoked';
export type AffiliationAction = 'accept' | 'decline' | 'revoke';

const transitions: Record<AffiliationStatus, Partial<Record<AffiliationAction, AffiliationStatus>>> = {
  pending: { accept: 'active', decline: 'declined', revoke: 'revoked' },
  active: { revoke: 'revoked' },
  declined: {},
  revoked: {},
};

export function transitionAffiliation(
  current: AffiliationStatus,
  action: AffiliationAction
): AffiliationStatus {
  const next = transitions[current][action];
  if (!next) throw new Error('Illegal affiliation transition');
  return next;
}
