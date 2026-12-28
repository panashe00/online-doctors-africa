import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type OrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { transitionOrder } from './order-state';
import type { OrderPlan, OrderStore } from './order-handler';

@Injectable()
export class OrdersRepository {
  constructor(private readonly db: PrismaService) {}
  store(tx: Prisma.TransactionClient = this.db): OrderStore {
    return {
      service: async (id, entityId) => tx.entityService.findFirst({ where: { id, entityId, active: true }, select: { id: true, amount: true, currency: true } }),
      products: async (ids, entityId) => tx.product.findMany({ where: { id: { in: ids }, entityId, active: true }, select: { id: true, amount: true, currency: true, inventory: { select: { quantity: true } } } }),
      decrementInventory: async (orderId) => {
        const items = await tx.orderItem.findMany({ where: { orderId, productId: { not: null } }, select: { productId: true, quantity: true } });
        for (const item of items) {
          const changed = await tx.inventoryItem.updateMany({ where: { productId: item.productId!, quantity: { gte: item.quantity } }, data: { quantity: { decrement: item.quantity } } });
          if (!changed.count) throw new ConflictException('Insufficient inventory');
        }
      },
    };
  }
  async write<T>(actorId: string, key: string, fingerprint: string, action: (tx: Prisma.TransactionClient) => Promise<{ orderId: string; value: T }>): Promise<{ orderId: string; value: T }> {
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(['order-command', actorId, key])}, 0))::text`;
      const existing = await tx.orderWrite.findUnique({ where: { actorId_key: { actorId, key } } });
      if (existing) {
        if (existing.fingerprint !== fingerprint) throw new ConflictException('Idempotency key reused');
        return { orderId: existing.referenceId, value: undefined as T };
      }
      const result = await action(tx);
      await tx.orderWrite.create({ data: { actorId, key, fingerprint, referenceId: result.orderId } });
      return result;
    });
  }
  async create(tx: Prisma.TransactionClient, patientId: string, entityId: string, type: string, plan: OrderPlan) {
    const order = await tx.order.create({
      data: {
        patientId, entityId, type, status: plan.status as OrderStatus, amount: plan.amount, currency: plan.currency,
        prescriptionId: plan.prescriptionId, fulfillment: plan.fulfillment,
        items: { create: plan.items.map((item) => ({ productId: item.productId, serviceId: item.serviceId, quantity: item.quantity, unitAmount: item.unitAmount, currency: item.currency })) },
      }, include: { items: true },
    });
    await tx.orderEvent.create({ data: { orderId: order.id, actorId: patientId, action: 'created', status: order.status } });
    return order;
  }
  async find(id: string) {
    return this.db.order.findUnique({ where: { id }, include: { items: true, events: { orderBy: { createdAt: 'asc' } }, entity: { select: { name: true } }, quotes: { include: { items: true }, orderBy: { createdAt: 'desc' }, take: 1 } } });
  }
  async listForPatient(patientId: string) {
    return this.db.order.findMany({ where: { patientId }, include: { items: true, entity: { select: { name: true } }, quotes: { include: { items: true }, orderBy: { createdAt: 'desc' }, take: 1 } }, orderBy: { createdAt: 'desc' } });
  }
  async listForEntity(entityId: string) {
    return this.db.order.findMany({ where: { entityId }, include: { items: true, entity: { select: { name: true } }, quotes: { include: { items: true }, orderBy: { createdAt: 'desc' }, take: 1 } }, orderBy: { createdAt: 'desc' } });
  }
  async transition(tx: Prisma.TransactionClient, id: string, next: OrderStatus, actorId: string, action: string) {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`;
    const current = await tx.order.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Order not found');
    transitionOrder(current.status, next);
    const updated = await tx.order.update({ where: { id }, data: { status: next } });
    await tx.orderEvent.create({ data: { orderId: id, actorId, action, status: next } });
    return updated;
  }
  async transitionUpdate(tx: Prisma.TransactionClient, id: string, next: OrderStatus, actorId: string, action: string, amount?: bigint, currency?: 'USD' | 'ZWG') {
    await this.transition(tx, id, next, actorId, action);
    return amount === undefined ? this.findIn(tx, id) : tx.order.update({ where: { id }, data: { amount, currency: currency! }, include: { items: true, events: { orderBy: { createdAt: 'asc' } }, entity: { select: { name: true } }, quotes: { include: { items: true }, orderBy: { createdAt: 'desc' }, take: 1 } } });
  }
  async savePharmacyQuote(tx: Prisma.TransactionClient, id: string, amount: bigint, currency: 'USD' | 'ZWG', items: { prescriptionItemId: string; amount: bigint; availability: 'in_stock' | 'substitute' | 'unavailable'; substitutionNotes?: string }[] = []) {
    const order = await tx.order.findUniqueOrThrow({ where: { id } });
    if (!order.prescriptionId) return;
    await tx.pharmacyQuote.create({
      data: {
        prescriptionId: order.prescriptionId, pharmacyId: order.entityId, orderId: order.id, amount, currency, status: 'quoted',
        ...(items.length ? { items: { create: items.map((item) => ({ prescriptionItemId: item.prescriptionItemId, amount: item.amount, currency, availability: item.availability, substitutionNotes: item.substitutionNotes })) } } : {}),
      },
    });
  }
  updateQuoteStatus(tx: Prisma.TransactionClient, orderId: string, status: string) {
    return tx.pharmacyQuote.updateMany({ where: { orderId }, data: { status } });
  }
  private findIn(tx: Prisma.TransactionClient, id: string) {
    return tx.order.findUniqueOrThrow({ where: { id }, include: { items: true, events: { orderBy: { createdAt: 'asc' } }, entity: { select: { name: true } }, quotes: { include: { items: true }, orderBy: { createdAt: 'desc' }, take: 1 } } });
  }
  async transitionAndUpdate(id: string, next: OrderStatus, actorId: string, action: string, amount?: bigint, currency?: 'USD' | 'ZWG') {
    return this.db.$transaction(async (tx) => {
      const order = await this.transition(tx, id, next, actorId, action);
      if (amount === undefined) return order;
      return tx.order.update({ where: { id }, data: { amount, currency: currency! } });
    });
  }
  async paymentIntent(id: string, intentId: string) {
    return this.db.order.update({ where: { id }, data: { paymentIntentId: intentId } });
  }
  async pharmacies(prescriberId: string) {
    const rows = await this.db.entity.findMany({
      where: { OR: [{ type: 'pharmacy' }, { type: { in: ['hospital', 'clinic'] }, pharmacyDepartmentStatus: 'approved' }] },
      include: { sentAffiliations: { where: { targetUserId: prescriberId, status: 'active', type: 'partner' }, select: { id: true } } },
      orderBy: { name: 'asc' },
    });
    return rows.map(({ sentAffiliations, ...entity }) => ({
      ...entity,
      recommended: sentAffiliations.length > 0,
    })).sort((a, b) => Number(b.recommended) - Number(a.recommended) || a.name.localeCompare(b.name));
  }
}
