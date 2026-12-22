import { decodeCursor, encodeCursor } from './search-cursor';

describe('discovery cursor', () => {
  it('round trips the complete ordering key', () => {
    const key = { online: 1 as const, rank: 125000, id: '10000000-0000-4000-8000-000000000001' };
    expect(decodeCursor(encodeCursor(key, 'query'), 'query')).toEqual(key);
  });
  it('rejects cursors from another search and malformed cursors', () => {
    const cursor = encodeCursor(
      { online: 0, rank: 0, id: '10000000-0000-4000-8000-000000000001' },
      'one'
    );
    expect(() => decodeCursor(cursor, 'two')).toThrow();
    expect(() => decodeCursor('broken', 'one')).toThrow();
  });
});
