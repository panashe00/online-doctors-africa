export const ORDER_HANDLERS = Symbol('ORDER_HANDLERS');

export type OrderRequest = {
  patientId: string;
  entityId: string;
  serviceId?: string;
  items?: { productId: string; quantity: number }[];
  prescriptionId?: string;
  fulfillment?: 'pickup' | 'delivery';
};
export type OrderItemPlan = { productId?: string; serviceId?: string; quantity: number; unitAmount: bigint; currency: 'USD' | 'ZWG' };
export type OrderPlan = { status: string; amount: bigint; currency: 'USD' | 'ZWG'; prescriptionId?: string; fulfillment?: string; items: OrderItemPlan[] };
export interface OrderStore {
  service(id: string, entityId: string): Promise<{ id: string; amount: bigint; currency: 'USD' | 'ZWG' } | null>;
  products(ids: string[], entityId: string): Promise<{ id: string; amount: bigint; currency: 'USD' | 'ZWG'; inventory: { quantity: number } | null }[]>;
  decrementInventory(orderId: string): Promise<void>;
}

export interface OrderHandler {
  readonly type: string;
  create(input: OrderRequest, store: OrderStore): Promise<OrderPlan>;
  quote(currentStatus: string, amount: bigint, currency: 'USD' | 'ZWG'): { status: string };
  afterPayment(orderId: string, store: OrderStore): Promise<void>;
}

export class OrderHandlerRegistry {
  private readonly handlers: ReadonlyMap<string, OrderHandler>;

  constructor(handlers: readonly OrderHandler[]) {
    const byType = new Map<string, OrderHandler>();
    for (const handler of handlers) {
      if (byType.has(handler.type)) throw new Error('Duplicate order handler');
      byType.set(handler.type, handler);
    }
    this.handlers = byType;
  }

  forType(type: string): OrderHandler {
    const handler = this.handlers.get(type);
    if (!handler) throw new Error('Order handler not registered');
    return handler;
  }
}
