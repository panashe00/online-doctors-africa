'use client';
import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Button, FormField, Input, Textarea } from '../primitives';
import { DataView, type DataState } from './components';

export function ClinicalEntryForm({
  fields,
  labels,
  onSubmit,
  disabled = false,
  state = 'ready',
}: {
  fields: { key: string; label: string; multiline?: boolean }[];
  labels: { submit: string; pending: string; required: string };
  onSubmit: (values: Record<string, string>) => Promise<boolean>;
  disabled?: boolean;
  state?: DataState;
}) {
  const prefix = useId();
  const [values, setValues] = useState<Record<string, string>>({});
  const [invalid, setInvalid] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    const missing = fields.filter((field) => !values[field.key]?.trim()).map((field) => field.key);
    setInvalid(missing);
    if (missing.length) {
      form.current?.querySelector<HTMLElement>(`[data-field="${missing[0]}"]`)?.focus();
      return;
    }
    setBusy(true);
    try {
      if (await onSubmit(values)) setValues({});
    } finally {
      setBusy(false);
    }
  }
  return (
    <DataView state={state}>
      <form ref={form} onSubmit={(event) => void submit(event)} className="space-y-4">
        {fields.map((field) => {
          const props = {
            'data-field': field.key,
            value: values[field.key] ?? '',
            disabled: disabled || busy,
            onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
              setValues((old) => ({ ...old, [field.key]: event.target.value }));
              setInvalid((old) => old.filter((key) => key !== field.key));
            },
          };
          return (
            <FormField
              key={field.key}
              id={prefix + field.key}
              label={field.label}
              error={invalid.includes(field.key) ? labels.required : undefined}
            >
              {field.multiline ? <Textarea {...props} /> : <Input {...props} />}
            </FormField>
          );
        })}
        <Button type="submit" disabled={disabled || busy} aria-busy={busy}>
          <span aria-live="polite">{busy ? labels.pending : labels.submit}</span>
        </Button>
      </form>
    </DataView>
  );
}

export type FormularyOption = { id: string; name: string };
export function FormularySelector({
  label,
  options,
  onSearch,
  onSelect,
  state,
  emptyLabel,
  minimumQueryLabel,
  disabled = false,
}: {
  label: string;
  options: FormularyOption[];
  onSearch: (query: string) => void;
  onSelect: (option: FormularyOption) => void;
  state: DataState;
  emptyLabel: string;
  minimumQueryLabel: string;
  disabled?: boolean;
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  function select(option: FormularyOption) {
    setQuery(option.name);
    setOpen(false);
    setActive(-1);
    onSelect(option);
  }
  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      setActive((index) =>
        options.length
          ? event.key === 'ArrowDown'
            ? (index + 1) % options.length
            : index <= 0
              ? options.length - 1
              : index - 1
          : -1
      );
    } else if (event.key === 'Enter' && open && active >= 0 && options[active]) {
      event.preventDefault();
      select(options[active]);
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    }
  }
  return (
    <div className="space-y-2">
      <FormField id={id} label={label}>
        <Input
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={id + '-options'}
          aria-activedescendant={open && active >= 0 ? id + '-option-' + active : undefined}
          value={query}
          disabled={disabled || state === 'offline'}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={keyDown}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(-1);
            setOpen(true);
            onSearch(event.target.value);
          }}
        />
      </FormField>
      {open && (
        <div id={id + '-options'}>
          {state === 'ready' && query.trim().length < 2 ? (
            <p role="status">{minimumQueryLabel}</p>
          ) : (
            <DataView state={state} empty={<p role="status">{emptyLabel}</p>}>
              {options.length ? (
                <ul role="listbox" aria-label={label}>
                  {options.map((option, index) => (
                    <li
                      key={option.id}
                      id={id + '-option-' + index}
                      role="option"
                      aria-selected={index === active}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => select(option)}
                      className={
                        index === active
                          ? 'flex min-h-touch items-center rounded-sm bg-surface-muted px-3'
                          : 'flex min-h-touch items-center rounded-sm px-3'
                      }
                    >
                      {option.name}
                    </li>
                  ))}
                </ul>
              ) : (
                <p role="status">{emptyLabel}</p>
              )}
            </DataView>
          )}
        </div>
      )}
    </div>
  );
}
