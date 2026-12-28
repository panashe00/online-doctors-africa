import type { Prisma } from '@prisma/client';

export const PAYMENT_SETTLEMENT_HANDLERS = Symbol('PAYMENT_SETTLEMENT_HANDLERS');
export interface PaymentSettlementHandler {
  readonly purpose: string;
  settle(reference: string, ownerId: string, tx: Prisma.TransactionClient): Promise<void>;
}

export class PaymentSettlementRegistry {
  private readonly handlers = new Map<string, PaymentSettlementHandler>();
  constructor(handlers: readonly PaymentSettlementHandler[]) {
    for (const handler of handlers) this.register(handler);
  }
  register(handler: PaymentSettlementHandler) {
    if (this.handlers.has(handler.purpose)) throw new Error('Duplicate payment settlement');
    this.handlers.set(handler.purpose, handler);
  }
  settle(purpose: string, reference: string, ownerId: string, tx: Prisma.TransactionClient) {
    const handler = this.handlers.get(purpose);
    if (!handler) throw new Error('Payment settlement not registered');
    return handler.settle(reference, ownerId, tx);
  }
}
