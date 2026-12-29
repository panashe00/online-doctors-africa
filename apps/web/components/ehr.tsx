'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useFormatter, useTranslations } from 'next-intl';
import { useRef, useState, useSyncExternalStore } from 'react';
import type { paths } from '@oda/contracts';
import {
  ActionLink,
  Button,
  ClinicalEntryForm,
  ConfirmAction,
  DataView,
  EmptyState,
  ErrorState,
  FileUpload,
  FormularySelector,
  ListDetail,
  Inline,
  PageHeader,
  RecommendedTag,
  SensitiveField,
  Stack,
  WidgetFrame,
} from '@oda/ui';
import { authApi } from './auth-client';

type RecordData =
  paths['/ehr/encounters/{id}']['get']['responses'][200]['content']['application/json'];
type Summary =
  paths['/ehr/records']['get']['responses'][200]['content']['application/json']['items'][number];
type Option = { id: string; name: string };
function subscribe(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}
function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true
  );
}
function useWriteKeys() {
  const keys = useRef(new Map<string, string>());
  return async (operation: string, input: unknown, send: (key: string) => Promise<boolean>) => {
    const identity = JSON.stringify([operation, input]);
    const key = keys.current.get(identity) ?? crypto.randomUUID();
    keys.current.set(identity, key);
    const success = await send(key);
    if (success) keys.current.delete(identity);
    return success;
  };
}
function useRecord(userId: string, id: string) {
  const online = useOnline();
  return useQuery({
    queryKey: ['ehr', userId, 'record', id],
    enabled: online,
    gcTime: 0,
    retry: false,
    queryFn: async (): Promise<RecordData> => {
      const { data } = await authApi.GET('/ehr/encounters/{id}', { params: { path: { id } } });
      if (!data) throw new Error('record');
      return data;
    },
  });
}

function PrescriptionPharmacyOptions({
  userId,
  prescriptionId,
}: {
  userId: string;
  prescriptionId: string;
}) {
  const t = useTranslations('orders');
  const client = useQueryClient();
  const online = useOnline();
  const [creating, setCreating] = useState<string | null>(null);
  const [createFailed, setCreateFailed] = useState(false);
  const requestKeys = useRef(new Map<string, string>());
  const query = useQuery({
    queryKey: ['orders', 'pharmacies', prescriptionId],
    queryFn: async () => {
      const { data } = await authApi.GET('/orders/pharmacies', {
        params: { query: { prescriptionId } },
      });
      if (!data) throw new Error('pharmacies');
      return data.items;
    },
    retry: false,
  });
  const create = async (entityId: string) => {
    setCreating(entityId);
    setCreateFailed(false);
    try {
      const key = requestKeys.current.get(entityId) ?? crypto.randomUUID();
      requestKeys.current.set(entityId, key);
      const { data } = await authApi.POST('/orders', {
        params: { header: { 'idempotency-key': key } },
        body: { type: 'prescription_fulfilment', entityId, prescriptionId },
      });
      if (!data) throw new Error('order');
      requestKeys.current.delete(entityId);
      await client.invalidateQueries({ queryKey: ['orders', 'mine', userId] });
    } catch {
      setCreateFailed(true);
    } finally {
      setCreating(null);
    }
  };
  return (
    <WidgetFrame title={t('choosePharmacy')}>
      <DataView
        state={
          !online
            ? 'offline'
            : query.isPending
              ? 'loading'
              : query.isError
                ? 'error'
                : query.data?.length
                  ? 'ready'
                  : 'empty'
        }
        empty={<EmptyState title={t('noPharmacies')} />}
        error={t('loadError')}
        onRetry={() => void query.refetch()}
      >
        {createFailed && <ErrorState description={t('actionFailed')} />}
        {query.data?.map((pharmacy) => (
          <Inline key={pharmacy.id}>
            <span>{pharmacy.name}</span>
            {pharmacy.recommended && <RecommendedTag />}
            <Button
              disabled={!online || creating !== null}
              onClick={() => void create(pharmacy.id)}
            >
              {t('requestQuote')}
            </Button>
          </Inline>
        ))}
      </DataView>
    </WidgetFrame>
  );
}

