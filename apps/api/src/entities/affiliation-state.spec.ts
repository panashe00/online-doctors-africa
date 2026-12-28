import { transitionAffiliation } from './affiliation-state';

describe('affiliation transitions', () => {
  it('allows invite acceptance or decline', () => {
    expect(transitionAffiliation('pending', 'accept')).toBe('active');
    expect(transitionAffiliation('pending', 'decline')).toBe('declined');
  });

  it('rejects responses after the invitation is resolved', () => {
    expect(() => transitionAffiliation('active', 'decline')).toThrow(
      'Illegal affiliation transition'
    );
  });
});
