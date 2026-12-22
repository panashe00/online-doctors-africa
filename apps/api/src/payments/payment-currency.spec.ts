import { currencyFromNumeric } from './payment-currency';
describe('numeric currency codes', () => {
  it('maps supported codes and rejects unknown codes', () => {
    expect(currencyFromNumeric('840')).toBe('USD');
    expect(currencyFromNumeric('924')).toBe('ZWG');
    expect(() => currencyFromNumeric('999')).toThrow();
  });
});
