import * as Sentry from '@sentry/nextjs';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: Number(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? 0),
  beforeSend(event) {
    event.request = undefined;
    event.user = undefined;
    event.extra = undefined;
    event.contexts = undefined;
    event.breadcrumbs = undefined;
    event.message = 'Web client error';
    for (const exception of event.exception?.values ?? []) {
      exception.value = '[redacted]';
      for (const frame of exception.stacktrace?.frames ?? []) {
        delete frame.vars;
        delete frame.context_line;
        delete frame.pre_context;
        delete frame.post_context;
      }
    }
    return event;
  },
});
