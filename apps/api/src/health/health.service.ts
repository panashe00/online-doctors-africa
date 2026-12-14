import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';

export interface HealthResult {
  status: 'ok' | 'error';
  checks: { database: 'ok' | 'error'; redis: 'ok' | 'error' };
}

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService
  ) {}

  async check(): Promise<HealthResult> {
    const [database, redis] = await Promise.all([
      this.withTimeout(this.prisma.$queryRaw`SELECT 1`),
      this.withTimeout(this.redis.ping()),
    ]);
    const checks = {
      database: database === 'ok' ? 'ok' : 'error',
      redis: redis === 'ok' ? 'ok' : 'error',
    } as const;

    return {
      status: checks.database === 'ok' && checks.redis === 'ok' ? 'ok' : 'error',
      checks,
    };
  }

  private async withTimeout<T>(operation: Promise<T>): Promise<'ok' | 'error'> {
    let timer: NodeJS.Timeout | undefined;
    try {
      await Promise.race([
        operation,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('Health check timed out')), 2000);
        }),
      ]);
      return 'ok';
    } catch {
      return 'error';
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
