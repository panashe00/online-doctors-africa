import { defineStatuses, type StatusDefinitions } from '@oda/ui';

export type ViewQueryState = {
  online: boolean;
  loading: boolean;
  failed: boolean;
};
export function catalogViewState(
  state: ViewQueryState & { listingCount: number }
): 'offline' | 'loading' | 'error' | 'ready' | 'empty' {
  if (!state.online) return 'offline';
  if (state.loading) return 'loading';
  if (state.failed) return 'error';
  return state.listingCount ? 'ready' : 'empty';
}
export function orderListViewState(
  state: ViewQueryState & { itemCount: number }
): 'offline' | 'loading' | 'error' | 'ready' | 'empty' {
  if (!state.online) return 'offline';
  if (state.loading) return 'loading';
  if (state.failed) return 'error';
  return state.itemCount ? 'ready' : 'empty';
}

const orderStatusRows: readonly [
  string,
  'neutral' | 'success' | 'pending' | 'danger',
  'circle' | 'check' | 'clock' | 'close' | 'alert',
][] = [
  ['draft', 'neutral', 'circle'],
  ['quote_pending', 'pending', 'clock'],
  ['quoted', 'pending', 'clock'],
  ['awaiting_payment', 'pending', 'clock'],
  ['paid', 'success', 'check'],
  ['confirmed', 'success', 'check'],
  ['preparing', 'pending', 'clock'],
  ['ready', 'success', 'check'],
  ['dispatched', 'pending', 'clock'],
  ['delivered', 'success', 'check'],
  ['declined', 'danger', 'close'],
  ['cancelled', 'danger', 'close'],
  ['failed', 'danger', 'alert'],
];
export function orderStatusDefinitions(translate: (key: string) => string): StatusDefinitions {
  return defineStatuses(
    Object.fromEntries(
      orderStatusRows.map(([key, tone, icon]) => [
        key,
        { label: translate(key), description: translate(key), tone, icon },
      ])
    ) as StatusDefinitions
  );
}
export function facilityPharmacyStatusDefinitions(
  translate: (key: string) => string
): StatusDefinitions {
  return defineStatuses({
    none: {
      label: translate('none'),
      description: translate('none'),
      tone: 'neutral',
      icon: 'circle',
    },
    pending: {
      label: translate('pending'),
      description: translate('pending'),
      tone: 'pending',
      icon: 'clock',
    },
    approved: {
      label: translate('approved'),
      description: translate('approved'),
      tone: 'success',
      icon: 'check',
    },
    rejected: {
      label: translate('rejected'),
      description: translate('rejected'),
      tone: 'danger',
      icon: 'close',
    },
    revoked: {
      label: translate('revoked'),
      description: translate('revoked'),
      tone: 'danger',
      icon: 'close',
    },
  });
}
