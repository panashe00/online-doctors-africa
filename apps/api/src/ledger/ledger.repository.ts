import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma, type LedgerAccountType, type LedgerCurrency } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type AccountKey = { ownerKey: string; type: LedgerAccountType; currency: LedgerCurrency };
const keyOf = (key: AccountKey) => JSON.stringify([key.ownerKey, key.type, key.currency]);

export class LedgerStore {
  constructor(readonly db: Prisma.TransactionClient) {}

  async lockAccounts(keys: readonly AccountKey[]) {
    const ordered = [...new Map(keys.map((key) => [keyOf(key), key])).entries()].sort(([a], [b]) =>
      a.localeCompare(b)
    );
    const accounts = new Map<string, Awaited<ReturnType<typeof this.account>>>();
    for (const [key, value] of ordered) {
      const account = await this.account(value);
      await this.db
        .$queryRaw`SELECT id FROM ledger_accounts WHERE id = ${account.id}::uuid FOR UPDATE`;
      accounts.set(
        key,
        await this.db.ledgerAccount.findUniqueOrThrow({ where: { id: account.id } })
      );
    }
    return (key: AccountKey) => {
      const account = accounts.get(keyOf(key));
      if (!account) throw new Error('Account was not locked');
      return account;
    };
  }
  account(key: AccountKey) {
    return this.db.ledgerAccount.upsert({
      where: { ownerKey_type_currency: key },
      create: key,
      update: {},
    });
  }
  accounts(ownerKeys: string[], types: LedgerAccountType[]) {
    return this.db.ledgerAccount.findMany({
      where: { ownerKey: { in: ownerKeys }, type: { in: types } },
    });
  }
  history(accountIds: string[]) {
    return this.db.ledgerLine.findMany({
      where: { accountId: { in: accountIds } },
      include: { journal: true },
      orderBy: [{ journal: { createdAt: 'desc' } }, { id: 'desc' }],
      take: 100,
    });
  }
  journal(id: string) {
    return this.db.journalEntry.findUnique({
      where: { id },
      include: { lines: { include: { account: true } } },
    });
  }
  auditReason(reference: string) {
    return this.db.ledgerAudit.findFirst({ where: { reference }, select: { reason: true } });
  }
  journals() {
    return this.db.journalEntry.findMany({
      include: { lines: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
  }
  earnings(ids: string[]) {
    return this.db.ledgerEarning.findMany({ where: { id: { in: ids } } });
  }
  async held(patientId: string, currency: LedgerCurrency) {
    const result = await this.db.ledgerHold.aggregate({
      where: { patientId, currency, status: 'active' },
      _sum: { remaining: true },
    });
    return result._sum.remaining ?? 0n;
  }
  hold(id: string) {
    return this.db.ledgerHold.findUnique({ where: { id } });
  }
  async lockHold(id: string) {
    await this.db.$queryRaw`SELECT id FROM holds WHERE id = ${id}::uuid FOR UPDATE`;
    return this.db.ledgerHold.findUnique({ where: { id } });
  }
  async lockEarning(id: string) {
    await this.db.$queryRaw`SELECT id FROM ledger_earnings WHERE id = ${id}::uuid FOR UPDATE`;
    return this.db.ledgerEarning.findUnique({ where: { id } });
  }
  async policy(type: string) {
    const policy =
      (await this.db.commissionPolicyRecord.findUnique({ where: { id: type } })) ??
      (await this.db.commissionPolicyRecord.findUnique({ where: { id: 'default' } }));
    if (!policy) throw new Error('Commission policy is not configured');
    return policy.basisPoints;
  }
  async post(
    kind: string,
    currency: LedgerCurrency,
    reference: string,
    lines: readonly { accountId: string; amount: bigint }[]
  ) {
    const journal = await this.db.journalEntry.create({ data: { kind, currency, reference } });
    await this.db.ledgerLine.createMany({
      data: lines.map((line) => ({
        ...line,
        currency,
        journalId: journal.id,
      })),
    });
    for (const line of lines) {
      await this.db.ledgerAccount.update({
        where: { id: line.accountId },
        data: { balance: { increment: line.amount } },
      });
    }
    return journal.id;
  }
}

@Injectable()
export class LedgerRepository {
  constructor(private readonly db: PrismaService) {}
  read<T>(fn: (store: LedgerStore) => Promise<T>) {
    return this.db.$transaction((tx) => fn(new LedgerStore(tx)), {
      isolationLevel: 'RepeatableRead',
    });
  }
  async write<T extends { reference: string }>(
    actor: string,
    key: string,
    fingerprint: string,
    operation: string,
    reason: string | undefined,
    fn: (store: LedgerStore) => Promise<T>
  ): Promise<T> {
    return this.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify([actor, key])}, 0))::text`;
        const previous = await tx.ledgerIdempotencyKey.findUnique({
          where: { actor_key: { actor, key } },
        });
        if (previous) {
          if (previous.fingerprint !== fingerprint)
            throw new ConflictException('Idempotency key reused');
          return previous.response as T;
        }
        const result = await fn(new LedgerStore(tx));
        await tx.ledgerIdempotencyKey.create({
          data: { actor, key, fingerprint, response: result },
        });
        await tx.ledgerAudit.create({
          data: { actor, operation, reference: result.reference, reason },
        });
        return result;
      },
      { maxWait: 10000, timeout: 15000 }
    );
  }
  async reconcile() {
    return this.db.$queryRaw<{ id: string; balance: bigint; posted: bigint }[]>`
      SELECT a.id, a.balance, coalesce(sum(l.amount), 0)::bigint AS posted
      FROM ledger_accounts a LEFT JOIN ledger_lines l ON l."accountId" = a.id
      GROUP BY a.id HAVING a.balance <> coalesce(sum(l.amount), 0)
    `;
  }
}
