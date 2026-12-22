'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  Button,
  DataView,
  EmptyState,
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
type Recovery = 'checking' | 'missing' | 'unavailable' | null;
const storageKey = (userId: string) => 'oda:payment:pending:' + userId;
function savedRequest(userId: string) {
  try {
    const value = localStorage.getItem(storageKey(userId));
    return value && /^[a-zA-Z0-9_-]{8,128}$/.test(value) ? value : null;
  } catch {
    return null;
  }
}
function saveRequest(userId: string, key: string | null) {
  try {
    if (key) localStorage.setItem(storageKey(userId), key);
    else localStorage.removeItem(storageKey(userId));
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
}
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
  const format = useFormatter();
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
  const [recovery, setRecovery] = useState<Recovery>(null);
  const [checkedAt, setCheckedAt] = useState<number | null>(null);
  const [validateFields, setValidateFields] = useState(false);
  const recoveredKey = useRef(false);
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
    enabled:
      open &&
      online &&
      !!intent &&
      ['created', 'pending', 'requires_confirmation'].includes(intent.status),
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
    if (poll.data) {
      const latest = poll.data;
      setIntent((current) => {
        if (current && ['succeeded', 'failed', 'cancelled', 'expired'].includes(current.status))
          return current;
        return latest;
      });
      setCheckedAt(poll.dataUpdatedAt);
    }
  }, [poll.data, poll.dataUpdatedAt]);
  useEffect(() => {
    if (intent && ['succeeded', 'failed', 'cancelled', 'expired'].includes(intent.status))
      saveRequest(userId, null);
  }, [intent, userId]);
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
    if (!recoveredKey.current) key.current = '';
    setValidateFields(false);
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
    processing: {
      label: t('processing'),
      description: t('processing'),
      tone: 'pending',
      icon: 'clock',
    },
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
    setRecovery(null);
    setCheckedAt(null);
    setValidateFields(false);
    recoveredKey.current = false;
    saveRequest(userId, null);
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
    } else if (step === 'details') {
      const selected = methods.find((item) => item.id === method);
      const invalid = (selected?.fields ?? []).find(
        (field) =>
          typeof fields[field.key] !== 'string' ||
          !(fields[field.key] as string).trim() ||
          (field.kind === 'select' && !field.options?.includes(fields[field.key] as string))
      );
      setValidateFields(true);
      if (!invalid) {
        setValidateFields(false);
        setStep('review');
      }
    }
  }
  async function recover(requestKey: string) {
    key.current = requestKey;
    recoveredKey.current = true;
    setRecovery('checking');
    setError(false);
    try {
      const { data, response } = await authApi.GET('/payments/requests/{key}', {
        params: { path: { key: requestKey } },
      });
      if (response.status === 401) notifySessionExpired();
      if (data) {
        setIntent(data);
        setCheckedAt(Date.now());
        setRecovery(null);
      } else setRecovery(response.status === 404 ? 'missing' : 'unavailable');
    } catch {
      setRecovery('unavailable');
    }
  }
  function changeOpen(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen && !intent && !key.current) {
      const saved = savedRequest(userId);
      if (saved) {
        if (online) void recover(saved);
        else {
          key.current = saved;
          recoveredKey.current = true;
          setRecovery('unavailable');
        }
      }
    }
  }
  async function submit(confirm = false) {
    if (busy || !online) return;
    setBusy(true);
    setError(false);
    retryAction.current = () => void submit(confirm);
    try {
      if (confirm && intent)
        await client.cancelQueries({ queryKey: ['payment', userId, intent.id] });
      if (!key.current) key.current = crypto.randomUUID();
      saveRequest(userId, key.current);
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
      setCheckedAt(Date.now());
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
      onOpenChange={changeOpen}
      trigger={<Button>{t('topUpWallet')}</Button>}
      title={t('title')}
      description={t('description')}
    >
      {recovery ? (
        <DataView
          state={!online ? 'offline' : recovery === 'checking' ? 'loading' : 'ready'}
          onRetry={() => void recover(key.current)}
        >
          {recovery !== 'checking' && online && (
            <>
              <p role="status">{t(recovery === 'missing' ? 'missing' : 'recoveryError')}</p>
              <Button onClick={() => void recover(key.current)}>{t('check')}</Button>
              {recovery === 'missing' && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setRecovery(null);
                    setIntent(null);
                    setStep('choose');
                  }}
                >
                  {t('resume')}
                </Button>
              )}
            </>
          )}
        </DataView>
      ) : error ? (
        <>
          {!online && <DataView state="offline">{null}</DataView>}
          <DataView state="error" error={t('uncertain')}>
            {null}
          </DataView>
          <Button disabled={!online} onClick={() => void recover(key.current)}>
            {t('check')}
          </Button>
          <Button variant="secondary" disabled={!online} onClick={() => retryAction.current()}>
            {t('retrySame')}
          </Button>
        </>
      ) : !intent && loadingState ? (
        loadingState === 'empty' ? (
          <DataView state="empty" empty={<EmptyState title={t('empty')} />}>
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
          {poll.isError &&
            online &&
            intent &&
            ['created', 'pending', 'requires_confirmation'].includes(intent.status) && (
              <DataView state="error" error={t('loadError')} onRetry={() => void poll.refetch()}>
                {null}
              </DataView>
            )}
          {!online && <DataView state="offline">{null}</DataView>}
          {checkedAt &&
            intent &&
            ['created', 'pending', 'requires_confirmation'].includes(intent.status) && (
              <p>
                {t('lastChecked', {
                  time: format.dateTime(new Date(checkedAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }),
                })}
              </p>
            )}
          <PaymentFlow
            state={busy ? 'processing' : flowState}
            methods={methods}
            selected={method}
            values={fields}
            amount={
              intent
                ? { minorUnits: BigInt(intent.minorUnits), currency: intent.currency }
                : /^[1-9][0-9]{0,17}$/.test(amount)
                  ? { minorUnits: BigInt(amount), currency }
                  : undefined
            }
            consequence={t('consequence')}
            fieldErrors={
              validateFields
                ? Object.fromEntries(
                    (methods.find((item) => item.id === method)?.fields ?? [])
                      .filter(
                        (field) =>
                          typeof fields[field.key] !== 'string' ||
                          !(fields[field.key] as string).trim() ||
                          (field.kind === 'select' &&
                            !field.options?.includes(fields[field.key] as string))
                      )
                      .map((field) => [field.key, t('required')])
                  )
                : undefined
            }
            statuses={statuses}
            status={intent?.status}
            disabled={busy || !online}
            labels={{
              method: t('method'),
              details: t('details'),
              review: t('review'),
              next: t('next'),
              back: t('back'),
              pay: t('pay'),
              confirm: t('confirm'),
              retry: t('retry'),
              done: t('done'),
            }}
            onMethod={selectMethod}
            onFields={(values) => setFields(values)}
            onNext={next}
            onBack={() => {
              if (!recoveredKey.current) key.current = '';
              setValidateFields(false);
              setStep(step === 'review' ? 'details' : 'choose');
            }}
            onPay={() => void submit()}
            onConfirm={() => void submit(true)}
            onRetry={() => {
              setIntent(null);
              setCheckedAt(null);
              recoveredKey.current = false;
              saveRequest(userId, null);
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
