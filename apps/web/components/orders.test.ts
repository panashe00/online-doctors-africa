import { describe, expect, it } from 'vitest';
import { prioritizeRecommendedPharmacies } from './orders';

describe('prioritizeRecommendedPharmacies', () => {
  it('puts affiliated pharmacies first and preserves their relative order', () => {
    const pharmacies = [
      { id: 'a', name: 'Central', type: 'pharmacy', recommended: false },
      { id: 'b', name: 'Partner B', type: 'pharmacy', recommended: true },
      { id: 'c', name: 'Partner C', type: 'pharmacy', recommended: true },
    ];
    expect(prioritizeRecommendedPharmacies(pharmacies).map((item) => item.id)).toEqual([
      'b',
      'c',
      'a',
    ]);
  });
});

describe('nextEntityOrderStatus', () => {
  it('advances only fulfilment states that have a next action', async () => {
    const { nextEntityOrderStatus } = await import('./orders');
    expect(nextEntityOrderStatus('paid')).toBe('confirmed');
    expect(nextEntityOrderStatus('confirmed')).toBe('preparing');
    expect(nextEntityOrderStatus('preparing')).toBe('ready');
    expect(nextEntityOrderStatus('delivered')).toBeNull();
    expect(nextEntityOrderStatus('quote_pending')).toBeNull();
  });
});
