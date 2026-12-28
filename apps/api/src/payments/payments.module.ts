import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LedgerModule } from '../ledger/ledger.module';
import { IdentityModule } from '../identity/identity.module';
import { FakeProvider } from './fake-provider';
import { PaymentMethods } from './payment-methods';
import { PaymentPayload } from './payment-payload';
import { PAYMENT_PROVIDERS, type PaymentProvider } from './payment-provider';
import { ProviderRegistry } from './provider-registry';
import { PaymentsController } from './payments.controller';
import { PaymentJobs } from './payments.jobs';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { PAYMENT_SETTLEMENT_HANDLERS, PaymentSettlementRegistry, type PaymentSettlementHandler } from './payment-settlement';

@Module({
  imports: [LedgerModule, IdentityModule],
  controllers: [PaymentsController],
  providers: [
    PaymentsRepository,
    PaymentsService,
    { provide: PAYMENT_SETTLEMENT_HANDLERS, useValue: [] },
    {
      provide: PaymentSettlementRegistry,
      inject: [PAYMENT_SETTLEMENT_HANDLERS],
      useFactory: (handlers: readonly PaymentSettlementHandler[]) => new PaymentSettlementRegistry(handlers),
    },
    PaymentMethods,
    PaymentPayload,
    ProviderRegistry,
    PaymentJobs,
    FakeProvider,
    {
      provide: PAYMENT_PROVIDERS,
      inject: [ConfigService, FakeProvider],
      useFactory: (config: ConfigService, fake: FakeProvider): PaymentProvider[] =>
        config.get('NODE_ENV') === 'production' ? [] : [fake],
    },
  ],
  exports: [PaymentsService, PaymentSettlementRegistry],
})
export class PaymentsModule {}
