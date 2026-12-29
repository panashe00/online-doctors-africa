import { Module } from '@nestjs/common';
import { EhrModule } from '../ehr/ehr.module';
import { EntitiesModule } from '../entities/entities.module';
import { IdentityModule } from '../identity/identity.module';
import { PaymentsModule } from '../payments/payments.module';
import { ORDER_HANDLERS, OrderHandlerRegistry, type OrderHandler } from './order-handler';
import { BookingOrderHandler, LabRequestHandler, ProductPurchaseHandler, PrescriptionFulfilmentHandler, ServiceBookingHandler } from './order-handlers';
import { OrderPaymentSettlement } from './order-payment-settlement';
import { OrdersController } from './orders.controller';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';
import { BookingsController } from './bookings.controller';
import { BookingsRepository } from './bookings.repository';
import { BookingsService } from './bookings.service';
import { BookingJobs } from './bookings.jobs';
import { LedgerModule } from '../ledger/ledger.module';
import { ConfigModule } from '../config/config.module';

const handlers: OrderHandler[] = [
  new ServiceBookingHandler(),
  new ProductPurchaseHandler(),
  new PrescriptionFulfilmentHandler(),
  new LabRequestHandler(),
  new BookingOrderHandler('in_person_booking'),
  new BookingOrderHandler('home_visit'),
];

@Module({
  imports: [EhrModule, EntitiesModule, IdentityModule, PaymentsModule, LedgerModule, ConfigModule],
  controllers: [OrdersController, BookingsController],
  providers: [
    OrdersRepository,
    OrdersService,
    OrderPaymentSettlement,
    BookingsRepository,
    BookingsService,
    BookingJobs,
    { provide: ORDER_HANDLERS, useValue: handlers },
    { provide: OrderHandlerRegistry, inject: [ORDER_HANDLERS], useFactory: (items: readonly OrderHandler[]) => new OrderHandlerRegistry(items) },
  ],
})
export class OrdersModule {}
