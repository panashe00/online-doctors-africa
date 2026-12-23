'use client';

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
