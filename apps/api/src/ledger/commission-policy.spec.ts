import { calculate } from './commission-policy';

describe('flat commission', () => {
  it('takes 10 percent in minor units', () => {
    expect(calculate(10000n, 1000)).toBe(1000n);
  });
});
