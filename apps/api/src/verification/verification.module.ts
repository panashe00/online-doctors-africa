import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { FILE_STORAGE, S3FileStorage } from './file-storage';
import {
  ConsoleEmailChannel,
  InAppNotificationChannel,
  NOTIFICATION_CHANNEL,
} from './notification-channel';
import { VerificationController } from './verification.controller';
import { VerificationRepository } from './verification.repository';
import { VerificationService } from './verification.service';
@Module({
  imports: [IdentityModule],
  controllers: [VerificationController],
  providers: [
    VerificationRepository,
    VerificationService,
    S3FileStorage,
    InAppNotificationChannel,
    ConsoleEmailChannel,
    { provide: FILE_STORAGE, useExisting: S3FileStorage },
    {
      provide: NOTIFICATION_CHANNEL,
      inject: [InAppNotificationChannel, ConsoleEmailChannel],
      useFactory: (inApp: InAppNotificationChannel, email: ConsoleEmailChannel) => [inApp, email],
    },
  ],
  exports: [VerificationService],
})
export class VerificationModule {}