function RecordContents({ userId, id, patient }: { userId: string; id: string; patient: boolean }) {
  const t = useTranslations('ehr');
  const online = useOnline();
  const query = useRecord(userId, id);
  const write = useWriteKeys();
  const state = !online
    ? 'offline'
    : query.isPending
      ? 'loading'
      : query.isError
        ? 'error'
        : 'ready';
  async function reveal() {
    const result = await query.refetch();
    if (result.isError) throw new Error('record');
  }
  async function upload(file: File, progress: (n: number) => void) {
    const ok = await write('attachment', [file.name, file.size, file.lastModified], async (key) => {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch('/api/ehr/encounters/' + id + '/attachments', {
        method: 'POST',
        headers: { 'idempotency-key': key },
        body,
      });
      return response.ok;
    });
    if (!ok) throw new Error('upload');
    progress(100);
    await query.refetch();
  }
  return (
    <DataView state={state} onRetry={() => void query.refetch()}>
      {query.data && (
        <Stack>
          <WidgetFrame title={t('notes')}>
            {query.data.notes.length ? (
              query.data.notes.map((note, index) => (
                <SensitiveField
                  key={note.id}
                  label={t(note.kind === 'diagnosis' ? 'diagnosisNumber' : 'noteNumber', {
                    number: index + 1,
                  })}
                  value={note.content}
                  onReveal={reveal}
                />
              ))
            ) : (
              <EmptyState title={t('noNotes')} />
            )}
          </WidgetFrame>
          <WidgetFrame title={t('vitals')}>
            {query.data.vitals.length ? (
              query.data.vitals.map((vital, index) => (
                <SensitiveField
                  key={vital.id}
                  label={t('vitalNumber', { number: index + 1 })}
                  value={[vital.content.measurement, vital.content.value, vital.content.unit].join(
                    ' '
                  )}
                  onReveal={reveal}
                />
              ))
            ) : (
              <EmptyState title={t('noVitals')} />
            )}
          </WidgetFrame>
          <WidgetFrame title={t('prescriptions')}>
            {query.data.prescriptions.length ? (
              query.data.prescriptions.map((rx, index) => (
                <Stack key={rx.id}>
                  <SensitiveField
                    label={t('prescriptionNumber', { number: index + 1 })}
                    value={rx.items
                      .map((item) =>
                        [item.name, item.dosage, item.frequency, item.duration].join(' · ')
                      )
                      .join('\n')}
                    onReveal={reveal}
                  />
                  {patient && (
                    <PrescriptionPharmacyOptions userId={userId} prescriptionId={rx.id} />
                  )}
                  <ActionLink
                    href={'/api/ehr/encounters/' + id + '/prescriptions/' + rx.id + '/pdf'}
                    accessibleName={t('downloadPrescription', { number: index + 1 })}
                  >
                    {t('downloadPrescription', { number: index + 1 })}
                  </ActionLink>
                </Stack>
              ))
            ) : (
              <EmptyState title={t('noPrescriptions')} />
            )}
          </WidgetFrame>
          <WidgetFrame title={t('attachments')}>
            {query.data.attachments.length ? (
              query.data.attachments.map((attachment, index) => (
                <Stack key={attachment.id}>
                  <SensitiveField
                    label={t('attachmentNumber', { number: index + 1 })}
                    value={attachment.name}
                    onReveal={reveal}
                  />
                  <ActionLink
                    href={'/api/ehr/encounters/' + id + '/attachments/' + attachment.id}
                    accessibleName={t('downloadAttachment', { number: index + 1 })}
                  >
                    {t('downloadAttachment', { number: index + 1 })}
                  </ActionLink>
                </Stack>
              ))
            ) : (
              <EmptyState title={t('noAttachments')} />
            )}
            <FileUpload
              label={t('upload')}
              maxBytes={5_000_000}
              acceptedTypes={['application/pdf', 'image/jpeg', 'image/png']}
              disabled={!online}
              onUpload={upload}
            />
          </WidgetFrame>
        </Stack>
      )}
    </DataView>
  );
}

