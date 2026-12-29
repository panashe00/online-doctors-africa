'use client';

import type { paths } from '@oda/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';
import { authApi } from './auth-client';
import {
  Button,
  DataTable,
  DataView,
  EmptyState,
  ErrorState,
  FormField,
  Input,
  Inline,
  Money,
  OfflineBanner,
  ProfileCard,
  SlotPicker,
  Stack,
  StatusBadge,
  StatusTimeline,
  defineStatuses,
} from '@oda/ui';

type Profile = paths['/discovery/providers/{id}']['get']['responses'][200]['content']['application/json'];
type Booking = paths['/bookings/mine']['get']['responses'][200]['content']['application/json'][number];
type Slot = paths['/bookings/providers/{providerId}/slots']['get']['responses'][200]['content']['application/json']['items'][number];
type ActiveVisit = paths['/bookings/active']['get']['responses'][200]['content']['application/json']['items'][number];
const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
const onlineSnapshot = () => navigator.onLine;
const serverSnapshot = () => true;
function useOnline() {
  return useSyncExternalStore(subscribe, onlineSnapshot, serverSnapshot);
}
function useBookingStatuses() {
  const t = useTranslations('bookings');
  return defineStatuses({
    requested: { label: t('requested'), description: t('requested'), tone: 'pending', icon: 'clock' },
    accepted: { label: t('accepted'), description: t('accepted'), tone: 'success', icon: 'check' },
    awaiting_payment: { label: t('awaitingPayment'), description: t('awaitingPayment'), tone: 'pending', icon: 'clock' },
    confirmed: { label: t('confirmed'), description: t('confirmed'), tone: 'success', icon: 'check' },
    declined: { label: t('declined'), description: t('declined'), tone: 'danger', icon: 'close' },
    en_route: { label: t('enRoute'), description: t('enRoute'), tone: 'info', icon: 'arrow' },
    arrival_verified: { label: t('arrivalVerified'), description: t('arrivalVerified'), tone: 'success', icon: 'check' },
    in_progress: { label: t('inProgress'), description: t('inProgress'), tone: 'held', icon: 'clock' },
    completed: { label: t('completed'), description: t('completed'), tone: 'success', icon: 'check' },
    cancelled: { label: t('cancelled'), description: t('cancelled'), tone: 'danger', icon: 'close' },
    payment_expired: { label: t('paymentExpired'), description: t('paymentExpired'), tone: 'danger', icon: 'close' },
  });
}
function bookingSteps(booking: Booking) {
  const home = booking.kind === 'home_visit';
  const steps = home
    ? ['requested', 'accepted', 'en_route', 'arrival_verified', 'in_progress', 'completed']
    : ['requested', 'accepted', 'awaiting_payment', 'confirmed', 'completed'];
  if (steps.includes(booking.status)) return steps.map((id) => ({ id }));
  const branch = booking.status === 'payment_expired' ? 'awaiting_payment' : booking.status === 'declined' || booking.status === 'cancelled' ? 'requested' : 'completed';
  return [...steps.slice(0, Math.max(1, steps.indexOf(branch) + 1)), { id: booking.status }].map((step) => typeof step === 'string' ? { id: step } : step);
}

