'use client';

import { useState, type FormEvent } from 'react';
import { Button, FormField, Input, Select } from '../primitives';
import { OfflineBanner } from './components';

export type AuthFormState = 'idle' | 'submitting' | 'invalid' | 'expired' | 'locked' | 'offline';
export type AuthFormLabels = {
  identifier: string;
  code: string;
  submit: string;
  back: string;
  feedback: string;
};

export function AuthenticationForm({
  step,
  state,
  labels,
  onSubmit,
  onBack,
}: {
  step: 'identifier' | 'code';
  state: AuthFormState;
  labels: AuthFormLabels;
  onSubmit: (value: string) => void;
  onBack?: () => void;
}) {
  const [value, setValue] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(value);
  }
  return (
    <form
      onSubmit={submit}
      className="mx-auto grid w-full max-w-md gap-4 rounded-md border bg-surface p-4 sm:p-6"
    >
      <FormField
        id={step}
        label={labels[step]}
        error={state === 'invalid' ? labels.feedback : undefined}
      >
        <Input
          key={step}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          autoComplete={step === 'code' ? 'one-time-code' : 'username'}
          inputMode={step === 'code' ? 'numeric' : 'text'}
          pattern={step === 'code' ? '[0-9]{6}' : undefined}
          required
          disabled={state === 'submitting'}
        />
      </FormField>
      {(state === 'expired' || state === 'locked') && <p role="alert">{labels.feedback}</p>}
      {state === 'offline' && <OfflineBanner />}
      <Button
        type="submit"
        disabled={state === 'submitting' || state === 'locked' || state === 'offline'}
      >
        {labels.submit}
      </Button>
      {onBack && (
        <Button variant="secondary" onClick={onBack}>
          {labels.back}
        </Button>
      )}
    </form>
  );
}

export function ContextSwitcher({
  value,
  options,
  label,
  state,
  feedback,
  onChange,
}: {
  value: string;
  options: readonly { value: string; label: string }[];
  label: string;
  state: 'ready' | 'switching' | 'error' | 'unavailable' | 'offline';
  feedback?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid min-w-0 gap-1">
      <Select.Root
        value={value}
        onValueChange={onChange}
        disabled={state !== 'ready' || !options.length}
      >
        <Select.Trigger aria-label={label}>
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {options.map((option) => (
            <Select.Item key={option.value} value={option.value}>
              {option.label}
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Root>
      {feedback && (
        <p role={state === 'error' ? 'alert' : 'status'} className="text-sm text-text-muted">
          {feedback}
        </p>
      )}
      {state === 'offline' && <OfflineBanner />}
    </div>
  );
}

export function IdentityLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="mx-auto grid min-h-screen max-w-lg content-center gap-4 p-4 sm:p-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl">{title}</h1>
        {description && <p className="text-text-muted">{description}</p>}
      </header>
      {children}
      {footer}
    </main>
  );
}

export function ActionLink({
  href,
  children,
  accessibleName,
  onClick,
}: {
  href: string;
  children: React.ReactNode;
  accessibleName?: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  return (
    <a
      href={href}
      aria-label={accessibleName}
      onClick={onClick}
      className="inline-flex min-h-touch items-center font-semibold text-action underline"
    >
      {children}
    </a>
  );
}
