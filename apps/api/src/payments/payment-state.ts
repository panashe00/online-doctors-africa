import type { PaymentStatus } from './payment.dto';

export const paymentTransitions: Record<PaymentStatus, readonly PaymentStatus[]> = {
  created: ['pending', 'requires_confirmation', 'succeeded', 'failed', 'cancelled', 'expired'],
  pending: ['requires_confirmation', 'succeeded', 'failed', 'cancelled', 'expired'],
  requires_confirmation: ['pending', 'succeeded', 'failed', 'cancelled', 'expired'],
  succeeded: [],
  failed: [],
  cancelled: [],
  expired: [],
};

export function transition(from: PaymentStatus, to: PaymentStatus): PaymentStatus {
  if (from === to || paymentTransitions[from].includes(to)) return to;
  throw new Error('Illegal payment transition');
}

export function isTerminal(status: PaymentStatus): boolean {
  return paymentTransitions[status].length === 0;
}
