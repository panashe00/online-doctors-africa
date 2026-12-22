import { transition } from './payment-state';

describe('payment transitions', () => {
  it('accepts confirmation followed by success', () => {
    expect(transition('created', 'requires_confirmation')).toBe('requires_confirmation');
    expect(transition('requires_confirmation', 'succeeded')).toBe('succeeded');
  });
  it('rejects success after expiry', () => {
    expect(() => transition('expired', 'succeeded')).toThrow();
  });
  it('ignores repeated observations of the same state', () => {
    expect(transition('succeeded', 'succeeded')).toBe('succeeded');
  });
  it('rejects regressions from success', () => {
    expect(() => transition('succeeded', 'pending')).toThrow();
  });
});