export function BookingRequestActions({ profile }: { profile: Profile }) {
  const t = useTranslations('bookings');
  const format = useFormatter();
  const client = useQueryClient();
  const online = useOnline();
  const [slotId, setSlotId] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [reason, setReason] = useState('');
  const [preferredStartAt, setPreferredStartAt] = useState('');
  const [preferredEndAt, setPreferredEndAt] = useState('');
  const [message, setMessage] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const slots = useQuery({
    queryKey: ['bookings', 'slots', profile.id],
    enabled: profile.formats.includes('inPerson'),
    retry: false,
    queryFn: async () => {
      const { data } = await authApi.GET('/bookings/providers/{providerId}/slots', { params: { path: { providerId: profile.id } } });
      if (!data) throw new Error('slots');
      return data.items;
    },
  });
  const create = useMutation({
    mutationFn: async (kind: 'in_person' | 'home_visit') => {
      const service = profile.services[0];
      if (!service) throw new Error('service');
      const body = kind === 'in_person'
        ? { kind, providerId: profile.id, serviceId: service.id, slotId, reason }
        : { kind, providerId: profile.id, serviceId: service.id, reason, exactAddress: address, maskedArea: area, latitude: Number(latitude), longitude: Number(longitude), preferredStartAt: new Date(preferredStartAt).toISOString(), preferredEndAt: new Date(preferredEndAt).toISOString() };
      const { data } = await authApi.POST('/bookings', { params: { header: { 'idempotency-key': crypto.randomUUID() } }, body });
      if (!data) throw new Error('booking');
      return data;
    },
    onSuccess: async (booking) => {
      setMessage(booking.arrivalCode ? t('arrivalCodeNotice', { code: booking.arrivalCode }) : t('requestSent'));
      await client.invalidateQueries({ queryKey: ['bookings'] });
    },
  });
  const appointmentSlots = slots.data ?? [];
  return (
    <Stack>
      {!online && <OfflineBanner />}
      {profile.formats.includes('inPerson') && (
        <ProfileCard name={t('inPerson')} specialty={profile.services[0]?.name ?? profile.specialtyLabel}>
          <Stack>
            <Money value={{ minorUnits: BigInt(profile.services[0]?.fee.minorUnits ?? '0'), currency: profile.services[0]?.fee.currency ?? 'USD' }} />
            <DataView state={!online && !slots.data ? 'offline' : slots.isPending ? 'loading' : slots.isError ? 'error' : appointmentSlots.length ? 'ready' : 'empty'} error={t('loadError')} empty={<EmptyState title={t('noSlots')} />} onRetry={() => void slots.refetch()}>
              <SlotPicker label={t('chooseSlot')} selected={slotId} onSelect={setSlotId} slots={appointmentSlots.map((slot: Slot) => ({ id: slot.id, label: format.dateTime(new Date(slot.startsAt), { dateStyle: 'medium', timeStyle: 'short' }) }))} />
            </DataView>
            <FormField id={`booking-reason-in-person-${profile.id}`} label={t('appointmentReason')} hint={t('reasonHint')}>
              <Input required minLength={5} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
            </FormField>
            <Button disabled={!online || !slotId || reason.trim().length < 5 || create.isPending} onClick={() => { setMessage(''); create.mutate('in_person'); }}>{create.isPending ? t('submitting') : t('requestAppointment')}</Button>
          </Stack>
        </ProfileCard>
      )}
      {profile.providerTypeId === 'nurse' && (
        <ProfileCard name={t('homeVisit')} specialty={profile.services[0]?.name ?? profile.specialtyLabel}>
          <Stack>
            <Money value={{ minorUnits: BigInt(profile.services[0]?.fee.minorUnits ?? '0'), currency: profile.services[0]?.fee.currency ?? 'USD' }} />
            <FormField id={`booking-reason-home-${profile.id}`} label={t('homeVisitReason')} hint={t('reasonHint')}>
              <Input required minLength={5} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} />
            </FormField>
            <FormField id={`preferred-start-${profile.id}`} label={t('preferredStart')}>
              <Input required type="datetime-local" value={preferredStartAt} onChange={(event) => setPreferredStartAt(event.target.value)} />
            </FormField>
            <FormField id={`preferred-end-${profile.id}`} label={t('preferredEnd')}>
              <Input required type="datetime-local" value={preferredEndAt} onChange={(event) => setPreferredEndAt(event.target.value)} />
            </FormField>
            <FormField id={`visit-area-${profile.id}`} label={t('maskedArea')}><Input required value={area} onChange={(event) => setArea(event.target.value)} /></FormField>
            <FormField id={`visit-address-${profile.id}`} label={t('exactAddress')}><Input required value={address} onChange={(event) => setAddress(event.target.value)} /></FormField>
            <Inline>
              <FormField id={`visit-lat-${profile.id}`} label={t('latitude')}><Input required inputMode="decimal" value={latitude} onChange={(event) => setLatitude(event.target.value)} /></FormField>
              <FormField id={`visit-lon-${profile.id}`} label={t('longitude')}><Input required inputMode="decimal" value={longitude} onChange={(event) => setLongitude(event.target.value)} /></FormField>
            </Inline>
            <Button disabled={!online || reason.trim().length < 5 || !area || !address || !latitude || !longitude || !preferredStartAt || !preferredEndAt || create.isPending} onClick={() => { setMessage(''); create.mutate('home_visit'); }}>{create.isPending ? t('submitting') : t('requestVisit')}</Button>
          </Stack>
        </ProfileCard>
      )}
      {create.isError && <ErrorState description={t('actionFailed')} />}
      {message && !create.isError && <p role="status">{message}</p>}
    </Stack>
  );
}

