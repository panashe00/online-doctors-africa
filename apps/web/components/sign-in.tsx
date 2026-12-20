'use client';

import { AuthenticationForm, Button, IdentityLayout, type AuthFormState } from '@oda/ui';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { authApi } from './auth-client';

export function SignIn() {
  const t = useTranslations('identity');
  const router = useRouter();
  const [intent, setIntent] = useState<'signup' | 'signin'>('signin');
  const [challenge, setChallenge] = useState<string>();
  const [state, setState] = useState<AuthFormState>('idle');
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) setState((previous) => (previous === 'offline' ? 'idle' : previous));
    };
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  async function submit(value: string) {
    setState('submitting');
    try {
      if (!challenge) {
        const { data, response } = await authApi.POST('/auth/otp', {
          body: { identifier: value, intent },
        });
        if (response.status === 429) setState('locked');
        else if (!data) setState('invalid');
        else {
          setChallenge(data.challengeId);
          setState('idle');
        }
      } else {
        const { data, response } = await authApi.POST('/auth/verify', {
          body: { challengeId: challenge, code: value },
        });
        if (response.status === 429) setState('locked');
        else if (!data) setState('invalid');
        else {
          router.replace('/workspace');
          router.refresh();
        }
      }
    } catch {
      setState(navigator.onLine ? 'invalid' : 'offline');
    }
  }

  function reset() {
    setChallenge(undefined);
    setState('idle');
  }
  const feedback =
    state === 'locked' ? t('locked') : challenge ? t('invalidCode') : t('invalidIdentifier');
  return (
    <IdentityLayout
      title={challenge ? t('verifyTitle') : t(intent)}
      description={challenge ? t('verifyDescription') : t('description')}
      footer={
        challenge ? (
          <Button variant="secondary" onClick={reset}>
            {t('restart')}
          </Button>
        ) : undefined
      }
    >
      {!challenge && (
        <AuthMode
          intent={intent}
          onChange={(next) => {
            setIntent(next);
            reset();
          }}
        />
      )}
      <AuthenticationForm
        key={challenge ?? intent}
        step={challenge ? 'code' : 'identifier'}
        state={!online ? 'offline' : state}
        labels={{
          identifier: t('identifier'),
          code: t('code'),
          submit: t('continue'),
          back: t('back'),
          feedback,
        }}
        onSubmit={(value) => void submit(value)}
        onBack={challenge ? reset : undefined}
      />
    </IdentityLayout>
  );
}

function AuthMode({
  intent,
  onChange,
}: {
  intent: 'signup' | 'signin';
  onChange: (intent: 'signup' | 'signin') => void;
}) {
  const t = useTranslations('identity');
  return (
    <Button variant="secondary" onClick={() => onChange(intent === 'signin' ? 'signup' : 'signin')}>
      {t(intent === 'signin' ? 'createAccount' : 'alreadyAccount')}
    </Button>
  );
}
