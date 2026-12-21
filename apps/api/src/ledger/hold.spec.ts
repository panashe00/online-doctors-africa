import { capture } from './hold';

describe('hold transitions', () => {
  it('preserves the uncaptured reservation after a partial capture', () => {
    expect(capture({ remaining: 100n, status: 'active' }, 40n)).toEqual({
      remaining: 60n,
      status: 'active',
    });
  });
});
