import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type QueueTransaction = Prisma.TransactionClient;
export const activeStatuses = ['waiting', 'ready', 'ringing', 'grace', 'in_progress'] as const;
@Injectable()
export class QueueRepository {
  constructor(private readonly db: PrismaService) {}
  async write<T>(
    actorId: string,
    key: string,
    fingerprint: string,
    fn: (tx: QueueTransaction) => Promise<T>
  ): Promise<T> {
    return this.db.$transaction(
      async (tx) => {
        await this.lock(tx, 'queue-write:' + actorId + ':' + key);
        const previous = await tx.queueWrite.findUnique({
          where: { actorId_key: { actorId, key } },
        });
        if (previous) {
          if (previous.fingerprint !== fingerprint)
            throw new ConflictException('Idempotency key conflict');
          return previous.response as T;
        }
        const result = await fn(tx);
        await tx.queueWrite.create({
          data: { actorId, key, fingerprint, response: result as Prisma.InputJsonValue },
        });
        return result;
      },
      { timeout: 20000 }
    );
  }
  async transaction<T>(fn: (tx: QueueTransaction) => Promise<T>) {
    return this.db.$transaction(fn, { timeout: 20000 });
  }
  async lock(tx: QueueTransaction, key: string) {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))::text`;
  }
  clinicalHistory(profileIds: string[]) {
    return this.db.consultation.findMany({
      where: {
        startedAt: { not: null },
        status: { in: ['in_progress', 'completed', 'interrupted'] },
        entry: { doctorId: { in: profileIds } },
      },
      select: { id: true, startedAt: true },
      orderBy: { startedAt: 'desc' },
      take: 100,
    });
  }
  clinicalRelationship(id: string) {
    return this.db.consultation.findUnique({ where: { id }, include: { entry: true } });
  }
  entry(id: string, tx?: QueueTransaction) {
    return (tx ?? this.db).queueEntry.findUnique({
      where: { id },
      include: { consultation: true },
    });
  }
  active(doctorId: string, tx?: QueueTransaction) {
    return (tx ?? this.db).queueEntry.findMany({
      where: { doctorId, status: { in: [...activeStatuses] } },
      include: { consultation: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }
  allActive() {
    return this.db.queueEntry.findMany({
      where: { status: { in: [...activeStatuses] } },
      include: { consultation: true },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }
  patient(patientId: string) {
    return this.db.queueEntry.findFirst({
      where: { patientId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  }
  due(now: Date) {
    return this.db.queueEntry.findMany({
      where: {
        status: { in: ['waiting', 'ready', 'ringing', 'grace', 'in_progress'] },
        deadline: { lte: now },
      },
      select: { id: true },
    });
  }
  deadlines(doctorId: string) {
    return this.db.queueEntry.findMany({
      where: {
        doctorId,
        deadline: { not: null },
        status: { in: ['waiting', 'ready', 'ringing', 'grace', 'in_progress'] },
      },
      select: { id: true, deadline: true, attempt: true, status: true },
    });
  }
}
