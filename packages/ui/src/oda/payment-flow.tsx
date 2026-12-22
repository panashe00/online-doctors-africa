'use client';
import type { ReactNode } from 'react';
import { Button, RadioGroup } from '../primitives';
import { DataView, Money, StatusBadge } from './components';
import { ConfiguredFields, type ConfiguredField } from './verification';
import type { MoneyValue } from './money-format';
import type { StatusDefinitions } from './status-definition';

export type PaymentFlowState =
  | 'choose'
  | 'details'
  | 'review'
  | 'confirm'
  | 'pending'
  | 'success'
  | 'failure'
  | 'loading'
  | 'empty'
  | 'error'
  | 'offline';
export type PaymentFlowMethod = { id: string; label: string; fields: readonly ConfiguredField[] };
export function PaymentFlow({
  state,
  labels,
  methods,
  selected,
  values = {},
  amount,
  statuses,
  children,
  onMethod,
  onFields,
  onNext,
  onBack,
  onPay,
  onConfirm,
  onRetry,
  onDone,
  disabled,
  status,
}: {
  state: PaymentFlowState;
  disabled?: boolean;
  status?: string;
  labels: Record<'method' | 'next' | 'back' | 'pay' | 'confirm' | 'retry' | 'done', string>;
  methods: readonly PaymentFlowMethod[];
  selected?: string;
  values?: Record<string, unknown>;
  amount?: MoneyValue;
  statuses: StatusDefinitions;
  children?: ReactNode;
  onMethod?: (id: string) => void;
  onFields?: (values: Record<string, unknown>) => void;
  onNext?: () => void;
  onBack?: () => void;
  onPay?: () => void;
  onConfirm?: () => void;
  onRetry?: () => void;
  onDone?: () => void;
}) {
  if (state === 'loading' || state === 'empty' || state === 'error' || state === 'offline')
    return (
      <DataView state={state} onRetry={onRetry}>
        {null}
      </DataView>
    );
  const method = methods.find((item) => item.id === selected);
  return (
    <div className="grid gap-4">
      {amount && <Money value={amount} />}
      {state === 'choose' && (
        <>
          {children}
          <RadioGroup.Root aria-label={labels.method} value={selected} onValueChange={onMethod}>
            {methods.map((item) => (
              <RadioGroup.Item key={item.id} value={item.id} aria-label={item.label}>
                {item.label}
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
          <Button disabled={disabled || !method} onClick={onNext}>
            {labels.next}
          </Button>
        </>
      )}
      {state === 'details' && (
        <>
          <ConfiguredFields
            fields={method?.fields ?? []}
            values={values}
            onChange={onFields ?? (() => {})}
          />
          <Button disabled={disabled} onClick={onNext}>
            {labels.next}
          </Button>
          <Button variant="secondary" disabled={disabled} onClick={onBack}>
            {labels.back}
          </Button>
        </>
      )}
      {state === 'review' && (
        <>
          {method && <p>{method.label}</p>}
          <Button disabled={disabled} onClick={onPay}>
            {labels.pay}
          </Button>
          <Button variant="secondary" disabled={disabled} onClick={onBack}>
            {labels.back}
          </Button>
        </>
      )}
      {state === 'pending' && <StatusBadge definitions={statuses} status={status ?? 'pending'} />}
      {state === 'success' && (
        <>
          <StatusBadge definitions={statuses} status="succeeded" />
          <Button disabled={disabled} onClick={onDone}>
            {labels.done}
          </Button>
        </>
      )}
      {state === 'failure' && (
        <>
          <StatusBadge definitions={statuses} status={status ?? 'failed'} />
          <Button disabled={disabled} onClick={onRetry}>
            {labels.retry}
          </Button>
        </>
      )}
      {state === 'confirm' && (
        <>
          <StatusBadge definitions={statuses} status="requires_confirmation" />
          <Button disabled={disabled} onClick={onConfirm}>
            {labels.confirm}
          </Button>
        </>
      )}
    </div>
  );
}
