import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export interface RateLimitRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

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

  async incrementRateLimit(key: string, ttlMs: number, limit: number, blockMs: number): Promise<RateLimitRecord> {
    const result = await this.client.eval(
      "local blocked=redis.call('PTTL',KEYS[2]); if blocked > 0 then return {tonumber(redis.call('GET',KEYS[1]) or '0'),redis.call('PTTL',KEYS[1]),1,blocked} end; local hits=redis.call('INCR',KEYS[1]); if hits == 1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; local remaining=redis.call('PTTL',KEYS[1]); if hits > tonumber(ARGV[2]) then redis.call('SET',KEYS[2],'1','PX',ARGV[3]); return {hits,remaining,1,tonumber(ARGV[3])} end; return {hits,remaining,0,0}",
      2,
      `oda:rate:${key}`,
      `oda:blocked:${key}`,
      Math.max(1, Math.ceil(ttlMs)),
      Math.max(1, limit),
      Math.max(1, blockMs)
    ) as [number, number, number, number];
    return { totalHits: Number(result[0]), timeToExpire: Math.max(0, Math.ceil(Number(result[1]) / 1000)), isBlocked: Number(result[2]) === 1, timeToBlockExpire: Math.max(0, Math.ceil(Number(result[3]) / 1000)) };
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
