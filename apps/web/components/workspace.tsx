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
import { HealthRecords } from './ehr';
import { DoctorWakeUp, QueueScreen } from './queue';
import { DiscoveryDetail, DiscoveryEditor, DiscoverySearch } from './discovery';
import { LedgerExplorer, WalletScreen } from './ledger';
import { PatientOrdersScreen } from './orders';
import { ActiveVisitsScreen, PatientBookingsScreen, ProviderBookingsScreen } from './bookings';
import { AffiliationsInbox, EntityPortal } from './entities';
import { ProviderVerification, VerificationReview } from './verification';
import { authApi, type Session } from './auth-client';
import { sessionExpiredEvent } from './session-expiry';
import { contextKey, navigationRegistry, type Role, type Section } from './navigation-registry';

export function Workspace({ children }: { children: ReactNode }) {
  const t = useTranslations('workspace');
  const router = useRouter();
  const pathname = usePathname();
  const client = useQueryClient();
  const [signedOut, setSignedOut] = useState(false);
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
  useEffect(() => {
    const expire = () => {
      setSignedOut(true);
      void client.cancelQueries({ queryKey: ['verification'] }).finally(() => {
        client.removeQueries({ queryKey: ['verification'] });
        client.removeQueries({ queryKey: ['ledger'] });
        client.removeQueries({ queryKey: ['discovery'] });
        client.removeQueries({ queryKey: ['ehr'] });
        client.removeQueries({ queryKey: ['identity'] });
        router.replace('/sign-in');
        router.refresh();
      });
    };
    window.addEventListener(sessionExpiredEvent, expire);
    return () => window.removeEventListener(sessionExpiredEvent, expire);
  }, [client, router]);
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
    if (query.error?.message === 'unauthorized') {
      client.removeQueries({ queryKey: ['verification'] });
      client.removeQueries({ queryKey: ['ledger'] });
      client.removeQueries({ queryKey: ['discovery'] });
      client.removeQueries({ queryKey: ['ehr'] });
      router.replace('/sign-in');
    }
  }, [query.error, router, client]);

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
      await client.cancelQueries({ queryKey: ['verification'] });
      await client.cancelQueries({ queryKey: ['ledger'] });
      client.removeQueries({ queryKey: ['verification'] });
      client.removeQueries({ queryKey: ['ledger'] });
      client.removeQueries({ queryKey: ['discovery'] });
      client.removeQueries({ queryKey: ['ehr'] });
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
      setSignedOut(true);
      await client.cancelQueries({ queryKey: ['verification'] });
      await client.cancelQueries({ queryKey: ['ledger'] });
      client.removeQueries({ queryKey: ['verification'] });
      client.removeQueries({ queryKey: ['ledger'] });
      client.removeQueries({ queryKey: ['discovery'] });
      client.removeQueries({ queryKey: ['ehr'] });
      client.removeQueries({ queryKey: ['identity'] });
      router.replace('/sign-in');
      router.refresh();
    } else setSwitchError(true);
  }

  if (signedOut) return null;
  const state =
    !online && !query.data
      ? 'offline'
      : query.error?.message === 'unauthorized'
        ? 'error'
        : query.isPending
          ? 'loading'
          : query.isError && !query.data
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
  const reviewId =
    role === 'platform_admin' &&
    requestedSection === 'administration' &&
    extra &&
    /^[0-9a-f-]{36}$/i.test(extra)
      ? extra
      : undefined;
  const discoveryId =
    role === 'patient' &&
    requestedSection === 'discovery' &&
    extra &&
    /^[0-9a-f-]{36}$/i.test(extra)
      ? extra
      : undefined;
  const allowedPath =
    (!requestedRole || requestedRole === role) &&
    (!extra || !!reviewId || !!discoveryId) &&
    pathname.split('/').length <= 5;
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
        <Button
          variant="secondary"
          disabled={!online}
          onClick={() => void logout().catch(() => setSwitchError(true))}
        >
          {t('signOut')}
        </Button>
      }
      emergency={<ActionLink href="/emergency">{t('emergency')}</ActionLink>}
    >
      {role === 'doctor_allied_health' && section !== 'queue' && (
        <DoctorWakeUp userId={session.userId} />
      )}
      {!online &&
        ![
          'verification',
          'administration',
          'wallet',
          'earnings',
          'ledger',
          'discovery',
          'queue',
          'bookings',
          'records',
        ].includes(section) &&
        !(section === 'profile' && role === 'doctor_allied_health') && (
          <DataView state="offline" onRetry={() => void query.refetch()}>
            {null}
          </DataView>
        )}
      {!allowedPath || !sections.includes(section) ? (
        <EmptyState title={t('restricted')} />
      ) : section === 'records' &&
        (role === 'patient' || role === 'nurse' || role === 'doctor_allied_health') ? (
        <HealthRecords
          key={session.userId + role}
          userId={session.userId}
          mode={role === 'nurse' ? 'nurse' : role === 'doctor_allied_health' ? 'doctor' : 'patient'}
        />
      ) : section === 'discovery' && role === 'patient' ? (
        discoveryId ? (
          <DiscoveryDetail id={discoveryId} />
        ) : (
          <DiscoverySearch />
        )
      ) : section === 'queue' && (role === 'doctor_allied_health' || role === 'platform_admin') ? (
        <QueueScreen
          key={session.userId + role}
          userId={session.userId}
          mode={role === 'platform_admin' ? 'admin' : 'doctor'}
        />
      ) : section === 'profile' && role === 'doctor_allied_health' ? (
        <>
          <DiscoveryEditor key={session.userId} userId={session.userId} />
          <ActionLink href={`/workspace/${role}/verification`}>{t('verification')}</ActionLink>
        </>
      ) : section === 'profile' ? (
        <>
          <PageHeader title={t('profile')} />
          {sections.includes('verification') && (
            <ActionLink href={`/workspace/${role}/verification`}>{t('verification')}</ActionLink>
          )}
        </>
      ) : section === 'orders' && role === 'patient' ? (
        <PatientOrdersScreen key={session.userId} userId={session.userId} />
      ) : section === 'bookings' && role === 'patient' ? (
        <PatientBookingsScreen key={session.userId} userId={session.userId} />
      ) : section === 'bookings' && role === 'nurse' ? (
        <ProviderBookingsScreen key={session.userId} userId={session.userId} />
      ) : section === 'bookings' && role === 'doctor_allied_health' ? (
        <ProviderBookingsScreen key={session.userId} userId={session.userId} />
      ) : section === 'bookings' && role === 'platform_admin' ? (
        <ActiveVisitsScreen />
      ) : section === 'affiliations' && (role === 'doctor_allied_health' || role === 'nurse') ? (
        <AffiliationsInbox key={session.userId} />
      ) : (section === 'team' || section === 'bookings') && role === 'entity_admin' ? (
        <EntityPortal
          key={session.activeContext.entityId ?? session.userId}
          entityId={session.activeContext.entityId ?? undefined}
          section={section}
        />
      ) : section === 'earnings' && role === 'entity_admin' && !session.activeContext.entityId ? (
        <EmptyState title={t('restricted')} />
      ) : section === 'wallet' || section === 'earnings' ? (
        <WalletScreen
          key={`${session.userId}:${contextKey(session.activeContext)}:${section}`}
          userId={session.userId}
          provider={section === 'earnings'}
          entityId={
            role === 'entity_admin' && section === 'earnings'
              ? (session.activeContext.entityId ?? undefined)
              : undefined
          }
        />
      ) : section === 'ledger' && role === 'platform_admin' ? (
        <LedgerExplorer key={session.userId} userId={session.userId} />
      ) : section === 'verification' ? (
        <ProviderVerification
          key={`${session.userId}:${contextKey(session.activeContext)}`}
          userId={session.userId}
        />
      ) : section === 'administration' && role === 'platform_admin' ? (
        <VerificationReview
          key={`${session.userId}:${reviewId ?? 'queue'}`}
          userId={session.userId}
          id={reviewId}
        />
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