function NurseVitals({ userId, id }: { userId: string; id: string }) {
  const t = useTranslations('ehr');
  const online = useOnline();
  const client = useQueryClient();
  const write = useWriteKeys();
  const [failed, setFailed] = useState(false);
  const query = useQuery({
    queryKey: ['ehr', userId, 'vitals', id],
    enabled: online,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data } = await authApi.GET('/ehr/encounters/{id}/vitals', {
        params: { path: { id } },
      });
      if (!data) throw new Error('vitals');
      return data;
    },
  });
  async function save(values: Record<string, string>) {
    setFailed(false);
    try {
      const ok = await write('vital', values, async (key) => {
        const { response } = await authApi.POST('/ehr/encounters/{id}/vitals', {
          params: { path: { id }, header: { 'idempotency-key': key } },
          body: { measurement: values.measurement, value: values.value, unit: values.unit },
        });
        return response.ok;
      });
      if (!ok) throw new Error('save');
      await client.invalidateQueries({ queryKey: ['ehr', userId, 'vitals', id] });
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }
  const state = !online
    ? 'offline'
    : query.isPending
      ? 'loading'
      : query.isError
        ? 'error'
        : 'ready';
  return (
    <DataView state={state} onRetry={() => void query.refetch()}>
      <Stack>
        <WidgetFrame title={t('vitals')}>
          {query.data?.items.length ? (
            query.data.items.map((v, index) => (
              <SensitiveField
                key={v.id}
                label={t('vitalNumber', { number: index + 1 })}
                value={[v.content.measurement, v.content.value, v.content.unit].join(' ')}
                onReveal={async () => {
                  if ((await query.refetch()).isError) throw new Error('vitals');
                }}
              />
            ))
          ) : (
            <EmptyState title={t('noVitals')} />
          )}
        </WidgetFrame>
        <ClinicalEntryForm
          fields={[
            { key: 'measurement', label: t('measurement') },
            { key: 'value', label: t('value') },
            { key: 'unit', label: t('unit') },
          ]}
          labels={{ submit: t('saveVital'), pending: t('saving'), required: t('required') }}
          onSubmit={save}
        />
        {failed && <ErrorState description={t('saveError')} />}
      </Stack>
    </DataView>
  );
}

