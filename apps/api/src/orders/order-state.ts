export const orderStatuses = [
  'draft',
  'quote_pending',
  'quoted',
  'awaiting_payment',
  'paid',
  'confirmed',
  'preparing',
  'ready',
  'dispatched',
  'delivered',
  'declined',
  'cancelled',
  'failed',
  'requested',
  'accepted',
  'en_route',
  'arrival_verified',
  'in_progress',
  'completed',
  'payment_expired',
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

const transitions: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  draft: ['quote_pending', 'awaiting_payment', 'cancelled'],
  quote_pending: ['quoted', 'declined', 'cancelled'],
  quoted: ['awaiting_payment', 'declined', 'cancelled'],
  awaiting_payment: ['paid', 'failed', 'cancelled'],
  paid: ['confirmed', 'preparing', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['dispatched', 'delivered', 'cancelled'],
  dispatched: ['delivered'],
  delivered: [],
  declined: [],
  cancelled: [],
  failed: ['awaiting_payment', 'cancelled'],
  requested: ['accepted', 'declined', 'cancelled'],
  accepted: ['awaiting_payment', 'en_route', 'declined', 'cancelled', 'payment_expired'],
  en_route: ['arrival_verified', 'cancelled'],
  arrival_verified: ['in_progress'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  payment_expired: [],
};

export function transitionOrder(current: OrderStatus, next: OrderStatus): OrderStatus {
  if (!transitions[current]?.includes(next)) throw new Error('Illegal order transition');
  return next;
}