export function PatientBookingsScreen({ userId }: { userId: string }) { return <BookingList userId={userId} mode="patient" />; }
export function ProviderBookingsScreen({ userId }: { userId: string }) { return <BookingList userId={userId} mode="provider" />; }
function BookingList({ userId, mode }: { userId: string; mode: 'patient' | 'provider' }) {
  const t = useTranslations('bookings');
  const format = useFormatter();
  const status = useBookingStatuses();
  const online = useOnline();
  const client = useQueryClient();
  const query = useQuery({ queryKey: ['bookings', 'mine', userId, mode], retry: false, queryFn: async () => { const { data } = await authApi.GET('/bookings/mine'); if (!data) throw new Error('bookings'); return data; } });
  const [arrivalCode, setArrivalCode] = useState<Record<string, string>>({});
  const [pinging, setPinging] = useState<string | null>(null);
  const [actionError, setActionError] = useState(false);
  const act = async (booking: Booking, action: 'accept' | 'decline' | 'en-route' | 'arrival' | 'start' | 'complete' | 'cancel') => {
    const key = crypto.randomUUID();
    const path = `/bookings/${booking.id}/${action}` as '/bookings/{id}/accept';
    const result = action === 'arrival'
      ? await authApi.POST('/bookings/{id}/arrival', { params: { path: { id: booking.id }, header: { 'idempotency-key': key } }, body: { code: arrivalCode[booking.id] ?? '' } })
      : await authApi.POST(path, { params: { path: { id: booking.id }, header: { 'idempotency-key': key } } });
    if (result.error) throw new Error(action);
    await client.invalidateQueries({ queryKey: ['bookings'] });
    await client.invalidateQueries({ queryKey: ['orders'] });
  };
  const runAction = (booking: Booking, action: 'accept' | 'decline' | 'en-route' | 'arrival' | 'start' | 'complete' | 'cancel') => {
    setActionError(false);
    void act(booking, action).catch(() => setActionError(true));
  };
  const ping = async (booking: Booking) => {
    setPinging(booking.id);
    setActionError(false);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, maximumAge: 30000, timeout: 15000 }));
      const result = await authApi.POST('/bookings/{id}/location-pings', { params: { path: { id: booking.id }, header: { 'idempotency-key': crypto.randomUUID() } }, body: { latitude: position.coords.latitude, longitude: position.coords.longitude } });
      if (result.error) throw new Error('location ping');
      await client.invalidateQueries({ queryKey: ['bookings'] });
    } catch {
      setActionError(true);
    } finally {
      setPinging(null);
    }
  };
  return <Stack>
    {!online && <OfflineBanner />}
    {actionError && <ErrorState description={t('actionFailed')} />}
    <DataView state={!online && !query.data ? 'offline' : query.isPending ? 'loading' : query.isError ? 'error' : query.data?.length ? 'ready' : 'empty'} error={t('loadError')} empty={<EmptyState title={t('empty')} />} onRetry={() => void query.refetch()}>
      <Stack>{query.data?.map((booking) => (
        <ProfileCard key={booking.id} name={mode === 'patient' ? booking.providerDisplayName : t(booking.kind === 'home_visit' ? 'homeVisitRequest' : 'inPersonRequest')} specialty={booking.serviceName}>
          <Stack>
            <Inline><StatusBadge definitions={status} status={booking.status} /><Money value={{ minorUnits: BigInt(booking.minorUnits), currency: booking.currency }} /></Inline>
            <StatusTimeline definitions={status} steps={bookingSteps(booking)} current={booking.status} />
            {booking.reason && <p><strong>{t('reason')}:</strong> {booking.reason}</p>}
            {booking.preferredStartAt && booking.preferredEndAt && <p><strong>{t('preferredWindow')}:</strong> {format.dateTimeRange(new Date(booking.preferredStartAt), new Date(booking.preferredEndAt), { dateStyle: 'medium', timeStyle: 'short' })}</p>}
            {booking.slot && <p><strong>{t('appointmentTime')}:</strong> {format.dateTimeRange(new Date(booking.slot.startsAt), new Date(booking.slot.endsAt), { dateStyle: 'medium', timeStyle: 'short' })}</p>}
            {booking.maskedArea && <p>{t('area')}: {booking.maskedArea}</p>}
            {booking.exactAddress && <p>{t('exactAddress')}: {booking.exactAddress}</p>}
            {mode === 'patient' && booking.kind === 'home_visit' && ['en_route', 'arrival_verified', 'in_progress'].includes(booking.status) && (
              <DataView state={!online && !booking.tracking ? 'offline' : booking.tracking ? 'ready' : 'empty'} empty={<EmptyState title={t('waitingForLocation')} />}>
                {booking.tracking && <Stack><p><strong>{t('latestLocation')}:</strong> {booking.tracking.latitude.toFixed(5)}, {booking.tracking.longitude.toFixed(5)}</p><p><strong>{t('locationUpdated')}:</strong> {format.dateTime(new Date(booking.tracking.updatedAt), { dateStyle: 'medium', timeStyle: 'short' })}</p>{booking.tracking.distanceMeters !== undefined && <p><strong>{t('distanceToVisit')}:</strong> {format.number(Math.round(booking.tracking.distanceMeters))} m</p>}</Stack>}
              </DataView>
            )}
            {mode === 'provider' && booking.status === 'requested' && <Inline><Button disabled={!online} onClick={() => runAction(booking, 'accept')}>{t('accept')}</Button><Button variant="secondary" disabled={!online} onClick={() => runAction(booking, 'decline')}>{t('declineAction')}</Button></Inline>}
            {mode === 'provider' && booking.status === 'accepted' && booking.kind === 'home_visit' && <Button disabled={!online} onClick={() => runAction(booking, 'en-route')}>{t('markEnRoute')}</Button>}
            {mode === 'provider' && booking.status === 'en_route' && <Stack><Button variant="secondary" disabled={!online || pinging === booking.id} onClick={() => void ping(booking)}>{pinging === booking.id ? t('sharingLocation') : t('shareLocation')}</Button><FormField id={`arrival-code-${booking.id}`} label={t('arrivalCode')}><Input inputMode="numeric" maxLength={6} value={arrivalCode[booking.id] ?? ''} onChange={(event) => setArrivalCode((current) => ({ ...current, [booking.id]: event.target.value }))} /></FormField><Button disabled={!online || (arrivalCode[booking.id] ?? '').length !== 6} onClick={() => runAction(booking, 'arrival')}>{t('verifyArrival')}</Button></Stack>}
            {mode === 'provider' && booking.status === 'arrival_verified' && <Button disabled={!online} onClick={() => runAction(booking, 'start')}>{t('startVisit')}</Button>}
            {mode === 'provider' && booking.status === 'in_progress' && <Button disabled={!online} onClick={() => runAction(booking, 'complete')}>{t('completeVisit')}</Button>}
            {mode === 'patient' && ['requested', 'accepted', 'en_route'].includes(booking.status) && <Button variant="secondary" disabled={!online} onClick={() => runAction(booking, 'cancel')}>{t('cancel')}</Button>}
          </Stack>
        </ProfileCard>
      ))}</Stack>
    </DataView>
  </Stack>;
}

