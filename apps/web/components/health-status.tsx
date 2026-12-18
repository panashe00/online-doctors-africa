'use client';

import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { createApiClient } from '@oda/contracts';
import { DataView, WidgetFrame } from '@oda/ui';

const api = createApiClient(process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000');

async function loadHealth() {
  const { data, error, response } = await api.GET('/health');
  if (error || !data || !response.ok) throw new Error('API health check failed');
  return data;
}

function subscribeToConnectivity(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}
function getConnectivity() {
  return navigator.onLine;
}

export function HealthStatus() {
  const t = useTranslations('home');
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['health'],
    queryFn: loadHealth,
    retry: 1,
  });
  const online = useSyncExternalStore(subscribeToConnectivity, getConnectivity, () => true);
  const state = !online ? 'offline' : isPending ? 'loading' : isError ? 'error' : 'ready';
  return (
    <WidgetFrame title={t('service')}>
      <p className="mb-3 text-sm text-text-muted">{t('serviceDescription')}</p>
      <DataView state={state} error={t('unavailable')} onRetry={() => void refetch()}>
        {data && (
          <dl className="grid gap-3 sm:grid-cols-3">
            {[
              [t('api'), data.status],
              [t('postgres'), data.checks.database],
              [t('redis'), data.checks.redis],
            ].map(([label, status]) => (
              <div key={label}>
                <dt className="text-sm text-text-muted">{label}</dt>
                <dd className="font-semibold">
                  {status === 'ok' ? t('connected') : t('disconnected')}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </DataView>
    </WidgetFrame>
  );
}
