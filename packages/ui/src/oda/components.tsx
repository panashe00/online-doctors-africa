'use client';
import * as React from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Lock,
  MinusCircle,
  X,
  BadgeCheck,
  Star,
  Eye,
  EyeOff,
  WifiOff,
  RotateCcw,
} from 'lucide-react';
import { Badge, Button, Dialog, Drawer, Skeleton } from '../primitives';
import { useUILocale, useUIStrings } from '../strings';
import { cn } from '../utils';
import { formatMoney, type MoneyValue } from './money-format';
import {
  getStatus,
  type StatusDefinitions,
  type StatusIcon,
  type StatusTone,
} from './status-definition';

const tones: Record<StatusTone, string> = {
  neutral: 'bg-status-neutral-surface text-status-neutral',
  success: 'bg-status-success-surface text-status-success',
  pending: 'bg-status-pending-surface text-status-pending',
  held: 'bg-status-held-surface text-status-held',
  danger: 'bg-status-danger-surface text-status-danger',
  info: 'bg-status-info-surface text-status-info',
};
const icons: Record<StatusIcon, React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>> = {
  circle: MinusCircle,
  check: Check,
  clock: Clock,
  lock: Lock,
  alert: AlertCircle,
  close: X,
  arrow: ArrowRight,
};
export function Money({
  value,
  locale,
  className,
}: {
  value: MoneyValue;
  locale?: string;
  className?: string;
}) {
  const defaultLocale = useUILocale();
  return (
    <span className={cn('whitespace-nowrap tabular-nums', className)}>
      {formatMoney(value, locale ?? defaultLocale)}
    </span>
  );
}
export function MoneyBreakdown({
  pending,
  held,
  available,
  labels,
}: {
  pending?: MoneyValue;
  held?: MoneyValue;
  available: MoneyValue;
  labels?: { pending: string; held: string; available: string };
}) {
  const t = useUIStrings();
  const items: [string, MoneyValue][] = (
    [
      [labels?.pending ?? t.pending, pending],
      [labels?.held ?? t.held, held],
      [labels?.available ?? t.available, available],
    ] as [string, MoneyValue | undefined][]
  ).filter((item): item is [string, MoneyValue] => item[1] !== undefined);
  return (
    <dl className="grid gap-3">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-2 border-b pb-2">
          <dt className="text-text-muted">{label}</dt>
          <dd className="font-semibold">
            <Money value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function StatusBadge({
  definitions,
  status,
}: {
  definitions: StatusDefinitions;
  status: string;
}) {
  const definition = getStatus(definitions, status);
  const Icon = icons[definition.icon];
  return (
    <Badge className={tones[definition.tone]}>
      <Icon aria-hidden size={14} />
      {definition.label}
    </Badge>
  );
}
export function StatusTimeline({
  definitions,
  steps,
  current,
}: {
  definitions: StatusDefinitions;
  steps: readonly { id: string; at?: string }[];
  current: string;
}) {
  const t = useUIStrings();
  const currentIndex = steps.findIndex((step) => step.id === current);
  if (currentIndex < 0) throw new Error('Current status must be present in the timeline.');
  return (
    <ol className="space-y-3" aria-label={t.timeline}>
      {steps.map((step, index) => {
        const item = getStatus(definitions, step.id);
        const Icon = icons[item.icon];
        return (
          <li
            key={step.id}
            aria-current={step.id === current ? 'step' : undefined}
            className="flex gap-3"
          >
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                index <= currentIndex ? tones[item.tone] : tones.neutral
              )}
            >
              {index > currentIndex ? (
                <MinusCircle aria-hidden size={18} />
              ) : (
                <Icon aria-hidden size={18} />
              )}
            </span>
            <div>
              <span className="sr-only">
                {index === currentIndex
                  ? t.currentStep
                  : index < currentIndex
                    ? t.previousStep
                    : t.upcomingStep}
              </span>
              <p className="font-semibold">{item.label}</p>
              <p className="text-sm text-text-muted">{item.description}</p>
              {step.at && <p className="text-xs text-text-muted">{step.at}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
export function VerifiedBadge() {
  const t = useUIStrings();
  return (
    <Badge className={tones.success}>
      <BadgeCheck aria-hidden size={16} />
      {t.verified}
    </Badge>
  );
}
export function RecommendedTag() {
  const t = useUIStrings();
  return (
    <Badge className={tones.info}>
      <Star aria-hidden size={14} />
      {t.recommended}
    </Badge>
  );
}
export function ProfileCard({
  name,
  specialty,
  details,
  verification,
  recommendation,
  children,
}: {
  name: string;
  specialty: string;
  details?: React.ReactNode;
  verification?: React.ReactNode;
  recommendation?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <article className="rounded-md border bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 break-words">
          <h3 className="text-lg font-semibold">{name}</h3>
          <p className="text-sm text-text-muted">{specialty}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {verification}
          {recommendation}
        </div>
      </div>
      {details && <div className="mt-3 text-sm">{details}</div>}
      {children && <div className="mt-4">{children}</div>}
    </article>
  );
}
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl">{title}</h1>
        {description && <p className="mt-2 text-text-muted">{description}</p>}
      </div>
      {action}
    </header>
  );
}
export function EmptyState({
  title,
  description,
  action,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}) {
  const t = useUIStrings();
  return (
    <div className="rounded-md border bg-surface p-6">
      <p className="font-semibold">{title ?? t.emptyTitle}</p>
      {description && <p className="mt-2 text-sm text-text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
export function ErrorState({
  description,
  onRetry,
}: {
  description?: string;
  onRetry?: () => void;
}) {
  const t = useUIStrings();
  return (
    <div
      role="alert"
      className="rounded-md border border-status-danger bg-status-danger-surface p-4 text-status-danger"
    >
      <p className="flex items-center gap-2 font-semibold">
        <AlertCircle aria-hidden size={18} />
        {t.errorTitle}
      </p>
      {description && <p className="mt-2 text-sm">{description}</p>}
      {onRetry && (
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          <RotateCcw aria-hidden size={16} />
          {t.retry}
        </Button>
      )}
    </div>
  );
}
export function OfflineBanner({
  onRetry,
  description,
  title,
}: {
  onRetry?: () => void;
  description?: string;
  title?: string;
}) {
  const t = useUIStrings();
  return (
    <div
      role="status"
      className="rounded-md border border-status-pending bg-status-pending-surface p-4 text-status-pending"
    >
      <p className="flex items-center gap-2 font-semibold">
        <WifiOff aria-hidden size={18} />
        {title ?? t.offlineTitle}
      </p>
      <p className="mt-1 text-sm">{description ?? t.offlineDescription}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-3" onClick={onRetry}>
          {t.retry}
        </Button>
      )}
    </div>
  );
}
export function LoadingState() {
  const t = useUIStrings();
  return (
    <div role="status" aria-label={t.loading} className="space-y-3">
      <span className="sr-only">{t.loading}</span>
      <Skeleton className="h-5 w-1/2" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}
export type DataState = 'ready' | 'loading' | 'empty' | 'error' | 'offline';
export function DataView({
  state,
  children,
  empty,
  error,
  onRetry,
}: {
  state: DataState;
  children: React.ReactNode;
  empty?: React.ReactNode;
  error?: string;
  onRetry?: () => void;
}) {
  if (state === 'loading') return <LoadingState />;
  if (state === 'empty') return empty ?? <EmptyState />;
  if (state === 'error') return <ErrorState description={error} onRetry={onRetry} />;
  if (state === 'offline') return <OfflineBanner onRetry={onRetry} />;
  return <>{children}</>;
}
export function SensitiveField({
  label,
  value,
  onReveal,
  context,
}: {
  label: string;
  value: string;
  onReveal: () => void | Promise<void>;
  context?: string;
}) {
  const t = useUIStrings();
  const [revealedValue, setRevealedValue] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  async function toggle() {
    if (revealedValue === value) {
      setRevealedValue(null);
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await onReveal();
      setRevealedValue(value);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const revealed = revealedValue === value;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div>
        <p className="text-sm text-text-muted">{label}</p>
        <p>{revealed ? value : t.sensitive}</p>
      </div>
      <Button
        variant="secondary"
        aria-label={`${revealed ? t.hide : t.reveal} ${label}${context ? `, ${context}` : ''}`}
        disabled={busy}
        onClick={() => void toggle()}
      >
        {revealed ? <EyeOff aria-hidden size={16} /> : <Eye aria-hidden size={16} />}
        {revealed ? t.hide : t.reveal}
      </Button>
      {failed && (
        <p role="alert" className="text-status-danger">
          {t.errorTitle}
        </p>
      )}
    </div>
  );
}
export function ActionSummary({
  amount,
  consequence,
}: {
  amount?: MoneyValue;
  consequence?: string;
}) {
  return (
    <div className="grid gap-2">
      {amount && (
        <p className="text-xl font-semibold">
          <Money value={amount} />
        </p>
      )}
      {consequence && <p>{consequence}</p>}
    </div>
  );
}
export function ConfirmAction({
  trigger,
  disabled = false,
  confirmDisabled = false,
  errorMessage,
  errorAction,
  details,
  title,
  consequence,
  amount,
  confirmLabel,
  onConfirm,
}: {
  trigger: string;
  disabled?: boolean;
  confirmDisabled?: boolean;
  errorMessage?: string;
  errorAction?: React.ReactNode;
  details?: React.ReactNode;
  title: string;
  consequence: string;
  amount?: MoneyValue;
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
}) {
  const t = useUIStrings();
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  async function confirm() {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFailed(false);
      }}
    >
      <Dialog.Trigger asChild>
        <Button disabled={disabled}>{trigger}</Button>
      </Dialog.Trigger>
      <Dialog.Content>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Description>{consequence}</Dialog.Description>
        {amount && <ActionSummary amount={amount} />}
        {details}
        {failed && (
          <p role="alert" className="mt-3 text-status-danger">
            {errorMessage ?? t.errorTitle}
          </p>
        )}
        {failed && errorAction}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            variant="danger"
            disabled={disabled || busy || confirmDisabled}
            onClick={() => void confirm()}
          >
            {busy ? t.loading : confirmLabel}
          </Button>
          <Dialog.Close asChild>
            <Button variant="secondary" disabled={busy}>
              {t.cancel}
            </Button>
          </Dialog.Close>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}
export function FileUpload({
  label,
  maxBytes,
  acceptedTypes,
  onUpload,
  onBusyChange,
  disabled = false,
}: {
  label: string;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
  maxBytes: number;
  acceptedTypes: readonly string[];
  onUpload: (file: File, progress: (percent: number) => void) => Promise<void>;
}) {
  const t = useUIStrings();
  const id = React.useId();
  const [file, setFile] = React.useState<File | null>(null);
  const [progress, setProgress] = React.useState(0);
  const [state, setState] = React.useState<'idle' | 'uploading' | 'done' | 'error'>('idle');
  const [error, setError] = React.useState('');
  async function upload(selected: File) {
    setState('uploading');
    onBusyChange?.(true);
    setProgress(0);
    setError('');
    try {
      await onUpload(selected, (n) => setProgress(Math.max(0, Math.min(100, n))));
      setProgress(100);
      setState('done');
    } catch {
      setState('error');
      setError(t.uploadFailed);
    } finally {
      onBusyChange?.(false);
    }
  }
  function select(selected?: File) {
    if (!selected) return;
    setFile(selected);
    setState('idle');
    setError('');
    if (selected.size > maxBytes) {
      setError(t.fileTooLarge);
      return;
    }
    if (!acceptedTypes.includes(selected.type)) {
      setError(t.fileType);
      return;
    }
    void upload(selected);
  }
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <p className="text-sm text-text-muted">
        {t.maxFileSize}: {maxBytes} {t.bytes}. {t.acceptedFileTypes}: {acceptedTypes.join(', ')}.
      </p>
      <input
        id={id}
        type="file"
        accept={acceptedTypes.join(',')}
        disabled={disabled || state === 'uploading'}
        onChange={(e) => {
          select(e.target.files?.[0]);
          e.target.value = '';
        }}
        className="block min-h-touch w-full text-sm file:mr-3 file:min-h-touch file:rounded-sm file:border file:border-border file:bg-surface file:px-3 file:text-text"
      />
      <div aria-live="polite">
        {state === 'uploading' && (
          <>
            <p className="text-sm">{t.uploading}</p>
            <progress aria-label={t.uploading} value={progress} max={100} className="w-full">
              {progress}%
            </progress>
          </>
        )}
        {state === 'done' && file && <p className="text-status-success">{file.name}</p>}
        {error && (
          <p role="alert" className="text-status-danger">
            {error}
          </p>
        )}
      </div>
      {state === 'error' && file && (
        <Button variant="secondary" disabled={disabled} onClick={() => void upload(file)}>
          {t.retry}
        </Button>
      )}
    </div>
  );
}
export function QueueTracker({
  position,
  estimate,
  definitions,
  status,
}: {
  position: number;
  estimate: string;
  definitions: StatusDefinitions;
  status: string;
}) {
  const t = useUIStrings();
  return (
    <section className="rounded-md border bg-surface p-4">
      <StatusBadge definitions={definitions} status={status} />
      <p className="mt-3 font-semibold">
        {t.queuePosition} {position}
      </p>
      <p className="text-sm text-text-muted">{estimate}</p>
    </section>
  );
}
export function PaymentSheet({
  trigger,
  title,
  description,
  children,
  open,
  onOpenChange,
}: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Trigger asChild>{trigger}</Drawer.Trigger>
      <Drawer.Content>
        <Drawer.Title>{title}</Drawer.Title>
        <Drawer.Description>{description}</Drawer.Description>
        <div className="mt-4">{children}</div>
      </Drawer.Content>
    </Drawer.Root>
  );
}
export function SlotPicker({
  label,
  slots,
  selected,
  onSelect,
}: {
  label: string;
  slots: readonly { id: string; label: string; disabled?: boolean }[];
  selected?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <fieldset>
      <legend className="font-semibold">{label}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {slots.map((slot) => (
          <Button
            key={slot.id}
            variant={selected === slot.id ? 'primary' : 'secondary'}
            aria-pressed={selected === slot.id}
            disabled={slot.disabled}
            onClick={() => onSelect(slot.id)}
          >
            {slot.label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
export function ReviewQueueList({
  items,
  selected,
  onSelect,
  renderStatus,
}: {
  items: readonly { id: string; label: string; status: string; subtitle?: string }[];
  renderStatus?: (status: string) => React.ReactNode;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  if (!items.length) return <EmptyState />;
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item.id}>
          <Button
            variant="secondary"
            className="w-full justify-between"
            aria-pressed={selected === item.id}
            onClick={() => onSelect(item.id)}
          >
            <span className="text-left">
              {item.label}
              {item.subtitle && (
                <span className="block text-sm font-normal text-text-muted">{item.subtitle}</span>
              )}
            </span>
            {renderStatus ? (
              renderStatus(item.status)
            ) : (
              <span className="text-sm text-text-muted">{item.status}</span>
            )}
          </Button>
        </li>
      ))}
    </ul>
  );
}
