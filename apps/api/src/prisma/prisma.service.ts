import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    const url = new URL(config.getOrThrow<string>('DATABASE_URL'));
    url.searchParams.set('connection_limit', String(config.get<number>('DATABASE_CONNECTION_LIMIT') ?? 5));
    url.searchParams.set('pool_timeout', String(config.get<number>('DATABASE_POOL_TIMEOUT_SECONDS') ?? 10));
    super({ datasources: { db: { url: url.toString() } } });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
