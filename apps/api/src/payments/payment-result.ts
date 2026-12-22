import type { PaymentContext, ProviderResult } from './payment-provider';

export function verifyPaymentResult(context: PaymentContext, result: ProviderResult): void {
  if (result.status !== 'succeeded') return;
  if (
    result.orderReference !== context.orderReference ||
    result.amount !== context.amount ||
    result.currency !== context.currency
  )
    throw new Error('Provider payment details do not match the intent');
}
