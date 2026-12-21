import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { ConfiguredFields, VerificationDecisionForm } from '../src/oda/verification';
afterEach(cleanup);
it('renders configured fields and returns edits', async () => {
  const user = userEvent.setup();
  let values: Record<string, unknown> = {};
  render(
    <ConfiguredFields
      fields={[{ key: 'license', label: 'License', kind: 'text', required: true }]}
      values={{}}
      onChange={(next) => {
        values = next;
      }}
    />
  );
  await user.type(screen.getByLabelText('License'), 'A');
  expect(values).toEqual({ license: 'A' });
});
it('requires a reason for rejection', async () => {
  const user = userEvent.setup();
  const decisions: string[] = [];
  render(
    <VerificationDecisionForm
      labels={{
        approve: 'Approve',
        reject: 'Reject',
        request_info: 'Request info',
        reason: 'Reason',
        submit: 'Submit decision',
      }}
      onDecision={(action) => decisions.push(action)}
    />
  );
  await user.click(screen.getByRole('radio', { name: 'Reject' }));
  await user.click(screen.getByRole('button', { name: 'Submit decision' }));
  expect(decisions).toEqual([]);
  await user.type(screen.getByLabelText('Reason'), 'Missing license');
  await user.click(screen.getByRole('button', { name: 'Submit decision' }));
  expect(decisions).toEqual(['reject']);
});

it('renders money in minor units and keeps the currency with the amount', async () => {
  const user = userEvent.setup();
  let values: Record<string, unknown> = {};
  render(
    <ConfiguredFields
      fields={[{ key: 'fee', label: 'Fee', kind: 'money', required: false }]}
      values={{}}
      onChange={(next) => {
        values = next;
      }}
    />
  );
  await user.click(screen.getByLabelText('Minor units'));
  await user.paste('1250');
  expect(values.fee).toEqual({ minorUnits: 1250, currency: 'USD' });
});

it('requires an explicit review decision before submission', async () => {
  const user = userEvent.setup();
  const decisions: string[] = [];
  render(
    <VerificationDecisionForm
      labels={{
        approve: 'Approve',
        reject: 'Reject',
        request_info: 'Request info',
        reason: 'Reason',
        submit: 'Submit decision',
      }}
      onDecision={(action) => decisions.push(action)}
    />
  );
  await user.click(screen.getByRole('button', { name: 'Submit decision' }));
  expect(decisions).toEqual([]);
});

it('identifies sensitive reveal controls by field', async () => {
  const { SensitiveField } = await import('../src/oda/components');
  render(<SensitiveField label="License number" value="123" onReveal={() => undefined} />);
  expect(screen.getByRole('button', { name: 'Reveal License number' })).toBeTruthy();
});

it('reports upload activity until the upload completes', async () => {
  const { FileUpload } = await import('../src/oda/components');
  const user = userEvent.setup();
  const activity: boolean[] = [];
  let finish!: () => void;
  render(
    <FileUpload
      label="License"
      maxBytes={100}
      acceptedTypes={['application/pdf']}
      onBusyChange={(busy) => activity.push(busy)}
      onUpload={() =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
      }
    />
  );
  await user.upload(
    screen.getByLabelText('License'),
    new File(['pdf'], 'license.pdf', { type: 'application/pdf' })
  );
  expect(activity).toEqual([true]);
  const { act } = await import('@testing-library/react');
  await act(async () => finish());
  expect(activity).toEqual([true, false]);
});

it('requires evidence and a confirmation before approving', async () => {
  const user = userEvent.setup();
  const decisions: string[] = [];
  const labels = {
    approve: 'Approve',
    reject: 'Reject',
    request_info: 'Request info',
    reason: 'Reason',
    submit: 'Submit decision',
  };
  const confirmation = {
    title: 'Confirm decision',
    consequence: 'This verifies the profile.',
    confirm: 'Confirm',
  };
  const { rerender } = render(
    <VerificationDecisionForm
      labels={labels}
      approvalBlocked
      confirmation={confirmation}
      onDecision={(action) => decisions.push(action)}
    />
  );
  await user.click(screen.getByRole('radio', { name: 'Approve' }));
  expect(
    (screen.getByRole('button', { name: 'Submit decision' }) as HTMLButtonElement).disabled
  ).toBe(true);
  rerender(
    <VerificationDecisionForm
      labels={labels}
      confirmation={confirmation}
      onDecision={(action) => decisions.push(action)}
    />
  );
  await user.click(screen.getByRole('button', { name: 'Submit decision' }));
  expect(decisions).toEqual([]);
  await user.click(screen.getByRole('button', { name: 'Confirm' }));
  expect(decisions).toEqual(['approve']);
});

it('associates configured errors with selection controls', () => {
  render(
    <ConfiguredFields
      fields={[
        { key: 'specialty', label: 'Specialty', kind: 'select', required: true, options: ['care'] },
        {
          key: 'formats',
          label: 'Formats',
          kind: 'multiselect',
          required: true,
          options: ['chat'],
        },
      ]}
      values={{}}
      onChange={() => {}}
      errors={{ specialty: 'Required', formats: 'Choose a format' }}
    />
  );
  const select = screen.getByRole('combobox', { name: 'Specialty' });
  expect(select.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(select.getAttribute('aria-describedby')!)?.textContent).toBe(
    'Required'
  );
  const group = screen.getByRole('group', { name: 'Formats' });
  expect(document.getElementById(group.getAttribute('aria-describedby')!)?.textContent).toBe(
    'Choose a format'
  );
});