export function ActiveVisitsScreen() {
  const t = useTranslations('bookings');
  const format = useFormatter();
  const status = useBookingStatuses();
  const online = useOnline();
  const query = useQuery({ queryKey: ['bookings', 'active'], retry: false, queryFn: async () => { const { data } = await authApi.GET('/bookings/active'); if (!data) throw new Error('active'); return data.items; } });
  const columns = [
    { id: 'provider', header: t('provider'), cell: (item: ActiveVisit) => item.providerDisplayName, sortValue: (item: ActiveVisit) => item.providerDisplayName },
    { id: 'area', header: t('area'), cell: (item: ActiveVisit) => item.maskedArea ?? t('locationUnavailable') },
    { id: 'status', header: t('status'), cell: (item: ActiveVisit) => <StatusBadge definitions={status} status={item.status} />, sortValue: (item: ActiveVisit) => status[item.status as keyof typeof status]?.label ?? item.status },
    { id: 'window', header: t('preferredWindow'), cell: (item: ActiveVisit) => item.preferredStartAt && item.preferredEndAt ? format.dateTimeRange(new Date(item.preferredStartAt), new Date(item.preferredEndAt), { dateStyle: 'medium', timeStyle: 'short' }) : t('notProvided') },
    { id: 'ping', header: t('locationUpdated'), cell: (item: ActiveVisit) => item.trackingUpdatedAt ? format.dateTime(new Date(item.trackingUpdatedAt), { dateStyle: 'medium', timeStyle: 'short' }) : t('waitingForLocation') },
  ];
  const state = !online ? 'offline' : query.isPending ? 'loading' : query.isError ? 'error' : query.data?.length ? 'ready' : 'empty';
  return <Stack>{!online && <OfflineBanner />}<DataTable rows={query.data ?? []} columns={columns} rowKey={(item) => item.id} filterText={t('filterVisits')} filterValue={(item) => `${item.providerDisplayName} ${item.maskedArea ?? ''} ${item.status}`} caption={t('activeVisits')} compactAtNarrow state={state === 'offline' && query.data ? query.data.length ? 'ready' : 'empty' : state} onRetry={() => void query.refetch()} empty={<EmptyState title={t('noActiveVisits')} />} /></Stack>;
}
