'use client';

import type { paths } from '@oda/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';
import { authApi } from './auth-client';
import { Button, DataView, EmptyState, FormField, Input, Inline, Money, ProfileCard, ReviewQueueList, SlotPicker, Stack, StatusBadge, defineStatuses } from '@oda/ui';

type Profile = paths['/discovery/providers/{id}']['get']['responses'][200]['content']['application/json'];
type Booking = paths['/bookings/mine']['get']['responses'][200]['content']['application/json'][number];
type Slot = paths['/bookings/providers/{providerId}/slots']['get']['responses'][200]['content']['application/json']['items'][number];
const subscribe = (cb: () => void) => { window.addEventListener('online', cb); window.addEventListener('offline', cb); return () => { window.removeEventListener('online', cb); window.removeEventListener('offline', cb); }; };
const onlineSnapshot = () => navigator.onLine;
const serverSnapshot = () => true;
function useOnline() { return useSyncExternalStore(subscribe, onlineSnapshot, serverSnapshot); }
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

export function BookingRequestActions({ profile }: { profile: Profile }) {
  const t = useTranslations('bookings'); const format = useFormatter(); const client = useQueryClient(); const online = useOnline();
  const [slotId, setSlotId] = useState(''); const [address, setAddress] = useState(''); const [area, setArea] = useState('');
  const [latitude, setLatitude] = useState(''); const [longitude, setLongitude] = useState(''); const [message, setMessage] = useState('');
  const slots = useQuery({ queryKey: ['bookings', 'slots', profile.id], enabled: online && profile.formats.includes('inPerson'), retry: false, queryFn: async () => { const { data } = await authApi.GET('/bookings/providers/{providerId}/slots', { params: { path: { providerId: profile.id } } }); if (!data) throw new Error('slots'); return data.items; } });
  const create = useMutation({ mutationFn: async (kind: 'in_person' | 'home_visit') => {
    const service = profile.services[0]; if (!service) throw new Error('service');
    const body = kind === 'in_person' ? { kind, providerId: profile.id, serviceId: service.id, slotId } : { kind, providerId: profile.id, serviceId: service.id, exactAddress: address, maskedArea: area, latitude: Number(latitude), longitude: Number(longitude) };
    const { data } = await authApi.POST('/bookings', { params: { header: { 'idempotency-key': crypto.randomUUID() } }, body }); if (!data) throw new Error('booking'); return data;
  }, onSuccess: async (booking) => { setMessage(booking.arrivalCode ? t('arrivalCodeNotice', { code: booking.arrivalCode }) : t('requestSent')); await client.invalidateQueries({ queryKey: ['bookings'] }); }, onError: () => setMessage(t('actionFailed')) });
  const appointmentSlots = slots.data ?? [];
  return <Stack>
    {profile.formats.includes('inPerson') && <ProfileCard name={t('inPerson')} specialty={profile.specialtyLabel}>
      <Stack>
        <Money value={{ minorUnits: BigInt(profile.services[0]?.fee.minorUnits ?? '0'), currency: profile.services[0]?.fee.currency ?? 'USD' }} />
        <DataView state={!online ? 'offline' : slots.isPending ? 'loading' : slots.isError ? 'error' : appointmentSlots.length ? 'ready' : 'empty'} error={t('loadError')} empty={<EmptyState title={t('noSlots')} />} onRetry={() => void slots.refetch()}>
          <SlotPicker label={t('chooseSlot')} selected={slotId} onSelect={setSlotId} slots={appointmentSlots.map((s: Slot) => ({ id: s.id, label: format.dateTime(new Date(s.startsAt), { dateStyle: 'medium', timeStyle: 'short' }) }))} />
        </DataView>
        <Button disabled={!online || !slotId || create.isPending} onClick={() => { setMessage(''); create.mutate('in_person'); }}>{t('requestAppointment')}</Button>
      </Stack>
    </ProfileCard>}
    {profile.providerTypeId === 'nurse' && <ProfileCard name={t('homeVisit')} specialty={profile.specialtyLabel}>
      <Stack>
        <Money value={{ minorUnits: BigInt(profile.services[0]?.fee.minorUnits ?? '0'), currency: profile.services[0]?.fee.currency ?? 'USD' }} />
        <FormField id={'visit-area-' + profile.id} label={t('maskedArea')}><Input value={area} onChange={(event) => setArea(event.target.value)} /></FormField>
        <FormField id={'visit-address-' + profile.id} label={t('exactAddress')}><Input value={address} onChange={(event) => setAddress(event.target.value)} /></FormField>
        <Inline>
          <FormField id={'visit-lat-' + profile.id} label={t('latitude')}><Input inputMode="decimal" value={latitude} onChange={(event) => setLatitude(event.target.value)} /></FormField>
          <FormField id={'visit-lon-' + profile.id} label={t('longitude')}><Input inputMode="decimal" value={longitude} onChange={(event) => setLongitude(event.target.value)} /></FormField>
        </Inline>
        <Button disabled={!online || !area || !address || !latitude || !longitude || create.isPending} onClick={() => { setMessage(''); create.mutate('home_visit'); }}>{t('requestVisit')}</Button>
      </Stack>
    </ProfileCard>}
    {message && <p role="status">{message}</p>}
  </Stack>;
}

