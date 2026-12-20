import { transition } from './verification-machine';

describe('verification transitions', () => {
  it.each([
    ['draft', 'submit', 'submitted'],
    ['needs_info', 'submit', 'submitted'],
    ['submitted', 'request_info', 'needs_info'],
    ['submitted', 'approve', 'approved'],
    ['submitted', 'reject', 'rejected'],
  ] as const)('%s + %s becomes %s', (status, action, result) => {
    expect(transition(status, action)).toBe(result);
  });
  it.each([
    ['draft', 'approve'],
    ['approved', 'reject'],
    ['rejected', 'submit'],
    ['needs_info', 'approve'],
    ['submitted', 'submit'],
  ] as const)('rejects %s + %s', (status, action) => {
    expect(() => transition(status, action)).toThrow();
  });
});
