import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { LedgerModule } from '../ledger/ledger.module';
import { DiscoveryModule } from '../discovery/discovery.module';
import { VerificationModule } from '../verification/verification.module';
import { QueueController } from './queue.controller';
import { QueueRepository } from './queue.repository';
import { QueueService } from './queue.service';
import { QueueClock } from './queue-time';
import { QueueUpdates } from './queue-updates';
import { FakeRealtimeProvider, REALTIME_SESSION_PROVIDER } from './realtime-session';
import { QueueGateway } from './queue.gateway';
import { QueueJobs } from './queue.jobs';

@Module({
  imports: [IdentityModule, LedgerModule, DiscoveryModule, VerificationModule],
  controllers: [QueueController],
  exports: [QueueService],
  providers: [
    QueueRepository,
    QueueService,
    QueueClock,
    QueueUpdates,
    QueueGateway,
    QueueJobs,
    FakeRealtimeProvider,
    { provide: REALTIME_SESSION_PROVIDER, useExisting: FakeRealtimeProvider },
  ],
})
export class QueueModule {}
