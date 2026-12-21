import { Injectable } from '@nestjs/common';
import type { VerificationStore } from './verification.repository';
import type { VerificationStatus } from './verification.dto';
export const NOTIFICATION_CHANNEL = Symbol('NOTIFICATION_CHANNEL');
export interface NotificationChannel {
  send(
    store: VerificationStore,
    userId: string,
    submissionId: string,
    status: VerificationStatus
  ): Promise<void>;
}
@Injectable()
export class InAppNotificationChannel implements NotificationChannel {
  async send(
    store: VerificationStore,
    userId: string,
    submissionId: string,
    status: VerificationStatus
  ) {
    await store.notify(userId, submissionId, status);
  }
}
@Injectable()
export class ConsoleEmailChannel implements NotificationChannel {
  async send(
    _store: VerificationStore,
    _userId: string,
    submissionId: string,
    status: VerificationStatus
  ) {
    if (process.env.NODE_ENV === 'development')
      console.info('Verification email stub', { submissionId, status });
  }
}
