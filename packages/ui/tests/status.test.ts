import { describe, expect, it } from 'vitest';
import { defineStatuses, getStatus } from '../src/oda/status-definition';

describe('status definitions', () => {
  it('accepts a new definition without changing the renderer', () => {
    const definitions = defineStatuses({
      held: { label: 'Held', tone: 'pending', icon: 'lock', description: 'Funds are reserved.' },
    });
    expect(getStatus(definitions, 'held').label).toBe('Held');
  });
  it('rejects an unknown state at runtime', () => {
    expect(() => getStatus({}, 'missing')).toThrow('Unknown status');
  });
});
