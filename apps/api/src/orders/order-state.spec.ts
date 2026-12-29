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

  it('moves an in-person request through acceptance, payment and confirmation', () => {
    expect(transitionOrder('requested', 'accepted')).toBe('accepted');
    expect(transitionOrder('accepted', 'awaiting_payment')).toBe('awaiting_payment');
    expect(transitionOrder('paid', 'confirmed')).toBe('confirmed');
  });

  it('expires an accepted in-person booking after the payment grace window', () => {
    expect(transitionOrder('accepted', 'payment_expired')).toBe('payment_expired');
    expect(() => transitionOrder('payment_expired', 'confirmed')).toThrow(
      'Illegal order transition'
    );
  });

  it('requires arrival verification before a home visit can start', () => {
    expect(transitionOrder('en_route', 'arrival_verified')).toBe('arrival_verified');
    expect(transitionOrder('arrival_verified', 'in_progress')).toBe('in_progress');
    expect(() => transitionOrder('en_route', 'completed')).toThrow('Illegal order transition');
  });
});
