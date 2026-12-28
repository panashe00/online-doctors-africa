import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import * as clinical from '../src/oda/clinical-entry';

afterEach(cleanup);
it('requires all clinical fields before submission', async () => {
  const submit = vi.fn(async () => true);
  const user = userEvent.setup();
  render(
    <clinical.ClinicalEntryForm
      fields={[{ key: 'content', label: 'Note', multiline: true }]}
      labels={{ submit: 'Save', pending: 'Saving…', required: 'Required' }}
      onSubmit={submit}
    />
  );
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Required')).toBeTruthy();
  await user.type(screen.getByRole('textbox', { name: 'Note' }), 'Finding');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(submit).toHaveBeenCalledWith({ content: 'Finding' });
});
it('selects a formulary result with the keyboard', async () => {
  const selected = vi.fn();
  const user = userEvent.setup();
  render(
    <clinical.FormularySelector
      label="Medication"
      options={[{ id: '1', name: 'Example' }]}
      onSearch={() => undefined}
      onSelect={selected}
      state="ready"
      emptyLabel="No results"
      minimumQueryLabel="Type at least two characters to search."
    />
  );
  await user.click(screen.getByRole('combobox', { name: 'Medication' }));
  await user.keyboard('{ArrowDown}{Enter}');
  expect(selected).toHaveBeenCalledWith({ id: '1', name: 'Example' });
});

it('shows a distinct saving state while a clinical entry is being submitted', async () => {
  let finish!: (saved: boolean) => void;
  const pending = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const user = userEvent.setup();
  render(
    <clinical.ClinicalEntryForm
      fields={[{ key: 'content', label: 'Note' }]}
      labels={{ submit: 'Save', pending: 'Saving…', required: 'Required' }}
      onSubmit={() => pending}
    />
  );
  await user.type(screen.getByRole('textbox', { name: 'Note' }), 'Finding');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  const pendingButton = screen.getByRole('button', { name: 'Saving…' }) as HTMLButtonElement;
  expect(pendingButton.disabled).toBe(true);
  expect(pendingButton.getAttribute('aria-busy')).toBe('true');
  expect(pendingButton.querySelector('[aria-live="polite"]')?.textContent).toBe('Saving…');
  finish(true);
});

it('explains the minimum query before showing formulary results', async () => {
  const user = userEvent.setup();
  render(
    <clinical.FormularySelector
      label="Medication"
      options={[]}
      onSearch={() => undefined}
      onSelect={() => undefined}
      state="ready"
      emptyLabel="No medications found"
      minimumQueryLabel="Type at least two characters to search."
    />
  );
  await user.click(screen.getByRole('combobox', { name: 'Medication' }));
  expect(screen.getByRole('status').textContent).toBe('Type at least two characters to search.');
  expect(screen.queryByText('No medications found')).toBeNull();
  await user.type(screen.getByRole('combobox', { name: 'Medication' }), 'zz');
  expect(screen.getByRole('status').textContent).toBe('No medications found');
});

it('gives each formulary option a minimum touch target', async () => {
  const user = userEvent.setup();
  render(
    <clinical.FormularySelector
      label="Medication"
      options={[{ id: '1', name: 'Example' }]}
      onSearch={() => undefined}
      onSelect={() => undefined}
      state="ready"
      emptyLabel="No medications found"
      minimumQueryLabel="Type at least two characters to search."
    />
  );
  await user.type(screen.getByRole('combobox', { name: 'Medication' }), 'me');
  expect(screen.getByRole('option', { name: 'Example' }).classList.contains('min-h-touch')).toBe(
    true
  );
});
