import { reserveSlot, transitionBooking } from './booking-state';

describe('booking transitions', () => {
  it('requires provider acceptance before an in-person payment window', () => {
    expect(transitionBooking('requested', 'accepted')).toBe('accepted');
    expect(transitionBooking('accepted', 'awaiting_payment')).toBe('awaiting_payment');
    expect(() => transitionBooking('requested', 'awaiting_payment')).toThrow('Illegal booking transition');
  });

  it('expires an accepted appointment when the payment window ends', () => {
    expect(transitionBooking('accepted', 'payment_expired')).toBe('payment_expired');
  });

  it('requires arrival code verification before a nurse visit starts', () => {
    expect(transitionBooking('en_route', 'arrival_verified')).toBe('arrival_verified');
    expect(transitionBooking('arrival_verified', 'in_progress')).toBe('in_progress');
    expect(() => transitionBooking('en_route', 'completed')).toThrow('Illegal booking transition');
  });

  it('limits concurrent slot claims to the slot capacity', () => {
    expect(reserveSlot(1, 0, 2)).toEqual({ accepted: 1, rejected: 1 });
    expect(reserveSlot(2, 1, 3)).toEqual({ accepted: 1, rejected: 2 });
  });
});
