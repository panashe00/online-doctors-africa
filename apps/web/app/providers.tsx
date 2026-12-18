'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NextIntlClientProvider, useTranslations, type AbstractIntlMessages } from 'next-intl';
import { UIStringsProvider, englishUIStrings, type UIStrings } from '@oda/ui';
import { useState, type ReactNode } from 'react';

function LocalizedUI({ children, locale }: { children: ReactNode; locale: string }) {
  const t = useTranslations('ui');
  const messages = Object.fromEntries(
    (Object.keys(englishUIStrings) as (keyof UIStrings)[]).map((key) => [key, t(key)])
  ) as UIStrings;
  return (
    <UIStringsProvider messages={messages} locale={locale}>
      {children}
    </UIStringsProvider>
  );
}

export function Providers({
  children,
  locale,
  messages,
  timeZone,
}: {
  children: ReactNode;
  locale: string;
  messages: AbstractIntlMessages;
  timeZone: string;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 10_000, retry: 1 } },
      })
  );
  return (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone={timeZone}>
      <LocalizedUI locale={locale}>
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      </LocalizedUI>
    </NextIntlClientProvider>
  );
}
