import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { OrderHandler, OrderPlan, OrderRequest, OrderStore } from './order-handler';

export class ServiceBookingHandler implements OrderHandler {
  readonly type = 'service_booking';
  async create(input: OrderRequest, store: OrderStore): Promise<OrderPlan> {
    if (!input.serviceId) throw new BadRequestException('A service is required');
    const service = await store.service(input.serviceId, input.entityId);
    if (!service) throw new NotFoundException('Service not found');
    return {
      status: 'awaiting_payment', amount: service.amount, currency: service.currency,
      items: [{ serviceId: service.id, quantity: 1, unitAmount: service.amount, currency: service.currency }],
    };
  }
  quote(): { status: string } { throw new BadRequestException('This order does not use quotes'); }
  async afterPayment() {}
}

export class ProductPurchaseHandler implements OrderHandler {
  readonly type = 'product_purchase';
  async create(input: OrderRequest, store: OrderStore): Promise<OrderPlan> {
    if (!input.items?.length) throw new BadRequestException('At least one product is required');
    const products = await store.products(input.items.map((item) => item.productId), input.entityId);
    if (products.length !== new Set(input.items.map((item) => item.productId)).size)
      throw new NotFoundException('Product not found');
    const currency = products[0].currency;
    if (products.some((product) => product.currency !== currency))
      throw new BadRequestException('Order items must use one currency');
    const items = input.items.map((item) => {
      const product = products.find((row) => row.id === item.productId)!;
      if (!Number.isInteger(item.quantity) || item.quantity < 1) throw new BadRequestException('Invalid quantity');
      if (!product.inventory || product.inventory.quantity < item.quantity)
        throw new ConflictException('Insufficient inventory');
      return { productId: product.id, quantity: item.quantity, unitAmount: product.amount, currency: product.currency };
    });
    return {
      status: 'awaiting_payment', amount: items.reduce((sum, item) => sum + item.unitAmount * BigInt(item.quantity), 0n), currency, items,
      ...(input.fulfillment ? { fulfillment: input.fulfillment } : {}),
    };
  }
  quote(): { status: string } { throw new BadRequestException('This order does not use quotes'); }
  async afterPayment(orderId: string, store: OrderStore) {
    await store.decrementInventory(orderId);
  }
}

export class PrescriptionFulfilmentHandler implements OrderHandler {
  readonly type = 'prescription_fulfilment';
  async create(input: OrderRequest, _store: OrderStore): Promise<OrderPlan> {
    if (!input.prescriptionId) throw new BadRequestException('A prescription is required');
    return {
      status: 'quote_pending', amount: 0n, currency: 'USD', prescriptionId: input.prescriptionId,
      ...(input.fulfillment ? { fulfillment: input.fulfillment } : {}), items: [],
    };
  }
  quote(currentStatus: string) {
    if (currentStatus !== 'quote_pending') throw new ConflictException('Order is not awaiting a quote');
    return { status: 'quoted' };
  }
  async afterPayment(orderId: string, store: OrderStore) {
    await store.decrementInventory(orderId);
  }
}

export class LabRequestHandler implements OrderHandler {
  readonly type = 'lab_request';
  async create(input: OrderRequest, store: OrderStore): Promise<OrderPlan> {
    if (!input.serviceId) throw new BadRequestException('A lab service is required');
    const service = await store.service(input.serviceId, input.entityId);
    if (!service) throw new NotFoundException('Lab service not found');
    return {
      status: 'quote_pending', amount: service.amount, currency: service.currency,
      items: [{ serviceId: service.id, quantity: 1, unitAmount: service.amount, currency: service.currency }],
    };
  }
  quote(currentStatus: string) {
    if (currentStatus !== 'quote_pending') throw new ConflictException('Order is not awaiting a quote');
    return { status: 'quoted' };
  }
  async afterPayment() {}
}

export class BookingOrderHandler implements OrderHandler {
  constructor(readonly type: 'in_person_booking' | 'home_visit') {}
  async create(): Promise<OrderPlan> { throw new BadRequestException('Bookings are created through the booking workflow'); }
  quote(): { status: string } { throw new BadRequestException('Bookings do not use quotes'); }
  async afterPayment() {}
}
