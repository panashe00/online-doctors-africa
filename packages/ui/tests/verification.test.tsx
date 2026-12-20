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
  await user.click(screen.getByRole('button', { name: 'Reject' }));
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
