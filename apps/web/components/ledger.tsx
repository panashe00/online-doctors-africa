'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useRef, useState, useSyncExternalStore } from 'react';
import type { paths } from '@oda/contracts';
import {
  BalanceWidget,
  Button,
  ConfirmAction,
  DashboardLayout,
  DataTable,
  DataView,
  FormField,
  Input,
  Money,
  PageHeader,
  RadioGroup,
  StatusBadge,
  Textarea,
  WidgetFrame,
  defineStatuses,
  defineWidgets,
} from '@oda/ui';
import { authApi } from './auth-client';
import { notifySessionExpired } from './session-expiry';

type View = paths['/ledger/wallet']['get']['responses'][200]['content']['application/json'];
type Row = View['history'][number];
function subscribe(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}
function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
}
function useKinds() {
  const t = useTranslations('ledger');
  return defineStatuses({
    top_up: { label: t('top_up'), description: t('top_up'), tone: 'success', icon: 'check' },
    transfer: { label: t('transfer'), description: t('transfer'), tone: 'neutral', icon: 'arrow' },
    capture: { label: t('capture'), description: t('capture'), tone: 'pending', icon: 'clock' },
    finalize: { label: t('finalize'), description: t('finalize'), tone: 'success', icon: 'check' },
    cancel: { label: t('cancel'), description: t('cancel'), tone: 'held', icon: 'alert' },
    adjustment: {
      label: t('adjustmentKind'),
      description: t('adjustmentKind'),
      tone: 'info',
      icon: 'circle',
    },
    seed_correction: {
      label: t('seed_correction'),
      description: t('seed_correction'),
      tone: 'info',
      icon: 'circle',
    },
  });
}
function History({
  rows,
  state,
  retry,
  onSelect,
  provider = false,
}: {
  rows: Row[];
  state: 'ready' | 'loading' | 'error' | 'offline';
  retry: () => void;
  onSelect?: (id: string) => void;
  provider?: boolean;
}) {
  const t = useTranslations('ledger');
  const format = useFormatter();
  const kinds = useKinds();
  return (
    <DataTable
      compactAtNarrow
      rows={rows}
      state={state}
      onRetry={retry}
      caption={t('history')}
      filterText={t('filter')}
      filterValue={(row) => row.reference}
      rowKey={(row) => row.reference + row.minorUnits}
      columns={[
        {
          id: 'reference',
          header: t('reference'),
          cell: (r) =>
            onSelect ? (
              <Button variant="secondary" onClick={() => onSelect(r.reference)}>
                {t('inspect', { reference: r.reference.slice(0, 8) })}
              </Button>
            ) : (
              r.reference.slice(0, 8)
            ),
          sortValue: (r) => r.reference,
        },
        {
          id: 'kind',
          header: t('kind'),
          cell: (r) =>
            Object.hasOwn(kinds, r.kind) ? (
              <StatusBadge definitions={kinds} status={r.kind} />
            ) : (
              t('unknown')
            ),
        },
        {
          id: 'date',
          header: t('date'),
          cell: (r) =>
            format.dateTime(new Date(r.createdAt), { dateStyle: 'medium', timeStyle: 'short' }),
          sortValue: (r) => r.createdAt,
        },
        {
          id: 'amount',
          header: t('amount'),
          cell: (r) => <Money value={{ minorUnits: BigInt(r.minorUnits), currency: r.currency }} />,
        },
        ...(provider
          ? [
              {
                id: 'gross',
                header: t('gross'),
                cell: (r: Row) =>
                  r.grossMinorUnits !== undefined ? (
                    <Money
                      value={{ minorUnits: BigInt(r.grossMinorUnits), currency: r.currency }}
                    />
                  ) : (
                    '—'
                  ),
              },
              {
                id: 'commission',
                header: t('commission'),
                cell: (r: Row) =>
                  r.commissionMinorUnits !== undefined ? (
                    <Money
                      value={{ minorUnits: BigInt(r.commissionMinorUnits), currency: r.currency }}
                    />
                  ) : (
                    '—'
                  ),
              },
            ]
          : []),
      ]}
    />
  );
}
export function WalletScreen({ userId, provider }: { userId: string; provider: boolean }) {
  const t = useTranslations('ledger');
  const online = useOnline();
  const query = useQuery({
    queryKey: ['ledger', userId, provider ? 'earnings' : 'wallet'],
    queryFn: async () => {
      const { data, response } = provider
        ? await authApi.GET('/ledger/earnings')
        : await authApi.GET('/ledger/wallet');
      if (response.status === 401) notifySessionExpired();
      if (!data) throw new Error('Ledger unavailable');
      return data;
    },
    retry: false,
  });
  const state = !online
    ? 'offline'
    : query.isPending
      ? 'loading'
      : query.isError
        ? 'error'
        : 'ready';
  const balances = query.data?.balances ?? [];
  const registry = defineWidgets(
    Object.fromEntries(
      balances.map((b) => [
        b.currency,
        {
          title: b.currency === 'USD' ? t('usd') : t('zwg'),
          content: (
            <BalanceWidget
              available={{ currency: b.currency, minorUnits: BigInt(b.available) }}
              held={{ currency: b.currency, minorUnits: BigInt(b.held) }}
              pending={{ currency: b.currency, minorUnits: BigInt(b.pending) }}
            />
          ),
        },
      ])
    )
  );
  return (
    <DataView state={state} error={t('loadError')} onRetry={() => void query.refetch()}>
      <DashboardLayout
        title={provider ? t('earnings') : t('wallet')}
        registry={registry}
        widgets={balances.map((b) => ({ id: b.currency }))}
      />
      <WidgetFrame title={t('history')}>
        <History
          provider={provider}
          rows={query.data?.history ?? []}
          state={state}
          retry={() => void query.refetch()}
        />
      </WidgetFrame>
    </DataView>
  );
}
export function LedgerExplorer({ userId }: { userId: string }) {
  const t = useTranslations('ledger');
  const online = useOnline();
  const client = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const detail = useQuery({
    queryKey: ['ledger', userId, 'journal', selected],
    enabled: !!selected && online,
    queryFn: async () => {
      const { data, response } = await authApi.GET('/ledger/journals/{id}', {
        params: { path: { id: selected! } },
      });
      if (response.status === 401) notifySessionExpired();
      if (!data) throw new Error('Journal unavailable');
      return data;
    },
    retry: false,
  });
  const [owner, setOwner] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'ZWG'>('USD');
  const [direction, setDirection] = useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const key = useRef<string | null>(null);
  const query = useQuery({
    queryKey: ['ledger', userId, 'explorer'],
    queryFn: async () => {
      const { data, response } = await authApi.GET('/ledger/explorer');
      if (response.status === 401) notifySessionExpired();
      if (!data) throw new Error('Ledger unavailable');
      return data;
    },
    retry: false,
  });
  const state = !online
    ? 'offline'
    : query.isPending
      ? 'loading'
      : query.isError
        ? 'error'
        : 'ready';
  const valid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner) &&
    /^[1-9][0-9]{0,17}$/.test(amount) &&
    reason.trim().length >= 3 &&
    reason.length <= 300;
  function changed() {
    key.current = null;
    setMessage('');
  }
  async function submit() {
    if (!valid || !online) throw new Error('Invalid adjustment');
    key.current ??= crypto.randomUUID();
    const { response } = await authApi.POST('/ledger/adjustments', {
      params: { header: { 'idempotency-key': key.current } },
      body: { ownerId: owner, currency, minorUnits: amount, direction, reason },
    });
    if (!response.ok) {
      setMessage(t('failed'));
      throw new Error('Adjustment failed');
    }
    key.current = null;
    setOwner('');
    setAmount('');
    setReason('');
    setMessage(t('saved'));
    await client.invalidateQueries({ queryKey: ['ledger'] });
  }
  return (
    <>
      <PageHeader title={t('explorer')} />
      <WidgetFrame title={t('history')}>
        <History
          rows={query.data?.items ?? []}
          state={state}
          retry={() => void query.refetch()}
          onSelect={setSelected}
        />
      </WidgetFrame>
      {selected && (
        <WidgetFrame title={t('journalDetails')}>
          <DataView
            state={
              !online
                ? 'offline'
                : detail.isPending
                  ? 'loading'
                  : detail.isError
                    ? 'error'
                    : 'ready'
            }
            onRetry={() => void detail.refetch()}
          >
            <DataTable
              compactAtNarrow
              rows={detail.data?.lines ?? []}
              caption={t('journalDetails')}
              filterText={t('accountType')}
              filterValue={(line) => line.accountType}
              rowKey={(line) => line.accountType}
              columns={[
                {
                  id: 'type',
                  header: t('accountType'),
                  cell: (line) => (t.has(line.accountType) ? t(line.accountType) : t('unknown')),
                },
                {
                  id: 'amount',
                  header: t('amount'),
                  cell: (line) => (
                    <Money
                      value={{
                        minorUnits: BigInt(line.minorUnits),
                        currency: detail.data!.currency,
                      }}
                    />
                  ),
                },
              ]}
            />
            {detail.data?.reason && (
              <p>
                {t('reason')}: {detail.data.reason}
              </p>
            )}
          </DataView>
        </WidgetFrame>
      )}
      <WidgetFrame title={t('adjustment')}>
        <DataView state={!online ? 'offline' : 'ready'}>
          <FormField id="ledger-owner" label={t('owner')}>
            <Input
              value={owner}
              onChange={(e) => {
                changed();
                setOwner(e.target.value);
              }}
            />
          </FormField>
          <RadioGroup.Root
            aria-label={t('currency')}
            value={currency}
            onValueChange={(v) => {
              changed();
              setCurrency(v as typeof currency);
            }}
          >
            <RadioGroup.Item value="USD" aria-label="USD">
              USD
            </RadioGroup.Item>
            <RadioGroup.Item value="ZWG" aria-label="ZiG">
              ZiG
            </RadioGroup.Item>
          </RadioGroup.Root>
          <RadioGroup.Root
            aria-label={t('direction')}
            value={direction}
            onValueChange={(v) => {
              changed();
              setDirection(v as typeof direction);
            }}
          >
            <RadioGroup.Item value="credit" aria-label={t('credit')}>
              {t('credit')}
            </RadioGroup.Item>
            <RadioGroup.Item value="debit" aria-label={t('debit')}>
              {t('debit')}
            </RadioGroup.Item>
          </RadioGroup.Root>
          <FormField id="ledger-amount" label={t('minorUnits')}>
            <Input
              inputMode="numeric"
              value={amount}
              onChange={(e) => {
                changed();
                setAmount(e.target.value);
              }}
            />
          </FormField>
          <FormField id="ledger-reason" label={t('reason')}>
            <Textarea
              value={reason}
              maxLength={300}
              onChange={(e) => {
                changed();
                setReason(e.target.value);
              }}
            />
          </FormField>
          {message && <p role="status">{message}</p>}
          {valid && (
            <ConfirmAction
              trigger={t('review')}
              title={t('confirmTitle')}
              consequence={t('consequenceReason', { reason })}
              amount={{ currency, minorUnits: BigInt(amount) }}
              confirmLabel={t('confirm')}
              onConfirm={submit}
            />
          )}
        </DataView>
      </WidgetFrame>
    </>
  );
}
