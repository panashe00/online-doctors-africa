import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { SearchFilterPanel } from '../src/oda/search-filters';

afterEach(cleanup);
const filters = [
  {
    key: 'fee',
    kind: 'moneyRange' as const,
    label: 'Fee range',
    options: [{ value: 'USD', label: 'USD' }],
  },
  { key: 'online', kind: 'boolean' as const, label: 'Online now', options: [] },
];
const labels = {
  search: 'Search',
  apply: 'Apply',
  reset: 'Reset',
  all: 'All',
  currency: 'Currency',
  min: 'Minimum',
  max: 'Maximum',
  currencyRequired: 'Choose a currency',
  invalidRange: 'Invalid range',
};
it('omits cleared filters from submitted requests', async () => {
  const apply = vi.fn();
  const user = userEvent.setup();
  render(
    <SearchFilterPanel
      filters={filters}
      initial={{ online: 'true' }}
      labels={labels}
      onApply={apply}
    />
  );
  await user.click(screen.getByRole('checkbox', { name: 'Online now' }));
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(apply).toHaveBeenCalledWith({});
});
it('requires a currency for fees and rejects reversed ranges', async () => {
  const apply = vi.fn();
  const user = userEvent.setup();
  const { rerender } = render(
    <SearchFilterPanel
      filters={filters}
      initial={{ minFee: '200', maxFee: '100' }}
      labels={labels}
      onApply={apply}
    />
  );
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(screen.getByText('Choose a currency')).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
  rerender(
    <SearchFilterPanel
      key="currency"
      filters={filters}
      initial={{ currency: 'USD', minFee: '200', maxFee: '100' }}
      labels={labels}
      onApply={apply}
    />
  );
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  expect(screen.getByText('Invalid range')).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
});
