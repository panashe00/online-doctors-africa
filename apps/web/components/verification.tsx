'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import {
  ActionLink,
  Button,
  Checkbox,
  ConfiguredFields,
  DataView,
  Money,
  FileUpload,
  FormField,
  PageHeader,
  ReviewQueue,
  Select,
  SensitiveField,
  StatusBadge,
  StatusTimeline,
  VerificationDecisionForm,
  WidgetFrame,
  defineStatuses,
  type ReviewDecision,
} from '@oda/ui';
import type { paths } from '@oda/contracts';
import { authApi } from './auth-client';
import { notifySessionExpired } from './session-expiry';
import { missingDocuments, validateRequiredFields } from './verification-validation';

type Submission =
  paths['/verification/submissions/{id}']['get']['responses'][200]['content']['application/json'];
type ProviderType =
  paths['/verification/types']['get']['responses'][200]['content']['application/json']['items'][number];
type Status = Submission['status'];
const params = (id: string) => ({ path: { id } });
const writeHeader = () => ({ 'idempotency-key': crypto.randomUUID() });
const writeParams = (id: string) => ({ path: { id }, header: writeHeader() });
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
async function result<T>(response: { data?: T; error?: unknown; response: Response }): Promise<T> {
  if (response.response.status === 401) notifySessionExpired();
  if (!response.response.ok || !response.data) throw new Error('Request failed');
  return response.data;
}
function useStatuses() {
  const t = useTranslations('verification');
  return defineStatuses({
    draft: {
      label: t('draft'),
      description: t('draftDescription'),
      tone: 'neutral',
      icon: 'circle',
    },
    submitted: {
      label: t('submitted'),
      description: t('submittedDescription'),
      tone: 'pending',
      icon: 'clock',
    },
    needs_info: {
      label: t('needs_info'),
      description: t('needs_infoDescription'),
      tone: 'held',
      icon: 'alert',
    },
    approved: {
      label: t('approved'),
      description: t('approvedDescription'),
      tone: 'success',
      icon: 'check',
    },
    rejected: {
      label: t('rejected'),
      description: t('rejectedDescription'),
      tone: 'danger',
      icon: 'close',
    },
  });
}
function useLabels() {
  const t = useTranslations('verification');
  return {
    type: (type: ProviderType | undefined, fallback = '') =>
      !type ? fallback : t.has('types.' + type.id) ? t('types.' + type.id) : type.label,
    field: (key: string, fallback: string) =>
      t.has('fields.' + key) ? t('fields.' + key) : fallback,
    doc: (key: string, fallback: string) => (t.has('docs.' + key) ? t('docs.' + key) : fallback),
    option: (key: string) => (t.has('options.' + key) ? t('options.' + key) : key),
  };
}
function View({
  loading,
  error,
  empty,
  children,
  retry,
  hasData = false,
  updatedAt = 0,
}: {
  hasData?: boolean;
  updatedAt?: number;
  loading: boolean;
  error: boolean;
  empty?: boolean;
  children: ReactNode;
  retry: () => void;
}) {
  const online = useOnline();
  const t = useTranslations('verification');
  const format = useFormatter();
  if (hasData) {
    return (
      <>
        {(!online || error) && (
          <>
            <DataView state={!online ? 'offline' : 'error'} error={t('loadError')} onRetry={retry}>
              {null}
            </DataView>
            {!!updatedAt && (
              <p>
                {t('lastUpdated', {
                  time: format.dateTime(new Date(updatedAt), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }),
                })}
              </p>
            )}
          </>
        )}
        {children}
      </>
    );
  }
  return (
    <DataView
      state={
        !online ? 'offline' : loading ? 'loading' : error ? 'error' : empty ? 'empty' : 'ready'
      }
      error={t('loadError')}
      onRetry={retry}
    >
      {children}
    </DataView>
  );
}
function StatusView({ submission }: { submission: Submission }) {
  const definitions = useStatuses();
  const steps: Status[] =
    submission.status === 'draft'
      ? ['draft']
      : submission.status === 'submitted'
        ? ['draft', 'submitted']
        : ['draft', 'submitted', submission.status];
  return (
    <>
      <StatusBadge definitions={definitions} status={submission.status} />
      {submission.reason && <p>{submission.reason}</p>}
      <StatusTimeline
        definitions={definitions}
        steps={steps.map((id) => ({ id }))}
        current={submission.status}
      />
    </>
  );
}
export function ProviderVerification({ userId }: { userId: string }) {
  const online = useOnline();
  const t = useTranslations('verification');
  const labels = useLabels();
  const statuses = useStatuses();
  const progress = defineStatuses({
    choose: {
      label: t('choose'),
      description: t('chooseDescription'),
      tone: 'neutral',
      icon: 'circle',
    },
    details: {
      label: t('details'),
      description: t('detailsDescription'),
      tone: 'info',
      icon: 'circle',
    },
    documents: {
      label: t('documents'),
      description: t('documentsDescription'),
      tone: 'info',
      icon: 'circle',
    },
  });
  const query = useQuery({
    queryKey: ['verification', userId, 'provider'],
    queryFn: async () => {
      const [types, mine] = await Promise.all([
        authApi.GET('/verification/types'),
        authApi.GET('/verification/me'),
      ]);
      const notices = await result(await authApi.GET('/verification/notifications'));
      return {
        types: (await result(types)).items,
        mine: (await result(mine)).items,
        notices: notices.items,
      };
    },
    refetchInterval: 10000,
  });
  const [selected, setSelected] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [typeId, setTypeId] = useState('');
  const [step, setStep] = useState<'choose' | 'details' | 'documents'>('choose');
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [current, setCurrent] = useState<Submission>();
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [documentErrors, setDocumentErrors] = useState(false);
  const [uploading, setUploading] = useState<string[]>([]);
  const [invalidDocuments, setInvalidDocuments] = useState<string[]>([]);
  const data = query.data;
  const type = data?.types.find((item) => item.id === typeId);
  function open(sub: Submission, edit = false) {
    setFieldErrors([]);
    setDocumentErrors(false);
    setInvalidDocuments([]);
    setSelected(sub.id);
    setCurrent(sub);
    setTypeId(sub.providerTypeId);
    setValues(sub.values);
    setCreating(edit);
    setStep(edit ? 'details' : 'choose');
    setFailed(false);
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!type || !online) return;
    const payload = { ...values };
    for (const field of type.fields) {
      if (field.required && field.kind === 'boolean' && payload[field.key] === undefined)
        payload[field.key] = false;
    }
    const errors = validateRequiredFields(type.fields, payload);
    setFieldErrors(errors);
    if (errors.length) return;
    setBusy(true);
    setFailed(false);
    try {
      const sub = current
        ? await result(
            await authApi.POST('/verification/submissions/{id}/draft', {
              params: writeParams(current.id),
              body: { values: payload },
            })
          )
        : await result(
            await authApi.POST('/verification/submissions', {
              params: { header: writeHeader() },
              body: { providerTypeId: typeId, values: payload },
            })
          );
      setValues(payload);
      setCurrent(sub);
      setSelected(sub.id);
      setStep('documents');
      void query.refetch();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  async function upload(key: string, file: File, progress: (n: number) => void) {
    if (!current) throw new Error('Save details first');
    const ticket = await result(
      await authApi.POST('/verification/submissions/{id}/uploads', {
        params: writeParams(current.id),
        body: { requirementKey: key, contentType: file.type, size: file.size },
      })
    );
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', ticket.url);
      Object.entries(ticket.headers).forEach(([name, value]) => xhr.setRequestHeader(name, value));
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) progress(Math.round((e.loaded / e.total) * 90));
      };
      xhr.onload = () =>
        xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Upload failed'));
      xhr.onerror = () => reject(new Error('Upload failed'));
      xhr.send(file);
    });
    const updated = await result(
      await authApi.POST('/verification/submissions/{id}/documents/{documentId}/complete', {
        params: { path: { id: current.id, documentId: ticket.documentId }, header: writeHeader() },
      })
    );
    setCurrent((previous) =>
      previous
        ? {
            ...previous,
            documents: [
              ...previous.documents.filter((d) => d.requirementKey !== key),
              ...updated.documents.filter((d) => d.requirementKey === key),
            ],
          }
        : updated
    );
    setInvalidDocuments((previous) => previous.filter((k) => k !== key));
    progress(100);
    void query.refetch();
  }
  async function submit() {
    if (!current || !type || !online || uploading.length) return;
    const valid = current.documents.filter((d) => !invalidDocuments.includes(d.requirementKey));
    if (missingDocuments(type.documents, valid).length) {
      setDocumentErrors(true);
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      const updated = await result(
        await authApi.POST('/verification/submissions/{id}/submit', {
          params: writeParams(current.id),
        })
      );
      open(updated);
      void query.refetch();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <View
        loading={query.isPending}
        error={query.isError}
        hasData={!!data}
        updatedAt={query.dataUpdatedAt}
        retry={() => void query.refetch()}
      >
        {creating && (
          <StatusTimeline
            definitions={progress}
            steps={[{ id: 'choose' }, { id: 'details' }, { id: 'documents' }]}
            current={step}
          />
        )}
        {!creating && !selected && (
          <>
            {data?.mine.length ? (
              data.mine.map((sub) => (
                <WidgetFrame
                  key={sub.id}
                  title={labels.type(
                    data.types.find((v) => v.id === sub.providerTypeId),
                    sub.providerTypeId
                  )}
                >
                  <StatusBadge definitions={statuses} status={sub.status} />
                  <Button variant="secondary" onClick={() => open(sub)}>
                    {t('status')}
                  </Button>
                </WidgetFrame>
              ))
            ) : (
              <DataView state="empty" empty={<p>{t('noSubmissions')}</p>}>
                {null}
              </DataView>
            )}
            {!!data?.notices.length && (
              <WidgetFrame title={t('updates')}>
                {data.notices.slice(0, 5).map((notice, index) => (
                  <StatusBadge key={index} definitions={statuses} status={notice.status} />
                ))}
              </WidgetFrame>
            )}
            {data && !data.types.length && (
              <DataView state="empty" empty={<p>{t('noTypes')}</p>}>
                {null}
              </DataView>
            )}
            <Button
              disabled={
                !online ||
                !data?.types.some((v) => !data.mine.some((s) => s.providerTypeId === v.id))
              }
              onClick={() => {
                setCreating(true);
                setCurrent(undefined);
                setTypeId('');
                setValues({});
                setStep('choose');
              }}
            >
              {t('start')}
            </Button>
          </>
        )}
        {!creating && selected && current && (
          <WidgetFrame title={t('status')}>
            <StatusView submission={data?.mine.find((s) => s.id === current.id) ?? current} />
            {['draft', 'needs_info'].includes(
              (data?.mine.find((s) => s.id === current.id) ?? current).status
            ) && (
              <Button
                disabled={!online}
                onClick={() => open(data?.mine.find((s) => s.id === current.id) ?? current, true)}
              >
                {t('edit')}
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                setSelected(undefined);
                setCurrent(undefined);
                void query.refetch();
              }}
            >
              {t('backToList')}
            </Button>
          </WidgetFrame>
        )}
        {creating && step === 'choose' && (
          <WidgetFrame title={t('choose')}>
            <FormField id="provider-type" label={t('choose')}>
              <Select.Root value={typeId} onValueChange={setTypeId}>
                <Select.Trigger aria-label={t('choose')}>
                  <Select.Value placeholder={t('choose')} />
                </Select.Trigger>
                <Select.Content>
                  {data?.types
                    .filter((v) => !data.mine.some((s) => s.providerTypeId === v.id))
                    .map((v) => (
                      <Select.Item key={v.id} value={v.id}>
                        {labels.type(v)}
                      </Select.Item>
                    ))}
                </Select.Content>
              </Select.Root>
            </FormField>
            <Button disabled={!typeId} onClick={() => setStep('details')}>
              {t('continue')}
            </Button>
            <Button variant="secondary" onClick={() => setCreating(false)}>
              {t('backToList')}
            </Button>
          </WidgetFrame>
        )}
        {creating && step === 'details' && type && (
          <WidgetFrame title={t('details')}>
            <form noValidate onSubmit={(e) => void save(e)}>
              <ConfiguredFields
                fields={type.fields.map((f) => ({
                  ...f,
                  label: labels.field(f.key, f.label),
                  optionLabels: Object.fromEntries(
                    (f.options ?? []).map((o) => [o, labels.option(o)])
                  ),
                }))}
                values={values}
                onChange={(next) => {
                  setValues(next);
                  setFieldErrors([]);
                }}
                errors={Object.fromEntries(fieldErrors.map((key) => [key, t('invalidField')]))}
                disabled={busy || !online}
              />
              <Button type="submit" disabled={busy || !online}>
                {t('save')}
              </Button>
            </form>
            <Button
              variant="secondary"
              onClick={() => {
                setCreating(false);
                setSelected(undefined);
                setCurrent(undefined);
              }}
            >
              {t('backToList')}
            </Button>
          </WidgetFrame>
        )}
        {creating && step === 'documents' && current && type && (
          <WidgetFrame title={t('documents')}>
            {type.documents.map((doc) => (
              <div key={doc.key}>
                {current.documents.some((d) => d.requirementKey === doc.key && d.complete) && (
                  <StatusBadge
                    definitions={defineStatuses({
                      uploaded: {
                        label: t('uploaded'),
                        description: t('uploaded'),
                        tone: 'success',
                        icon: 'check',
                      },
                    })}
                    status="uploaded"
                  />
                )}
                <FileUpload
                  label={labels.doc(doc.key, doc.label)}
                  acceptedTypes={doc.contentTypes}
                  maxBytes={doc.maxBytes}
                  disabled={busy || !online}
                  onBusyChange={(active) => {
                    setUploading((previous) =>
                      active ? [...previous, doc.key] : previous.filter((k) => k !== doc.key)
                    );
                    if (active)
                      setInvalidDocuments((previous) => [
                        ...previous.filter((k) => k !== doc.key),
                        doc.key,
                      ]);
                  }}
                  onUpload={(file, progress) => upload(doc.key, file, progress)}
                />
              </div>
            ))}
            {documentErrors &&
              missingDocuments(
                type.documents,
                current.documents.filter((d) => !invalidDocuments.includes(d.requirementKey))
              ).length > 0 && <p role="alert">{t('required')}</p>}
            <Button disabled={busy || !!uploading.length || !online} onClick={() => void submit()}>
              {t('submit')}
            </Button>
            <Button
              variant="secondary"
              disabled={busy || !!uploading.length}
              onClick={() => setStep('details')}
            >
              {t('back')}
            </Button>
          </WidgetFrame>
        )}
        {failed && <p role="alert">{t('actionError')}</p>}
      </View>
    </>
  );
}

