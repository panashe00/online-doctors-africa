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
      labels={{ submit: 'Save', required: 'Required' }}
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
    />
  );
  await user.click(screen.getByRole('combobox', { name: 'Medication' }));
  await user.keyboard('{ArrowDown}{Enter}');
  expect(selected).toHaveBeenCalledWith({ id: '1', name: 'Example' });
});
