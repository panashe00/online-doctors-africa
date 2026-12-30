import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { PaymentIntent, PaymentAttempt } from '@prisma/client';
import { LedgerService } from '../ledger/ledger.service';
import { PaymentMethods } from './payment-methods';
import { PaymentPayload } from './payment-payload';
import type { PaymentContext, ProviderResult } from './payment-provider';
import { ProviderRegistry } from './provider-registry';
import { verifyPaymentResult } from './payment-result';
import { isTerminal, transition } from './payment-state';
import { PaymentsRepository, type PaymentStore } from './payments.repository';
import { PaymentSettlementRegistry } from './payment-settlement';
import type { PaymentIntentDto, StartPaymentDto } from './payment.dto';

type Intent = PaymentIntent & { attempts: PaymentAttempt[] };
const lifetime = 15 * 60 * 1000;

function keyCheck(key: string) {
  if (!/^[a-zA-Z0-9_-]{8,128}$/.test(key ?? ''))
    throw new BadRequestException('A valid idempotency key is required');
}
function context(intent: Intent): PaymentContext {
  const attempt = intent.attempts[0];
  if (!attempt) throw new Error('Payment attempt missing');
  return {
    orderReference: attempt.orderReference,
    amount: intent.amount,
    currency: intent.currency,
    method: intent.method,
    scenario: attempt.scenario,
    createdAt: attempt.createdAt,
    confirmedAt: attempt.confirmedAt,
  };
}
function view(intent: PaymentIntent): PaymentIntentDto {
  return {
    id: intent.id,
    status: intent.status,
    currency: intent.currency,
    minorUnits: intent.amount.toString(),
    method: intent.method,
    expiresAt: intent.expiresAt.toISOString(),
  };
}
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  constructor(
    private readonly repo: PaymentsRepository,
    private readonly providers: ProviderRegistry,
    private readonly methods: PaymentMethods,
    private readonly ledger: LedgerService,
    private readonly payload: PaymentPayload,
    private readonly settlements: PaymentSettlementRegistry
  ) {}

  private async commandLock(store: PaymentStore, actor: string, key: string) {
    await store.tx
      .$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(['payment-command', actor, key])}, 0))::text`;
  }
  async startTopUp(ownerId: string, key: string, body: StartPaymentDto) {
    keyCheck(key);
    const { provider } = await this.methods.validate(body.method, body.fields);
    const fingerprint = createHash('sha256')
      .update(
        JSON.stringify([
          'top_up',
          body.method,
          body.currency,
          body.minorUnits,
          Object.entries(body.fields).sort(([a], [b]) => a.localeCompare(b)),
        ])
      )
      .digest('hex');
    const id = await this.repo.transaction(async (store) => {
      await this.commandLock(store, ownerId, key);
      const previous = await store.tx.paymentAudit.findUnique({
        where: { actor_key: { actor: ownerId, key } },
      });
      if (previous) {
        if (previous.operation !== 'start_top_up' || previous.fingerprint !== fingerprint)
          throw new ConflictException('Idempotency key reused');
        return previous.reference;
      }
      const intent = await store.tx.paymentIntent.create({
        data: {
          ownerId,
          purpose: 'top_up',
          amount: BigInt(body.minorUnits),
          currency: body.currency,
          method: body.method,
          idempotencyKey: key,
          fingerprint,
          expiresAt: new Date(Date.now() + lifetime),
          attempts: {
            create: {
              orderReference: randomUUID(),
              provider: provider.id,
              scenario: body.fields.scenario ?? '',
            },
          },
        },
      });
      await store.audit(ownerId, 'start_top_up', intent.id, key, fingerprint);
      return intent.id;
    });
    const intent = await this.owned(ownerId, id);
    if (intent.status === 'created') {
      await provider.initiate(context(intent), body.fields);
      return this.reconcile(id);
    }
    return view(intent);
  }
  async startOrder(ownerId: string, key: string, orderId: string, body: StartPaymentDto) {
    keyCheck(key);
    const { provider } = await this.methods.validate(body.method, body.fields);
    const fingerprint = createHash('sha256')
      .update(JSON.stringify(['order', orderId, body.method, body.currency, body.minorUnits, Object.entries(body.fields).sort(([a], [b]) => a.localeCompare(b))]))
      .digest('hex');
    const id = await this.repo.transaction(async (store) => {
      await this.commandLock(store, ownerId, key);
      const previous = await store.tx.paymentAudit.findUnique({ where: { actor_key: { actor: ownerId, key } } });
      if (previous) {
        if (previous.operation !== 'start_order' || previous.fingerprint !== fingerprint)
          throw new ConflictException('Idempotency key reused');
        return previous.reference;
      }
      const intent = await store.tx.paymentIntent.create({
        data: {
          ownerId,
          purpose: 'order',
          resourceId: orderId,
          amount: BigInt(body.minorUnits),
          currency: body.currency,
          method: body.method,
          idempotencyKey: key,
          fingerprint,
          expiresAt: new Date(Date.now() + lifetime),
          attempts: { create: { orderReference: randomUUID(), provider: provider.id, scenario: body.fields.scenario ?? '' } },
        },
      });
      await store.audit(ownerId, 'start_order', intent.id, key, fingerprint);
      return intent.id;
    });
    const intent = await this.owned(ownerId, id);
    if (intent.status === 'created') {
      await provider.initiate(context(intent), body.fields);
      return this.reconcile(id);
    }
    return view(intent);
  }
  private async owned(ownerId: string, id: string): Promise<Intent> {
    const intent = await this.repo.find(id);
    if (!intent || intent.ownerId !== ownerId) throw new NotFoundException('Payment not found');
    return intent;
  }
  async getByRequest(ownerId: string, key: string) {
    keyCheck(key);
    const intent = await this.repo.byRequest(ownerId, key);
    if (!intent) throw new NotFoundException('Payment not found');
    return view(intent);
  }
  async get(ownerId: string, id: string) {
    return view(await this.owned(ownerId, id));
  }

  private async apply(
    store: PaymentStore,
    intent: Intent,
    result: ProviderResult
  ): Promise<PaymentIntentDto> {
    verifyPaymentResult(context(intent), result);
    if (isTerminal(intent.status)) {
      if (intent.status === 'expired' && result.status === 'succeeded')
        await store.audit('payment-system', 'late_success_review_required', intent.id);
      return view(intent);
    }
    const next = Date.now() >= intent.expiresAt.getTime() ? 'expired' : result.status;
    if (next === 'failed') this.logger.error(JSON.stringify({ event: 'payment_failure' }));
    try {
      transition(intent.status, next);
    } catch {
      return view(intent);
    }
    if (next === intent.status) return view(intent);
    if (next === 'succeeded' && intent.purpose === 'top_up') {
      await this.ledger.topUp(
        { actor: 'payment-provider', key: context(intent).orderReference },
        intent.ownerId,
        { amount: intent.amount, currency: intent.currency },
        'Payment top-up',
        store.tx
      );
    } else if (next === 'succeeded') {
      if (!intent.resourceId) throw new Error('Payment purpose resource missing');
      await this.settlements.settle(intent.purpose, intent.resourceId, intent.ownerId, store.tx);
    }
    if (next === 'expired' && result.status === 'succeeded')
      await store.audit('payment-system', 'late_success_review_required', intent.id);
    const updated = await store.status(intent.id, next);
    await store.audit('payment-system', 'status_' + next, intent.id);
    return view(updated);
  }
  async reconcile(id: string): Promise<PaymentIntentDto> {
    const intent = await this.repo.find(id);
    if (!intent) throw new NotFoundException('Payment not found');
    if (isTerminal(intent.status)) return view(intent);
    let result: ProviderResult;
    try {
      result = await this.providers.get(intent.attempts[0].provider).getStatus(context(intent));
    } catch (error) {
      if (Date.now() < intent.expiresAt.getTime()) throw error;
      result = { ...context(intent), status: 'pending' };
    }
    return this.repo.transaction(async (store) => this.apply(store, await store.lock(id), result));
  }
  async webhook(providerId: string, body: unknown, raw: Buffer) {
    const provider = this.providers.get(providerId);
    const hint = provider.parseWebhook(body);
    const encrypted = this.payload.encrypt(raw);
    const prior = await this.repo.transaction(async (store) => {
      await store.tx
        .$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(['webhook', providerId, hint.eventKey])}, 0))::text`;
      const previous = await store.tx.webhookEvent.findUnique({
        where: { provider_eventKey: { provider: providerId, eventKey: hint.eventKey } },
      });
      if (previous) {
        if (previous.orderReference !== hint.orderReference) throw new ConflictException('Webhook key reused');
        return previous.outcome;
      }
      await store.tx.webhookEvent.create({
        data: { provider: providerId, eventKey: hint.eventKey, orderReference: hint.orderReference, rawPayload: encrypted, outcome: 'processing' },
      });
      return null;
    });
    if (prior && prior !== 'processing') return { received: true };
    const attempt = await this.repo.byReference(hint.orderReference);
    if (!attempt || attempt.provider !== providerId)
      throw new NotFoundException('Payment not found');
    const intent = await this.repo.find(attempt.intentId);
    if (!intent) throw new NotFoundException('Payment not found');
    const result = await provider.getStatus(context(intent));
    await this.repo.transaction(async (store) => {
      await store.tx
        .$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(['webhook', providerId, hint.eventKey])}, 0))::text`;
      const previous = await store.tx.webhookEvent.findUnique({
        where: { provider_eventKey: { provider: providerId, eventKey: hint.eventKey } },
      });
      if (previous) {
        if (previous.orderReference !== hint.orderReference)
          throw new ConflictException('Webhook key reused');
        // The first transaction reserves the event as `processing`. Continue
        // the initial delivery; only terminal outcomes represent a duplicate.
        if (previous.outcome !== 'processing') return;
      }
      const locked = await store.lock(intent.id);
      const updated = await this.apply(store, locked, result);
      await store.tx.webhookEvent.update({
        where: { provider_eventKey: { provider: providerId, eventKey: hint.eventKey } },
        data: { outcome: updated.status },
      });
    });
    return { received: true };
  }
  async checkWebhookBacklog() {
    const count = await this.repo.webhookBacklog(new Date(Date.now() - 60_000));
    if (count > 0) this.logger.error(JSON.stringify({ event: 'webhook_backlog', count }));
  }
  async confirm(ownerId: string, id: string, key: string) {
    keyCheck(key);
    const intent = await this.owned(ownerId, id);
    const provider = this.providers.get(intent.attempts[0].provider);
    if (!provider.confirm) throw new ConflictException('Confirmation is unavailable');
    await this.repo.transaction(async (store) => {
      await this.commandLock(store, ownerId, key);
      const locked = await store.lock(id);
      await store.audit(ownerId, 'confirm', id, key, id);
      if (locked.status !== 'requires_confirmation' && !isTerminal(locked.status))
        throw new ConflictException('Payment cannot be confirmed');
    });
    if (isTerminal(intent.status)) return view(intent);
    const confirmedAt = new Date();
    await provider.confirm({ ...context(intent), confirmedAt });
    await this.repo.transaction(async (store) => {
      await store.lock(id);
      await store.tx.paymentAttempt.updateMany({
        where: { intentId: id, confirmedAt: null },
        data: { confirmedAt },
      });
    });
    return this.reconcile(id);
  }
  async cancel(ownerId: string, id: string, key: string) {
    keyCheck(key);
    const intent = await this.owned(ownerId, id);
    await this.repo.transaction(async (store) => {
      await this.commandLock(store, ownerId, key);
      const locked = await store.lock(id);
      await store.audit(ownerId, 'cancel', id, key, id);
      if (isTerminal(locked.status) && locked.status !== 'cancelled')
        throw new ConflictException('Payment cannot be cancelled');
    });
    if (intent.status === 'cancelled') return view(intent);
    await this.providers.get(intent.attempts[0].provider).cancel(context(intent));
    return this.repo.transaction(async (store) => {
      const locked = await store.lock(id);
      if (isTerminal(locked.status)) return view(locked);
      transition(locked.status, 'cancelled');
      const updated = await store.status(id, 'cancelled');
      await store.audit('payment-system', 'status_cancelled', id);
      return view(updated);
    });
  }
  async reconcileActive() {
    let after: string | undefined;
    let failures = 0;
    while (true) {
      const batch = await this.repo.active(after);
      for (const { id } of batch) {
        try {
          await this.reconcile(id);
        } catch {
          failures++;
        }
      }
      if (batch.length < 500) break;
      after = batch[batch.length - 1].id;
    }
    if (failures) throw new Error('Some payment status checks failed');
  }
  async expireActive() {
    for (const { id } of await this.repo.expired()) await this.reconcile(id);
  }
}