export function HealthRecords({
  userId,
  mode,
}: {
  userId: string;
  mode: 'patient' | 'nurse' | 'doctor';
}) {
  const nurse = mode === 'nurse';
  const t = useTranslations('ehr');
  const format = useFormatter();
  const online = useOnline();
  const [selected, setSelected] = useState<string>();
  const query = useQuery({
    queryKey: ['ehr', userId, mode],
    enabled: online,
    gcTime: 0,
    retry: false,
    queryFn: async (): Promise<Summary[]> => {
      const result = nurse
        ? await authApi.GET('/ehr/assigned')
        : mode === 'doctor'
          ? await authApi.GET('/ehr/treating')
          : await authApi.GET('/ehr/records');
      if (!result.data) throw new Error('records');
      return result.data.items;
    },
  });
  const state = !online
    ? 'offline'
    : query.isPending
      ? 'loading'
      : query.isError
        ? 'error'
        : 'ready';
  const recordDetail = selected ? (
    <Stack>
      <Button variant="secondary" onClick={() => setSelected(undefined)}>
        {t('back')}
      </Button>
      {mode === 'doctor' ? (
        <EncounterConsole userId={userId} consultationId={selected} />
      ) : nurse ? (
        <NurseVitals userId={userId} id={selected} />
      ) : (
        <RecordContents userId={userId} id={selected} patient={mode === 'patient'} />
      )}
    </Stack>
  ) : (
    <EmptyState title={t('selectRecord')} />
  );
  return (
    <Stack>
      <PageHeader
        title={t(nurse ? 'assignedTitle' : mode === 'doctor' ? 'historyTitle' : 'title')}
      />
      <DataView state={state} onRetry={() => void query.refetch()}>
        {query.data && (
          <ListDetail
            narrow={selected ? 'detail' : 'list'}
            detailLabel={t('recordDetails')}
            list={
              query.data.length ? (
                <Stack>
                  {query.data.map((row, index) => (
                    <Button
                      key={row.id}
                      variant="secondary"
                      className="w-full justify-start"
                      aria-pressed={selected === row.id}
                      onClick={() => setSelected(row.id)}
                    >
                      <span className="text-left">
                        {t('encounterNumber', { number: index + 1 })}
                        <span className="block text-sm font-normal text-text-muted">
                          {format.dateTime(new Date(row.createdAt), { dateStyle: 'medium' })}
                        </span>
                      </span>
                    </Button>
                  ))}
                </Stack>
              ) : (
                <EmptyState title={t('noRecords')} />
              )
            }
            detail={recordDetail}
          />
        )}
      </DataView>
    </Stack>
  );
}

