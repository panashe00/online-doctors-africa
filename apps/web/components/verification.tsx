'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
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
  ReviewQueueList,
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
}: {
  loading: boolean;
  error: boolean;
  empty?: boolean;
  children: ReactNode;
  retry: () => void;
}) {
  const online = useOnline();
  const t = useTranslations('verification');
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
export function ProviderVerification() {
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
    queryKey: ['verification', 'provider'],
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
  const data = query.data;
  const type = data?.types.find((item) => item.id === typeId);
  function open(sub: Submission, edit = false) {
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
    setBusy(true);
    setFailed(false);
    try {
      const sub = current
        ? await result(
            await authApi.POST('/verification/submissions/{id}/draft', {
              params: writeParams(current.id),
              body: { values },
            })
          )
        : await result(
            await authApi.POST('/verification/submissions', {
              params: { header: writeHeader() },
              body: { providerTypeId: typeId, values },
            })
          );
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
    setCurrent(updated);
    progress(100);
    void query.refetch();
  }
  async function submit() {
    if (!current) return;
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
      <View loading={query.isPending} error={query.isError} retry={() => void query.refetch()}>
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
            <Button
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
            {(current.status === 'draft' || current.status === 'needs_info') && (
              <Button onClick={() => open(current, true)}>{t('edit')}</Button>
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
            <form onSubmit={(e) => void save(e)}>
              <ConfiguredFields
                fields={type.fields.map((f) => ({
                  ...f,
                  label: labels.field(f.key, f.label),
                  optionLabels: Object.fromEntries(
                    (f.options ?? []).map((o) => [o, labels.option(o)])
                  ),
                }))}
                values={values}
                onChange={setValues}
                disabled={busy}
              />
              <Button type="submit" disabled={busy}>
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
                  onUpload={(file, progress) => upload(doc.key, file, progress)}
                />
              </div>
            ))}
            <Button disabled={busy} onClick={() => void submit()}>
              {t('submit')}
            </Button>
            <Button variant="secondary" onClick={() => setStep('details')}>
              {t('back')}
            </Button>
          </WidgetFrame>
        )}
        {failed && <p role="alert">{t('actionError')}</p>}
      </View>
    </>
  );
}

