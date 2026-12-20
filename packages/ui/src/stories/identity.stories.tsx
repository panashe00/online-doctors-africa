import {
  ActionLink,
  AuthenticationForm,
  ContextSwitcher,
  IdentityLayout,
  type AuthFormState,
} from '../oda/identity';

export default { title: 'Identity' };
const labels = {
  identifier: 'Email or phone',
  code: 'One-time code',
  submit: 'Continue',
  back: 'Back',
  feedback: 'Check your code and try again.',
};
const states: AuthFormState[] = ['idle', 'submitting', 'invalid', 'expired', 'locked', 'offline'];
export const Identifier = {
  render: () => (
    <AuthenticationForm step="identifier" state="idle" labels={labels} onSubmit={() => {}} />
  ),
};
export const CodeStates = {
  render: () => (
    <div className="grid gap-4">
      {states.map((state) => (
        <AuthenticationForm
          key={state}
          step="code"
          state={state}
          labels={labels}
          onSubmit={() => {}}
          onBack={() => {}}
        />
      ))}
    </div>
  ),
};
const options = [
  { value: 'patient', label: 'Patient' },
  { value: 'nurse', label: 'Nurse' },
];
export const SwitcherStates = {
  render: () => (
    <div className="grid gap-4">
      {(['ready', 'switching', 'error', 'unavailable', 'offline'] as const).map((state) => (
        <ContextSwitcher
          key={state}
          value="patient"
          options={options}
          label="Active context"
          state={state}
          feedback={state === 'error' ? 'Could not switch context.' : undefined}
          onChange={() => {}}
        />
      ))}
    </div>
  ),
};

export const Layout = {
  render: () => (
    <IdentityLayout
      title="Sign in"
      description="Continue to your account."
      footer={<ActionLink href="#signup">Create account</ActionLink>}
    >
      <AuthenticationForm step="identifier" state="idle" labels={labels} onSubmit={() => {}} />
    </IdentityLayout>
  ),
};
