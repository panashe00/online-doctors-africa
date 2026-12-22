import type { LedgerCurrency } from '../ledger/ledger.dto';
import type { PaymentStatus } from './payment.dto';

export type PaymentContext = {
  orderReference: string;
  amount: bigint;
  currency: LedgerCurrency;
  method: string;
  scenario: string;
  createdAt: Date;
  confirmedAt: Date | null;
};
export type ProviderResult = {
  status: Exclude<PaymentStatus, 'created' | 'expired'>;
  orderReference: string;
  amount: bigint;
  currency: LedgerCurrency;
};
export type WebhookHint = { eventKey: string; orderReference: string };
export interface PaymentProvider {
  readonly id: string;
  readonly capabilities: {
    supportsAuthCapture: boolean;
    supportsPayout: boolean;
    supportedMethods: readonly string[];
  };
  initiate(context: PaymentContext, fields: Record<string, string>): Promise<ProviderResult>;
  getStatus(context: PaymentContext): Promise<ProviderResult>;
  cancel(context: PaymentContext): Promise<void>;
  parseWebhook(payload: unknown): WebhookHint;
  confirm?(context: PaymentContext): Promise<ProviderResult>;
}
export const PAYMENT_PROVIDERS = Symbol('PAYMENT_PROVIDERS');