export function EncounterConsole({
  userId,
  consultationId,
}: {
  userId: string;
  consultationId: string;
}) {
  const t = useTranslations('ehr');
  const online = useOnline();
  const write = useWriteKeys();
  const [id, setId] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    setFailed(false);
    try {
      const ok = await write('encounter', consultationId, async (key) => {
        const { data } = await authApi.POST('/ehr/encounters', {
          params: { header: { 'idempotency-key': key } },
          body: { consultationId },
        });
        if (data) setId(data.id);
        return !!data;
      });
      if (!ok) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return id ? (
    <ClinicalConsole key={id} userId={userId} id={id} />
  ) : (
    <Stack>
      <Button disabled={!online || busy} onClick={() => void open()}>
        {t('openRecord')}
      </Button>
      {failed && <ErrorState description={t('saveError')} />}
    </Stack>
  );
}

function ClinicalConsole({ userId, id }: { userId: string; id: string }) {
  const t = useTranslations('ehr');
  const online = useOnline();
  const client = useQueryClient();
  const query = useRecord(userId, id);
  const write = useWriteKeys();
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Option>();
  const [draft, setDraft] = useState<Record<string, string>>();
  const [version, setVersion] = useState(0);
  const [accessFormVersion, setAccessFormVersion] = useState(0);
  const [accessReview, setAccessReview] = useState<{ nurseId: string; revoke: boolean }>();
  const catalog = useQuery({
    queryKey: ['ehr', userId, 'formulary', search],
    enabled: online && search.length >= 2,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data } = await authApi.GET('/ehr/formulary', { params: { query: { q: search } } });
      if (!data) throw new Error('catalog');
      return data.items;
    },
  });
  async function save(kind: 'note' | 'diagnosis' | 'vital', values: Record<string, string>) {
    setFailed(false);
    try {
      const ok = await write(kind, values, async (key) => {
        const params = { path: { id }, header: { 'idempotency-key': key } };
        const result =
          kind !== 'vital'
            ? await authApi.POST('/ehr/encounters/{id}/notes', {
                params,
                body: { content: values.content, kind },
              })
            : await authApi.POST('/ehr/encounters/{id}/vitals', {
                params,
                body: { measurement: values.measurement, value: values.value, unit: values.unit },
              });
        return result.response.ok;
      });
      if (!ok) throw new Error('save');
      await client.invalidateQueries({ queryKey: ['ehr', userId, 'record', id] });
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }
  async function grant(values: Record<string, string>, revoke: boolean) {
    setFailed(false);
    try {
      const ok = await write(revoke ? 'revoke' : 'grant', values, async (key) => {
        const options = {
          params: { path: { id }, header: { 'idempotency-key': key } },
          body: { nurseId: values.nurseId },
        };
        const result = revoke
          ? await authApi.POST('/ehr/encounters/{id}/nurse-grants/revoke', options)
          : await authApi.POST('/ehr/encounters/{id}/nurse-grants', options);
        return result.response.ok;
      });
      if (!ok) throw new Error('grant');
      return true;
    } catch {
      setFailed(true);
      return false;
    }
  }
  async function confirmAccessChange() {
    if (!accessReview) return;
    if (!(await grant({ nurseId: accessReview.nurseId }, accessReview.revoke)))
      throw new Error('access');
    setAccessReview(undefined);
    setAccessFormVersion((current) => current + 1);
  }
  async function prescribe() {
    if (!selected || !draft) throw new Error('draft');
    setFailed(false);
    const body = {
      items: [
        {
          formularyItemId: selected.id,
          dosage: draft.dosage,
          frequency: draft.frequency,
          duration: draft.duration,
        },
      ],
    };
    try {
      const ok = await write('prescription', body, async (key) => {
        const { response } = await authApi.POST('/ehr/encounters/{id}/prescriptions', {
          params: { path: { id }, header: { 'idempotency-key': key } },
          body,
        });
        return response.ok;
      });
      if (!ok) throw new Error('save');
      setDraft(undefined);
      setSelected(undefined);
      setSearch('');
      setVersion((v) => v + 1);
      await client.invalidateQueries({ queryKey: ['ehr', userId, 'record', id] });
    } catch (error) {
      setFailed(true);
      throw error;
    }
  }
  const state = !online
    ? 'offline'
    : query.isPending
      ? 'loading'
      : query.isError
        ? 'error'
        : 'ready';
  const catalogState = !online
    ? 'offline'
    : search.length < 2
      ? 'ready'
      : catalog.isPending
        ? 'loading'
        : catalog.isError
          ? 'error'
          : catalog.data?.length
            ? 'ready'
            : 'empty';
  return (
    <DataView state={state} onRetry={() => void query.refetch()}>
      <Stack>
        <WidgetFrame title={t('notes')}>
          {query.data?.notes.length ? (
            query.data.notes.map((note, index) => (
              <SensitiveField
                key={note.id}
                label={t(note.kind === 'diagnosis' ? 'diagnosisNumber' : 'noteNumber', {
                  number: index + 1,
                })}
                value={note.content}
                onReveal={async () => {
                  if ((await query.refetch()).isError) throw new Error('record');
                }}
              />
            ))
          ) : (
            <EmptyState title={t('noNotes')} />
          )}
        </WidgetFrame>
        <WidgetFrame title={t('vitals')}>
          {query.data?.vitals.length ? (
            query.data.vitals.map((vital, index) => (
              <SensitiveField
                key={vital.id}
                label={t('vitalNumber', { number: index + 1 })}
                value={[vital.content.measurement, vital.content.value, vital.content.unit].join(
                  ' '
                )}
                onReveal={async () => {
                  if ((await query.refetch()).isError) throw new Error('record');
                }}
              />
            ))
          ) : (
            <EmptyState title={t('noVitals')} />
          )}
        </WidgetFrame>
        {query.data?.canWriteClinical && (
          <>
            <WidgetFrame title={t('addNote')}>
              <ClinicalEntryForm
                fields={[{ key: 'content', label: t('note'), multiline: true }]}
                labels={{ submit: t('saveNote'), pending: t('saving'), required: t('required') }}
                onSubmit={(v) => save('note', v)}
              />
            </WidgetFrame>
            <WidgetFrame title={t('addDiagnosis')}>
              <ClinicalEntryForm
                fields={[{ key: 'content', label: t('diagnosis'), multiline: true }]}
                labels={{
                  submit: t('saveDiagnosis'),
                  pending: t('saving'),
                  required: t('required'),
                }}
                onSubmit={(v) => save('diagnosis', v)}
              />
            </WidgetFrame>
            <WidgetFrame title={t('addVital')}>
              <ClinicalEntryForm
                fields={[
                  { key: 'measurement', label: t('measurement') },
                  { key: 'value', label: t('value') },
                  { key: 'unit', label: t('unit') },
                ]}
                labels={{ submit: t('saveVital'), pending: t('saving'), required: t('required') }}
                onSubmit={(v) => save('vital', v)}
              />
            </WidgetFrame>
            <WidgetFrame title={t('nurseAccess')}>
              <ClinicalEntryForm
                key={'grant:' + accessFormVersion}
                fields={[{ key: 'nurseId', label: t('nurseId') }]}
                labels={{
                  submit: t('reviewGrant'),
                  pending: t('saving'),
                  required: t('required'),
                }}
                onSubmit={async (values) => {
                  setAccessReview({ nurseId: values.nurseId.trim(), revoke: false });
                  return false;
                }}
              />
              <ClinicalEntryForm
                key={'revoke:' + accessFormVersion}
                fields={[{ key: 'nurseId', label: t('nurseId') }]}
                labels={{
                  submit: t('reviewRevoke'),
                  pending: t('saving'),
                  required: t('required'),
                }}
                onSubmit={async (values) => {
                  setAccessReview({ nurseId: values.nurseId.trim(), revoke: true });
                  return false;
                }}
              />
              {accessReview && (
                <ConfirmAction
                  trigger={t(accessReview.revoke ? 'confirmRevokeTrigger' : 'confirmGrantTrigger')}
                  title={t(accessReview.revoke ? 'revokeTitle' : 'grantTitle')}
                  consequence={t(accessReview.revoke ? 'revokeConsequence' : 'grantConsequence')}
                  details={<p>{t('nurseTarget', { id: accessReview.nurseId })}</p>}
                  confirmLabel={t(accessReview.revoke ? 'confirmRevoke' : 'confirmGrant')}
                  onConfirm={confirmAccessChange}
                />
              )}
            </WidgetFrame>
          </>
        )}
        {query.data?.canPrescribe && (
          <WidgetFrame title={t('prescribe')}>
            <FormularySelector
              key={version}
              label={t('medication')}
              options={catalog.data ?? []}
              state={catalogState}
              emptyLabel={t('noMedications')}
              minimumQueryLabel={t('minimumMedicationQuery')}
              onSearch={(q) => {
                setSearch(q);
                setSelected(undefined);
                setDraft(undefined);
              }}
              onSelect={(option) => {
                setSelected(option);
                setDraft(undefined);
              }}
            />
            {selected && (
              <ClinicalEntryForm
                key={selected.id + ':' + version}
                fields={[
                  { key: 'dosage', label: t('dosage') },
                  { key: 'frequency', label: t('frequency') },
                  { key: 'duration', label: t('duration') },
                ]}
                labels={{
                  submit: t('reviewPrescription'),
                  pending: t('saving'),
                  required: t('required'),
                }}
                onSubmit={async (values) => {
                  setDraft(values);
                  return false;
                }}
              />
            )}
            {draft && selected && (
              <ConfirmAction
                trigger={t('issue')}
                title={t('issue')}
                consequence={t('issueConsequence')}
                details={
                  <SensitiveField
                    label={t('prescriptionDetails')}
                    value={[selected.name, draft.dosage, draft.frequency, draft.duration].join(
                      ' · '
                    )}
                    onReveal={() => undefined}
                  />
                }
                confirmLabel={t('issue')}
                disabled={!online}
                onConfirm={prescribe}
              />
            )}
          </WidgetFrame>
        )}
        {failed && <ErrorState description={t('saveError')} />}
      </Stack>
    </DataView>
  );
}
