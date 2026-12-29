import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { QueueModule } from '../queue/queue.module';
import { VerificationModule } from '../verification/verification.module';
import { EhrController } from './ehr.controller';
import { EhrRepository } from './ehr.repository';
import { EhrService } from './ehr.service';
import { EhrKeys } from './ehr-keys';
import { FIELD_CIPHER } from './field-cipher';
import { EhrObjectStore } from './ehr-object-store';

@Module({
  imports: [IdentityModule, QueueModule, VerificationModule],
  controllers: [EhrController],
  providers: [
    EhrRepository,
    EhrService,
    EhrKeys,
    EhrObjectStore,
    { provide: FIELD_CIPHER, inject: [EhrKeys], useFactory: (keys: EhrKeys) => keys.cipher },
  ],
  exports: [EhrService, FIELD_CIPHER],
})
export class EhrModule {}
