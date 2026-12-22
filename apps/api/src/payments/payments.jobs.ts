import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { PaymentsService } from './payments.service';

@Injectable()
export class PaymentJobs implements OnModuleInit, OnModuleDestroy {
  private queue?: Queue;
  private worker?: Worker;
  private readonly logger = new Logger(PaymentJobs.name);
  constructor(
    private readonly config: ConfigService,
    private readonly payments: PaymentsService
  ) {}
  async onModuleInit() {
    if (this.config.get('NODE_ENV') === 'test') return;
    const url = new URL(this.config.getOrThrow<string>('REDIS_URL'));
    const connection = {
      host: url.hostname,
      port: Number(url.port || 6379),
      username: url.username ? decodeURIComponent(url.username) : undefined,
      password: url.password ? decodeURIComponent(url.password) : undefined,
      db: Number(url.pathname.slice(1) || 0),
      ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
      maxRetriesPerRequest: null,
    };
    this.queue = new Queue('oda-payments', { connection });
    this.worker = new Worker(
      'oda-payments',
      async (job) => {
        if (job.name === 'poll') await this.payments.reconcileActive();
        if (job.name === 'expire') await this.payments.expireActive();
      },
      { connection, concurrency: 1 }
    );
    this.worker.on('error', () => this.logger.error('Payment worker unavailable'));
    await this.queue.upsertJobScheduler('poll', { every: 5000 }, { name: 'poll' });
    await this.queue.upsertJobScheduler('expire', { every: 30000 }, { name: 'expire' });
  }
  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
  }
}
