import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type LedgerCurrency, type Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { IdentityService } from '../identity/identity.service';
import { VerificationService } from '../verification/verification.service';
import { CommissionRegistry } from './commission-policy';
import { capture, release } from './hold';
import { type AccountKey, LedgerRepository, type LedgerStore } from './ledger.repository';
import { PostingRegistry, validatePosting, type PostingContext } from './posting-rule';
import { currencies } from './ledger.dto';

export type Command = { actor: string; key: string };
type Amount = { currency: LedgerCurrency; amount: bigint };
const wallet = (ownerKey: string, currency: LedgerCurrency): AccountKey => ({
  ownerType: 'user',
  ownerId: ownerKey,
  currency,
  type: 'patient_wallet',
});
const pending = (ownerKey: string, currency: LedgerCurrency): AccountKey => ({
  ownerType: 'user',
  ownerId: ownerKey,
  currency,
  type: 'provider_pending',
});
const available = (ownerKey: string, currency: LedgerCurrency): AccountKey => ({
  ownerType: 'user',
  ownerId: ownerKey,
  currency,
  type: 'provider_available',
});
const system = (type: AccountKey['type'], currency: LedgerCurrency): AccountKey => ({
  ownerType: 'platform',
  ownerId: 'platform',
  type,
  currency,
});

@Injectable()
export class LedgerService {
  constructor(
    private readonly repo: LedgerRepository,
    private readonly rules: PostingRegistry,
    private readonly commission: CommissionRegistry,
    private readonly verification: VerificationService,
    private readonly identity: IdentityService
  ) {}

