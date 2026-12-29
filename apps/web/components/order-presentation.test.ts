import { describe, expect, it } from 'vitest';
import {
  catalogViewState,
  orderListViewState,
  orderStatusDefinitions,
  facilityPharmacyStatusDefinitions,
} from './order-presentation';
import { addCatalogItem, cartTotal, removeCatalogItem } from './order-cart-state';

describe('order presentation states', () => {
  it('returns offline even when cached catalog data exists', () => {
    expect(
      catalogViewState({ online: false, loading: false, failed: false, listingCount: 4 })
    ).toBe('offline');
  });
  it('treats catalogs with entities but no listings as empty', () => {
    expect(catalogViewState({ online: true, loading: false, failed: false, listingCount: 0 })).toBe(
      'empty'
    );
  });
  it('returns offline for cached orders', () => {
    expect(orderListViewState({ online: false, loading: false, failed: false, itemCount: 2 })).toBe(
      'offline'
    );
  });
  it('defines all order lifecycle statuses', () => {
    expect(Object.keys(orderStatusDefinitions((key) => key))).toEqual([
      'draft',
      'quote_pending',
      'quoted',
      'awaiting_payment',
      'paid',
      'confirmed',
      'preparing',
      'ready',
      'dispatched',
      'delivered',
      'declined',
      'cancelled',
      'failed',
    ]);
  });
  it('defines all facility pharmacy verification statuses', () => {
    expect(Object.keys(facilityPharmacyStatusDefinitions((key) => key))).toEqual([
      'none',
      'pending',
      'approved',
      'rejected',
      'revoked',
    ]);
  });
});

describe('product cart state', () => {
  const item = (id: string, entityId = 'entity-a', currency: 'USD' | 'ZWG' = 'USD') => ({
    id,
    entityId,
    name: id,
    kind: 'product' as const,
    unitPrice: { minorUnits: 120n, currency },
    quantity: 1,
  });
  it('aggregates repeat additions of the same product', () => {
    const once = addCatalogItem([], item('gauze'));
    expect(addCatalogItem(once, item('gauze'))[0].quantity).toBe(2);
  });
  it('keeps a multi-product cart to one entity and currency', () => {
    const cart = addCatalogItem([], item('gauze'));
    expect(() => addCatalogItem(cart, item('bandage', 'entity-b'))).toThrow();
    expect(() => addCatalogItem(cart, item('bandage', 'entity-a', 'ZWG'))).toThrow();
  });
  it('calculates and removes line totals', () => {
    const cart = addCatalogItem(addCatalogItem([], item('gauze')), item('gauze'));
    expect(cartTotal(cart)).toEqual({ minorUnits: 240n, currency: 'USD' });
    expect(removeCatalogItem(cart, 'gauze')).toEqual([]);
  });
});
