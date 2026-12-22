import { calculate } from './commission-policy';

describe('flat commission', () => {
  it('takes 10 percent in minor units', () => {
    expect(calculate(10000n, 1000)).toBe(1000n);
  });
});

import { CommissionRegistry } from './commission-policy';

it('selects a registered commission policy for a provider type', () => {
  const fallback = { calculate };
  const override = { providerTypeId: 'specialist', calculate: () => 25n };
  const registry = new CommissionRegistry(fallback, [override]);
  expect(registry.forType('specialist').calculate(1000n, 1000)).toBe(25n);
  expect(registry.forType('doctor').calculate(1000n, 1000)).toBe(100n);
});
