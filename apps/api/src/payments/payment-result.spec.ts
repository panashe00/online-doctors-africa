import type { PaymentContext } from './payment-provider';
import { verifyPaymentResult } from './payment-result';

const context: PaymentContext = {
  orderReference: 'reference',
  amount: 1250n,
  currency: 'USD',
  method: 'fake_single',
  scenario: 'success',
  createdAt: new Date(),
  confirmedAt: null,
};
describe('provider result verification', () => {
  it('rejects a successful status with a different amount', () => {
    expect(() =>
      verifyPaymentResult(context, {
        status: 'succeeded',
        orderReference: 'reference',
        amount: 100n,
        currency: 'USD',
      })
    ).toThrow();
  });
  it('rejects a successful status for another reference or currency', () => {
    expect(() =>
      verifyPaymentResult(context, {
        status: 'succeeded',
        orderReference: 'other',
        amount: 1250n,
        currency: 'USD',
      })
    ).toThrow();
    expect(() =>
      verifyPaymentResult(context, {
        status: 'succeeded',
        orderReference: 'reference',
        amount: 1250n,
        currency: 'ZWG',
      })
    ).toThrow();
  });
});
