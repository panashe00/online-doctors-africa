import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '../messages/en.json';
import { PaymentTopUp } from './payment-top-up';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('./auth-client', () => ({ authApi: { GET: mocks.get, POST: mocks.post } }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
it('reviews the configured payment and refreshes the wallet after success', async () => {
  mocks.get.mockResolvedValue({
    data: {
      methods: [
        {
          id: 'fake_single',
          labelKey: 'fake_single',
          flow: 'single',
          fields: [
            {
              key: 'scenario',
              labelKey: 'scenario',
              type: 'select',
              options: [{ value: 'success', labelKey: 'scenario_success' }],
            },
          ],
          supportsAuthCapture: false,
          supportsPayout: false,
        },
      ],
    },
    response: { status: 200 },
  });
  mocks.post.mockResolvedValue({
    data: {
      id: '10000000-0000-4000-8000-000000000001',
      status: 'succeeded',
      currency: 'USD',
      minorUnits: '1250',
      method: 'fake_single',
      expiresAt: '2030-01-01T00:00:00Z',
    },
    response: { status: 201 },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QueryClientProvider client={client}>
        <PaymentTopUp userId="patient" />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Top up wallet' }));
  await screen.findByRole('radio', { name: 'Simulated single-step payment' });
  await userEvent.type(screen.getByLabelText('Amount in minor units'), '1250');
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await userEvent.click(screen.getByRole('button', { name: 'Pay now' }));
  await screen.findByText('Payment successful');
  expect(mocks.post.mock.calls[0][1].body).toEqual({
    method: 'fake_single',
    currency: 'USD',
    minorUnits: '1250',
    fields: { scenario: 'success' },
  });
  await waitFor(() => expect(invalidate).toHaveBeenCalled());
});
