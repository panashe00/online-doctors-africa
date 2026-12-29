import { EhrModule } from './ehr/ehr.module';
import { QueueModule } from './queue/queue.module';
import { DiscoveryModule as ProviderDiscoveryModule } from './discovery/discovery.module';
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { ConfigModule } from './config/config.module';
import { PaymentsModule } from './payments/payments.module';
import { LedgerModule } from './ledger/ledger.module';
import { HealthModule } from './health/health.module';
import { IdentityModule } from './identity/identity.module';
import { VerificationModule } from './verification/verification.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { EntitiesModule } from './entities/entities.module';
import { OrdersModule } from './orders/orders.module';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? 'info',
        genReqId: (request, response) => {
          const incoming = request.headers['x-request-id'];
          const requestId = Array.isArray(incoming) ? incoming[0] : incoming;
          const id =
            requestId && /^[a-zA-Z0-9_-]{8,128}$/.test(requestId) ? requestId : randomUUID();
          response.setHeader('x-request-id', id);
          return id;
        },
        serializers: {
          req: (request) => ({ id: request.id, method: request.method }),
          res: (response) => ({ statusCode: response.statusCode }),
        },
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.headers["x-api-key"]',
            'res.headers["set-cookie"]',
          ],
          censor: '[Redacted]',
        },
        customProps: (request) => ({ requestId: request.id }),
      },
    }),
    PrismaModule,
    RedisModule,
    HealthModule,
    IdentityModule,
    VerificationModule,
    LedgerModule,
    PaymentsModule,
    ProviderDiscoveryModule,
    QueueModule,
    EhrModule,
    EntitiesModule,
    OrdersModule,
  ],
})
export class AppModule {}
