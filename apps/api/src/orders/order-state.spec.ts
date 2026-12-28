import { transitionOrder } from './order-state';

describe('order transitions', () => {
  it('allows a paid order to move through fulfillment and delivery', () => {
    expect(transitionOrder('paid', 'preparing')).toBe('preparing');
    expect(transitionOrder('preparing', 'ready')).toBe('ready');
    expect(transitionOrder('ready', 'dispatched')).toBe('dispatched');
    expect(transitionOrder('dispatched', 'delivered')).toBe('delivered');
  });

  it('rejects fulfillment before payment', () => {
    expect(() => transitionOrder('quoted', 'preparing')).toThrow('Illegal order transition');
  });

  it('rejects terminal state changes', () => {
    expect(() => transitionOrder('delivered', 'cancelled')).toThrow('Illegal order transition');
  });
});
