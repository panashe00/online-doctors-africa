import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import type {
  PaymentContext,
  PaymentProvider,
  ProviderResult,
  WebhookHint,
} from './payment-provider';

const webhookSchema = z.object({
  eventKey: z
    .string()
    .min(1)
    .max(128)
    .regex(/^[a-zA-Z0-9_-]+$/),
  orderReference: z.string().uuid(),
});

export class FakeProvider implements PaymentProvider {
  readonly id = 'fake';
  readonly capabilities = {
    supportsAuthCapture: false,
    supportsPayout: false,
    supportedMethods: ['fake_single', 'fake_confirm'],
  };

  private result(context: PaymentContext, status: ProviderResult['status']): ProviderResult {
    return {
      status,
      orderReference: context.orderReference,
      amount: context.amount,
      currency: context.currency,
    };
  }
  async initiate(
    context: PaymentContext,
    _fields: Record<string, string>
  ): Promise<ProviderResult> {
    if (context.scenario === 'delayed_success') return this.result(context, 'pending');
    return this.getStatus(context);
  }
  async getStatus(context: PaymentContext): Promise<ProviderResult> {
    if (context.scenario === 'failure') return this.result(context, 'failed');
    if (context.scenario === 'timeout') return this.result(context, 'pending');
    if (context.scenario === 'delayed_success' && Date.now() - context.createdAt.getTime() < 2000)
      return this.result(context, 'pending');
    if (context.method === 'fake_confirm' || context.scenario === 'pending_confirmation') {
      if (!context.confirmedAt) return this.result(context, 'requires_confirmation');
    }
    return this.result(context, 'succeeded');
  }
  async confirm(context: PaymentContext): Promise<ProviderResult> {
    return this.getStatus(context);
  }
  async cancel(_context: PaymentContext): Promise<void> {}
  parseWebhook(payload: unknown): WebhookHint {
    const result = webhookSchema.safeParse(payload);
    if (!result.success) throw new BadRequestException('Invalid webhook');
    return result.data;
  }
}
