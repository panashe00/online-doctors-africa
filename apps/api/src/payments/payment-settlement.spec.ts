import { PaymentSettlementRegistry, type PaymentSettlementHandler } from './payment-settlement';

describe('payment settlement registry', () => {
  it('dispatches succeeded payment to the registered purpose handler', async () => {
    const settled = jest.fn();
    const order: PaymentSettlementHandler = { purpose: 'order', settle: settled };
    const registry = new PaymentSettlementRegistry([order]);
    await registry.settle('order', 'order-id', 'patient-id', {} as never);
    expect(settled).toHaveBeenCalledWith('order-id', 'patient-id', {});
  });

  it('does not allow duplicate purpose handlers', () => {
    const order: PaymentSettlementHandler = { purpose: 'order', settle: async () => undefined };
    expect(() => new PaymentSettlementRegistry([order, order])).toThrow('Duplicate payment settlement');
  });
});
