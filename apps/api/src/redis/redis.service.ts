import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;

  constructor(@Inject(ConfigService) config: ConfigService) {
    this.client = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      lazyConnect: true,
      connectTimeout: 1000,
      maxRetriesPerRequest: 1,
      retryStrategy: (attempt) => (attempt >= 2 ? null : 250),
    });
  }

  async incrementWindow(key: string, seconds: number): Promise<number> {
    const result = await this.client.eval(
      "local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return n",
      1,
      key,
      seconds
    );
    return Number(result);
  }

  async queueOrder(doctorId: string, entries: { id: string; score: number }[]): Promise<string[]> {
    const key = 'oda:queue:' + doctorId;
    const batch = this.client.multi().del(key);
    if (entries.length) batch.zadd(key, ...entries.flatMap((e) => [String(e.score), e.id]));
    batch.expire(key, 3600).zrange(key, 0, -1);
    const result = await batch.exec();
    const last = result?.at(-1);
    if (!last || last[0]) throw new Error('Queue projection unavailable');
    return last[1] as string[];
  }

  async ping(): Promise<string> {
    return this.client.ping();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client.status === 'ready') await this.client.quit();
    else this.client.disconnect();
  }
}
