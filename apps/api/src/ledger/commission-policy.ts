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

export interface ProviderCommissionPolicy extends CommissionPolicy {
  readonly providerTypeId: string;
}
export const COMMISSION_POLICIES = Symbol('COMMISSION_POLICIES');
export class CommissionRegistry {
  private readonly overrides: Map<string, ProviderCommissionPolicy>;
  constructor(
    private readonly fallback: CommissionPolicy,
    policies: readonly ProviderCommissionPolicy[]
  ) {
    this.overrides = new Map(policies.map((policy) => [policy.providerTypeId, policy]));
    if (this.overrides.size !== policies.length) throw new Error('Duplicate commission policy');
  }
  forType(type: string): CommissionPolicy {
    return this.overrides.get(type) ?? this.fallback;
  }
}
