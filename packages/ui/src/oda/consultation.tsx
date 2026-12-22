'use client';

import { DataView, type DataState } from './components';

export function CountdownNotice({
  label,
  remainingSeconds,
  expired,
}: {
  label: string;
  remainingSeconds: number;
  expired: string;
}) {
  return (
    <section className="rounded-md border bg-surface p-4">
      <p className="font-semibold">{label}</p>
      {remainingSeconds <= 0 ? (
        <p role="status">{expired}</p>
      ) : (
        <p role="timer" aria-label={label} aria-live="off">
          {remainingSeconds}
        </p>
      )}
    </section>
  );
}

export function ConsultationRoom({
  title,
  description,
  state = 'ready',
  children,
}: {
  title: string;
  description: string;
  state?: DataState;
  children?: React.ReactNode;
}) {
  return (
    <DataView state={state}>
      <section className="rounded-md border bg-surface p-4" aria-label={title}>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="text-text-muted">{description}</p>
        {children}
      </section>
    </DataView>
  );
}