export function PatientBookingsScreen({ userId }: { userId: string }) { return <BookingList userId={userId} mode="patient" />; }
export function ProviderBookingsScreen({ userId }: { userId: string }) { return <BookingList userId={userId} mode="provider" />; }
function BookingList({ userId, mode }: { userId: string; mode: 'patient' | 'provider' }) {
  const t = useTranslations('bookings'); const status = useBookingStatuses(); const online = useOnline(); const client = useQueryClient();
  const query = useQuery({ queryKey: ['bookings', 'mine', userId, mode], retry: false, queryFn: async () => { const { data } = await authApi.GET('/bookings/mine'); if (!data) throw new Error('bookings'); return data; } });
  const [arrivalCode, setArrivalCode] = useState<Record<string, string>>({});
  const act = async (booking: Booking, action: 'accept' | 'decline' | 'en-route' | 'arrival' | 'start' | 'complete' | 'cancel') => {
    const key = crypto.randomUUID(); const path = `/bookings/${booking.id}/${action}` as '/bookings/{id}/accept';
    const result = action === 'arrival'
      ? await authApi.POST('/bookings/{id}/arrival', { params: { path: { id: booking.id }, header: { 'idempotency-key': key } }, body: { code: arrivalCode[booking.id] ?? '' } })
      : await authApi.POST(path, { params: { path: { id: booking.id }, header: { 'idempotency-key': key } } });
    if (result.error) throw new Error(action);
    await client.invalidateQueries({ queryKey: ['bookings'] }); await client.invalidateQueries({ queryKey: ['orders'] });
  };
  return <Stack>
    <DataView state={!online ? 'offline' : query.isPending ? 'loading' : query.isError ? 'error' : query.data?.length ? 'ready' : 'empty'} error={t('loadError')} empty={<EmptyState title={t('empty')} />} onRetry={() => void query.refetch()}>
      <Stack>{query.data?.map((booking) => <ProfileCard key={booking.id} name={t(booking.kind === 'in_person' ? 'inPerson' : 'homeVisit')} specialty={booking.providerId}>
        <Inline><StatusBadge definitions={status} status={booking.status} /><Money value={{ minorUnits: BigInt(booking.minorUnits), currency: booking.currency }} /></Inline>
        {booking.maskedArea && <p>{booking.maskedArea}</p>}{booking.exactAddress && <p>{booking.exactAddress}</p>}
        {mode === 'provider' && booking.status === 'requested' && <Inline><Button disabled={!online} onClick={() => void act(booking, 'accept')}>{t('accept')}</Button><Button variant="secondary" disabled={!online} onClick={() => void act(booking, 'decline')}>{t('declineAction')}</Button></Inline>}
        {mode === 'provider' && booking.status === 'accepted' && booking.kind === 'home_visit' && <Button disabled={!online} onClick={() => void act(booking, 'en-route')}>{t('markEnRoute')}</Button>}
        {mode === 'provider' && booking.status === 'en_route' && <Stack><FormField id={'arrival-code-' + booking.id} label={t('arrivalCode')}><Input inputMode="numeric" maxLength={6} value={arrivalCode[booking.id] ?? ''} onChange={(event) => setArrivalCode((current) => ({ ...current, [booking.id]: event.target.value }))} /></FormField><Button disabled={!online || (arrivalCode[booking.id] ?? '').length !== 6} onClick={() => void act(booking, 'arrival')}>{t('verifyArrival')}</Button></Stack>}
        {mode === 'provider' && booking.status === 'arrival_verified' && <Button disabled={!online} onClick={() => void act(booking, 'start')}>{t('startVisit')}</Button>}
        {mode === 'provider' && booking.status === 'in_progress' && <Button disabled={!online} onClick={() => void act(booking, 'complete')}>{t('completeVisit')}</Button>}
        {mode === 'patient' && ['requested', 'accepted', 'en_route'].includes(booking.status) && <Button variant="secondary" disabled={!online} onClick={() => void act(booking, 'cancel')}>{t('cancel')}</Button>}
      </ProfileCard>)}</Stack>
    </DataView>
  </Stack>;
}

export function ActiveVisitsScreen() {
  const t = useTranslations('bookings'); const status = useBookingStatuses(); const online = useOnline();
  const query = useQuery({ queryKey: ['bookings', 'active'], retry: false, queryFn: async () => { const { data } = await authApi.GET('/bookings/active'); if (!data) throw new Error('active'); return data.items; } });
  return <Stack><DataView state={!online ? 'offline' : query.isPending ? 'loading' : query.isError ? 'error' : query.data?.length ? 'ready' : 'empty'} error={t('loadError')} empty={<EmptyState title={t('noActiveVisits')} />} onRetry={() => void query.refetch()}>
    <ReviewQueueList items={(query.data ?? []).map((item) => ({ id: item.id, label: item.maskedArea ?? t('locationUnavailable'), subtitle: item.providerId, status: item.status }))} renderStatus={(value) => <StatusBadge definitions={status} status={value} />} onSelect={() => undefined} />
  </DataView></Stack>;
}
