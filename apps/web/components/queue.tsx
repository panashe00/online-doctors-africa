'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EncounterConsole } from './ehr';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import { queueEventNames, type ConsultationFormat } from '@oda/contracts/queue';
import {
  ActionLink,
  Button,
  ConfirmAction,
  WidgetFrame,
  OfflineBanner,
  ErrorState,
  Inline,
  CountdownNotice,
  DataView,
  EmptyState,
  FormField,
  Money,
  PageHeader,
  QueueTracker,
  Select,
  ServiceRailQueue,
  Stack,
  StatusBadge,
  defineStatuses,
} from '@oda/ui';
import { authApi } from './auth-client';
import type { paths } from '@oda/contracts';

type Entry = paths['/queue/entries/{id}']['get']['responses'][200]['content']['application/json'];
type Profile =
  paths['/discovery/providers/{id}']['get']['responses'][200]['content']['application/json'];
type Mode = 'patient' | 'doctor' | 'admin';
type Action = 'accept' | 'start' | 'complete' | 'cancel';
function problemMessage(problem: unknown) {
  return problem && typeof problem === 'object' && 'message' in problem
    ? String(problem.message)
    : '';
}
function subscribe(callback: () => void) {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}
function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
}
function useStatuses() {
  const t = useTranslations('queue');
  return defineStatuses({
    waiting: { label: t('waiting'), description: t('waiting'), tone: 'pending', icon: 'clock' },
    ready: { label: t('ready'), description: t('ready'), tone: 'info', icon: 'arrow' },
    ringing: { label: t('ringing'), description: t('ringing'), tone: 'pending', icon: 'clock' },
    grace: { label: t('grace'), description: t('grace'), tone: 'pending', icon: 'clock' },
    in_progress: {
      label: t('in_progress'),
      description: t('in_progress'),
      tone: 'success',
      icon: 'check',
    },
    completed: {
      label: t('completed'),
      description: t('completed'),
      tone: 'success',
      icon: 'check',
    },
    interrupted: {
      label: t('interrupted'),
      description: t('interrupted'),
      tone: 'danger',
      icon: 'alert',
    },
    cancelled: {
      label: t('cancelled'),
      description: t('cancelled'),
      tone: 'neutral',
      icon: 'close',
    },
  });
}
function useLiveQueue(doctorIds: string[], enabled: boolean) {
  const client = useQueryClient();
  const ids = [...new Set(doctorIds)].sort().join(',');
  const [disconnected, setDisconnected] = useState(false);
  useEffect(() => {
    if (!enabled || !ids) {
      setDisconnected(false);
      return;
    }
    const socket = io(
      (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000') + '/queue',
      { withCredentials: true }
    );
    socket.on('connect_error', () => setDisconnected(true));
    socket.on('disconnect', () => {
      setDisconnected(true);
      void client.invalidateQueries({ queryKey: ['queue'] });
    });
    socket.on('connect', () => {
      setDisconnected(false);
      for (const doctorId of ids.split(',')) socket.emit(queueEventNames.subscribe, { doctorId });
      void client.invalidateQueries({ queryKey: ['queue'] });
    });
    socket.on(queueEventNames.update, () => void client.invalidateQueries({ queryKey: ['queue'] }));
    return () => {
      socket.disconnect();
    };
  }, [ids, enabled, client]);
  return disconnected;
}
function Countdown({ deadline }: { deadline: string }) {
  const t = useTranslations('queue');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <CountdownNotice
      label={t('secondsRemaining')}
      remainingSeconds={Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000))}
      expired={t('windowEnded')}
    />
  );
}
function JoinService({
  profile,
  service,
}: {
  profile: Profile;
  service: Profile['services'][number];
}) {
  const t = useTranslations('queue');
  const fieldId = useId();
  const router = useRouter();
  const client = useQueryClient();
  const online = useOnline();
  const formats = profile.formats.filter((f): f is ConsultationFormat => f !== 'inPerson');
  const [format, setFormat] = useState<ConsultationFormat>(formats[0] ?? 'chat');
  const key = useRef<string | null>(null);
  const [joinFailure, setJoinFailure] = useState<'funds' | 'conflict' | 'uncertain' | null>(null);
  async function join() {
    key.current ??= crypto.randomUUID();
    setJoinFailure(null);
    try {
      const { data, response, error } = await authApi.POST('/queue/join', {
        params: { header: { 'idempotency-key': key.current } },
        body: {
          doctorId: profile.id,
          serviceName: service.name,
          currency: service.fee.currency,
          format,
        },
      });
      if (!data || !response.ok) {
        const message = problemMessage(error);
        setJoinFailure(
          message.includes('Insufficient available funds')
            ? 'funds'
            : response.status === 409
              ? 'conflict'
              : 'uncertain'
        );
        throw new Error('join');
      }
    } catch (error) {
      if (!(error instanceof Error && error.message === 'join')) setJoinFailure('uncertain');
      throw error;
    }
    key.current = null;
    await client.invalidateQueries({ queryKey: ['queue'] });
    router.push('/workspace/patient/bookings');
  }
  if (!formats.length || profile.availability !== 'online' || BigInt(service.fee.minorUnits) <= 0n)
    return null;
  return (
    <Stack>
      <Inline>{service.name}</Inline>
      <Money
        value={{ minorUnits: BigInt(service.fee.minorUnits), currency: service.fee.currency }}
      />
      <FormField id={fieldId} label={t('serviceFormat', { service: service.name })}>
        <Select.Root
          value={format}
          onValueChange={(v) => {
            setFormat(v as ConsultationFormat);
            key.current = null;
            setJoinFailure(null);
          }}
        >
          <Select.Trigger aria-label={t('serviceFormat', { service: service.name })}>
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {formats.map((f) => (
              <Select.Item key={f} value={f}>
                {t('format_' + f)}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </FormField>
      <ConfirmAction
        trigger={t('joinService', { service: service.name })}
        title={t('joinTitle')}
        consequence={t('joinConsequence')}
        details={
          <Stack>
            <Inline>{service.name}</Inline>
            <Inline>{t('format_' + format)}</Inline>
          </Stack>
        }
        amount={{ minorUnits: BigInt(service.fee.minorUnits), currency: service.fee.currency }}
        errorMessage={joinFailure ? t('joinFailure_' + joinFailure) : undefined}
        errorAction={
          joinFailure === 'funds' ? (
            <ActionLink href="/workspace/patient/wallet">{t('openWallet')}</ActionLink>
          ) : undefined
        }
        confirmLabel={t('confirmJoin')}
        disabled={!online}
        onConfirm={join}
      />
    </Stack>
  );
}
export function QueueJoinOptions({ profile }: { profile: Profile }) {
  return (
    <Stack>
      {profile.services.map((service, i) => (
        <JoinService key={service.name + i} profile={profile} service={service} />
      ))}
    </Stack>
  );
}
export function DoctorWakeUp({ userId }: { userId: string }) {
  const t = useTranslations('queue');
  const online = useOnline();
  const query = useQuery({
    queryKey: ['queue', userId, 'wake'],
    enabled: online,
    refetchInterval: online ? 5000 : false,
    queryFn: async () => {
      const { data } = await authApi.GET('/queue/mine');
      if (!data) throw new Error('queue');
      return data;
    },
  });
  const items = query.data?.items ?? [];
  const disconnected = useLiveQueue(
    items.map((e) => e.doctorId),
    online
  );
  if (!online || disconnected)
    return <OfflineBanner title={t('liveUnavailable')} description={t('wakeUnavailable')} />;
  if (query.isError)
    return <ErrorState description={t('wakeUnavailable')} onRetry={() => void query.refetch()} />;
  if (!query.data?.wakeUp) return null;
  return (
    <Inline role="status">
      {t('wakeUp')}
      <ActionLink href="/workspace/doctor_allied_health/queue">{t('openQueue')}</ActionLink>
    </Inline>
  );
}
export function QueueScreen({ mode, userId }: { mode: Mode; userId: string }) {
  const t = useTranslations('queue');
  const statuses = useStatuses();
  const format = useFormatter();
  const client = useQueryClient();
  const online = useOnline();
  const [selected, setSelected] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<'conflict' | 'uncertain' | null>(null);
  const actionKeys = useRef<Record<string, string>>({});
  const query = useQuery({
    queryKey: ['queue', userId, mode],
    enabled: online,
    refetchInterval: online ? 5000 : false,
    queryFn: async () => {
      const result =
        mode === 'admin' ? await authApi.GET('/queue/admin') : await authApi.GET('/queue/mine');
      if (!result.data) throw new Error('queue');
      return result.data.items;
    },
  });
  const items = query.data ?? [];
  const disconnected = useLiveQueue(
    items.map((e) => e.doctorId),
    online
  );
  const stale = !online || disconnected || query.isError;
  const queueNumbers = new Map(
    [...new Set(items.map((e) => e.doctorId))].sort().map((id, i) => [id, i + 1])
  );
  const paymentStatuses = defineStatuses({
    pending: {
      label: t('paymentPending'),
      description: t('paymentPending'),
      tone: 'pending',
      icon: 'clock',
    },
    finalized: {
      label: t('paymentFinalized'),
      description: t('paymentFinalized'),
      tone: 'success',
      icon: 'check',
    },
    refunded: {
      label: t('paymentRefunded'),
      description: t('paymentRefunded'),
      tone: 'info',
      icon: 'arrow',
    },
  });
  const entry = items.find((e) => e.id === selected) ?? items[0];
  async function act(id: string, action: Action) {
    const name = id + '-' + action;
    actionKeys.current[name] ??= crypto.randomUUID();
    setBusy(true);
    setFailure(null);
    try {
      const result = await authApi.POST(
        ('/queue/entries/{id}/' + action) as '/queue/entries/{id}/accept',
        {
          params: { path: { id }, header: { 'idempotency-key': actionKeys.current[name] } },
        }
      );
      if (!result.data || !result.response.ok) {
        setFailure(result.response.status === 409 ? 'conflict' : 'uncertain');
        throw new Error('action');
      }
      delete actionKeys.current[name];
      await client.invalidateQueries({ queryKey: ['queue'] });
    } catch (error) {
      if (!(error instanceof Error && error.message === 'action')) setFailure('uncertain');
      throw new Error('action');
    } finally {
      setBusy(false);
    }
  }
  const safeAction = (id: string, action: Action) => () => {
    void act(id, action).catch(() => undefined);
  };
  function detail(e: Entry) {
    return (
      <Stack>
        <Inline>
          {!(mode === 'patient' && e.position !== null) && (
            <StatusBadge definitions={statuses} status={e.status} />
          )}
          <StatusBadge
            definitions={paymentStatuses}
            status={
              e.status === 'completed'
                ? 'finalized'
                : ['interrupted', 'cancelled'].includes(e.status)
                  ? 'refunded'
                  : 'pending'
            }
          />
        </Inline>
        <Money value={{ minorUnits: BigInt(e.fee.minorUnits), currency: e.fee.currency }} />
        {e.deadline && (e.status === 'ringing' || e.status === 'grace') && (
          <Countdown deadline={e.deadline} />
        )}
        {e.status === 'in_progress' && (
          <WidgetFrame title={t('room')}>
            <Inline>{t('placeholder_' + e.format)}</Inline>
            {mode === 'doctor' && e.consultationId && (
              <EncounterConsole
                key={e.consultationId}
                userId={userId}
                consultationId={e.consultationId}
              />
            )}
            {mode === 'doctor' && (
              <ConfirmAction
                trigger={t('complete')}
                title={t('complete')}
                consequence={t('completeConsequence')}
                errorMessage={failure ? t('actionFailure_' + failure) : undefined}
                confirmLabel={t('confirmComplete')}
                disabled={stale || busy}
                onConfirm={() => act(e.id, 'complete')}
              />
            )}
          </WidgetFrame>
        )}
        {mode === 'doctor' && e.status === 'ready' && (
          <Button disabled={stale || busy} onClick={safeAction(e.id, 'accept')}>
            {t(e.format === 'chat' ? 'startChat' : 'callNext')}
          </Button>
        )}
        {mode === 'patient' && e.status === 'ringing' && (
          <Button disabled={stale || busy} onClick={safeAction(e.id, 'start')}>
            {t(e.format === 'chat' ? 'joinChat' : 'answer')}
          </Button>
        )}
        {mode === 'patient' &&
          ['waiting', 'ready', 'ringing', 'grace', 'in_progress'].includes(e.status) && (
            <ConfirmAction
              trigger={t('cancel')}
              title={t('cancel')}
              consequence={t('cancelConsequence')}
              errorMessage={failure ? t('actionFailure_' + failure) : undefined}
              confirmLabel={t('confirmCancel')}
              disabled={stale || busy}
              onConfirm={() => act(e.id, 'cancel')}
            />
          )}
        {mode === 'patient' && ['interrupted', 'cancelled'].includes(e.status) && (
          <>
            <Inline>{t('refunded')}</Inline>
            <ActionLink href={'/workspace/patient/discovery/' + e.doctorId}>
              {t('sameDoctor')}
            </ActionLink>
            <ActionLink
              href={
                '/workspace/patient/discovery?' +
                new URLSearchParams({
                  currency: e.fee.currency,
                  minFee: e.fee.minorUnits,
                  maxFee: e.fee.minorUnits,
                }).toString()
              }
            >
              {t('sameFee')}
            </ActionLink>
            <ActionLink href="/workspace/patient/discovery">{t('findProvider')}</ActionLink>
          </>
        )}
      </Stack>
    );
  }
  const state =
    !query.data && !online
      ? 'offline'
      : !query.data && query.isPending
        ? 'loading'
        : !query.data && query.isError
          ? 'error'
          : !items.length
            ? 'empty'
            : 'ready';
  const empty = (
    <EmptyState
      title={t(mode === 'patient' ? 'patientEmpty' : mode === 'doctor' ? 'empty' : 'adminEmpty')}
      description={t(
        mode === 'patient'
          ? 'patientEmptyHelp'
          : mode === 'doctor'
            ? 'doctorEmptyHelp'
            : 'adminEmptyHelp'
      )}
      action={
        mode === 'patient' ? (
          <ActionLink href="/workspace/patient/discovery">{t('findProvider')}</ActionLink>
        ) : undefined
      }
    />
  );
  return (
    <Stack>
      <PageHeader
        title={t(
          mode === 'patient' ? 'patientTitle' : mode === 'doctor' ? 'doctorTitle' : 'adminTitle'
        )}
      />
      {failure && (
        <ErrorState
          description={t('actionFailure_' + failure)}
          onRetry={() => {
            setFailure(null);
            void query.refetch();
          }}
        />
      )}
      {stale && query.data && (
        <Stack>
          {!online || disconnected ? (
            <OfflineBanner
              title={!online ? undefined : t('liveUnavailable')}
              description={t('queueDisconnected')}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <ErrorState
              description={t('queueRefreshFailed')}
              onRetry={() => void query.refetch()}
            />
          )}
          <Inline role="status">
            {t('lastUpdated', {
              time: format.dateTime(query.dataUpdatedAt, {
                dateStyle: 'medium',
                timeStyle: 'short',
              }),
            })}
          </Inline>
        </Stack>
      )}
      <DataView state={state} onRetry={() => void query.refetch()} empty={empty}>
        {mode === 'patient' && entry ? (
          <>
            {entry.position !== null && (
              <QueueTracker
                position={entry.position}
                estimate={t('sharedQueue')}
                definitions={statuses}
                status={entry.status}
              />
            )}
            {detail(entry)}
          </>
        ) : (
          <ServiceRailQueue
            selected={entry?.id}
            onSelect={setSelected}
            detailLabel={t('detail')}
            items={items.map((e) => ({
              id: e.id,
              title: t('position', { position: e.position ?? 0 }),
              subtitle:
                queueNumbers.size > 1 || mode === 'admin'
                  ? t('doctorQueue', { number: queueNumbers.get(e.doctorId) ?? 0 })
                  : undefined,
              status: <StatusBadge definitions={statuses} status={e.status} />,
              timing: t('format_' + e.format),
            }))}
            detail={entry ? detail(entry) : null}
          />
        )}
      </DataView>
    </Stack>
  );
}
