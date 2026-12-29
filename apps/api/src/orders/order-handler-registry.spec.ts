import { OrderHandlerRegistry, type OrderHandler } from './order-handler';

describe('OrderHandlerRegistry', () => {
  it('resolves any registered order type without branching in order core', () => {
    const labHandler: OrderHandler = {
      type: 'lab_request',
      create: async () => ({ status: 'quote_pending', amount: 0n, currency: 'USD', items: [] }),
      quote: () => ({ status: 'quoted' }),
      afterPayment: async () => undefined,
    };
    const registry = new OrderHandlerRegistry([labHandler]);
    expect(registry.forType('lab_request')).toBe(labHandler);
  });

  it('rejects duplicate and missing handlers explicitly', () => {
    const handler: OrderHandler = {
      type: 'service_booking',
      create: async () => ({ status: 'awaiting_payment', amount: 0n, currency: 'USD', items: [] }),
      quote: () => ({ status: 'quoted' }),
      afterPayment: async () => undefined,
    };
    expect(() => new OrderHandlerRegistry([handler, handler])).toThrow('Duplicate order handler');
    expect(() => new OrderHandlerRegistry([]).forType('service_booking')).toThrow(
      'Order handler not registered'
    );
  });
});
