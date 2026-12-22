import { SearchFilterPanel } from '../oda/search-filters';
import type { DataState } from '../oda/components';
export default { title: 'Discovery filters' };
const filters = [
  {
    key: 'specialty',
    kind: 'select' as const,
    label: 'Specialty',
    options: [{ value: 'cardiology', label: 'Cardiology' }],
  },
  {
    key: 'fee',
    kind: 'moneyRange' as const,
    label: 'Fee range',
    options: [{ value: 'USD', label: 'USD' }],
  },
  { key: 'online', kind: 'boolean' as const, label: 'Online now', options: [] },
];
const labels = {
  search: 'Search providers',
  apply: 'Apply filters',
  reset: 'Reset',
  all: 'All',
  currency: 'Currency',
  min: 'Minimum fee in minor units',
  max: 'Maximum fee in minor units',
  currencyRequired: 'Choose a currency for the fee range.',
  invalidRange: 'Enter a valid fee range.',
};
const states: DataState[] = ['ready', 'loading', 'empty', 'error', 'offline'];
export const States = {
  render: () => (
    <div className="grid gap-4">
      {states.map((state) => (
        <SearchFilterPanel
          key={state}
          filters={filters}
          labels={labels}
          initial={{}}
          state={state}
          onApply={() => undefined}
          onRetry={() => undefined}
        />
      ))}
    </div>
  ),
};
