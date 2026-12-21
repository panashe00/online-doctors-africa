import { useState } from 'react';
import { Button } from '../primitives';
import {
  ConfirmAction,
  DataView,
  FileUpload,
  Money,
  MoneyBreakdown,
  PaymentSheet,
  ProfileCard,
  QueueTracker,
  RecommendedTag,
  ReviewQueueList,
  SensitiveField,
  SlotPicker,
  StatusBadge,
  StatusTimeline,
  VerifiedBadge,
} from '../oda/components';
import { consultationStatuses, paymentStatuses } from './fixtures';

export default { title: 'ODA products' };
export const MoneyValues = {
  render: () => (
    <div className="space-y-4">
      <Money value={{ minorUnits: 1250, currency: 'USD' }} />
      <MoneyBreakdown
        pending={{ minorUnits: 250, currency: 'USD' }}
        held={{ minorUnits: 500, currency: 'ZWG' }}
        available={{ minorUnits: 4200, currency: 'USD' }}
      />
    </div>
  ),
};
export const Timeline = {
  render: () => (
    <StatusTimeline
      definitions={consultationStatuses}
      steps={[{ id: 'requested' }, { id: 'confirmed' }, { id: 'completed' }]}
      current="confirmed"
    />
  ),
};
export const Statuses = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {Object.keys(consultationStatuses).map((status) => (
        <StatusBadge key={status} definitions={consultationStatuses} status={status} />
      ))}
      <StatusBadge definitions={paymentStatuses} status="held" />
    </div>
  ),
};
export const Profile = {
  render: () => (
    <ProfileCard
      name="Dr. Tariro Moyo"
      specialty="General practice"
      verification={<VerifiedBadge />}
      recommendation={<RecommendedTag />}
    >
      <Button>View profile</Button>
    </ProfileCard>
  ),
};
export const DataStates = {
  render: () => (
    <div className="grid gap-4">
      {(['loading', 'empty', 'error', 'offline', 'ready'] as const).map((state) => (
        <DataView key={state} state={state} onRetry={() => undefined}>
          <p>Visit details</p>
        </DataView>
      ))}
    </div>
  ),
};
export const Sensitive = {
  render: () => (
    <SensitiveField label="Patient identifier" value="ODA-1042" onReveal={() => undefined} />
  ),
};
export const Confirm = {
  render: () => (
    <ConfirmAction
      trigger="Refund payment"
      title="Confirm refund"
      consequence="This returns funds to the patient."
      amount={{ minorUnits: 1250, currency: 'USD' }}
      confirmLabel="Confirm refund"
      onConfirm={() => undefined}
    />
  ),
};
export const Payment = {
  render: () => (
    <PaymentSheet
      trigger={<Button>Review payment</Button>}
      title="Payment details"
      description="Review the amount before paying."
    >
      <Money value={{ minorUnits: 1250, currency: 'USD' }} />
    </PaymentSheet>
  ),
};
export const Upload = {
  render: () => (
    <FileUpload
      label="Upload referral"
      maxBytes={5000000}
      acceptedTypes={['application/pdf']}
      onUpload={async (_file, progress) => {
        progress(50);
      }}
    />
  ),
};
export const Queue = {
  render: () => (
    <QueueTracker
      position={3}
      estimate="Estimated wait: 15 minutes"
      definitions={consultationStatuses}
      status="requested"
    />
  ),
};
export const Slots = {
  render: function SlotsStory() {
    const [selected, setSelected] = useState('');
    return (
      <SlotPicker
        label="Available times"
        slots={[
          { id: '10', label: '10:00' },
          { id: '11', label: '11:00' },
          { id: '12', label: '12:00', disabled: true },
        ]}
        selected={selected}
        onSelect={setSelected}
      />
    );
  },
};
export const Review = {
  render: function ReviewStory() {
    const [selected, setSelected] = useState('one');
    return (
      <ReviewQueueList
        items={[
          { id: 'one', label: 'Request 1042', status: 'Pending' },
          { id: 'two', label: 'Request 1043', status: 'Held' },
        ]}
        selected={selected}
        onSelect={setSelected}
      />
    );
  },
};

function RecipientConfirmation() {
  const [reviewed, setReviewed] = useState(false);
  return (
    <ConfirmAction
      trigger="Review adjustment"
      title="Confirm adjustment"
      consequence="Credit the selected account."
      amount={{ minorUnits: 1000, currency: 'USD' }}
      details={
        <SensitiveField
          label="Account ID"
          value="12345678-1234-1234-1234-123456789012"
          onReveal={() => setReviewed(true)}
        />
      }
      confirmDisabled={!reviewed}
      confirmLabel="Confirm adjustment"
      onConfirm={() => setReviewed(false)}
    />
  );
}
export const RecipientReview = { render: () => <RecipientConfirmation /> };
