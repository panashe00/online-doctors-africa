import { useState } from 'react';
import { ConfiguredFields, VerificationDecisionForm } from '../oda/verification';
export default { title: 'Verification' };
const fields = [
  { key: 'license', label: 'License number', kind: 'text' as const, required: true },
  { key: 'experience', label: 'Years of experience', kind: 'number' as const, required: true },
  { key: 'bio', label: 'Biography', kind: 'textarea' as const, required: false },
  {
    key: 'format',
    label: 'Format',
    kind: 'select' as const,
    required: true,
    options: ['Video', 'Chat'],
  },
  {
    key: 'services',
    label: 'Services',
    kind: 'multiselect' as const,
    required: true,
    options: ['Video', 'Chat'],
  },
  { key: 'fee', label: 'Fee', kind: 'money' as const, required: false },
  { key: 'consent', label: 'Confirm details', kind: 'boolean' as const, required: true },
];
export const Fields = {
  render: function FieldsStory() {
    const [values, setValues] = useState<Record<string, unknown>>({});
    return <ConfiguredFields fields={fields} values={values} onChange={setValues} />;
  },
};
export const FieldStates = {
  render: () => (
    <div className="grid gap-4">
      <ConfiguredFields
        fields={fields.slice(0, 1)}
        values={{}}
        onChange={() => {}}
        errors={{ license: 'License is required' }}
      />
      <ConfiguredFields
        fields={fields.slice(0, 1)}
        values={{ license: '123' }}
        onChange={() => {}}
        disabled
      />
    </div>
  ),
};
export const Decision = {
  render: () => (
    <VerificationDecisionForm
      labels={{
        approve: 'Approve',
        reject: 'Reject',
        request_info: 'Request information',
        reason: 'Reason',
        submit: 'Submit decision',
      }}
      onDecision={() => {}}
    />
  ),
};
export const DecisionDisabled = {
  render: () => (
    <VerificationDecisionForm
      disabled
      labels={{
        approve: 'Approve',
        reject: 'Reject',
        request_info: 'Request information',
        reason: 'Reason',
        submit: 'Submit decision',
      }}
      onDecision={() => {}}
    />
  ),
};

const decisionLabels = {
  approve: 'Approve',
  reject: 'Reject',
  request_info: 'Request information',
  reason: 'Reason',
  submit: 'Submit decision',
};
export const RejectionReason = {
  render: () => <VerificationDecisionForm labels={decisionLabels} onDecision={() => {}} />,
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    Array.from(canvasElement.querySelectorAll<HTMLElement>('[role=radio]'))
      .find((button) => button.getAttribute('aria-label') === decisionLabels.reject)
      ?.click();
  },
};
export const InformationRequest = {
  render: () => <VerificationDecisionForm labels={decisionLabels} onDecision={() => {}} />,
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    Array.from(canvasElement.querySelectorAll<HTMLElement>('[role=radio]'))
      .find((button) => button.getAttribute('aria-label') === decisionLabels.request_info)
      ?.click();
  },
};

export const ApprovalRequiresEvidence = {
  render: () => (
    <VerificationDecisionForm
      labels={decisionLabels}
      approvalBlocked
      confirmation={{
        title: 'Confirm review decision',
        consequence: 'Approval verifies the provider profile. Permission flags remain unchanged.',
        confirm: 'Approve',
      }}
      onDecision={() => {}}
    />
  ),
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    canvasElement.querySelector<HTMLElement>('[role=radio][aria-label="Approve"]')?.click();
  },
};

export const ConfirmedDecision = {
  render: () => (
    <VerificationDecisionForm
      labels={decisionLabels}
      confirmation={{
        title: 'Confirm review decision',
        consequence: 'The applicant will receive the reason.',
        confirm: 'Reject',
      }}
      onDecision={() => {}}
    />
  ),
  play: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    canvasElement.querySelector<HTMLElement>('[role=radio][aria-label="Reject"]')?.click();
  },
};
