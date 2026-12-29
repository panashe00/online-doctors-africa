import { OrderHandlerRegistry, type OrderHandler } from './order-handler';
import { transitionOrder } from './order-state';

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

  it('registers booking orders through the same extensible order handler registry', () => {
    const bookingHandler: OrderHandler = {
      type: 'in_person_booking',
      create: async () => ({ status: 'requested', amount: 100n, currency: 'USD', items: [] }),
      quote: () => ({ status: 'quoted' }),
      afterPayment: async () => undefined,
    };
    const registry = new OrderHandlerRegistry([bookingHandler]);
    expect(registry.forType('in_person_booking')).toBe(bookingHandler);
  });

  it('supports the accepted in-person order transition', () => {
    expect(transitionOrder('requested' as never, 'accepted' as never)).toBe('accepted');
  });
});