export function VerificationReview({ id }: { id?: string }) {
  const t = useTranslations('verification');
  const labels = useLabels();
  const statuses = useStatuses();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [history, setHistory] = useState(false);
  const [revealed, setRevealed] = useState<Submission>();
  const [flags, setFlags] = useState<{ canPrescribe: boolean; canRequestLabs: boolean }>();
  const query = useQuery({
    queryKey: ['verification', 'review', id, history],
    queryFn: async () => {
      const types = (await result(await authApi.GET('/verification/types'))).items;
      if (id)
        return {
          types,
          detail: await result(
            await authApi.GET('/verification/submissions/{id}', { params: params(id) })
          ),
          items: [],
        };
      return {
        types,
        detail: undefined,
        items: (
          await result(
            await (history
              ? authApi.GET('/verification/reviewed')
              : authApi.GET('/verification/review'))
          )
        ).items,
      };
    },
  });
  const detail = query.data?.detail;
  const type = query.data?.types.find((t) => t.id === detail?.providerTypeId);
  async function reveal() {
    if (!id) return;
    setFailed(false);
    try {
      const sub = await result(
        await authApi.POST('/verification/submissions/{id}/reveal', { params: writeParams(id) })
      );
      setRevealed(sub);
    } catch {
      setFailed(true);
      throw new Error('Reveal failed');
    }
  }
  async function decide(action: ReviewDecision, reason: string) {
    if (!id) return;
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
      await query.refetch();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  async function permissions() {
    if (!id || !detail) return;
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
    if (!id) return;
    setFailed(false);
    try {
      const doc = await result(
        await authApi.GET('/verification/submissions/{id}/documents/{documentId}', {
          params: { path: { id, documentId } },
        })
      );
      window.location.assign(doc.url);
    } catch {
      setFailed(true);
    }
  }
  return (
    <>
      <PageHeader
        title={id ? t('reviewDetail') : t('review')}
        description={t('reviewDescription')}
      />
      <View loading={query.isPending} error={query.isError} retry={() => void query.refetch()}>
        {!id && (
          <Button variant="secondary" onClick={() => setHistory(!history)}>
            {history ? t('pendingQueue') : t('reviewed')}
          </Button>
        )}
        {!id &&
          (query.data?.items.length ? (
            <ReviewQueueList
              items={query.data.items.map((item) => ({
                id: item.id,
                label:
                  (query.data.types.find((v) => v.id === item.providerTypeId)
                    ? labels.type(query.data.types.find((v) => v.id === item.providerTypeId)!)
                    : t('title')) +
                  ' · ' +
                  item.id.slice(0, 8),
                status: item.status,
              }))}
              renderStatus={(status) => <StatusBadge definitions={statuses} status={status} />}
              onSelect={(value) => router.push('/workspace/platform_admin/administration/' + value)}
            />
          ) : (
            <DataView state="empty" empty={<p>{t('noQueue')}</p>}>
              {null}
            </DataView>
          ))}
        {id && detail && type && (
          <>
            <ActionLink href="/workspace/platform_admin/administration">{t('back')}</ActionLink>
            <WidgetFrame title={labels.type(type)}>
              <StatusBadge definitions={statuses} status={detail.status} />
              {type.recommendPrescribe && <p>{t('prescribeRecommendation')}</p>}
              {!revealed && (
                <Button variant="secondary" onClick={() => void reveal().catch(() => undefined)}>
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
                      <Money
                        key={field.key}
                        value={
                          revealed.values[field.key] as {
                            minorUnits: number;
                            currency: 'USD' | 'ZWG';
                          }
                        }
                      />
                    ) : (
                      <SensitiveField
                        key={field.key}
                        label={labels.field(field.key, field.label)}
                        value={
                          Array.isArray(revealed.values[field.key])
                            ? (revealed.values[field.key] as string[]).map(labels.option).join(', ')
                            : String(revealed.values[field.key] ?? '')
                        }
                        onReveal={async () => {
                          await reveal();
                        }}
                      />
                    )
                  )}
            </WidgetFrame>
            <WidgetFrame title={t('documents')}>
              {detail.documents
                .filter((d) => d.complete)
                .map((doc) => (
                  <Button key={doc.id} variant="secondary" onClick={() => void download(doc.id)}>
                    {t('download')} · {labels.doc(doc.requirementKey, doc.requirementKey)}
                  </Button>
                ))}
            </WidgetFrame>
            {detail.status === 'submitted' && (
              <WidgetFrame title={t('decision')}>
                <VerificationDecisionForm
                  disabled={busy}
                  labels={{
                    approve: t('approve'),
                    reject: t('reject'),
                    request_info: t('requestInfo'),
                    reason: t('reason'),
                    submit: t('decision'),
                  }}
                  onDecision={(action, reason) => void decide(action, reason)}
                />
              </WidgetFrame>
            )}
            {detail.status === 'approved' && (
              <WidgetFrame title={t('permissions')}>
                <label>
                  <Checkbox
                    checked={flags?.canPrescribe ?? detail.canPrescribe}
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
                    onCheckedChange={(v) =>
                      setFlags({
                        canPrescribe: flags?.canPrescribe ?? detail.canPrescribe,
                        canRequestLabs: v === true,
                      })
                    }
                  />
                  {t('labs')}
                </label>
                <Button disabled={busy} onClick={() => void permissions()}>
                  {t('savePermissions')}
                </Button>
              </WidgetFrame>
            )}
          </>
        )}
        {failed && <p role="alert">{t('actionError')}</p>}
      </View>
    </>
  );
}
