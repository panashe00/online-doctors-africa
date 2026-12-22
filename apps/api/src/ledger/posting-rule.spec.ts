import { validatePosting } from './posting-rule';

describe('posting validation', () => {
  it('rejects unbalanced movements', () => {
    expect(() =>
      validatePosting('USD', [
        { accountId: 'a', currency: 'USD', amount: -100n },
        { accountId: 'b', currency: 'USD', amount: 99n },
      ])
    ).toThrow();
  });
});
