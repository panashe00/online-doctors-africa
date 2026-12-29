import type { OrderStatus } from '@prisma/client';

const allowed: Readonly<Record<string, readonly string[]>> = {
  requested: ['accepted', 'declined', 'cancelled'],
  accepted: ['awaiting_payment', 'en_route', 'declined', 'cancelled', 'payment_expired'],
  en_route: ['arrival_verified', 'cancelled'],
  arrival_verified: ['in_progress'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  declined: [],
  cancelled: [],
  payment_expired: [],
};

export function transitionBooking(current: string, next: string): OrderStatus {
  if (!allowed[current]?.includes(next)) throw new Error('Illegal booking transition');
  return next as OrderStatus;
}

export function reserveSlot(capacity: number, occupied: number, concurrentClaims: number) {
  if (![capacity, occupied, concurrentClaims].every(Number.isInteger) || capacity < 1 || occupied < 0 || concurrentClaims < 0)
    throw new Error('Invalid slot capacity');
  const accepted = Math.min(Math.max(capacity - occupied, 0), concurrentClaims);
  return { accepted, rejected: concurrentClaims - accepted };
}
