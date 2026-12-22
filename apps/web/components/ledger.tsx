'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { paths } from '@oda/contracts';
import {
  BalanceWidget,
  Button,
  ConfirmAction,
  DashboardLayout,
  DataTable,
  DataView,
  EmptyState,
  ListDetail,
  OfflineBanner,
  FormField,
  Input,
  Money,
  PageHeader,
  RadioGroup,
  SensitiveField,
  StatusBadge,
  Textarea,
  WidgetFrame,
  defineStatuses,
  defineWidgets,
} from '@oda/ui';
import { PaymentTopUp } from './payment-top-up';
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
function useEarningStatuses() {
  const t = useTranslations('ledger');
  return defineStatuses({
    pending: { label: t('pending'), description: t('pending'), tone: 'pending', icon: 'clock' },
    finalized: {
      label: t('finalized'),
      description: t('finalized'),
      tone: 'success',
      icon: 'check',
    },
    cancelled: {
      label: t('cancelled'),
      description: t('cancelled'),
      tone: 'neutral',
      icon: 'circle',
    },
  });
}
function CachedNotice({
  updatedAt,
  offline,
  retry,
}: {
  updatedAt: number;
  offline: boolean;
  retry: () => void;
}) {
  const t = useTranslations('ledger');
  const format = useFormatter();
  return (
    <>
      {offline ? (
        <OfflineBanner onRetry={retry} />
      ) : (
        <DataView state="error" error={t('loadError')} onRetry={retry}>
          {null}
        </DataView>
      )}
      <p role="status">
        {t('lastUpdated', {
          time: format.dateTime(new Date(updatedAt), { dateStyle: 'medium', timeStyle: 'short' }),
        })}
      </p>
    </>
  );
}
function History({
  rows,
  state,
  retry,
  onSelect,
  selected,
  provider = false,
}: {
  rows: Row[];
  state: 'ready' | 'loading' | 'error' | 'offline';
  retry: () => void;
  onSelect?: (id: string) => void;
  selected?: string;
  provider?: boolean;
}) {
  const t = useTranslations('ledger');
  const format = useFormatter();
  const statuses = useEarningStatuses();
  return (
    <DataTable
      compactAtNarrow
      rows={rows}
      state={state}
      onRetry={retry}
      empty={
        <EmptyState
          title={t('empty')}
          description={provider ? t('earningsEmpty') : t('walletEmpty')}
        />
      }
      filteredEmpty={<EmptyState title={t('noMatches')} />}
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
              <Button
                variant="secondary"
                aria-pressed={selected === r.reference}
                onClick={() => onSelect(r.reference)}
              >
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
            r.kind === 'adjustment'
              ? t('adjustmentKind')
              : t.has(r.kind)
                ? t(r.kind)
                : t('unknown'),
        },
        {
          id: 'status',
          header: t('earningStatus'),
          cell: (r) => (r.status ? <StatusBadge definitions={statuses} status={r.status} /> : '—'),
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
export function WalletScreen({
  userId,
  provider,
  entityId,
}: {
  userId: string;
  provider: boolean;
  entityId?: string;
}) {
  const t = useTranslations('ledger');
  const online = useOnline();
  const query = useQuery({
    queryKey: ['ledger', userId, entityId ?? (provider ? 'earnings' : 'wallet')],
    queryFn: async () => {
      const { data, response } = entityId
        ? await authApi.GET('/ledger/entity-earnings')
        : provider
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
              held={provider ? undefined : { currency: b.currency, minorUnits: BigInt(b.held) }}
              pending={
                provider ? { currency: b.currency, minorUnits: BigInt(b.pending) } : undefined
              }
            />
          ),
        },
      ])
    )
  );
  const title = entityId ? t('entityEarnings') : provider ? t('earnings') : t('wallet');
  if (!query.data) {
    return (
      <>
        <PageHeader title={title} />
        <DataView state={state} error={t('loadError')} onRetry={() => void query.refetch()}>
          {null}
        </DataView>
      </>
    );
  }
  return (
    <>
      {state !== 'ready' && (
        <CachedNotice
          updatedAt={query.dataUpdatedAt}
          offline={!online}
          retry={() => void query.refetch()}
        />
      )}
      <DashboardLayout
        title={title}
        registry={registry}
        widgets={balances.map((b) => ({ id: b.currency }))}
      />
      {!provider && (
        <>
          <p>{t('walletRule')}</p>
          <PaymentTopUp userId={userId} />
        </>
      )}
      <WidgetFrame title={t('history')}>
        <History
          provider={provider}
          rows={query.data.history}
          state="ready"
          retry={() => void query.refetch()}
        />
      </WidgetFrame>
    </>
  );
}
export function LedgerExplorer({ userId }: { userId: string }) {
  const t = useTranslations('ledger');
  const online = useOnline();
  const client = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const detailFocus = useRef<HTMLDivElement>(null);
  const listFocus = useRef<HTMLDivElement>(null);
  const returning = useRef(false);
  useEffect(() => {
    if (selected) detailFocus.current?.focus();
    else if (returning.current) {
      listFocus.current?.focus();
      returning.current = false;
    }
  }, [selected]);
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
  const [recipientReviewed, setRecipientReviewed] = useState(false);
  const [touched, setTouched] = useState({ owner: false, amount: false, reason: false });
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
  const ownerValid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner);
  const amountValid = /^[1-9][0-9]{0,17}$/.test(amount);
  const reasonValid = reason.trim().length >= 3 && reason.length <= 300;
  const valid = ownerValid && amountValid && reasonValid;
  function changed() {
    key.current = null;
    setRecipientReviewed(false);
    setMessage('');
  }
  async function revealRecipient() {
    const { response } = await authApi.POST('/ledger/adjustment-recipient-reveal', {
      params: { header: { 'idempotency-key': crypto.randomUUID() } },
      body: { ownerId: owner },
    });
    if (!response.ok) throw new Error('Recipient reveal failed');
    setRecipientReviewed(true);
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
    setRecipientReviewed(false);
    setOwner('');
    setAmount('');
    setReason('');
    setMessage(t('saved'));
    await client.invalidateQueries({ queryKey: ['ledger'] });
  }
  return (
    <>
      <PageHeader title={t('explorer')} />
      {query.data && state !== 'ready' && (
        <CachedNotice
          updatedAt={query.dataUpdatedAt}
          offline={!online}
          retry={() => void query.refetch()}
        />
      )}
      <ListDetail
        detailLabel={t('journalDetails')}
        narrow={selected ? 'detail' : 'list'}
        list={
          <div ref={listFocus} tabIndex={-1}>
            <WidgetFrame title={t('history')}>
              <History
                rows={query.data?.items ?? []}
                state={query.data ? 'ready' : state}
                retry={() => void query.refetch()}
                onSelect={setSelected}
                selected={selected ?? undefined}
              />
            </WidgetFrame>
          </div>
        }
        detail={
          selected ? (
            <div ref={detailFocus} tabIndex={-1}>
              <Button
                variant="secondary"
                onClick={() => {
                  returning.current = true;
                  setSelected(null);
                }}
              >
                {t('back')}
              </Button>
              <WidgetFrame title={t('journalDetails')}>
                <DataView
                  state={
                    detail.data
                      ? 'ready'
                      : !online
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
                        cell: (line) =>
                          t.has(line.accountType) ? t(line.accountType) : t('unknown'),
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
            </div>
          ) : (
            <EmptyState title={t('selectJournal')} />
          )
        }
      />
      <WidgetFrame title={t('adjustment')}>
        <DataView state={!online ? 'offline' : 'ready'}>
          <FormField
            id="ledger-owner"
            label={t('owner')}
            error={touched.owner && !ownerValid ? t('ownerError') : undefined}
          >
            <Input
              value={owner}
              onBlur={() => setTouched((v) => ({ ...v, owner: true }))}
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
          <FormField
            id="ledger-amount"
            label={t('minorUnits')}
            error={touched.amount && !amountValid ? t('amountError') : undefined}
          >
            <Input
              onBlur={() => setTouched((v) => ({ ...v, amount: true }))}
              inputMode="numeric"
              value={amount}
              onChange={(e) => {
                changed();
                setAmount(e.target.value);
              }}
            />
          </FormField>
          <FormField
            id="ledger-reason"
            label={t('reason')}
            error={touched.reason && !reasonValid ? t('reasonError') : undefined}
          >
            <Textarea
              value={reason}
              onBlur={() => setTouched((v) => ({ ...v, reason: true }))}
              maxLength={300}
              onChange={(e) => {
                changed();
                setReason(e.target.value);
              }}
            />
          </FormField>
          {message && <p role="status">{message}</p>}
          <ConfirmAction
            disabled={!valid || !online}
            trigger={t('review')}
            title={t('confirmTitle')}
            consequence={t('consequenceDetails', { direction: t(direction), reason })}
            confirmDisabled={!recipientReviewed}
            details={<SensitiveField label={t('owner')} value={owner} onReveal={revealRecipient} />}
            amount={amountValid ? { currency, minorUnits: BigInt(amount) } : undefined}
            confirmLabel={t('confirm')}
            onConfirm={submit}
          />
        </DataView>
      </WidgetFrame>
    </>
  );
}
