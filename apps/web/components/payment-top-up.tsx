'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  Button,
  DataView,
  FormField,
  Input,
  PaymentFlow,
  PaymentSheet,
  Select,
  defineStatuses,
  type PaymentFlowState,
  type PaymentFlowMethod,
} from '@oda/ui';
import type { paths } from '@oda/contracts';
import { authApi } from './auth-client';
import { notifySessionExpired } from './session-expiry';

type Intent = paths['/payments/{id}']['get']['responses'][200]['content']['application/json'];
type Currency = Intent['currency'];
function subscribe(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}
export function PaymentTopUp({ userId }: { userId: string }) {
  const t = useTranslations('payments');
  const client = useQueryClient();
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<PaymentFlowState>('choose');
  const [method, setMethod] = useState('');
  const [fields, setFields] = useState<Record<string, unknown>>({});
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [amountError, setAmountError] = useState(false);
  const [intent, setIntent] = useState<Intent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const key = useRef('');
  const confirmationKey = useRef('');
  const retryAction = useRef<() => void>(() => {});
  const invalidated = useRef('');
  const methodsQuery = useQuery({
    queryKey: ['payment-methods', userId],
    enabled: open && online,
    queryFn: async () => {
      const { data, response } = await authApi.GET('/payments/methods');
      if (response.status === 401) notifySessionExpired();
      if (!data) throw new Error('Methods unavailable');
      return data.methods;
    },
    retry: false,
  });
  const poll = useQuery({
    queryKey: ['payment', userId, intent?.id],
    enabled: open && online && intent?.status === 'pending',
    queryFn: async () => {
      const { data, response } = await authApi.GET('/payments/{id}', {
        params: { path: { id: intent!.id } },
      });
      if (response.status === 401) notifySessionExpired();
      if (!data) throw new Error('Payment unavailable');
      return data;
    },
    refetchInterval: 1500,
    retry: false,
  });
  useEffect(() => {
    if (poll.data) setIntent(poll.data);
  }, [poll.data]);
  useEffect(() => {
    if (!intent || intent.status !== 'succeeded' || invalidated.current === intent.id) return;
    invalidated.current = intent.id;
    void client.invalidateQueries({ queryKey: ['ledger', userId] });
  }, [intent, client, userId]);
  const label = (name: string, fallback: 'unknownMethod' | 'unknownField' | 'unknownOption') =>
    t.has(name) ? t(name) : t(fallback);
  const methods: PaymentFlowMethod[] = (methodsQuery.data ?? []).map((m) => ({
    id: m.id,
    label: label(m.labelKey, 'unknownMethod'),
    fields: m.fields.map((f) => ({
      key: f.key,
      label: label(f.labelKey, 'unknownField'),
      kind: f.type,
      required: true,
      options: f.options?.map((o) => o.value),
      optionLabels: Object.fromEntries(
        (f.options ?? []).map((o) => [o.value, label(o.labelKey, 'unknownOption')])
      ),
    })),
  }));
  function selectMethod(id: string) {
    setMethod(id);
    const definition = methods.find((m) => m.id === id);
    setFields(
      Object.fromEntries(
        (definition?.fields ?? []).flatMap((f) =>
          f.kind === 'select' && f.options?.length ? [[f.key, f.options[0]]] : []
        )
      )
    );
    key.current = '';
  }
  useEffect(() => {
    if (!method && methodsQuery.data?.length) {
      const first = methodsQuery.data[0];
      setMethod(first.id);
      setFields(
        Object.fromEntries(
          first.fields.flatMap((f) =>
            f.type === 'select' && f.options?.length ? [[f.key, f.options[0].value]] : []
          )
        )
      );
    }
  }, [method, methodsQuery.data]);
  const statuses = defineStatuses({
    created: { label: t('created'), description: t('created'), tone: 'pending', icon: 'clock' },
    pending: { label: t('pending'), description: t('pending'), tone: 'pending', icon: 'clock' },
    requires_confirmation: {
      label: t('requires_confirmation'),
      description: t('requires_confirmation'),
      tone: 'pending',
      icon: 'clock',
    },
    succeeded: {
      label: t('succeeded'),
      description: t('succeeded'),
      tone: 'success',
      icon: 'check',
    },
    failed: { label: t('failed'), description: t('failed'), tone: 'danger', icon: 'alert' },
    cancelled: {
      label: t('cancelled'),
      description: t('cancelled'),
      tone: 'neutral',
      icon: 'close',
    },
    expired: { label: t('expired'), description: t('expired'), tone: 'danger', icon: 'clock' },
  });
  function reset() {
    setStep('choose');
    setIntent(null);
    setAmount('');
    setCurrency('USD');
    setAmountError(false);
    setError(false);
    key.current = '';
    confirmationKey.current = '';
    setMethod('');
    setFields({});
  }
  function next() {
    if (step === 'choose') {
      const valid = /^[1-9][0-9]{0,17}$/.test(amount);
      setAmountError(!valid);
      if (valid) setStep('details');
    } else if (step === 'details') setStep('review');
  }
  async function submit(confirm = false) {
    if (busy || !online) return;
    setBusy(true);
    setError(false);
    retryAction.current = () => void submit(confirm);
    try {
      if (!key.current) key.current = crypto.randomUUID();
      if (confirm && !confirmationKey.current) confirmationKey.current = crypto.randomUUID();
      const result = confirm
        ? await authApi.POST('/payments/{id}/confirm', {
            params: {
              path: { id: intent!.id },
              header: { 'idempotency-key': confirmationKey.current },
            },
          })
        : await authApi.POST('/payments/top-ups', {
            params: { header: { 'idempotency-key': key.current } },
            body: {
              method,
              currency,
              minorUnits: amount,
              fields: fields as Record<string, string>,
            },
          });
      if (result.response.status === 401) notifySessionExpired();
      if (!result.data) throw new Error('Payment unavailable');
      setIntent(result.data);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  const flowState: PaymentFlowState = intent
    ? intent.status === 'succeeded'
      ? 'success'
      : intent.status === 'requires_confirmation'
        ? 'confirm'
        : ['failed', 'cancelled', 'expired'].includes(intent.status)
          ? 'failure'
          : 'pending'
    : step;
  const loadingState = !online
    ? 'offline'
    : methodsQuery.isPending
      ? 'loading'
      : methodsQuery.isError
        ? 'error'
        : !methods.length
          ? 'empty'
          : null;
  return (
    <PaymentSheet
      open={open}
      onOpenChange={setOpen}
      trigger={<Button>{t('topUpWallet')}</Button>}
      title={t('title')}
      description={t('description')}
    >
      {error ? (
        <DataView state="error" error={t('loadError')} onRetry={() => retryAction.current()}>
          {null}
        </DataView>
      ) : !intent && loadingState ? (
        loadingState === 'empty' ? (
          <DataView state="empty" empty={<p>{t('empty')}</p>}>
            {null}
          </DataView>
        ) : (
          <DataView
            state={loadingState}
            error={t('loadError')}
            onRetry={() => void methodsQuery.refetch()}
          >
            {null}
          </DataView>
        )
      ) : (
        <>
          {poll.isError && intent?.status === 'pending' && (
            <DataView state="error" error={t('loadError')} onRetry={() => void poll.refetch()}>
              {null}
            </DataView>
          )}
          {!online && <DataView state="offline">{null}</DataView>}
          <PaymentFlow
            state={flowState}
            methods={methods}
            selected={method}
            values={fields}
            amount={
              /^[1-9][0-9]{0,17}$/.test(amount)
                ? { minorUnits: BigInt(amount), currency }
                : undefined
            }
            statuses={statuses}
            status={intent?.status}
            disabled={busy || !online}
            labels={{
              method: t('method'),
              next: t('next'),
              back: t('back'),
              pay: t('pay'),
              confirm: t('confirm'),
              retry: t('retry'),
              done: t('done'),
            }}
            onMethod={selectMethod}
            onFields={setFields}
            onNext={next}
            onBack={() => {
              key.current = '';
              setStep(step === 'review' ? 'details' : 'choose');
            }}
            onPay={() => void submit()}
            onConfirm={() => void submit(true)}
            onRetry={() => {
              setIntent(null);
              key.current = '';
              confirmationKey.current = '';
              setStep('choose');
            }}
            onDone={() => {
              setOpen(false);
              reset();
            }}
          >
            <FormField
              id="topup-amount"
              label={t('amount')}
              error={amountError ? t('invalidAmount') : undefined}
            >
              <Input
                inputMode="numeric"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setAmountError(false);
                }}
              />
            </FormField>
            <FormField id="topup-currency" label={t('currency')}>
              <Select.Root value={currency} onValueChange={(v) => setCurrency(v as Currency)}>
                <Select.Trigger id="topup-currency" aria-label={t('currency')}>
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {(['USD', 'ZWG'] as const).map((c) => (
                    <Select.Item key={c} value={c}>
                      {c}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            </FormField>
          </PaymentFlow>
        </>
      )}
    </PaymentSheet>
  );
}
