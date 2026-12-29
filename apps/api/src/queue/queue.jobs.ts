import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import type { QueueUpdate } from '@oda/contracts/queue';
import { QueueRepository } from './queue.repository';
import { QueueService } from './queue.service';
import { QueueUpdates } from './queue-updates';
import { QueueClock } from './queue-time';

@Injectable()
export class QueueJobs implements OnModuleInit, OnModuleDestroy {
  private queue?: Queue;
  private worker?: Worker;
  private readonly logger = new Logger(QueueJobs.name);
  private readonly listener = (event: QueueUpdate) => {
    void this.schedule(event.doctorId).catch(() =>
      this.logger.error('Queue scheduling unavailable')
    );
  };
  constructor(
    private readonly config: ConfigService,
    private readonly service: QueueService,
    private readonly repo: QueueRepository,
    private readonly updates: QueueUpdates,
    private readonly clock: QueueClock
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
    this.queue = new Queue('oda-consultations', { connection });
    this.worker = new Worker(
      'oda-consultations',
      async (job) => {
        if (job.name === 'recover') await this.service.recover();
        else if (job.name === 'deadline')
          await this.service.expire((job.data as { id: string }).id);
      },
      { connection }
    );
    this.worker.on('error', () => this.logger.error(JSON.stringify({ event: 'queue_anomaly' })));
    this.worker.on('failed', () => this.logger.error(JSON.stringify({ event: 'queue_anomaly' })));
    this.queue.on('error', () => this.logger.error(JSON.stringify({ event: 'queue_anomaly' })));
    this.updates.events.on('updated', this.listener);
    await this.queue.upsertJobScheduler('recover', { every: 5000 }, { name: 'recover' });
  }
  private async schedule(doctorId: string) {
    if (!this.queue) return;
    for (const entry of await this.repo.deadlines(doctorId)) {
      if (!entry.deadline) continue;
      const time = entry.deadline.getTime();
      await this.queue.add(
        'deadline',
        { id: entry.id },
        {
          jobId: entry.id + '-' + time,
          delay: Math.max(0, time - this.clock.now().getTime()),
          removeOnComplete: true,
          removeOnFail: 1000,
        }
      );
    }
  }
  async onModuleDestroy() {
    this.updates.events.off('updated', this.listener);
    await this.worker?.close();
    await this.queue?.close();
  }
}
