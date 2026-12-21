import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '../messages/en.json';
import { Workspace } from './workspace';

const mocks = vi.hoisted(() => ({
  replace: vi.fn(),
  refresh: vi.fn(),
  post: vi.fn(),
  get: vi.fn(),
  pathname: '/workspace/patient/profile',
}));
vi.mock('next/navigation', () => ({
  usePathname: () => mocks.pathname,
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
}));
vi.mock('./auth-client', () => ({ authApi: { GET: mocks.get, POST: mocks.post } }));
vi.mock('./verification', () => ({
  ProviderVerification: ({ userId }: { userId: string }) => <p>Provider {userId}</p>,
  VerificationReview: () => <p>Admin review</p>,
}));

const patient = { role: 'patient' as const, entityId: null };
const admin = { role: 'platform_admin' as const, entityId: null };
function mount(role: 'patient' | 'platform_admin' = 'patient') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(['identity', 'session'], {
    userId: 'user-a',
    activeContext: role === 'patient' ? patient : admin,
    contexts: [patient, admin],
  });
  client.setQueryData(['verification', 'user-a', 'provider'], { secret: 'credential' });
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QueryClientProvider client={client}>
        <Workspace>{null}</Workspace>
      </QueryClientProvider>
    </NextIntlClientProvider>
  );
  return client;
}
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.pathname = '/workspace/patient/profile';
});
it('links personal profiles to verification without embedding onboarding', () => {
  mount();
  expect(
    screen
      .getAllByRole('link', { name: 'Provider verification' })
      .every((link) => link.getAttribute('href') === '/workspace/patient/verification')
  ).toBe(true);
  expect(screen.queryByText('Provider user-a')).toBeNull();
});
it('does not offer personal onboarding in the administrator profile', () => {
  mocks.pathname = '/workspace/platform_admin/profile';
  mount('platform_admin');
  expect(screen.queryByRole('link', { name: 'Provider verification' })).toBeNull();
});
it('clears verification data on logout', async () => {
  mocks.post.mockResolvedValue({ response: { ok: true } });
  const client = mount();
  await userEvent.setup().click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => expect(client.getQueriesData({ queryKey: ['verification'] })).toEqual([]));
  expect(mocks.replace).toHaveBeenCalledWith('/sign-in');
});

it('keeps the active verification view mounted when connectivity is lost', async () => {
  const { act } = await import('@testing-library/react');
  mocks.pathname = '/workspace/patient/verification';
  mount();
  expect(screen.getByText('Provider user-a')).toBeTruthy();
  const original = Object.getOwnPropertyDescriptor(navigator, 'onLine');
  try {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    act(() => window.dispatchEvent(new Event('offline')));
    expect(screen.getByText('Provider user-a')).toBeTruthy();
  } finally {
    if (original) Object.defineProperty(navigator, 'onLine', original);
    else Reflect.deleteProperty(navigator, 'onLine');
  }
});

it('clears verification data when a request reports an expired session', async () => {
  const { act } = await import('@testing-library/react');
  const { sessionExpiredEvent } = await import('./session-expiry');
  const client = mount();
  act(() => window.dispatchEvent(new Event(sessionExpiredEvent)));
  await waitFor(() => expect(client.getQueriesData({ queryKey: ['verification'] })).toEqual([]));
  expect(mocks.replace).toHaveBeenCalledWith('/sign-in');
});
