import { IdentityLayout, ActionLink } from '@oda/ui';
import { getTranslations } from 'next-intl/server';

export default async function EmergencyPage() {
  const t = await getTranslations('workspace');
  return (
    <IdentityLayout
      title={t('emergency')}
      description={t('emergencyDescription')}
      footer={<ActionLink href="/workspace">{t('back')}</ActionLink>}
    >
      {null}
    </IdentityLayout>
  );
}
