import { FakeProvider } from './fake-provider';
import type { PaymentContext } from './payment-provider';
const context: PaymentContext = {
  orderReference: '10000000-0000-4000-8000-000000000001',
  amount: 1250n,
  currency: 'USD',
  method: 'fake_single',
  scenario: 'success',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  confirmedAt: null,
};
const provider = () => new FakeProvider();

describe('fake payment provider', () => {
  it.each([
    ['success', 'succeeded'],
    ['failure', 'failed'],
    ['timeout', 'pending'],
    ['delayed_success', 'pending'],
    ['pending_confirmation', 'requires_confirmation'],
  ])('reports %s deterministically', async (scenario, status) => {
    const result = await provider().initiate({ ...context, scenario }, { scenario });
    expect(result.status).toBe(status);
  });
  it('completes a delayed payment after the delay', async () => {
    const old = { ...context, scenario: 'delayed_success', createdAt: new Date(0) };
    expect((await provider().getStatus(old)).status).toBe('succeeded');
  });
  it('requires confirmation before a two-leg payment succeeds', async () => {
    const payment = { ...context, scenario: 'pending_confirmation', method: 'fake_confirm' };
    const p = provider();
    expect((await p.getStatus(payment)).status).toBe('requires_confirmation');
    expect((await p.confirm({ ...payment, confirmedAt: new Date() })).status).toBe('succeeded');
  });
  it('rejects malformed callback references', () => {
    const p = provider();
    expect(() => p.parseWebhook({ eventKey: 'event', orderReference: 'bad' })).toThrow();
  });
});
