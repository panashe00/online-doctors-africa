export type Currency = 'USD' | 'ZWG';
export type MoneyValue = { minorUnits: number | bigint; currency: Currency };

// Both supported ISO currencies have two minor-unit digits.
export function formatMoney({ minorUnits, currency }: MoneyValue, locale = 'en-US'): string {
  if (typeof minorUnits === 'number' && !Number.isSafeInteger(minorUnits)) {
    throw new RangeError('Money must be a safe integer or bigint in minor units.');
  }
  if (currency !== 'USD' && currency !== 'ZWG') throw new RangeError('Unsupported currency.');
  const amount = BigInt(minorUnits);
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const whole = absolute / 100n;
  const remainder = absolute % 100n;
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const fraction = new Intl.NumberFormat(locale, {
    useGrouping: false,
    minimumIntegerDigits: 2,
  }).format(remainder);
  // Use a negative integer to preserve the sign for amounts between -1 and 0.
  const signedWhole = negative ? -(whole || 1n) : whole;
  return formatter
    .formatToParts(signedWhole)
    .map((part) => {
      if (part.type === 'fraction') return fraction;
      if (negative && whole === 0n && part.type === 'integer') {
        return new Intl.NumberFormat(locale, { useGrouping: false }).format(0n);
      }
      return part.value;
    })
    .join('');
}
