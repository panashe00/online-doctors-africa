import type { LedgerCurrency } from '../ledger/ledger.dto';

const numericCodes: Record<string, LedgerCurrency> = { '840': 'USD', '924': 'ZWG' };
export function currencyFromNumeric(code: string): LedgerCurrency {
  const currency = numericCodes[code];
  if (!currency) throw new Error('Unsupported currency code');
  return currency;
}
