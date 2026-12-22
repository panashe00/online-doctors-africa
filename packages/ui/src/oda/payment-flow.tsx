'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button, RadioGroup } from '../primitives';
import { ActionSummary, DataView, Money, StatusBadge } from './components';
import { ConfiguredFields, type ConfiguredField } from './verification';
import type { MoneyValue } from './money-format';
import type { StatusDefinitions } from './status-definition';

export type PaymentFlowState =
  | 'choose'
  | 'details'
  | 'review'
  | 'processing'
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
  consequence,
  fieldErrors,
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
  labels: Record<
    'method' | 'details' | 'review' | 'next' | 'back' | 'pay' | 'confirm' | 'retry' | 'done',
    string
  >;
  methods: readonly PaymentFlowMethod[];
  selected?: string;
  values?: Record<string, unknown>;
  amount?: MoneyValue;
  consequence?: string;
  fieldErrors?: Record<string, string>;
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
  const focusTarget = useRef<HTMLDivElement>(null);
  const previous = useRef(state);
  const invalidFields = Object.keys(fieldErrors ?? {}).join('|');
  useEffect(() => {
    if (previous.current !== state) focusTarget.current?.focus();
    previous.current = state;
  }, [state]);
  useEffect(() => {
    if (state === 'details' && invalidFields)
      focusTarget.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state, invalidFields]);
  if (state === 'loading' || state === 'empty' || state === 'error' || state === 'offline')
    return (
      <DataView state={state} onRetry={onRetry}>
        {null}
      </DataView>
    );
  const method = methods.find((item) => item.id === selected);
  const statusKey =
    state === 'processing'
      ? 'processing'
      : state === 'pending'
        ? (status ?? 'pending')
        : state === 'success'
          ? 'succeeded'
          : state === 'failure'
            ? (status ?? 'failed')
            : state === 'confirm'
              ? 'requires_confirmation'
              : null;
  return (
    <div className="grid gap-4">
      <div ref={focusTarget} tabIndex={-1} className="grid gap-4">
        {state !== 'review' && amount && <Money value={amount} />}
        {state === 'choose' && (
          <>
            {children}
            <fieldset>
              <legend className="mb-2 font-semibold">{labels.method}</legend>
              <RadioGroup.Root aria-label={labels.method} value={selected} onValueChange={onMethod}>
                {methods.map((item) => (
                  <RadioGroup.Item
                    key={item.id}
                    value={item.id}
                    aria-label={item.label}
                    className="w-full justify-start gap-2 px-2"
                  >
                    {item.label}
                  </RadioGroup.Item>
                ))}
              </RadioGroup.Root>
            </fieldset>
            <Button disabled={disabled || !method} onClick={onNext}>
              {labels.next}
            </Button>
          </>
        )}
        {state === 'details' && (
          <>
            <h2 className="font-semibold">{labels.details}</h2>
            <ConfiguredFields
              fields={method?.fields ?? []}
              values={values}
              errors={fieldErrors}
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
            <h2 className="font-semibold">{labels.review}</h2>
            <ActionSummary amount={amount} consequence={consequence} />
            {method && <p>{method.label}</p>}
            <Button disabled={disabled} onClick={onPay}>
              {labels.pay}
            </Button>
            <Button variant="secondary" disabled={disabled} onClick={onBack}>
              {labels.back}
            </Button>
          </>
        )}
        <div role="status" aria-live="polite" aria-atomic="true">
          {statusKey && <StatusBadge definitions={statuses} status={statusKey} />}
        </div>
        {state === 'success' && <Button onClick={onDone}>{labels.done}</Button>}
        {state === 'failure' && (
          <Button disabled={disabled} onClick={onRetry}>
            {labels.retry}
          </Button>
        )}
        {state === 'confirm' && (
          <Button disabled={disabled} onClick={onConfirm}>
            {labels.confirm}
          </Button>
        )}
      </div>
    </div>
  );
}
