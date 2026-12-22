import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { PaymentFlow } from '../src/oda/payment-flow';

afterEach(cleanup);
const labels = {
  method: 'Payment method',
  details: 'Payment details',
  review: 'Review payment',
  next: 'Continue',
  back: 'Back',
  pay: 'Pay now',
  confirm: 'Confirm payment',
  retry: 'Try again',
  done: 'Done',
};
const statuses = {
  pending: { label: 'Pending', description: 'Awaiting payment', tone: 'pending', icon: 'clock' },
  succeeded: {
    label: 'Successful',
    description: 'Payment received',
    tone: 'success',
    icon: 'check',
  },
  failed: { label: 'Failed', description: 'Payment failed', tone: 'danger', icon: 'alert' },
} as const;
const methods = [
  { id: 'one', label: 'First method', fields: [] },
  { id: 'two', label: 'Second method', fields: [] },
];
it('selects a method before continuing', async () => {
  const onMethod = vi.fn();
  const onNext = vi.fn();
  render(
    <PaymentFlow
      state="choose"
      labels={labels}
      methods={methods}
      selected="one"
      onMethod={onMethod}
      onNext={onNext}
      statuses={statuses}
    />
  );
  await userEvent.click(screen.getByRole('radio', { name: 'Second method' }));
  expect(onMethod).toHaveBeenCalledWith('two');
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }));
  expect(onNext).toHaveBeenCalledOnce();
});
it('announces the confirmed payment status', () => {
  render(
    <PaymentFlow
      state="success"
      labels={labels}
      methods={methods}
      statuses={statuses}
      amount={{ minorUnits: 1250n, currency: 'USD' }}
    />
  );
  expect(screen.getByText('Successful')).toBeTruthy();
  expect(screen.getByText(/12.50/)).toBeTruthy();
});

it('shows the method group name and announces processing', () => {
  const { rerender } = render(
    <PaymentFlow
      state="choose"
      labels={labels}
      methods={methods}
      selected="one"
      statuses={statuses}
    />
  );
  expect(screen.getByText('Payment method')).toBeTruthy();
  rerender(
    <PaymentFlow
      state="processing"
      labels={labels}
      methods={methods}
      statuses={{
        ...statuses,
        processing: {
          label: 'Processing payment',
          description: 'Submitting payment',
          tone: 'pending',
          icon: 'clock',
        },
      }}
    />
  );
  expect(screen.getByRole('status').textContent).toContain('Processing payment');
});
it('shows the consequence beside the reviewed amount', () => {
  render(
    <PaymentFlow
      state="review"
      labels={labels}
      methods={methods}
      selected="one"
      amount={{ minorUnits: 1250n, currency: 'USD' }}
      statuses={statuses}
      consequence="This adds funds to your wallet."
    />
  );
  expect(screen.getByText('This adds funds to your wallet.')).toBeTruthy();
  expect(screen.getByText(/12.50/)).toBeTruthy();
});
it('announces payment outcomes', () => {
  render(<PaymentFlow state="success" labels={labels} methods={methods} statuses={statuses} />);
  expect(screen.getByRole('status').textContent).toContain('Successful');
});
