import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthStatus } from './health-status';
import { NextIntlClientProvider } from 'next-intl';
import messages from '../messages/en.json';

function renderStatus() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QueryClientProvider client={queryClient}>
        <HealthStatus />
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('HealthStatus', () => {
  it('renders the API and dependency status returned by the generated client', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: 'ok',
            checks: { database: 'ok', redis: 'ok' },
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      )
    );

    renderStatus();

    await waitFor(() => expect(screen.getAllByText('Connected')).toHaveLength(3));
  });

  it('shows an unavailable state when the API rejects the request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 503 })));

    renderStatus();

    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent(
      'Services are unavailable.'
    );
  });
});
