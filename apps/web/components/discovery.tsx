'use client';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRef, useState, useSyncExternalStore } from 'react';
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
  PageHeader,
  ProfileCard,
  SearchFilterPanel,
  Select,
  SensitiveField,
  Stack,
  StatusBadge,
  Textarea,
  VerifiedBadge,
  defineStatuses,
} from '@oda/ui';
import { authApi } from './auth-client';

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
function ProfileContents({ profile }: { profile: Profile }) {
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
        {t('languages')}: {profile.languages.join(', ')}
      </p>
      <p>
        {t('formats')}: {profile.formats.map((f) => t('format_' + f)).join(', ')}
      </p>
      {profile.services.map((s, i) => (
        <Inline key={i}>
          <span>{s.name}</span>
          <Money value={{ minorUnits: BigInt(s.fee.minorUnits), currency: s.fee.currency }} />
        </Inline>
      ))}
    </Stack>
  );
}
function ResultCard({ profile }: { profile: Profile }) {
  const t = useTranslations('discovery');
  const statuses = useAvailability();
  return (
    <ProfileCard name={profile.specialtyLabel} specialty={t('practitioner')}>
      <Stack>
        <SensitiveField
          label={t('providerName')}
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
        {profile.services.map((s, i) => (
          <Money
            key={i}
            value={{ minorUnits: BigInt(s.fee.minorUnits), currency: s.fee.currency }}
          />
        ))}
        <ActionLink href={'/workspace/patient/discovery/' + profile.id}>
          {t('viewProfile')}
        </ActionLink>
      </Stack>
    </ProfileCard>
  );
}
export function DiscoverySearch() {
  const t = useTranslations('discovery');
  const online = useOnline();
  const filters = useFilters();
  const [params, setParams] = useState<Record<string, string>>({});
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
      <DataView
        state={
          !online ? 'offline' : filters.isPending ? 'loading' : filters.isError ? 'error' : 'ready'
        }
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
          }}
          onApply={setParams}
        />
      </DataView>
      <DataView
        state={
          !online
            ? 'offline'
            : results.isPending
              ? 'loading'
              : results.isError
                ? 'error'
                : !items.length
                  ? 'empty'
                  : 'ready'
        }
        empty={<EmptyState title={t('noResults')} description={t('tryFilters')} />}
        onRetry={() => void results.refetch()}
      >
        <Stack>
          {items.map((p) => (
            <ResultCard key={p.id} profile={p} />
          ))}
          {results.hasNextPage && (
            <Button
              variant="secondary"
              disabled={results.isFetchingNextPage}
              onClick={() => void results.fetchNextPage()}
            >
              {t('more')}
            </Button>
          )}
        </Stack>
      </DataView>
    </Stack>
  );
}
export function DiscoveryDetail({ id }: { id: string }) {
  const t = useTranslations('discovery');
  const online = useOnline();
  const query = useQuery({
    queryKey: ['discovery', 'profile', id],
    enabled: online,
    queryFn: async () => {
      const { data } = await authApi.GET('/discovery/providers/{id}', { params: { path: { id } } });
      if (!data) throw new Error('profile');
      return data;
    },
  });
  return (
    <Stack>
      <ActionLink href="/workspace/patient/discovery">{t('back')}</ActionLink>
      <DataView
        state={
          !online ? 'offline' : query.isPending ? 'loading' : query.isError ? 'error' : 'ready'
        }
        onRetry={() => void query.refetch()}
      >
        {query.data && (
          <>
            <PageHeader title={query.data.displayName} description={query.data.specialtyLabel} />
            <ProfileContents profile={query.data} />
          </>
        )}
      </DataView>
    </Stack>
  );
}
function Choice({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <FormField id={id} label={label}>
      <Select.Root value={value} onValueChange={onChange}>
        <Select.Trigger id={id} aria-label={label}>
          <Select.Value />
        </Select.Trigger>
        <Select.Content>
          {options.map((o) => (
            <Select.Item key={o.value} value={o.value}>
              {o.label}
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Root>
    </FormField>
  );
}
const formatValues = ['video', 'audio', 'chat', 'inPerson'] as const;
function ProfileEditor({
  id,
  profile,
  filters,
  onSaved,
}: {
  id: string;
  profile: Profile | null;
  filters: Filters;
  onSaved: () => void;
}) {
  const t = useTranslations('discovery');
  const online = useOnline();
  const specialty = filters.find((f) => f.key === 'specialty')?.options ?? [];
  const [draft, setDraft] = useState<Update>(() =>
    profile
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
        }
  );
  const [languages, setLanguages] = useState(draft.languages.join(', '));
  const [feedback, setFeedback] = useState('');
  const [saving, setSaving] = useState(false);
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const update = (values: Partial<Update>) => {
    setDraft((d) => ({ ...d, ...values }));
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
    if (
      !body.displayName.trim() ||
      !body.specialtyId ||
      body.languages.some((l) => !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/.test(l)) ||
      body.services.some((s) => !s.name.trim() || !/^[0-9]{1,15}$/.test(s.fee.minorUnits))
    ) {
      setFeedback(t('invalid'));
      return;
    }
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
    <form onSubmit={(e) => void save(e)}>
      <Stack>
        <FormField id="display-name" label={t('displayName')}>
          <Input
            required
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
        <Choice
          id="profile-specialty"
          label={t('filter_specialty')}
          value={draft.specialtyId}
          options={specialty}
          onChange={(v) => update({ specialtyId: v })}
        />
        <Choice
          id="profile-availability"
          label={t('availability')}
          value={draft.availability}
          options={(['online', 'offline', 'paused'] as const).map((v) => ({
            value: v,
            label: t(v),
          }))}
          onChange={(v) => update({ availability: v as Update['availability'] })}
        />
        <FormField id="profile-languages" label={t('languageCodes')}>
          <Input
            value={languages}
            onChange={(e) => {
              setLanguages(e.target.value);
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
                <FormField id={'service-' + i} label={t('serviceName')}>
                  <Input
                    value={s.name}
                    maxLength={120}
                    onChange={(e) => service(i, { ...s, name: e.target.value })}
                  />
                </FormField>
                <FormField id={'fee-' + i} label={t('minorUnits')}>
                  <Input
                    inputMode="numeric"
                    value={s.fee.minorUnits}
                    onChange={(e) =>
                      service(i, { ...s, fee: { ...s.fee, minorUnits: e.target.value } })
                    }
                  />
                </FormField>
                <Choice
                  id={'currency-' + i}
                  label={t('currency')}
                  value={s.fee.currency}
                  options={['USD', 'ZWG'].map((v) => ({ value: v, label: v }))}
                  onChange={(v) =>
                    service(i, { ...s, fee: { ...s.fee, currency: v as 'USD' | 'ZWG' } })
                  }
                />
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
          {t('save')}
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
  const item = mine.data?.find((p) => p.id === selected) ?? mine.data?.[0];
  return (
    <Stack>
      <PageHeader title={t('editTitle')} />
      <DataView
        state={
          !online
            ? 'offline'
            : mine.isPending || filters.isPending
              ? 'loading'
              : mine.isError || filters.isError
                ? 'error'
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
              <Choice
                id="edit-profile"
                label={t('chooseProfile')}
                value={item.id}
                options={mine.data!.map((p) => ({
                  value: p.id,
                  label: p.profile?.displayName ?? p.providerTypeId,
                }))}
                onChange={setSelected}
              />
            )}
            <ProfileEditor
              key={item.id}
              id={item.id}
              profile={item.profile}
              filters={filters.data}
              onSaved={() => {
                void client.invalidateQueries({ queryKey: ['discovery', 'mine', userId] });
                void client.invalidateQueries({ queryKey: ['discovery', 'search'] });
              }}
            />
          </>
        )}
      </DataView>
    </Stack>
  );
}
