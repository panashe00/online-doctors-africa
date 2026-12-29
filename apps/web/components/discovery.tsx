'use client';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import type { paths } from '@oda/contracts';
import {
  ActionLink,
  Button,
  ConfiguredFields,
  DataView,
  EmptyState,
  FormField,
  Inline,
  Input,
  Money,
  OfflineBanner,
  ErrorState,
  PageHeader,
  ProfileCard,
  SearchFilterPanel,
  SensitiveField,
  Stack,
  StatusBadge,
  Textarea,
  VerifiedBadge,
  defineStatuses,
} from '@oda/ui';
import { authApi } from './auth-client';
import { QueueJoinOptions } from './queue';
import { BookingRequestActions } from './bookings';

type Profile =
  paths['/discovery/providers/{id}']['get']['responses'][200]['content']['application/json'];
type Update =
  paths['/discovery/me/profiles/{id}']['patch']['requestBody']['content']['application/json'];
type Filters =
  paths['/discovery/filters']['get']['responses'][200]['content']['application/json']['filters'];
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
function useFilters() {
  return useQuery({
    queryKey: ['discovery', 'filters'],
    queryFn: async () => {
      const { data } = await authApi.GET('/discovery/filters');
      if (!data) throw new Error('filters');
      return data.filters;
    },
  });
}
function DiscoveryLink({
  href,
  accessibleName,
  children,
}: {
  href: string;
  accessibleName?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <ActionLink
      href={href}
      accessibleName={accessibleName}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        router.push(href);
      }}
    >
      {children}
    </ActionLink>
  );
}
function useAvailability() {
  const t = useTranslations('discovery');
  return defineStatuses({
    online: { label: t('online'), description: t('online'), tone: 'success', icon: 'check' },
    offline: { label: t('offline'), description: t('offline'), tone: 'neutral', icon: 'circle' },
    paused: { label: t('paused'), description: t('paused'), tone: 'pending', icon: 'clock' },
  });
}
function useFilterLabels(filters: Filters) {
  const t = useTranslations('discovery');
  return filters.map((f) => ({
    ...f,
    label: t.has('filter_' + f.key) ? t('filter_' + f.key) : f.key,
  }));
}
function ProfileContents({
  profile,
  bookingAvailable = false,
}: {
  profile: Profile;
  bookingAvailable?: boolean;
}) {
  const t = useTranslations('discovery');
  const statuses = useAvailability();
  return (
    <Stack>
      <Inline>
        <StatusBadge definitions={statuses} status={profile.availability} />
        <VerifiedBadge />
      </Inline>
      <p>{profile.bio}</p>
      <p>
        {t('languages')}: {profile.languages.join(', ') || t('notSpecified')}
      </p>
      <p>
        {t('formats')}:{' '}
        {profile.formats.map((f) => t('format_' + f)).join(', ') || t('notSpecified')}
      </p>
      {!profile.services.length && <p>{t('noServices')}</p>}
      {profile.services
        .filter((s) => !bookingAvailable || BigInt(s.fee.minorUnits) <= 0n)
        .map((s, i) => (
          <Inline key={i}>
            <span>{s.name}</span>
            <Money value={{ minorUnits: BigInt(s.fee.minorUnits), currency: s.fee.currency }} />
          </Inline>
        ))}
    </Stack>
  );
}
function ResultCard({
  profile,
  number,
  query,
}: {
  profile: Profile;
  number: number;
  query: string;
}) {
  const t = useTranslations('discovery');
  const statuses = useAvailability();
  const context = t('resultContext', { number, specialty: profile.specialtyLabel });
  return (
    <ProfileCard name={profile.specialtyLabel} specialty={t('practitioner')}>
      <Stack>
        <SensitiveField
          label={t('providerName')}
          context={context}
          value={profile.displayName}
          onReveal={async () => {
            const { data } = await authApi.POST('/discovery/providers/{id}/reveal', {
              params: { path: { id: profile.id } },
            });
            if (!data?.ok) throw new Error('reveal');
          }}
        />
        <Inline>
          <StatusBadge definitions={statuses} status={profile.availability} />
          <VerifiedBadge />
        </Inline>
        {!profile.services.length && <p>{t('noServices')}</p>}
        {profile.services.map((s, i) => (
          <Inline key={i}>
            <span>{s.name}</span>
            <Money value={{ minorUnits: BigInt(s.fee.minorUnits), currency: s.fee.currency }} />
          </Inline>
        ))}
        <DiscoveryLink
          href={'/workspace/patient/discovery/' + profile.id + (query ? '?' + query : '')}
          accessibleName={t('viewProfileContext', { context })}
        >
          {t('viewProfile')}
        </DiscoveryLink>
      </Stack>
    </ProfileCard>
  );
}
export function DiscoverySearch() {
  const t = useTranslations('discovery');
  const format = useFormatter();
  const online = useOnline();
  const filters = useFilters();
  const urlParams = useSearchParams();
  const query = urlParams.toString();
  const params = Object.fromEntries(urlParams.entries());
  function setParams(values: Record<string, string>) {
    const search = new URLSearchParams(values).toString();
    window.history.pushState(
      null,
      '',
      '/workspace/patient/discovery' + (search ? '?' + search : '')
    );
  }
  const results = useInfiniteQuery({
    queryKey: ['discovery', 'search', params],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      const { data } = await authApi.GET('/discovery/providers', {
        params: { query: { ...params, cursor: pageParam, limit: '10' } },
      });
      if (!data) throw new Error('search');
      return data;
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled: online,
  });
  const labels = useFilterLabels(filters.data ?? []);
  const items = results.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <Stack>
      <PageHeader title={t('title')} description={t('description')} />
      {!online && <OfflineBanner />}
      {!online && results.data && (
        <p role="status">
          {t('staleUpdated', {
            time: format.dateTime(results.dataUpdatedAt, {
              dateStyle: 'medium',
              timeStyle: 'short',
            }),
          })}
        </p>
      )}
      {online && results.isError && results.data && (
        <ErrorState onRetry={() => void results.refetch()} />
      )}
      {(online || filters.data) && (
        <DataView
          state={filters.data ? 'ready' : filters.isPending && online ? 'loading' : 'error'}
          onRetry={() => void filters.refetch()}
        >
          <SearchFilterPanel
            key={JSON.stringify(params)}
            filters={labels}
            initial={params}
            labels={{
              search: t('search'),
              apply: t('apply'),
              reset: t('reset'),
              all: t('all'),
              currency: t('currency'),
              min: t('min'),
              max: t('max'),
              currencyRequired: t('currencyRequired'),
              invalidRange: t('invalidRange'),
            }}
            onApply={setParams}
          />
        </DataView>
      )}
      {!online && !results.data ? null : (
        <DataView
          state={
            !results.data && results.isPending
              ? 'loading'
              : !results.data && results.isError
                ? 'error'
                : !items.length
                  ? 'empty'
                  : 'ready'
          }
          empty={<EmptyState title={t('noResults')} description={t('tryFilters')} />}
          onRetry={() => void results.refetch()}
        >
          <Stack>
            {items.map((p, i) => (
              <ResultCard key={p.id} profile={p} number={i + 1} query={query} />
            ))}
            {results.hasNextPage && (
              <Button
                variant="secondary"
                disabled={!online || results.isFetchingNextPage}
                onClick={() => void results.fetchNextPage()}
              >
                {t('more')}
              </Button>
            )}
          </Stack>
        </DataView>
      )}
    </Stack>
  );
}
export function DiscoveryDetail({ id }: { id: string }) {
  const t = useTranslations('discovery');
  const format = useFormatter();
  const online = useOnline();
  const search = useSearchParams().toString();
  const query = useQuery({
    queryKey: ['discovery', 'profile', id],
    enabled: online,
    queryFn: async () => {
      const { data, response } = await authApi.GET('/discovery/providers/{id}', {
        params: { path: { id } },
      });
      if (response.status === 404) return null;
      if (!data) throw new Error('profile');
      return data;
    },
  });
  return (
    <Stack>
      <DiscoveryLink href={'/workspace/patient/discovery' + (search ? '?' + search : '')}>
        {t('back')}
      </DiscoveryLink>
      {!online && <OfflineBanner />}
      {!online && query.data && (
        <p role="status">
          {t('staleUpdated', {
            time: format.dateTime(query.dataUpdatedAt, { dateStyle: 'medium', timeStyle: 'short' }),
          })}
        </p>
      )}
      {!online && !query.data ? null : (
        <DataView
          state={
            !query.data && query.isPending
              ? 'loading'
              : !query.data && query.isError
                ? 'error'
                : 'ready'
          }
          onRetry={() => void query.refetch()}
        >
          {query.data && (
            <>
              <PageHeader title={query.data.displayName} description={query.data.specialtyLabel} />
              <ProfileContents
                profile={query.data}
                bookingAvailable={
                  online &&
                  query.data.availability === 'online' &&
                  query.data.formats.some((f) => f !== 'inPerson')
                }
              />
              {online && <BookingRequestActions profile={query.data} />}
              {online && <QueueJoinOptions profile={query.data} />}
            </>
          )}
          {query.isSuccess && !query.data && <EmptyState title={t('missingProfile')} />}
        </DataView>
      )}
    </Stack>
  );
}
type EditorDraft = { draft: Update; languages: string };
const formatValues = ['video', 'audio', 'chat', 'inPerson'] as const;
function ProfileEditor({
  id,
  profile,
  filters,
  onSaved,
  cached,
  onDraftChange,
}: {
  id: string;
  profile: Profile | null;
  filters: Filters;
  onSaved: () => void;
  cached?: EditorDraft;
  onDraftChange: (value: EditorDraft) => void;
}) {
  const t = useTranslations('discovery');
  const online = useOnline();
  const specialty = filters.find((f) => f.key === 'specialty')?.options ?? [];
  const [draft, setDraft] = useState<Update>(
    () =>
      cached?.draft ??
      (profile
        ? {
            displayName: profile.displayName,
            bio: profile.bio,
            specialtyId: profile.specialtyId,
            availability: profile.availability,
            languages: profile.languages,
            formats: profile.formats,
            services: profile.services,
          }
        : {
            displayName: '',
            bio: '',
            specialtyId: specialty[0]?.value ?? '',
            availability: 'offline',
            languages: [],
            formats: [],
            services: [],
          })
  );
  const [languages, setLanguages] = useState(cached?.languages ?? draft.languages.join(', '));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const form = useRef<HTMLFormElement>(null);
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const update = (values: Partial<Update>) => {
    const next = { ...draft, ...values };
    setDraft(next);
    onDraftChange({ draft: next, languages });
    setErrors({});
    setFeedback('');
  };
  async function save(event: React.FormEvent) {
    event.preventDefault();
    const body: Update = {
      ...draft,
      languages: languages
        .split(',')
        .map((l) => l.trim().toLowerCase())
        .filter(Boolean),
    };
    const nextErrors: Record<string, string> = {};
    if (!body.displayName.trim()) nextErrors.displayName = t('invalidName');
    if (!body.specialtyId) nextErrors.specialty = t('invalidSpecialty');
    if (body.languages.some((l) => !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(l)))
      nextErrors.languages = t('invalidLanguages');
    body.services.forEach((service, index) => {
      if (!service.name.trim()) nextErrors['service-' + index] = t('invalidServiceName');
      if (!/^[0-9]{1,15}$/.test(service.fee.minorUnits))
        nextErrors['fee-' + index] = t('invalidFee');
    });
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      requestAnimationFrame(() =>
        form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      );
      return;
    }
    setErrors({});
    const serialized = JSON.stringify(body);
    if (attempt.current?.body !== serialized)
      attempt.current = { body: serialized, key: crypto.randomUUID() };
    setSaving(true);
    setFeedback('');
    try {
      const { data } = await authApi.PATCH('/discovery/me/profiles/{id}', {
        params: { path: { id }, header: { 'idempotency-key': attempt.current.key } },
        body,
      });
      if (!data) throw new Error('save');
      setFeedback(t('saved'));
      attempt.current = null;
      onSaved();
    } catch {
      setFeedback(t('saveError'));
    } finally {
      setSaving(false);
    }
  }
  function service(index: number, value: Update['services'][number]) {
    update({ services: draft.services.map((s, i) => (i === index ? value : s)) });
  }
  return (
    <form ref={form} onSubmit={(e) => void save(e)}>
      <Stack>
        <FormField id="display-name" label={t('displayName')} error={errors.displayName}>
          <Input
            maxLength={120}
            value={draft.displayName}
            onChange={(e) => update({ displayName: e.target.value })}
          />
        </FormField>
        <FormField id="profile-bio" label={t('bio')}>
          <Textarea
            maxLength={2000}
            value={draft.bio}
            onChange={(e) => update({ bio: e.target.value })}
          />
        </FormField>
        <ConfiguredFields
          fields={[
            {
              key: 'specialty',
              label: t('filter_specialty'),
              kind: 'select',
              required: true,
              options: specialty.map((s) => s.value),
              optionLabels: Object.fromEntries(specialty.map((s) => [s.value, s.label])),
            },
            {
              key: 'availability',
              label: t('availability'),
              kind: 'select',
              required: true,
              options: ['online', 'offline', 'paused'],
              optionLabels: Object.fromEntries(
                ['online', 'offline', 'paused'].map((v) => [v, t(v)])
              ),
            },
          ]}
          values={{ specialty: draft.specialtyId, availability: draft.availability }}
          errors={errors.specialty ? { specialty: errors.specialty } : {}}
          onChange={(v) =>
            update({
              specialtyId: v.specialty as string,
              availability: v.availability as Update['availability'],
            })
          }
        />
        <FormField id="profile-languages" label={t('languageCodes')} error={errors.languages}>
          <Input
            value={languages}
            onChange={(e) => {
              setLanguages(e.target.value);
              onDraftChange({ draft, languages: e.target.value });
              setErrors({});
              setFeedback('');
            }}
          />
        </FormField>
        <ConfiguredFields
          fields={[
            {
              key: 'formats',
              label: t('formats'),
              kind: 'multiselect',
              required: false,
              options: formatValues,
              optionLabels: Object.fromEntries(formatValues.map((f) => [f, t('format_' + f)])),
            },
          ]}
          values={{ formats: draft.formats }}
          onChange={(v) => update({ formats: v.formats as Update['formats'] })}
        />
        <fieldset>
          <legend>{t('services')}</legend>
          <Stack>
            {draft.services.map((s, i) => (
              <Stack key={i}>
                <FormField
                  id={'service-' + i}
                  label={t('serviceName')}
                  error={errors['service-' + i]}
                >
                  <Input
                    value={s.name}
                    maxLength={120}
                    onChange={(e) => service(i, { ...s, name: e.target.value })}
                  />
                </FormField>
                <FormField id={'fee-' + i} label={t('minorUnits')} error={errors['fee-' + i]}>
                  <Input
                    inputMode="numeric"
                    value={s.fee.minorUnits}
                    onChange={(e) =>
                      service(i, { ...s, fee: { ...s.fee, minorUnits: e.target.value } })
                    }
                  />
                </FormField>
                <ConfiguredFields
                  fields={[
                    {
                      key: 'currency-' + i,
                      label: t('currency'),
                      kind: 'select',
                      required: true,
                      options: ['USD', 'ZWG'],
                    },
                  ]}
                  values={{ ['currency-' + i]: s.fee.currency }}
                  onChange={(v) =>
                    service(i, {
                      ...s,
                      fee: { ...s.fee, currency: v['currency-' + i] as 'USD' | 'ZWG' },
                    })
                  }
                />
                {/^[0-9]{1,15}$/.test(s.fee.minorUnits) && (
                  <Money
                    value={{ minorUnits: BigInt(s.fee.minorUnits), currency: s.fee.currency }}
                  />
                )}
                <Button
                  variant="secondary"
                  onClick={() => update({ services: draft.services.filter((_, n) => n !== i) })}
                >
                  {t('removeService')}
                </Button>
              </Stack>
            ))}
            <Button
              variant="secondary"
              disabled={draft.services.length >= 30}
              onClick={() =>
                update({
                  services: [
                    ...draft.services,
                    { name: '', fee: { minorUnits: '', currency: 'USD' } },
                  ],
                })
              }
            >
              {t('addService')}
            </Button>
          </Stack>
        </fieldset>
        {feedback && <p role="status">{feedback}</p>}
        <Button type="submit" disabled={!online || saving}>
          {saving ? t('saving') : t('save')}
        </Button>
      </Stack>
    </form>
  );
}
export function DiscoveryEditor({ userId }: { userId: string }) {
  const t = useTranslations('discovery');
  const online = useOnline();
  const client = useQueryClient();
  const filters = useFilters();
  const mine = useQuery({
    queryKey: ['discovery', 'mine', userId],
    enabled: online,
    queryFn: async () => {
      const { data } = await authApi.GET('/discovery/me/profiles');
      if (!data) throw new Error('mine');
      return data.items;
    },
  });
  const [selected, setSelected] = useState('');
  const drafts = useRef(new Map<string, EditorDraft>());
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (drafts.current.size) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  const item = mine.data?.find((p) => p.id === selected) ?? mine.data?.[0];
  return (
    <Stack>
      <PageHeader title={t('editTitle')} />
      {!online && <OfflineBanner />}
      {!online && !mine.data ? null : (
        <DataView
          state={
            !mine.data || !filters.data
              ? mine.isError || filters.isError
                ? 'error'
                : 'loading'
              : !item
                ? 'empty'
                : 'ready'
          }
          empty={<EmptyState title={t('noProfile')} />}
          onRetry={() => {
            void mine.refetch();
            void filters.refetch();
          }}
        >
          {item && filters.data && (
            <>
              {(mine.data?.length ?? 0) > 1 && (
                <ConfiguredFields
                  fields={[
                    {
                      key: 'edit-profile',
                      label: t('chooseProfile'),
                      kind: 'select',
                      required: true,
                      options: mine.data!.map((p) => p.id),
                      optionLabels: Object.fromEntries(
                        mine.data!.map((p) => [p.id, p.profile?.displayName ?? p.providerTypeId])
                      ),
                    },
                  ]}
                  values={{ 'edit-profile': item.id }}
                  onChange={(v) => setSelected(v['edit-profile'] as string)}
                />
              )}
              <ProfileEditor
                key={item.id}
                id={item.id}
                profile={item.profile}
                filters={filters.data}
                cached={drafts.current.get(item.id)}
                onDraftChange={(value) => drafts.current.set(item.id, value)}
                onSaved={() => {
                  drafts.current.delete(item.id);
                  void client.invalidateQueries({ queryKey: ['discovery', 'mine', userId] });
                  void client.invalidateQueries({ queryKey: ['discovery', 'search'] });
                }}
              />
            </>
          )}
        </DataView>
      )}
    </Stack>
  );
}
