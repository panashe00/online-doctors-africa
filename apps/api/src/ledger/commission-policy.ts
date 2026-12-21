export interface CommissionPolicy {
  calculate(gross: bigint, basisPoints: number): bigint;
}
export function calculate(gross: bigint, basisPoints: number): bigint {
  if (gross <= 0n || !Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints > 10000)
    throw new RangeError('Invalid commission inputs');
  return (gross * BigInt(basisPoints) + 5000n) / 10000n;
}
export class FlatCommissionPolicy implements CommissionPolicy {
  calculate = calculate;
}
export const COMMISSION_POLICY = Symbol('COMMISSION_POLICY');