  private write(
    command: Command,
    operation: string,
    input: object,
    reason: string | undefined,
    fn: (store: LedgerStore) => Promise<{ reference: string }>,
    transaction?: Prisma.TransactionClient
  ) {
    if (!/^[a-zA-Z0-9_-]{8,128}$/.test(command.key ?? ''))
      throw new BadRequestException('A valid idempotency key is required');
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify([operation, input], (_, v: unknown) => {
          if (typeof v === 'bigint') return v.toString();
          if (v && typeof v === 'object' && !Array.isArray(v))
            return Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)));
          return v;
        })
      )
      .digest('hex');
    return this.repo.write(
      command.actor,
      command.key,
      fingerprint,
      operation,
      reason,
      fn,
      transaction
    );
  }
  private amount(amount: bigint, currency: LedgerCurrency) {
    if (amount <= 0n || amount > 9223372036854775807n || !currencies.includes(currency))
      throw new BadRequestException('Invalid amount or currency');
  }
  private async post(
    store: LedgerStore,
    kind: string,
    reference: string,
    context: PostingContext,
    accounts: { id: string; ownerId: string; type: AccountKey['type']; balance: bigint }[]
  ) {
    const lines = this.rules.get(kind).lines(context);
    validatePosting(context.currency, lines);
    const changes = new Map<string, bigint>();
    for (const line of lines)
      changes.set(line.accountId, (changes.get(line.accountId) ?? 0n) + line.amount);
    for (const [id, change] of changes) {
      const account = accounts.find((a) => a.id === id);
      if (!account) throw new Error('Posting references an unlocked account');
      const next = account.balance + change;
      const held =
        account.type === 'patient_wallet'
          ? await store.held(account.ownerId, context.currency)
          : 0n;
      if (!['gateway_clearing', 'platform_adjustment'].includes(account.type) && next < held)
        throw new ConflictException('Insufficient available funds');
      if (next < -9223372036854775808n || next > 9223372036854775807n)
        throw new BadRequestException('Balance exceeds database range');
    }
    return store.post(kind, context.currency, reference, lines);
  }
  async revealAdjustmentRecipient(command: Command, ownerId: string) {
    return this.write(command, 'recipient_reveal', { ownerId }, undefined, async () => {
      if (!(await this.identity.isPatient(ownerId)))
        throw new NotFoundException('Patient not found');
      return { reference: ownerId };
    });
  }
  async topUp(
    command: Command,
    ownerId: string,
    value: Amount,
    reason: string,
    transaction?: Prisma.TransactionClient
  ) {
    this.amount(value.amount, value.currency);
    if (!(await this.identity.isPatient(ownerId))) throw new NotFoundException('Patient not found');
    return this.write(
      command,
      'top_up',
      { ownerId, ...value, reason },
      reason,
      async (store) => {
        const from = system('gateway_clearing', value.currency),
          to = wallet(ownerId, value.currency);
        const locked = await store.lockAccounts([from, to]);
        const a = locked(from),
          b = locked(to);
        return {
          reference: await this.post(
            store,
            'top_up',
            randomUUID(),
            { ...value, from: a.id, to: b.id },
            [a, b]
          ),
        };
      },
      transaction
    );
  }
  async transfer(command: Command, fromId: string, toId: string, value: Amount) {
    this.amount(value.amount, value.currency);
    if (fromId === toId) throw new BadRequestException('Accounts must differ');
    const patients = await Promise.all([
      this.identity.isPatient(fromId),
      this.identity.isPatient(toId),
    ]);
    if (patients.some((exists) => !exists)) throw new NotFoundException('Patient not found');
    return this.write(command, 'transfer', { fromId, toId, ...value }, undefined, async (store) => {
      const from = wallet(fromId, value.currency),
        to = wallet(toId, value.currency);
      const locked = await store.lockAccounts([from, to]);
      const a = locked(from),
        b = locked(to);
      return {
        reference: await this.post(
          store,
          'transfer',
          randomUUID(),
          { ...value, from: a.id, to: b.id },
          [a, b]
        ),
      };
    });
  }
  async placeHold(
    command: Command,
    patientId: string,
    providerId: string,
    value: Amount,
    transaction?: Prisma.TransactionClient
  ) {
    this.amount(value.amount, value.currency);
    if (!(await this.identity.isPatient(patientId)))
      throw new NotFoundException('Patient not found');
    if (!(await this.verification.providerType(providerId)))
      throw new NotFoundException('Provider not found');
    return this.write(
      command,
      'place_hold',
      { patientId, providerId, ...value },
      undefined,
      async (store) => {
        const key = wallet(patientId, value.currency);
        const account = (await store.lockAccounts([key]))(key);
        if (account.balance - (await store.held(patientId, value.currency)) < value.amount)
          throw new ConflictException('Insufficient available funds');
        const hold = await store.db.ledgerHold.create({
          data: {
            patientId,
            providerId,
            currency: value.currency,
            amount: value.amount,
            remaining: value.amount,
            reference: randomUUID(),
          },
        });
        return { reference: hold.id };
      },
      transaction
    );
  }
  async captureHold(
    command: Command,
    holdId: string,
    amount: bigint,
    transaction?: Prisma.TransactionClient
  ) {
    const existing = transaction
      ? await transaction.ledgerHold.findUnique({ where: { id: holdId } })
      : await this.repo.read((store) => store.hold(holdId));
    if (!existing) throw new NotFoundException('Hold not found');
    const ownerId = await this.verification.providerOwnerId(existing.providerId);
    if (!ownerId) throw new NotFoundException('Provider not found');
    const type = await this.verification.providerType(existing.providerId);
    if (!type) throw new NotFoundException('Provider not found');
    return this.write(
      command,
      'capture',
      { holdId, amount },
      undefined,
      async (store) => {
        const hold = await store.lockHold(holdId);
        if (!hold) throw new NotFoundException('Hold not found');
        this.amount(amount, hold.currency);
        let next;
        try {
          next = capture(hold, amount);
        } catch {
          throw new ConflictException('Invalid hold capture');
        }
        const from = wallet(hold.patientId, hold.currency),
          to = pending(ownerId, hold.currency);
        const deferred = system('platform_deferred', hold.currency);
        const locked = await store.lockAccounts([from, to, deferred]);
        const a = locked(from),
          b = locked(to),
          d = locked(deferred);
        await store.db.ledgerHold.update({ where: { id: holdId }, data: next });
        const basisPoints = await store.policy(type);
        const fee = this.commission.forType(type).calculate(amount, basisPoints);
        const earning = await store.db.ledgerEarning.create({
          data: {
            holdId,
            patientId: hold.patientId,
            providerId: hold.providerId,
            currency: hold.currency,
            gross: amount,
            commission: fee,
            commissionBps: basisPoints,
          },
        });
        await this.post(
          store,
          'capture',
          earning.id,
          {
            currency: hold.currency,
            amount,
            from: a.id,
            to: b.id,
            deferred: d.id,
            commission: fee,
          },
          [a, b, d]
        );
        return { reference: earning.id };
      },
      transaction
    );
  }
  async releaseHold(command: Command, holdId: string, transaction?: Prisma.TransactionClient) {
    return this.write(command, 'release', { holdId }, undefined, async (store) => {
      const hold = await store.lockHold(holdId);
      if (!hold) throw new NotFoundException('Hold not found');
      const key = wallet(hold.patientId, hold.currency);
      await store.lockAccounts([key]);
      let next;
      try {
        next = release(hold);
      } catch {
        throw new ConflictException('Invalid hold release');
      }
      await store.db.ledgerHold.update({ where: { id: holdId }, data: next });
      return { reference: holdId };
    }, transaction);
  }
  async finalizeProviderEarnings(
    command: Command,
    earningId: string,
    transaction?: Prisma.TransactionClient
  ) {
    return this.write(
      command,
      'finalize',
      { earningId },
      undefined,
      async (store) => {
        const earning = await store.lockEarning(earningId);
        if (!earning) throw new NotFoundException('Earning not found');
        if (earning.status !== 'pending') throw new ConflictException('Earning is not pending');
        const ownerId = await this.verification.providerOwnerId(earning.providerId);
        if (!ownerId) throw new NotFoundException('Provider not found');
        const from = pending(ownerId, earning.currency),
          to = available(ownerId, earning.currency);
        const revenue = system('platform_revenue', earning.currency);
        const deferred = system('platform_deferred', earning.currency);
        const locked = await store.lockAccounts([from, to, revenue, deferred]);
        const a = locked(from),
          b = locked(to),
          c = locked(revenue),
          d = locked(deferred);
        const reference = await this.post(
          store,
          'finalize',
          earningId,
          {
            currency: earning.currency,
            amount: earning.gross,
            from: a.id,
            to: b.id,
            revenue: c.id,
            deferred: d.id,
            commission: earning.commission,
          },
          [a, b, c, d]
        );
        await store.db.ledgerEarning.update({
          where: { id: earningId },
          data: { status: 'finalized' },
        });
        return { reference };
      },
      transaction
    );
  }
  async cancelProviderEarnings(
    command: Command,
    earningId: string,
    transaction?: Prisma.TransactionClient
  ) {
    return this.write(
      command,
      'cancel',
      { earningId },
      undefined,
      async (store) => {
        const earning = await store.lockEarning(earningId);
        if (!earning) throw new NotFoundException('Earning not found');
        if (earning.status !== 'pending') throw new ConflictException('Earning is not pending');
        const ownerId = await this.verification.providerOwnerId(earning.providerId);
        if (!ownerId) throw new NotFoundException('Provider not found');
        const from = pending(ownerId, earning.currency),
          to = wallet(earning.patientId, earning.currency);
        const deferred = system('platform_deferred', earning.currency);
        const locked = await store.lockAccounts([from, to, deferred]);
        const a = locked(from),
          b = locked(to),
          d = locked(deferred);
        const reference = await this.post(
          store,
          'cancel',
          earningId,
          {
            currency: earning.currency,
            amount: earning.gross,
            from: a.id,
            to: b.id,
            deferred: d.id,
            commission: earning.commission,
          },
          [a, b, d]
        );
        await store.db.ledgerEarning.update({
          where: { id: earningId },
          data: { status: 'cancelled' },
        });
        return { reference };
      },
      transaction
    );
  }
  async adjust(
    command: Command,
    ownerId: string,
    value: Amount,
    direction: 'credit' | 'debit',
    reason: string
  ) {
    this.amount(value.amount, value.currency);
    if (reason.trim().length < 3) throw new BadRequestException('Reason required');
    if (!(await this.identity.isPatient(ownerId))) throw new NotFoundException('Patient not found');
    return this.write(
      command,
      'adjustment',
      { ownerId, ...value, direction, reason },
      reason,
      async (store) => {
        const patient = wallet(ownerId, value.currency),
          contra = system('platform_adjustment', value.currency);
        const locked = await store.lockAccounts([patient, contra]);
        const a = locked(patient),
          b = locked(contra);
        return {
          reference: await this.post(
            store,
            'adjustment',
            randomUUID(),
            {
              ...value,
              from: direction === 'credit' ? b.id : a.id,
              to: direction === 'credit' ? a.id : b.id,
            },
            [a, b]
          ),
        };
      }
    );
  }
  async view(ownerId: string, scope: 'patient' | 'provider' | 'entity') {
    return this.repo.read(async (store) => {
      const accounts = await store.accounts(
        scope === 'entity' ? 'entity' : 'user',
        ownerId,
        scope === 'entity'
          ? ['entity_pending', 'entity_available']
          : scope === 'provider'
            ? ['provider_pending', 'provider_available']
            : ['patient_wallet']
      );
      const balances = [];
      for (const currency of currencies) {
        const matching = accounts.filter((a) => a.currency === currency);
        const balance = (type: AccountKey['type']) =>
          matching.filter((a) => a.type === type).reduce((n, a) => n + a.balance, 0n);
        let held = 0n;
        if (scope === 'patient') held = await store.held(ownerId, currency);
        balances.push({
          currency,
          available: (scope === 'entity'
            ? balance('entity_available')
            : scope === 'provider'
              ? balance('provider_available')
              : balance('patient_wallet') - held
          ).toString(),
          held: held.toString(),
          pending: balance(scope === 'entity' ? 'entity_pending' : 'provider_pending').toString(),
        });
      }
      const lines = await store.history(accounts.map((a) => a.id));
      const earnings = await store.earnings(
        lines
          .filter((l) => ['capture', 'finalize', 'cancel'].includes(l.journal.kind))
          .map((l) => l.journal.reference)
      );
      // A journal may move funds between two accounts in the same wallet.
      // Show one history item per journal, using the amount moved for internal transfers.
      const journals = new Map<
        string,
        { line: (typeof lines)[number]; net: bigint; credits: bigint }
      >();
      for (const line of lines) {
        const previous = journals.get(line.journal.id);
        journals.set(line.journal.id, {
          line,
          net: (previous?.net ?? 0n) + line.amount,
          credits: (previous?.credits ?? 0n) + (line.amount > 0n ? line.amount : 0n),
        });
      }
      return {
        balances,
        history: [...journals.values()].map(({ line: l, net, credits }) => {
          const earning = ['capture', 'finalize', 'cancel'].includes(l.journal.kind)
            ? earnings.find((e) => e.id === l.journal.reference)
            : undefined;
          return {
            reference: l.journal.id,
            kind: l.journal.kind,
            createdAt: l.journal.createdAt.toISOString(),
            currency: l.currency,
            minorUnits: (net === 0n ? credits : net).toString(),
            ...(earning
              ? {
                  status: earning.status,
                  commissionMinorUnits: earning.commission.toString(),
                  grossMinorUnits: earning.gross.toString(),
                }
              : {}),
          };
        }),
      };
    });
  }
  async explorer() {
    return this.repo.read(async (store) => ({
      items: (await store.journals()).map((j) => ({
        reference: j.id,
        kind: j.kind,
        createdAt: j.createdAt.toISOString(),
        currency: j.currency,
        minorUnits: j.lines
          .filter((l) => l.amount > 0n)
          .reduce((n, l) => n + l.amount, 0n)
          .toString(),
      })),
    }));
  }
  async journal(id: string) {
    return this.repo.read(async (store) => {
      const journal = await store.journal(id);
      if (!journal) throw new NotFoundException('Journal not found');
      const audit = await store.auditReason(id);
      return {
        reference: journal.id,
        kind: journal.kind,
        createdAt: journal.createdAt.toISOString(),
        currency: journal.currency,
        minorUnits: journal.lines
          .filter((l) => l.amount > 0n)
          .reduce((n, l) => n + l.amount, 0n)
          .toString(),
        lines: journal.lines.map((l) => ({
          accountType: l.account.type,
          minorUnits: l.amount.toString(),
        })),
        ...(audit?.reason ? { reason: audit.reason } : {}),
      };
    });
  }
  reconcile() {
    return this.repo.reconcile();
  }
}
