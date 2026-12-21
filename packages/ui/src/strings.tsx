'use client';
import { createContext, useContext, type ReactNode } from 'react';

export const englishUIStrings = {
  skip: 'Skip to content',
  sortBy: 'Sort by',
  ascending: 'Ascending',
  descending: 'Descending',
  previous: 'Previous',
  next: 'Next',
  page: 'Page',
  timeline: 'Status timeline',
  queuePosition: 'Queue position',
  currentStep: 'Current step',
  previousStep: 'Previous step',
  upcomingStep: 'Upcoming step',
  maxFileSize: 'Maximum file size',
  acceptedFileTypes: 'Accepted file types',
  bytes: 'bytes',
  minorUnits: 'Minor units',
  currency: 'Currency',
  close: 'Close',
  retry: 'Try again',
  loading: 'Loading…',
  reveal: 'Reveal',
  hide: 'Hide',
  sensitive: 'Sensitive information hidden',
  cancel: 'Cancel',
  upload: 'Choose a file',
  uploadFailed: 'Upload failed. Try again.',
  fileTooLarge: 'The file exceeds the size limit.',
  fileType: 'This file type is not supported.',
  uploading: 'Uploading…',
  emptyTitle: 'Nothing here yet',
  errorTitle: 'Something went wrong',
  offlineTitle: 'You are offline',
  offlineDescription: 'Reconnect to see the latest information.',
  verified: 'Verified',
  recommended: 'Recommended',
  pending: 'Pending',
  held: 'Held',
  available: 'Available',
  emergency: 'Emergency help',
  notifications: 'Notifications',
  navigation: 'Navigation',
} as const;
export type UIStrings = { [K in keyof typeof englishUIStrings]: string };
const StringsContext = createContext<UIStrings>(englishUIStrings);
const LocaleContext = createContext('en-US');
export function UIStringsProvider({
  messages,
  locale = 'en-US',
  children,
}: {
  messages: UIStrings;
  locale?: string;
  children: ReactNode;
}) {
  return (
    <LocaleContext value={locale}>
      <StringsContext value={messages}>{children}</StringsContext>
    </LocaleContext>
  );
}
export function useUIStrings() {
  return useContext(StringsContext);
}
export function useUILocale() {
  return useContext(LocaleContext);
}
