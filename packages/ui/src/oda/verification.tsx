'use client';
import { useRef, useState, type FormEvent } from 'react';
import { Money } from './components';
import { useUIStrings } from '../strings';
import {
  Button,
  Checkbox,
  Dialog,
  FormField,
  Input,
  RadioGroup,
  Select,
  Textarea,
} from '../primitives';

export type ConfiguredField = {
  key: string;
  label: string;
  kind: 'text' | 'number' | 'textarea' | 'select' | 'multiselect' | 'boolean' | 'money';
  required: boolean;
  options?: readonly string[];
  optionLabels?: Record<string, string>;
};
export function ConfiguredFields({
  fields,
  values,
  onChange,
  disabled = false,
  errors = {},
}: {
  fields: readonly ConfiguredField[];
  values: Record<string, unknown>;
  onChange: (values: Record<string, unknown>) => void;
  disabled?: boolean;
  errors?: Record<string, string>;
}) {
  const t = useUIStrings();
  const update = (key: string, value: unknown) => onChange({ ...values, [key]: value });
  return (
    <div className="grid gap-4">
      {fields.map((field) => {
        const value = values[field.key];
        if (field.kind === 'money') {
          const money =
            typeof value === 'object' && value !== null
              ? (value as { minorUnits?: number; currency?: 'USD' | 'ZWG' })
              : {};
          const currency = money.currency ?? 'USD';
          return (
            <fieldset
              key={field.key}
              className="grid gap-2"
              disabled={disabled}
              aria-describedby={errors[field.key] ? `amount-${field.key}-error` : undefined}
            >
              <legend className="font-semibold">{field.label}</legend>
              <FormField id={'amount-' + field.key} label={t.minorUnits} error={errors[field.key]}>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={money.minorUnits ?? ''}
                  onChange={(e) =>
                    update(field.key, {
                      currency,
                      minorUnits: e.target.value === '' ? undefined : Number(e.target.value),
                    })
                  }
                />
              </FormField>
              <Select.Root
                value={currency}
                onValueChange={(v) => update(field.key, { ...money, currency: v })}
              >
                <Select.Trigger aria-label={t.currency}>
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
              {Number.isSafeInteger(money.minorUnits) && (money.minorUnits ?? -1) >= 0 && (
                <Money value={{ minorUnits: money.minorUnits!, currency }} />
              )}
            </fieldset>
          );
        }
        if (field.kind === 'boolean')
          return (
            <label key={field.key} className="flex items-center gap-2">
              <Checkbox
                checked={value === true}
                aria-invalid={!!errors[field.key]}
                aria-describedby={errors[field.key] ? `verification-${field.key}-error` : undefined}
                disabled={disabled}
                onCheckedChange={(v) => update(field.key, v === true)}
              />
              {field.label}
              {errors[field.key] && (
                <span id={`verification-${field.key}-error`} role="alert">
                  {errors[field.key]}
                </span>
              )}
            </label>
          );
        if (field.kind === 'multiselect')
          return (
            <fieldset
              key={field.key}
              className="grid gap-2"
              disabled={disabled}
              aria-describedby={errors[field.key] ? `verification-${field.key}-error` : undefined}
            >
              <legend className="font-semibold">{field.label}</legend>
              {errors[field.key] && (
                <p id={`verification-${field.key}-error`} role="alert">
                  {errors[field.key]}
                </p>
              )}
              {(field.options ?? []).map((option) => {
                const selected = Array.isArray(value) ? (value as string[]) : [];
                return (
                  <label key={option} className="flex items-center gap-2">
                    <Checkbox
                      checked={selected.includes(option)}
                      onCheckedChange={(checked) =>
                        update(
                          field.key,
                          checked === true
                            ? [...selected, option]
                            : selected.filter((v) => v !== option)
                        )
                      }
                    />
                    {field.optionLabels?.[option] ?? option}
                  </label>
                );
              })}
            </fieldset>
          );
        return (
          <FormField
            key={field.key}
            id={'verification-' + field.key}
            label={field.label}
            error={errors[field.key]}
          >
            {field.kind === 'textarea' ? (
              <Textarea
                value={typeof value === 'string' ? value : ''}
                disabled={disabled}
                required={field.required}
                onChange={(e) => update(field.key, e.target.value)}
              />
            ) : field.kind === 'select' ? (
              <Select.Root
                value={typeof value === 'string' ? value : ''}
                disabled={disabled}
                onValueChange={(v) => update(field.key, v)}
              >
                <Select.Trigger
                  id={`verification-${field.key}`}
                  aria-label={field.label}
                  aria-invalid={!!errors[field.key]}
                  aria-describedby={
                    errors[field.key] ? `verification-${field.key}-error` : undefined
                  }
                >
                  <Select.Value />
                </Select.Trigger>
                <Select.Content>
                  {(field.options ?? []).map((option) => (
                    <Select.Item key={option} value={option}>
                      {field.optionLabels?.[option] ?? option}
                    </Select.Item>
                  ))}
                </Select.Content>
              </Select.Root>
            ) : (
              <Input
                type={field.kind === 'number' ? 'number' : 'text'}
                min={field.kind === 'number' ? 0 : undefined}
                value={typeof value === 'string' || typeof value === 'number' ? value : ''}
                disabled={disabled}
                required={field.required}
                onChange={(e) =>
                  update(
                    field.key,
                    field.kind === 'number' && e.target.value !== ''
                      ? Number(e.target.value)
                      : e.target.value
                  )
                }
              />
            )}
          </FormField>
        );
      })}
    </div>
  );
}
export type ReviewDecision = 'approve' | 'reject' | 'request_info';
export function VerificationDecisionForm({
  labels,
  onDecision,
  disabled = false,
  approvalBlocked = false,
  confirmation,
}: {
  labels: Record<ReviewDecision | 'reason' | 'submit', string>;
  onDecision: (action: ReviewDecision, reason: string) => void;
  disabled?: boolean;
  approvalBlocked?: boolean;
  confirmation?:
    | { title: string; consequence: string; confirm: string }
    | ((action: ReviewDecision) => { title: string; consequence: string; confirm: string });
}) {
  const t = useUIStrings();
  const [action, setAction] = useState<ReviewDecision | null>(null);
  const [reason, setReason] = useState('');
  const [open, setOpen] = useState(false);
  const submitRef = useRef<HTMLButtonElement>(null);
  const confirmContent =
    confirmation && action
      ? typeof confirmation === 'function'
        ? confirmation(action)
        : confirmation
      : undefined;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      !action ||
      (action === 'approve' && approvalBlocked) ||
      (action !== 'approve' && !reason.trim())
    )
      return;
    if (confirmation) setOpen(true);
    else onDecision(action, reason.trim());
  }
  return (
    <form onSubmit={submit} className="grid gap-4">
      <RadioGroup.Root
        aria-label={labels.submit}
        value={action ?? ''}
        disabled={disabled}
        onValueChange={(value) => setAction(value as ReviewDecision)}
        className="grid gap-2"
      >
        {(['approve', 'reject', 'request_info'] as const).map((option) => (
          <label key={option} className="flex min-h-touch items-center gap-2">
            <RadioGroup.Item value={option} aria-label={labels[option]} />
            {labels[option]}
          </label>
        ))}
      </RadioGroup.Root>
      {action && action !== 'approve' && (
        <FormField id="verification-reason" label={labels.reason}>
          <Textarea
            required
            value={reason}
            disabled={disabled}
            maxLength={1000}
            onChange={(e) => setReason(e.target.value)}
          />
        </FormField>
      )}
      <Button
        ref={submitRef}
        type="submit"
        disabled={disabled || !action || (action === 'approve' && approvalBlocked)}
      >
        {labels.submit}
      </Button>
      {confirmContent && action && (
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Content
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              submitRef.current?.focus();
            }}
          >
            <Dialog.Title>{confirmContent.title}</Dialog.Title>
            <Dialog.Description>{confirmContent.consequence}</Dialog.Description>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                onClick={() => {
                  setOpen(false);
                  onDecision(action, reason.trim());
                }}
              >
                {confirmContent.confirm}
              </Button>
              <Dialog.Close asChild>
                <Button variant="secondary">{t.cancel}</Button>
              </Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Root>
      )}
    </form>
  );
}
