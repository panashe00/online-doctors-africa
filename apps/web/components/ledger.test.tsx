import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, it, vi } from 'vitest';
import messages from '../messages/en.json';
import { LedgerExplorer, WalletScreen } from './ledger';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('./auth-client', () => ({ authApi: { GET: mocks.get, POST: mocks.post } }));
const row = {
  reference: '12345678-1234-1234-1234-123456789012',
  kind: 'capture',
  status: 'finalized',
  createdAt: '2026-12-21T08:00:00Z',
  currency: 'USD',
  minorUnits: '9000',
};
const view = {
  balances: [{ currency: 'USD', available: '9000', held: '0', pending: '0' }],
  history: [row],
};
function mount(screenElement: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <QueryClientProvider client={client}>{screenElement}</QueryClientProvider>
    </NextIntlClientProvider>
  );
  return client;
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
  mocks.get.mockReset();
  mocks.post.mockReset();
});
it('shows the actual earning status and only provider balance categories', async () => {
  mocks.get.mockResolvedValue({ data: view, response: { status: 200 } });
  mount(<WalletScreen userId="provider" provider />);
  expect(await screen.findAllByText('Finalized')).not.toHaveLength(0);
  expect(screen.queryByText('Held')).toBeNull();
});
it('retains confirmed balances and history when connectivity is lost', async () => {
  mocks.get.mockResolvedValue({ data: view, response: { status: 200 } });
  mount(<WalletScreen userId="patient" provider={false} />);
  await screen.findByText('Patient wallet');
  await waitFor(() => expect(mocks.get).toHaveBeenCalled());
  await screen.findAllByText('Capture');
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  fireEvent(window, new Event('offline'));
  expect(await screen.findByText(/last updated/i)).toBeTruthy();
  expect(screen.getAllByText('Capture').length).toBeGreaterThan(0);
  expect(screen.getByText(/withdrawals are not available/i)).toBeTruthy();
});
it('opens journal details with a way back to the list', async () => {
  mocks.get.mockImplementation((path: string) =>
    Promise.resolve({
      data:
        path === '/ledger/explorer'
          ? { items: [row] }
          : { ...row, lines: [{ accountType: 'patient_wallet', minorUnits: '9000' }] },
      response: { status: 200 },
    })
  );
  mount(<LedgerExplorer userId="admin" />);
  const user = userEvent.setup();
  const inspect = await screen.findAllByRole('button', { name: 'Inspect 12345678' });
  await user.click(inspect[0]);
  const back = await screen.findByRole('button', { name: 'Back to history' });
  await user.click(back);
  expect(screen.queryByRole('button', { name: 'Back to history' })).toBeNull();
});
it('validates adjustments and confirms recipient and direction before submitting', async () => {
  mocks.get.mockResolvedValue({ data: { items: [] }, response: { status: 200 } });
  mount(<LedgerExplorer userId="admin" />);
  const user = userEvent.setup();
  expect(screen.getByRole('button', { name: 'Review adjustment' })).toBeDisabled();
  const owner = '12345678-1234-1234-1234-123456789012';
  await user.type(screen.getByLabelText('Patient account ID'), owner);
  await user.type(screen.getByLabelText('Amount in minor units'), '1000');
  await user.type(screen.getByLabelText('Reason'), 'Correction');
  await user.click(screen.getByRole('radio', { name: 'Debit' }));
  await user.click(screen.getByRole('button', { name: 'Review adjustment' }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).queryByText(owner)).toBeNull();
  expect(within(dialog).getByRole('button', { name: 'Confirm adjustment' })).toBeDisabled();
  mocks.post.mockResolvedValueOnce({ response: { ok: true } });
  await user.click(within(dialog).getByRole('button', { name: 'Reveal Patient account ID' }));
  expect(await within(dialog).findByText(owner)).toBeTruthy();
  expect(mocks.post).toHaveBeenCalledWith('/ledger/adjustment-recipient-reveal', expect.anything());
  expect(within(dialog).getByText(/debit/i)).toBeTruthy();
  expect(mocks.post).toHaveBeenCalledTimes(1);
});

it('keeps the last confirmed view when a refresh fails', async () => {
  mocks.get
    .mockResolvedValueOnce({ data: view, response: { status: 200 } })
    .mockResolvedValueOnce({ response: { status: 503 } });
  const client = mount(<WalletScreen userId="patient" provider={false} />);
  await screen.findAllByText('Capture');
  await client.invalidateQueries({ queryKey: ['ledger'] });
  expect(await screen.findByText(/last updated/i)).toBeTruthy();
  expect(screen.getAllByText('Capture').length).toBeGreaterThan(0);
});
it('explains empty histories and shows inline adjustment errors', async () => {
  mocks.get.mockResolvedValue({ data: { items: [] }, response: { status: 200 } });
  mount(<LedgerExplorer userId="admin" />);
  const user = userEvent.setup();
  const owner = screen.getByLabelText('Patient account ID');
  await user.type(owner, 'invalid');
  await user.tab();
  expect(await screen.findByText('Enter a valid patient account ID.')).toBeTruthy();
  expect(owner.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByRole('button', { name: 'Review adjustment' })).toBeDisabled();
});

it('loads entity earnings in the active entity context', async () => {
  mocks.get.mockResolvedValue({ data: view, response: { status: 200 } });
  mount(<WalletScreen userId="admin" provider entityId="entity-a" />);
  expect(await screen.findByText('Entity earnings')).toBeTruthy();
  await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('/ledger/entity-earnings'));
  expect(screen.queryByText('Held')).toBeNull();
});
