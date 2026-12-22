'use client';
import { useRef, useState, type FormEvent } from 'react';
import { Button, Checkbox, FormField, Input, Select } from '../primitives';
import { DataView, type DataState } from './components';

export type SearchFilterDefinition = {
  key: string;
  kind: 'select' | 'moneyRange' | 'boolean';
  label: string;
  options: { value: string; label: string }[];
};
export function SearchFilterPanel({
  filters,
  initial,
  labels,
  state = 'ready',
  onApply,
  onRetry,
}: {
  filters: SearchFilterDefinition[];
  initial: Record<string, string>;
  labels: {
    search: string;
    apply: string;
    reset: string;
    all: string;
    currency: string;
    min: string;
    max: string;
    currencyRequired: string;
    invalidRange: string;
  };
  state?: DataState;
  onApply: (values: Record<string, string>) => void;
  onRetry?: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<'currency' | 'range' | null>(null);
  const form = useRef<HTMLFormElement>(null);
  function focusField(id: string) {
    requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('#' + id)?.focus());
  }
  const change = (key: string, value: string) => {
    setError(null);
    setValues((v) => ({ ...v, [key]: value }));
  };
  function submit(event: FormEvent) {
    event.preventDefault();
    if ((values.minFee || values.maxFee) && !values.currency) {
      setError('currency');
      focusField('filter-currency');
      return;
    }
    if (
      [values.minFee, values.maxFee].some((v) => v && !/^[0-9]{1,15}$/.test(v)) ||
      (values.minFee && values.maxFee && BigInt(values.minFee) > BigInt(values.maxFee))
    ) {
      setError('range');
      focusField('filter-minFee');
      return;
    }
    onApply(Object.fromEntries(Object.entries(values).filter(([, value]) => value.trim() !== '')));
  }
  function select(
    key: string,
    label: string,
    options: SearchFilterDefinition['options'],
    allowAll: boolean
  ) {
    return (
      <FormField key={key} id={'filter-' + key} label={label}>
        <Select.Root
          value={values[key] || (allowAll ? '__all__' : '')}
          onValueChange={(v) => change(key, v === '__all__' ? '' : v)}
        >
          <Select.Trigger id={'filter-' + key} aria-label={label}>
            <Select.Value placeholder={labels.all} />
          </Select.Trigger>
          <Select.Content>
            {allowAll && <Select.Item value="__all__">{labels.all}</Select.Item>}
            {options.map((o) => (
              <Select.Item key={o.value} value={o.value}>
                {o.label}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </FormField>
    );
  }
  return (
    <DataView state={state} onRetry={onRetry}>
      <form ref={form} onSubmit={submit} className="grid gap-4 rounded-md border bg-surface p-4">
        <FormField id="filter-query" label={labels.search}>
          <Input
            value={values.q ?? ''}
            onChange={(e) => change('q', e.target.value)}
            maxLength={200}
          />
        </FormField>
        {filters.map((f) => {
          if (f.kind === 'select') return select(f.key, f.label, f.options, true);
          if (f.kind === 'boolean')
            return (
              <label key={f.key} className="flex items-center gap-2">
                <Checkbox
                  checked={values[f.key] === 'true'}
                  onCheckedChange={(v) => change(f.key, v === true ? 'true' : '')}
                />
                {f.label}
              </label>
            );
          return (
            <fieldset key={f.key} className="grid gap-2">
              <legend className="font-semibold">{f.label}</legend>
              {select('currency', labels.currency, f.options, true)}
              {error === 'currency' && <p role="alert">{labels.currencyRequired}</p>}
              {(['minFee', 'maxFee'] as const).map((key, i) => (
                <FormField key={key} id={'filter-' + key} label={i ? labels.max : labels.min}>
                  <Input
                    inputMode="numeric"
                    pattern="[0-9]{1,15}"
                    value={values[key] ?? ''}
                    onChange={(e) => change(key, e.target.value)}
                  />
                </FormField>
              ))}
              {error === 'range' && <p role="alert">{labels.invalidRange}</p>}
            </fieldset>
          );
        })}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{labels.apply}</Button>
          <Button
            variant="secondary"
            onClick={() => {
              setValues({});
              setError(null);
              onApply({});
            }}
          >
            {labels.reset}
          </Button>
        </div>
      </form>
    </DataView>
  );
}
