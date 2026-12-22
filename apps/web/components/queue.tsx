'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import { queueEventNames, type ConsultationFormat } from '@oda/contracts/queue';
import {
  ActionLink,
  Button,
  ConfirmAction,
  ConsultationRoom,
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
  useEffect(() => {
    if (!enabled || !ids) return;
    const socket = io(
      (process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000') + '/queue',
      { withCredentials: true }
    );
    socket.on('connect', () => {
      for (const doctorId of ids.split(',')) socket.emit(queueEventNames.subscribe, { doctorId });
      void client.invalidateQueries({ queryKey: ['queue'] });
    });
    socket.on(queueEventNames.update, () => void client.invalidateQueries({ queryKey: ['queue'] }));
    return () => {
      socket.disconnect();
    };
  }, [ids, enabled, client]);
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
  const router = useRouter();
  const client = useQueryClient();
  const online = useOnline();
  const formats = profile.formats.filter((f): f is ConsultationFormat => f !== 'inPerson');
  const [format, setFormat] = useState<ConsultationFormat>(formats[0] ?? 'chat');
  const key = useRef<string | null>(null);
  async function join() {
    key.current ??= crypto.randomUUID();
    const { data, response } = await authApi.POST('/queue/join', {
      params: { header: { 'idempotency-key': key.current } },
      body: {
        doctorId: profile.id,
        serviceName: service.name,
        currency: service.fee.currency,
        format,
      },
    });
    if (!data || !response.ok) throw new Error('join');
    key.current = null;
    await client.invalidateQueries({ queryKey: ['queue'] });
    router.push('/workspace/patient/bookings');
  }
  if (!formats.length || profile.availability !== 'online' || BigInt(service.fee.minorUnits) <= 0n)
    return null;
  return (
    <Stack>
      <p>{service.name}</p>
      <Money
        value={{ minorUnits: BigInt(service.fee.minorUnits), currency: service.fee.currency }}
      />
      <FormField id={'queue-format-' + service.name.replace(/\W/g, '')} label={t('format')}>
        <Select.Root
          value={format}
          onValueChange={(v) => {
            setFormat(v as ConsultationFormat);
            key.current = null;
          }}
        >
          <Select.Trigger aria-label={t('format')}>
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
        trigger={t('join')}
        title={t('joinTitle')}
        consequence={t('joinConsequence')}
        amount={{ minorUnits: BigInt(service.fee.minorUnits), currency: service.fee.currency }}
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
    queryKey: ['queue', userId, 'doctor'],
    enabled: online,
    refetchInterval: online ? 5000 : false,
    queryFn: async () => {
      const { data } = await authApi.GET('/queue/mine');
      if (!data) throw new Error('queue');
      return data;
    },
  });
  const items = query.data?.items ?? [];
  useLiveQueue(
    items.map((e) => e.doctorId),
    online
  );
  if (!online || !query.data?.wakeUp) return null;
  return (
    <div role="status">
      <p>{t('wakeUp')}</p>
      <ActionLink href="/workspace/doctor_allied_health/queue">{t('openQueue')}</ActionLink>
    </div>
  );
}
export function QueueScreen({ mode, userId }: { mode: Mode; userId: string }) {
  const t = useTranslations('queue');
  const statuses = useStatuses();
  const client = useQueryClient();
  const online = useOnline();
  const [selected, setSelected] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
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
  useLiveQueue(
    items.map((e) => e.doctorId),
    online
  );
  const entry = items.find((e) => e.id === selected) ?? items[0];
  async function act(id: string, action: Action) {
    const name = id + '-' + action;
    actionKeys.current[name] ??= crypto.randomUUID();
    setBusy(true);
    setFailed(false);
    try {
      const result = await authApi.POST(
        ('/queue/entries/{id}/' + action) as '/queue/entries/{id}/accept',
        {
          params: { path: { id }, header: { 'idempotency-key': actionKeys.current[name] } },
        }
      );
      if (!result.data || !result.response.ok) throw new Error('action');
      delete actionKeys.current[name];
      await client.invalidateQueries({ queryKey: ['queue'] });
    } catch {
      setFailed(true);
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
        <StatusBadge definitions={statuses} status={e.status} />
        <Money value={{ minorUnits: BigInt(e.fee.minorUnits), currency: e.fee.currency }} />
        {e.deadline && (e.status === 'ringing' || e.status === 'grace') && (
          <Countdown deadline={e.deadline} />
        )}
        {e.status === 'in_progress' && (
          <ConsultationRoom
            title={t('room')}
            description={t('placeholder')}
            state={online ? 'ready' : 'offline'}
          >
            {mode === 'doctor' && (
              <ConfirmAction
                trigger={t('complete')}
                title={t('complete')}
                consequence={t('completeConsequence')}
                confirmLabel={t('confirmComplete')}
                disabled={!online || busy}
                onConfirm={() => act(e.id, 'complete')}
              />
            )}
          </ConsultationRoom>
        )}
        {mode === 'doctor' && e.status === 'ready' && (
          <Button disabled={!online || busy} onClick={safeAction(e.id, 'accept')}>
            {t('callNext')}
          </Button>
        )}
        {mode === 'patient' && e.status === 'ringing' && (
          <Button disabled={!online || busy} onClick={safeAction(e.id, 'start')}>
            {t('answer')}
          </Button>
        )}
        {mode === 'patient' &&
          ['waiting', 'ready', 'ringing', 'grace', 'in_progress'].includes(e.status) && (
            <ConfirmAction
              trigger={t('cancel')}
              title={t('cancel')}
              consequence={t('cancelConsequence')}
              confirmLabel={t('confirmCancel')}
              disabled={!online || busy}
              onConfirm={() => act(e.id, 'cancel')}
            />
          )}
        {mode === 'patient' && ['interrupted', 'cancelled'].includes(e.status) && (
          <>
            <p>{t('refunded')}</p>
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
  const state = !online
    ? 'offline'
    : query.isPending
      ? 'loading'
      : query.isError
        ? 'error'
        : !items.length
          ? 'empty'
          : 'ready';
  return (
    <Stack>
      <PageHeader
        title={t(
          mode === 'patient' ? 'patientTitle' : mode === 'doctor' ? 'doctorTitle' : 'adminTitle'
        )}
      />
      {failed && <p role="alert">{t('actionFailed')}</p>}
      <DataView
        state={state}
        onRetry={() => void query.refetch()}
        empty={<EmptyState title={t('empty')} />}
      >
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
