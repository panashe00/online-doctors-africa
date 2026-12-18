import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getLocale, getMessages, getTimeZone, getTranslations } from 'next-intl/server';
import { Providers } from './providers';
import '@oda/ui/styles.css';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('home');
  return { title: t('brand'), description: t('description') };
}

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [locale, messages, timeZone] = await Promise.all([
    getLocale(),
    getMessages(),
    getTimeZone(),
  ]);
  return (
    <html lang={locale} data-theme="light">
      <body>
        <Providers locale={locale} messages={messages} timeZone={timeZone}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
