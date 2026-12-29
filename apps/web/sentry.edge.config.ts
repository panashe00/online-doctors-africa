import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0),
  beforeSend(event) {
    event.request = undefined;
    event.user = undefined;
    event.extra = undefined;
    event.contexts = undefined;
    event.breadcrumbs = undefined;
    event.message = 'Web edge error';
    for (const exception of event.exception?.values ?? []) exception.value = '[redacted]';
    return event;
  },
});
