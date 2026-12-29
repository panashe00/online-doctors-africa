import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role, type OrderStatus } from '@prisma/client';
import { createHash } from 'node:crypto';
import type { AuthPrincipal } from '../identity/session-auth.guard';
import { EntitiesService } from '../entities/entities.service';
import { PaymentsService } from '../payments/payments.service';
import { EhrService } from '../ehr/ehr.service';
import { OrdersRepository } from './orders.repository';
import { OrderHandlerRegistry } from './order-handler';
import type { CreateOrderDto, QuoteOrderDto } from './orders.dto';
import { orderStatuses } from './order-state';

@Injectable()
export class OrdersService {
  constructor(
    private readonly repo: OrdersRepository,
    private readonly handlers: OrderHandlerRegistry,
    private readonly entities: EntitiesService,
    private readonly payments: PaymentsService,
    private readonly ehr: EhrService
  ) {}
  private key(key: string | undefined) {
    if (!key || !/^[a-zA-Z0-9_-]{8,128}$/.test(key))
      throw new BadRequestException('A valid idempotency key is required');
    return key;
  }
  private async owned(actor: AuthPrincipal, id: string) {
    const order = await this.repo.find(id);
    if (!order) throw new NotFoundException('Order not found');
    if (actor.role === Role.patient && order.patientId !== actor.userId)
      throw new NotFoundException('Order not found');
    if (actor.role === Role.entity_admin && order.entityId)
      await this.entities.assertCanManage(actor, order.entityId);
    return order;
  }
  private view(order: NonNullable<Awaited<ReturnType<OrdersRepository['find']>>>) {
    return {
      id: order.id,
      type: order.type,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      entityId: order.entityId,
      minorUnits: order.amount.toString(),
      currency: order.currency,
      prescriptionId: order.prescriptionId,
      paymentIntentId: order.paymentIntentId,
      fulfillment: order.fulfillment,
      entityName: order.entity?.name ?? null,
      quote: order.quotes[0]
        ? {
            status: order.quotes[0].status,
            minorUnits: order.quotes[0].amount.toString(),
            currency: order.quotes[0].currency,
            items: order.quotes[0].items.map((item) => ({
              prescriptionItemId: item.prescriptionItemId,
              minorUnits: item.amount.toString(),
              availability: item.availability,
            })),
          }
        : null,
      items: order.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        serviceId: item.serviceId,
        quantity: item.quantity,
        unitMinorUnits: item.unitAmount.toString(),
        currency: item.currency,
      })),
      events: order.events.map((event) => ({
        action: event.action,
        status: event.status,
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }
  async create(actor: AuthPrincipal, key: string | undefined, body: CreateOrderDto) {
    this.key(key);
    if (actor.role !== Role.patient) throw new ForbiddenException();
    const entity = await this.entities.get(body.entityId);
    if (
      body.type === 'prescription_fulfilment' &&
      ['hospital', 'clinic'].includes(entity.type) &&
      entity.pharmacyDepartmentStatus !== 'approved'
    )
      throw new BadRequestException('Facility pharmacy department is not approved');
    if (body.type === 'prescription_fulfilment') {
      if (!body.prescriptionId) throw new BadRequestException('A prescription is required');
      await this.ehr.prescriptionRouting(actor, body.prescriptionId);
    }
    const fingerprint = createHash('sha256')
      .update(JSON.stringify(['create', body]))
      .digest('hex');
    const result = await this.repo.write(actor.userId, key!, fingerprint, async (tx) => {
      const handler = this.handlers.forType(body.type);
      const plan = await handler.create({ patientId: actor.userId, ...body }, this.repo.store(tx));
      const order = await this.repo.create(tx, actor.userId, body.entityId, body.type, plan);
      return { orderId: order.id, value: undefined };
    });
    const order = await this.repo.find(result.orderId);
    if (!order) throw new NotFoundException('Order not found');
    return this.view(order);
  }
  async mine(actor: AuthPrincipal) {
    if (actor.role !== Role.patient) throw new ForbiddenException();
    return {
      items: (await this.repo.listForPatient(actor.userId)).map((order) =>
        this.view({ ...order, events: [] })
      ),
    };
  }
  async entityOrders(actor: AuthPrincipal) {
    if (actor.role !== Role.entity_admin || !actor.entityId) throw new ForbiddenException();
    return {
      items: (await this.repo.listForEntity(actor.entityId)).map((order) =>
        this.view({ ...order, events: [] })
      ),
    };
  }
  async get(actor: AuthPrincipal, id: string) {
    return this.view(await this.owned(actor, id));
  }
  async quote(actor: AuthPrincipal, key: string | undefined, id: string, body: QuoteOrderDto) {
    this.key(key);
    const current = await this.owned(actor, id);
    const enteredAmount = body.minorUnits ? BigInt(body.minorUnits) : 0n;
    const next = this.handlers
      .forType(current.type)
      .quote(current.status, enteredAmount, body.currency);
    let quoteItems: {
      prescriptionItemId: string;
      amount: bigint;
      availability: 'in_stock' | 'substitute' | 'unavailable';
      substitutionNotes?: string;
    }[] = [];
    let amount = enteredAmount;
    if (current.prescriptionId) {
      const sourceItems = await this.ehr.pharmacyQuoteItems(actor, current.prescriptionId);
      const provided = body.items ?? [];
      if (
        provided.length !== sourceItems.length ||
        new Set(provided.map((item) => item.prescriptionItemId)).size !== sourceItems.length ||
        sourceItems.some(
          (item) => !provided.some((line) => line.prescriptionItemId === item.prescriptionItemId)
        )
      )
        throw new BadRequestException('Quote must include each prescribed item once');
      quoteItems = provided.map((item) => {
        const lineAmount = BigInt(item.minorUnits);
        if (item.availability === 'unavailable' && lineAmount !== 0n)
          throw new BadRequestException('Unavailable items must have a zero price');
        const substitutionNotes = item.substitutionNotes?.trim();
        return {
          prescriptionItemId: item.prescriptionItemId,
          amount: lineAmount,
          availability: item.availability,
          ...(substitutionNotes
            ? {
                substitutionNotes: this.ehr.encryptQuoteNote(
                  substitutionNotes,
                  id,
                  item.prescriptionItemId
                ),
              }
            : {}),
        };
      });
      amount = quoteItems.reduce((sum, item) => sum + item.amount, 0n);
    } else if (!body.minorUnits) {
      throw new BadRequestException('A quote amount is required');
    }
    const fingerprint = createHash('sha256')
      .update(JSON.stringify(['quote', id, body]))
      .digest('hex');
    await this.repo.write(actor.userId, key!, fingerprint, async (tx) => {
      await this.repo.transitionUpdate(
        tx,
        id,
        next.status as OrderStatus,
        actor.userId,
        'quote.sent',
        amount,
        body.currency
      );
      await this.repo.savePharmacyQuote(tx, id, amount, body.currency, quoteItems);
      return { orderId: id, value: undefined };
    });
    return this.get(actor, id);
  }
  async quoteItems(actor: AuthPrincipal, id: string) {
    const order = await this.owned(actor, id);
    if (order.status !== 'quote_pending' || !order.prescriptionId)
      throw new BadRequestException('Order is not awaiting a prescription quote');
    return { items: await this.ehr.pharmacyQuoteItems(actor, order.prescriptionId) };
  }
  async acceptQuote(actor: AuthPrincipal, key: string | undefined, id: string) {
    this.key(key);
    await this.owned(actor, id);
    const fingerprint = createHash('sha256')
      .update(JSON.stringify(['accept_quote', id]))
      .digest('hex');
    await this.repo.write(actor.userId, key!, fingerprint, async (tx) => {
      await this.repo.transitionUpdate(tx, id, 'awaiting_payment', actor.userId, 'quote.accepted');
      await this.repo.updateQuoteStatus(tx, id, 'accepted');
      return { orderId: id, value: undefined };
    });
    return this.get(actor, id);
  }
  async pay(
    actor: AuthPrincipal,
    key: string | undefined,
    id: string,
    body: {
      method: string;
      currency: 'USD' | 'ZWG';
      minorUnits: string;
      fields: Record<string, string>;
    }
  ) {
    this.key(key);
    const order = await this.owned(actor, id);
    if (actor.role !== Role.patient || order.status !== 'awaiting_payment')
      throw new BadRequestException('Order is not ready for payment');
    if (body.minorUnits !== order.amount.toString() || body.currency !== order.currency)
      throw new BadRequestException('Payment must match the order amount');
    const intent = await this.payments.startOrder(actor.userId, key!, id, body);
    await this.repo.paymentIntent(id, intent.id);
    return { order: await this.get(actor, id), payment: intent };
  }
  async updateStatus(actor: AuthPrincipal, key: string | undefined, id: string, status: string) {
    this.key(key);
    await this.owned(actor, id);
    if (!orderStatuses.includes(status as OrderStatus))
      throw new BadRequestException('Invalid order status');
    const fingerprint = createHash('sha256')
      .update(JSON.stringify(['status', id, status]))
      .digest('hex');
    await this.repo.write(actor.userId, key!, fingerprint, async (tx) => {
      await this.repo.transitionUpdate(
        tx,
        id,
        status as OrderStatus,
        actor.userId,
        'status.updated'
      );
      return { orderId: id, value: undefined };
    });
    return this.get(actor, id);
  }
  async settlePayment(
    id: string,
    ownerId: string,
    tx: import('@prisma/client').Prisma.TransactionClient
  ) {
    const order = await tx.order.findUnique({ where: { id } });
    if (!order || order.patientId !== ownerId) throw new NotFoundException('Order not found');
    const booking = order.type === 'in_person_booking'
      ? await tx.booking.findUnique({ where: { orderId: id } })
      : null;
    await this.repo.transition(tx, id, 'paid', ownerId, 'payment.succeeded');
    if (booking) {
      const updated = await tx.booking.updateMany({ where: { id: booking.id, status: 'accepted' }, data: { status: 'confirmed' } });
      if (!updated.count) throw new BadRequestException('Booking is not awaiting confirmation');
      await this.repo.transition(tx, id, 'confirmed', ownerId, 'booking.confirmed');
      await tx.bookingEvent.create({ data: { bookingId: booking.id, actorId: ownerId, action: 'payment.succeeded', status: 'confirmed' } });
    }
    await this.repo.updateQuoteStatus(tx, id, 'paid');
    await this.handlers.forType(order.type).afterPayment(id, this.repo.store(tx));
  }
  async pharmacies(actor: AuthPrincipal, prescriptionId: string) {
    if (actor.role !== Role.patient) throw new ForbiddenException();
    const routing = await this.ehr.prescriptionRouting(actor, prescriptionId);
    const rows = await this.repo.pharmacies(routing.prescriberId);
    return { items: rows };
  }
}
