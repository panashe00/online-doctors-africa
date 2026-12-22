import { Injectable, Inject, ServiceUnavailableException } from '@nestjs/common';
import { PAYMENT_PROVIDERS, type PaymentProvider } from './payment-provider';

@Injectable()
export class ProviderRegistry {
  private readonly providers = new Map<string, PaymentProvider>();
  constructor(@Inject(PAYMENT_PROVIDERS) providers: PaymentProvider[]) {
    for (const provider of providers) {
      if (this.providers.has(provider.id)) throw new Error('Duplicate payment provider');
      this.providers.set(provider.id, provider);
    }
  }
  get(id: string): PaymentProvider {
    const provider = this.providers.get(id);
    if (!provider) throw new ServiceUnavailableException('Payment provider unavailable');
    return provider;
  }
  has(id: string) {
    return this.providers.has(id);
  }
}
