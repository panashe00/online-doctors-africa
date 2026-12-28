import { Module } from '@nestjs/common';
import { EhrModule } from '../ehr/ehr.module';
import { EntitiesModule } from '../entities/entities.module';
import { IdentityModule } from '../identity/identity.module';
import { PaymentsModule } from '../payments/payments.module';
import { ORDER_HANDLERS, OrderHandlerRegistry, type OrderHandler } from './order-handler';
import { LabRequestHandler, ProductPurchaseHandler, PrescriptionFulfilmentHandler, ServiceBookingHandler } from './order-handlers';
import { OrderPaymentSettlement } from './order-payment-settlement';
import { OrdersController } from './orders.controller';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';

const handlers: OrderHandler[] = [
  new ServiceBookingHandler(),
  new ProductPurchaseHandler(),
  new PrescriptionFulfilmentHandler(),
  new LabRequestHandler(),
];

@Module({
  imports: [EhrModule, EntitiesModule, IdentityModule, PaymentsModule],
  controllers: [OrdersController],
  providers: [
    OrdersRepository,
    OrdersService,
    OrderPaymentSettlement,
    { provide: ORDER_HANDLERS, useValue: handlers },
    { provide: OrderHandlerRegistry, inject: [ORDER_HANDLERS], useFactory: (items: readonly OrderHandler[]) => new OrderHandlerRegistry(items) },
  ],
})
export class OrdersModule {}
