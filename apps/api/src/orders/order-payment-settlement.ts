import { Injectable, OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PaymentSettlementRegistry, type PaymentSettlementHandler } from '../payments/payment-settlement';
import { OrdersService } from './orders.service';

@Injectable()
export class OrderPaymentSettlement implements PaymentSettlementHandler, OnModuleInit {
  readonly purpose = 'order';
  constructor(private readonly registry: PaymentSettlementRegistry, private readonly orders: OrdersService) {}
  onModuleInit() {
    this.registry.register(this);
  }
  settle(reference: string, ownerId: string, tx: Prisma.TransactionClient) {
    return this.orders.settlePayment(reference, ownerId, tx);
  }
}
