'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActionLink,
  AppShell,
  Button,
  ContextSwitcher,
  DashboardLayout,
  DataView,
  EmptyState,
  PageHeader,
  defineWidgets,
} from '@oda/ui';
import { ProviderVerification, VerificationReview } from './verification';
import { authApi, type Session } from './auth-client';
import { contextKey, navigationRegistry, type Role, type Section } from './navigation-registry';

export function Workspace({ children }: { children: ReactNode }) {
  const t = useTranslations('workspace');
  const router = useRouter();
  const pathname = usePathname();
  const client = useQueryClient();
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState(false);
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  const query = useQuery({
    queryKey: ['identity', 'session'],
    queryFn: async () => {
      const { data, response } = await authApi.GET('/auth/session');
      if (response.status === 401 || response.status === 403) throw new Error('unauthorized');
      if (!data) throw new Error('unavailable');
      return data;
    },
    retry: false,
  });
  useEffect(() => {
    if (query.error?.message === 'unauthorized') router.replace('/sign-in');
  }, [query.error, router]);

  async function changeContext(key: string) {
    const context = query.data?.contexts.find((item) => contextKey(item) === key);
    if (!context) return;
    setSwitching(true);
    setSwitchError(false);
    try {
      const { data } = await authApi.POST('/auth/switch-context', {
        body: { role: context.role, entityId: context.entityId },
      });
      if (!data) throw new Error('switch failed');
      client.setQueryData<Session>(['identity', 'session'], data);
      router.replace(`/workspace/${context.role}`);
    } catch {
      setSwitchError(true);
      await query.refetch();
    } finally {
      setSwitching(false);
    }
  }

  async function logout() {
    const { response } = await authApi.POST('/auth/logout');
    if (response.ok) {
      client.removeQueries({ queryKey: ['identity'] });
      router.replace('/sign-in');
      router.refresh();
    } else setSwitchError(true);
  }

  const state = !online
    ? 'offline'
    : query.isPending
      ? 'loading'
      : query.isError
        ? 'error'
        : 'ready';
  if (state !== 'ready' || !query.data) {
    return (
      <DataView state={state} error={t('loadError')} onRetry={() => void query.refetch()}>
        {null}
      </DataView>
    );
  }
  const session = query.data;
  const role = session.activeContext.role;
  const [, , requestedRole, requestedSection, extra] = pathname.split('/');
  const section = (requestedSection || 'dashboard') as Section;
  const reviewId = role === 'platform_admin' && requestedSection === 'administration' && extra && /^[0-9a-f-]{36}$/i.test(extra) ? extra : undefined;
  const allowedPath = (!requestedRole || requestedRole === role) && (!extra || !!reviewId) && pathname.split('/').length <= 5;
  const sections = navigationRegistry[role];
  const navigation = Object.fromEntries(
    Object.entries(navigationRegistry).map(([key, items]) => [
      key,
      items.map((item) => ({
        label: t(item),
        href: item === 'dashboard' ? `/workspace/${key}` : `/workspace/${key}/${item}`,
        current: item === section,
      })),
    ])
  ) as Record<Role, { label: string; href: string; current: boolean }[]>;
  const options = session.contexts.map((context, index) => ({
    value: contextKey(context),
    label: context.entityId
      ? `${t(context.role)} · ${t('organization', { number: index + 1 })}`
      : t(context.role),
  }));
  return (
    <AppShell
      context={role}
      navigation={navigation}
      contextSwitcher={
        <ContextSwitcher
          value={contextKey(session.activeContext)}
          options={options}
          label={t('switchContext')}
          state={switching ? 'switching' : !online ? 'offline' : 'ready'}
          feedback={switchError ? t('switchError') : undefined}
          onChange={(key) => void changeContext(key)}
        />
      }
      notifications={
        <Button variant="secondary" onClick={() => void logout()}>
          {t('signOut')}
        </Button>
      }
      emergency={<ActionLink href="/emergency">{t('emergency')}</ActionLink>}
    >
      {!allowedPath || !sections.includes(section) ? (
        <EmptyState title={t('restricted')} />
      ) : section === 'profile' ? (
        <ProviderVerification />
      ) : section === 'administration' && role === 'platform_admin' ? (
        <VerificationReview id={reviewId} />
      ) : section === 'dashboard' ? (
        <DashboardLayout
          title={t(role)}
          description={t('dashboard')}
          registry={defineWidgets({
            context: { title: t('activeContext'), content: <p>{t(role)}</p> },
          })}
          widgets={[{ id: 'context' }]}
        />
      ) : (
        <>
          <PageHeader title={t(section)} />
          <EmptyState title={t('empty')} description={t('comingLater')} />
        </>
      )}
      {children}
    </AppShell>
  );
}
