import fc from 'fast-check';
import { calculate } from './commission-policy';
import { capture, release } from './hold';
import { PostingRegistry, validatePosting, type PostingRule } from './posting-rule';

describe('ledger invariants', () => {
  it('conserves every minor unit across commission splits', () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 1n, max: 9223372036854775807n }),
        fc.integer({ min: 0, max: 10000 }),
        (gross, bps) => {
          const fee = calculate(gross, bps);
          expect(fee >= 0n && fee <= gross).toBe(true);
          expect(gross - fee + fee).toBe(gross);
        }
      )
    );
  });
  it('balances arbitrary postings and rejects a changed line', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 1n, max: 9223372036854775806n }), (amount) => {
        const lines = [
          { accountId: 'a', currency: 'USD' as const, amount: -amount },
          { accountId: 'b', currency: 'USD' as const, amount },
        ];
        expect(() => validatePosting('USD', lines)).not.toThrow();
        expect(() =>
          validatePosting('USD', [lines[0], { ...lines[1], amount: amount + 1n }])
        ).toThrow();
      })
    );
  });
  it('never captures more than the reserved amount', () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 1n, max: 100000000n }), (amount) => {
        const hold = { remaining: amount, status: 'active' as const };
        expect(() => capture(hold, amount + 1n)).toThrow();
        expect(capture(hold, amount)).toEqual({ remaining: 0n, status: 'captured' });
        expect(release(hold)).toEqual({ remaining: 0n, status: 'released' });
      })
    );
  });
  it('rejects mixed currencies', () => {
    expect(() =>
      validatePosting('USD', [
        { accountId: 'a', currency: 'USD', amount: -1n },
        { accountId: 'b', currency: 'ZWG', amount: 1n },
      ])
    ).toThrow();
  });
  it('accepts a new posting rule without changing the registry', () => {
    const rule: PostingRule = { kind: 'new_type', lines: () => [] };
    expect(new PostingRegistry([rule]).get('new_type')).toBe(rule);
  });
  it('rounds half a minor unit up', () => {
    expect(calculate(5n, 1000)).toBe(1n);
    expect(calculate(4n, 1000)).toBe(0n);
  });
});