export function VerificationReview({ id, userId }: { id?: string; userId: string }) {
  const t = useTranslations('verification');
  const format = useFormatter();
  const labels = useLabels();
  const statuses = useStatuses();
  const router = useRouter();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [history, setHistory] = useState(false);
  const [revealed, setRevealed] = useState<Submission>();
  const [opened, setOpened] = useState<string[]>([]);
  const [flags, setFlags] = useState<{ canPrescribe: boolean; canRequestLabs: boolean }>();
  const queue = useQuery({
    queryKey: ['verification', userId, 'queue', history],
    queryFn: async () =>
      (
        await result(
          await (history
            ? authApi.GET('/verification/reviewed')
            : authApi.GET('/verification/review'))
        )
      ).items,
  });
  const query = useQuery({
    queryKey: ['verification', userId, 'review', id],
    queryFn: async () => {
      const types = (await result(await authApi.GET('/verification/types'))).items;
      const detail = id
        ? await result(await authApi.GET('/verification/submissions/{id}', { params: params(id) }))
        : undefined;
      return { types, detail };
    },
  });
  const detail = query.data?.detail;
  const type = query.data?.types.find((item) => item.id === detail?.providerTypeId);
  const approvalBlocked =
    !revealed || !!detail?.documents.some((doc) => doc.complete && !opened.includes(doc.id));
  async function reveal() {
    if (!id || !online) throw new Error('Unavailable');
    const sub = await result(
      await authApi.POST('/verification/submissions/{id}/reveal', { params: writeParams(id) })
    );
    setRevealed(sub);
  }
  async function decide(action: ReviewDecision, reason: string) {
    if (!id || !online || (action === 'approve' && approvalBlocked)) return;
    setBusy(true);
    setFailed(false);
    try {
      const options = { params: writeParams(id) };
      if (action === 'approve')
        await result(await authApi.POST('/verification/submissions/{id}/approve', options));
      else if (action === 'reject')
        await result(
          await authApi.POST('/verification/submissions/{id}/reject', {
            ...options,
            body: { reason },
          })
        );
      else
        await result(
          await authApi.POST('/verification/submissions/{id}/request-info', {
            ...options,
            body: { reason },
          })
        );
      await Promise.all([query.refetch(), queue.refetch()]);
      setRevealed(undefined);
      setOpened([]);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  async function permissions() {
    if (!id || !detail || !online) return;
    setBusy(true);
    setFailed(false);
    try {
      await result(
        await authApi.POST('/verification/submissions/{id}/permissions', {
          params: writeParams(id),
          body: flags ?? {
            canPrescribe: detail.canPrescribe,
            canRequestLabs: detail.canRequestLabs,
          },
        })
      );
      setFlags(undefined);
      await query.refetch();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  async function download(documentId: string) {
    if (!id || !online) return;
    const tab = window.open('about:blank', '_blank');
    if (!tab) {
      setFailed(true);
      return;
    }
    tab.opener = null;
    setFailed(false);
    try {
      const doc = await result(
        await authApi.GET('/verification/submissions/{id}/documents/{documentId}', {
          params: { path: { id, documentId } },
        })
      );
      tab.location.replace(doc.url);
      setOpened((previous) => [...new Set([...previous, documentId])]);
    } catch {
      tab.close();
      setFailed(true);
    }
  }
  const detailContent = !id ? (
    <p>{t('selectReview')}</p>
  ) : detail && type ? (
    <>
      <WidgetFrame title={labels.type(type)}>
        <StatusBadge definitions={statuses} status={detail.status} />
        <SensitiveField label={t('applicant')} value={detail.profileId} onReveal={reveal} />
        {detail.submittedAt && (
          <p>
            {t('submittedAt', {
              time: format.dateTime(new Date(detail.submittedAt), {
                dateStyle: 'medium',
                timeStyle: 'short',
              }),
            })}
          </p>
        )}
        {type.recommendPrescribe && <p>{t('prescribeRecommendation')}</p>}
        {!revealed && (
          <Button
            variant="secondary"
            disabled={!online || busy}
            onClick={() => {
              setFailed(false);
              void reveal().catch(() => setFailed(true));
            }}
          >
            {t('reveal')}
          </Button>
        )}
        {revealed &&
          type.fields
            .filter(
              (field) =>
                revealed.values[field.key] !== undefined && revealed.values[field.key] !== ''
            )
            .map((field) =>
              field.kind === 'money' &&
              revealed.values[field.key] &&
              typeof revealed.values[field.key] === 'object' ? (
                <div key={field.key}>
                  <p>{labels.field(field.key, field.label)}</p>
                  <Money
                    value={
                      revealed.values[field.key] as { minorUnits: number; currency: 'USD' | 'ZWG' }
                    }
                  />
                </div>
              ) : (
                <SensitiveField
                  key={field.key}
                  label={labels.field(field.key, field.label)}
                  value={
                    Array.isArray(revealed.values[field.key])
                      ? (revealed.values[field.key] as string[]).map(labels.option).join(', ')
                      : String(revealed.values[field.key] ?? '')
                  }
                  onReveal={reveal}
                />
              )
            )}
      </WidgetFrame>
      <WidgetFrame title={t('documents')}>
        {detail.documents
          .filter((doc) => doc.complete)
          .map((doc) => (
            <div key={doc.id}>
              <Button variant="secondary" disabled={!online} onClick={() => void download(doc.id)}>
                {t('download')} · {labels.doc(doc.requirementKey, doc.requirementKey)}
              </Button>
              {opened.includes(doc.id) && (
                <StatusBadge
                  status="opened"
                  definitions={defineStatuses({
                    opened: {
                      label: t('documentOpened'),
                      description: t('documentOpened'),
                      tone: 'success',
                      icon: 'check',
                    },
                  })}
                />
              )}
            </div>
          ))}
      </WidgetFrame>
      {detail.status === 'submitted' && (
        <WidgetFrame title={t('decision')}>
          {approvalBlocked && <p>{t('reviewEvidence')}</p>}
          <VerificationDecisionForm
            disabled={busy || !online}
            approvalBlocked={approvalBlocked}
            labels={{
              approve: t('approve'),
              reject: t('reject'),
              request_info: t('requestInfo'),
              reason: t('reason'),
              submit: t('decision'),
            }}
            confirmation={(action) => ({
              title: t('confirmDecision'),
              consequence: t(
                action === 'approve'
                  ? 'approveConsequence'
                  : action === 'reject'
                    ? 'rejectConsequence'
                    : 'infoConsequence'
              ),
              confirm: t(
                action === 'approve' ? 'approve' : action === 'reject' ? 'reject' : 'requestInfo'
              ),
            })}
            onDecision={(action, reason) => void decide(action, reason)}
          />
        </WidgetFrame>
      )}
      {detail.status === 'approved' && (
        <WidgetFrame title={t('permissions')}>
          <fieldset>
            <legend>{t('permissionControls')}</legend>
            <label>
              <Checkbox
                checked={flags?.canPrescribe ?? detail.canPrescribe}
                disabled={busy || !online}
                onCheckedChange={(v) =>
                  setFlags({
                    canPrescribe: v === true,
                    canRequestLabs: flags?.canRequestLabs ?? detail.canRequestLabs,
                  })
                }
              />
              {t('prescribe')}
            </label>
            <label>
              <Checkbox
                checked={flags?.canRequestLabs ?? detail.canRequestLabs}
                disabled={busy || !online}
                onCheckedChange={(v) =>
                  setFlags({
                    canPrescribe: flags?.canPrescribe ?? detail.canPrescribe,
                    canRequestLabs: v === true,
                  })
                }
              />
              {t('labs')}
            </label>
          </fieldset>
          <Button disabled={busy || !online} onClick={() => void permissions()}>
            {t('savePermissions')}
          </Button>
        </WidgetFrame>
      )}
    </>
  ) : (
    <DataView state="error" error={t('missingConfig')} onRetry={() => void query.refetch()}>
      {null}
    </DataView>
  );
  return (
    <>
      <PageHeader
        title={id ? t('reviewDetail') : t('review')}
        description={t('reviewDescription')}
      />
      <View
        loading={query.isPending}
        error={query.isError}
        hasData={!!query.data}
        updatedAt={query.dataUpdatedAt}
        retry={() => void query.refetch()}
      >
        {id && <ActionLink href="/workspace/platform_admin/administration">{t('back')}</ActionLink>}
        <Button variant="secondary" onClick={() => setHistory(!history)}>
          {history ? t('pendingQueue') : t('reviewed')}
        </Button>
        <View
          loading={queue.isPending}
          error={queue.isError}
          hasData={!!queue.data}
          updatedAt={queue.dataUpdatedAt}
          retry={() => void queue.refetch()}
        >
          <ReviewQueue
            narrow={id ? 'detail' : 'list'}
            selected={id}
            items={(queue.data ?? []).map((item) => ({
              id: item.id,
              label:
                labels.type(
                  query.data?.types.find((type) => type.id === item.providerTypeId),
                  t('title')
                ) +
                ' · ' +
                item.id.slice(0, 8),
              status: item.status,
              subtitle: item.submittedAt
                ? t('submittedAt', {
                    time: format.dateTime(new Date(item.submittedAt), {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    }),
                  })
                : t('timeUnavailable'),
            }))}
            renderStatus={(status) => <StatusBadge definitions={statuses} status={status} />}
            empty={
              <DataView state="empty" empty={<p>{t('noQueue')}</p>}>
                {null}
              </DataView>
            }
            onSelect={(value) => router.push('/workspace/platform_admin/administration/' + value)}
            detail={detailContent}
            detailLabel={t('reviewDetail')}
          />
        </View>
        {failed && <p role="alert">{t('actionError')}</p>}
      </View>
    </>
  );
}
