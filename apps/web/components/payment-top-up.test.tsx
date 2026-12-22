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
  localStorage.clear();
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

it('recovers a previously submitted payment without sending another charge', async () => {
  localStorage.setItem('oda:payment:pending:patient', 'original-request-key');
  mocks.get.mockImplementation((path: string) => {
    if (path === '/payments/requests/{key}' || path === '/payments/{id}')
      return Promise.resolve({
        data: {
          id: '10000000-0000-4000-8000-000000000001',
          status: 'pending',
          currency: 'USD',
          minorUnits: '1250',
          method: 'fake_single',
          expiresAt: '2030-01-01T00:00:00Z',
        },
        response: { status: 200 },
      });
    return Promise.resolve({ data: { methods: [] }, response: { status: 200 } });
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QueryClientProvider client={client}>
        <PaymentTopUp userId="patient" />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Top up wallet' }));
  await screen.findByText('Payment pending');
  expect(mocks.post).not.toHaveBeenCalled();
  expect(screen.getByText(/last checked/i)).toBeTruthy();
});

it('keeps required method details editable when they are missing', async () => {
  mocks.get.mockResolvedValue({
    data: {
      methods: [
        {
          id: 'bank',
          labelKey: 'unknownMethod',
          flow: 'single',
          fields: [{ key: 'reference', labelKey: 'unknownField', type: 'text' }],
          supportsAuthCapture: false,
          supportsPayout: false,
        },
      ],
    },
    response: { status: 200 },
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QueryClientProvider client={client}>
        <PaymentTopUp userId="patient" />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Top up wallet' }));
  await screen.findByRole('radio', { name: 'Payment method' });
  await userEvent.type(screen.getByLabelText('Amount in minor units'), '1250');
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(screen.getByText('This field is required.')).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Payment details' }));
  expect(screen.getByLabelText('Payment details')).toBeTruthy();
  expect(mocks.post).not.toHaveBeenCalled();
});
