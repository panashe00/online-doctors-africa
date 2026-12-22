import { PaymentFlow, type PaymentFlowState } from '../oda/payment-flow';
import { defineStatuses } from '../oda/status-definition';

export default { title: 'Payment flow' };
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
const methods = [
  { id: 'single', label: 'Single step', fields: [] },
  {
    id: 'confirm',
    label: 'Two steps',
    fields: [
      {
        key: 'scenario',
        label: 'Scenario',
        kind: 'select' as const,
        required: true,
        options: ['Success', 'Failure'],
      },
    ],
  },
];
const statuses = defineStatuses({
  processing: {
    label: 'Processing payment',
    description: 'Submitting payment',
    tone: 'pending',
    icon: 'clock',
  },
  pending: { label: 'Pending', description: 'Waiting for payment', tone: 'pending', icon: 'clock' },
  requires_confirmation: {
    label: 'Confirmation required',
    description: 'Confirm to continue',
    tone: 'pending',
    icon: 'clock',
  },
  succeeded: {
    label: 'Successful',
    description: 'Payment received',
    tone: 'success',
    icon: 'check',
  },
  failed: { label: 'Failed', description: 'Payment failed', tone: 'danger', icon: 'alert' },
});
const story = (state: PaymentFlowState) => ({
  render: () => (
    <main>
      <h1>Payment flow</h1>
      <PaymentFlow
        state={state}
        labels={labels}
        methods={methods}
        selected="confirm"
        values={{ scenario: 'Success' }}
        statuses={statuses}
        amount={{ minorUnits: 1250n, currency: 'USD' }}
        consequence="This adds funds to your wallet."
        onMethod={() => {}}
        onFields={() => {}}
        onNext={() => {}}
        onBack={() => {}}
        onPay={() => {}}
        onConfirm={() => {}}
        onRetry={() => {}}
        onDone={() => {}}
      />
    </main>
  ),
});
export const Choose = story('choose');
export const Details = story('details');
export const Review = story('review');
export const Confirm = story('confirm');
export const Pending = story('pending');
export const Success = story('success');
export const Failure = story('failure');
export const Loading = story('loading');
export const Empty = story('empty');
export const Error = story('error');
export const Offline = story('offline');

export const Processing = story('processing');
