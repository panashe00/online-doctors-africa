import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type PaymentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export class PaymentStore {
  constructor(readonly tx: Prisma.TransactionClient) {}
  async lock(id: string) {
    await this.tx
      .$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${'payment:' + id}, 0))::text`;
    const intent = await this.tx.paymentIntent.findUnique({
      where: { id },
      include: { attempts: true },
    });
    if (!intent) throw new NotFoundException('Payment not found');
    return intent;
  }
  async audit(
    actor: string,
    operation: string,
    reference: string,
    key?: string,
    fingerprint?: string
  ) {
    if (key) {
      const previous = await this.tx.paymentAudit.findUnique({
        where: { actor_key: { actor, key } },
      });
      if (previous) {
        if (
          previous.operation !== operation ||
          previous.reference !== reference ||
          previous.fingerprint !== fingerprint
        )
          throw new ConflictException('Idempotency key reused');
        return;
      }
    }
    await this.tx.paymentAudit.create({ data: { actor, operation, reference, key, fingerprint } });
  }
  async status(id: string, status: PaymentStatus) {
    return this.tx.paymentIntent.update({ where: { id }, data: { status } });
  }
}

@Injectable()
export class PaymentsRepository {
  constructor(private readonly db: PrismaService) {}
  transaction<T>(fn: (store: PaymentStore) => Promise<T>) {
    return this.db.$transaction((tx) => fn(new PaymentStore(tx)), {
      maxWait: 10000,
      timeout: 15000,
    });
  }
  methods() {
    return this.db.paymentMethodConfig.findMany({
      where: { enabled: true },
      orderBy: { sortOrder: 'asc' },
    });
  }
  find(id: string) {
    return this.db.paymentIntent.findUnique({ where: { id }, include: { attempts: true } });
  }
  async byRequest(ownerId: string, key: string) {
    const audit = await this.db.paymentAudit.findUnique({
      where: { actor_key: { actor: ownerId, key } },
    });
    if (!audit || audit.operation !== 'start_top_up') return null;
    return this.db.paymentIntent.findFirst({ where: { id: audit.reference, ownerId } });
  }
  byReference(reference: string) {
    return this.db.paymentAttempt.findUnique({ where: { orderReference: reference } });
  }
  expired() {
    return this.db.paymentIntent.findMany({
      where: {
        status: { in: ['created', 'pending', 'requires_confirmation'] },
        expiresAt: { lte: new Date() },
      },
      select: { id: true },
      orderBy: { expiresAt: 'asc' },
      take: 500,
    });
  }
  active(after?: string) {
    return this.db.paymentIntent.findMany({
      where: { status: { in: ['created', 'pending', 'requires_confirmation'] } },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: 500,
      ...(after ? { cursor: { id: after }, skip: 1 } : {}),
    });
  }
  webhookBacklog(before: Date) {
    return this.db.webhookEvent.count({ where: { outcome: 'processing', createdAt: { lt: before } } });
  }
}
