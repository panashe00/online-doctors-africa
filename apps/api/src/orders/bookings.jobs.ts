import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { BookingsService } from './bookings.service';

@Injectable()
export class BookingJobs implements OnModuleInit, OnModuleDestroy {
  private queue?: Queue;
  private worker?: Worker;
  private readonly logger = new Logger(BookingJobs.name);
  constructor(private readonly config: ConfigService, private readonly bookings: BookingsService) {}
  async onModuleInit() {
    if (this.config.get('NODE_ENV') === 'test') return;
    const url = new URL(this.config.getOrThrow<string>('REDIS_URL'));
    const connection = { host: url.hostname, port: Number(url.port || 6379), username: url.username ? decodeURIComponent(url.username) : undefined, password: url.password ? decodeURIComponent(url.password) : undefined, db: Number(url.pathname.slice(1) || 0), ...(url.protocol === 'rediss:' ? { tls: {} } : {}), maxRetriesPerRequest: null };
    this.queue = new Queue('oda-bookings', { connection });
    this.worker = new Worker('oda-bookings', async () => { await this.bookings.expirePaymentWindows(); }, { connection, concurrency: 1 });
    this.worker.on('error', () => this.logger.error(JSON.stringify({ event: 'queue_anomaly' })));
    this.worker.on('failed', () => this.logger.error(JSON.stringify({ event: 'queue_anomaly' })));
    await this.queue.upsertJobScheduler('expire-payment-window', { every: 10000 }, { name: 'expire-payment-window' });
  }
  async onModuleDestroy() { await this.worker?.close(); await this.queue?.close(); }
}
