import { describe, expect, it } from 'vitest';
import { formatMoney } from '../src/oda/money-format';

describe('formatMoney', () => {
  it('formats integer minor units with the currency code', () => {
    expect(formatMoney({ minorUnits: 2400, currency: 'USD' }).replace(/\s/g, ' ')).toBe(
      'USD 24.00'
    );
    expect(formatMoney({ minorUnits: 7, currency: 'ZWG' }).replace(/\s/g, ' ')).toBe('ZWG 0.07');
  });
  it('preserves large and negative amounts exactly', () => {
    expect(
      formatMoney({ minorUnits: 900719925474099312n, currency: 'USD' }).replace(/\s/g, ' ')
    ).toBe('USD 9,007,199,254,740,993.12');
    expect(formatMoney({ minorUnits: -1, currency: 'ZWG' }).replace(/\s/g, ' ')).toBe('-ZWG 0.01');
  });
  it('rejects fractional and unsafe numeric amounts', () => {
    expect(() => formatMoney({ minorUnits: 1.5, currency: 'USD' })).toThrow();
    expect(() =>
      formatMoney({ minorUnits: Number.MAX_SAFE_INTEGER + 1, currency: 'USD' })
    ).toThrow();
  });
});
