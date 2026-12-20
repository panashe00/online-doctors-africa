import { getTranslations } from 'next-intl/server';
import { ActionLink, PageHeader } from '@oda/ui';
import { HealthStatus } from '@/components/health-status';

export default async function HomePage() {
  const t = await getTranslations('home');
  return (
    <main className="mx-auto min-h-screen max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <p className="text-sm font-semibold text-action">{t('brand')}</p>
      <PageHeader title={t('title')} description={t('description')} />
      <ActionLink href="/sign-in">{t('signIn')}</ActionLink>
      <HealthStatus />
    </main>
  );
}
