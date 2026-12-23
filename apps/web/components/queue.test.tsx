import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '../messages/en.json';
import { QueueJoinOptions, QueueScreen } from './queue';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  handlers: {} as Record<string, () => void>,
  push: vi.fn(),
}));
vi.mock('./auth-client', () => ({ authApi: { GET: mocks.get, POST: mocks.post } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('socket.io-client', () => ({
  io: () => ({
    on: (name: string, handler: () => void) => {
      mocks.handlers[name] = handler;
    },
    emit: vi.fn(),
    disconnect: vi.fn(),
  }),
}));
const entry = {
  id: 'entry-1',
  doctorId: 'doctor-1',
  status: 'ready',
  format: 'chat',
  fee: { minorUnits: '2500', currency: 'USD' },
  position: 1,
  deadline: null,
};
function mount(view: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(['queue', 'user', 'doctor'], [entry]);
  client.setQueryData(['queue', 'user', 'patient'], [entry]);
  client.setQueryData(
    ['queue', 'user', 'admin'],
    [entry, { ...entry, id: 'entry-2', doctorId: 'doctor-2' }]
  );
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QueryClientProvider client={client}>{view}</QueryClientProvider>
    </NextIntlClientProvider>
  );
  return client;
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  for (const key of Object.keys(mocks.handlers)) delete mocks.handlers[key];
});
it('retains the last confirmed queue offline and disables actions', async () => {
  mount(<QueueScreen mode="doctor" userId="user" />);
  await screen.findByRole('button', { name: 'Start chat' });
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  fireEvent(window, new Event('offline'));
  expect(await screen.findByText(/last updated/i)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Start chat' })).toBeDisabled();
});
it('retains data with a retry when refresh fails', async () => {
  mocks.get.mockResolvedValue({ response: { status: 503 } });
  const client = mount(<QueueScreen mode="doctor" userId="user" />);
  await waitFor(() => expect(mocks.handlers.disconnect).toBeDefined());
  mocks.handlers.disconnect();
  await client.invalidateQueries({ queryKey: ['queue'] });
  expect(await screen.findByText(/last updated/i)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Start chat' })).toBeDisabled();
});
it('distinguishes queues for administrators without exposing patient identifiers', async () => {
  mount(<QueueScreen mode="admin" userId="user" />);
  expect(await screen.findByText('Doctor queue 1')).toBeVisible();
  expect(screen.getByText('Doctor queue 2')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Start chat' })).toBeNull();
});
it('shows one queue badge and the pending payment status to the patient', async () => {
  mount(<QueueScreen mode="patient" userId="user" />);
  expect(await screen.findByText('Payment captured, awaiting completion')).toBeVisible();
  expect(screen.getAllByText('Ready for the doctor')).toHaveLength(1);
});
it('names join actions and confirmation details by service', async () => {
  const profile = {
    id: 'doctor-1',
    availability: 'online',
    formats: ['chat'],
    services: [
      { name: 'General', fee: entry.fee },
      { name: 'Review', fee: entry.fee },
    ],
  };
  mount(<QueueJoinOptions profile={profile as never} />);
  await userEvent.setup().click(screen.getByRole('button', { name: 'Join queue for Review' }));
  expect(within(screen.getByRole('dialog')).getByText('Review')).toBeVisible();
});
it('explains insufficient funds in the join confirmation', async () => {
  mocks.post.mockResolvedValue({
    response: { ok: false, status: 409 },
    error: { message: 'Insufficient available funds' },
  });
  const profile = {
    id: 'doctor-1',
    availability: 'online',
    formats: ['chat'],
    services: [{ name: 'General', fee: entry.fee }],
  };
  mount(<QueueJoinOptions profile={profile as never} />);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Join queue for General' }));
  await user.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm and join' })
  );
  expect(await within(screen.getByRole('dialog')).findByText(/add funds/i)).toBeVisible();
});
it('disables an open cancellation confirmation when connectivity is lost', async () => {
  mount(<QueueScreen mode="patient" userId="user" />);
  await userEvent.setup().click(screen.getByRole('button', { name: 'Cancel queue entry' }));
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  fireEvent(window, new Event('offline'));
  expect(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm cancellation' })
  ).toBeDisabled();
});
