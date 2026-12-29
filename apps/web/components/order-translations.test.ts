import { describe, expect, it } from 'vitest';
import messages from '../messages/en.json';

describe('Stage 8 translations', () => {
  it('contains every pharmacy quote and payment empty-state label used by the order screen', () => {
    expect(messages.orders).toMatchObject({
      quoteItem: expect.any(String),
      availability_in_stock: expect.any(String),
      availability_substitute: expect.any(String),
      availability_unavailable: expect.any(String),
      noPaymentMethods: expect.any(String),
    });
  });
});
