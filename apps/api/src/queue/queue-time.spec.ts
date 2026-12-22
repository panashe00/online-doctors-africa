import { nextDeadlineAction } from './queue-time';

describe('queue deadlines', () => {
  const deadline = new Date('2026-12-22T10:00:00Z');
  it('does nothing before the deadline', () => {
    expect(nextDeadlineAction('ringing', 1, deadline, new Date(deadline.getTime() - 1))).toBeNull();
  });
  it('allows one retry after the first ring and expires the second', () => {
    expect(nextDeadlineAction('ringing', 1, deadline, deadline)).toBe('grace');
    expect(nextDeadlineAction('ringing', 2, deadline, deadline)).toBe('interrupted');
  });
  it('rings again after grace and interrupts an unanswered ready or waiting entry', () => {
    expect(nextDeadlineAction('grace', 1, deadline, deadline)).toBe('ringing');
    expect(nextDeadlineAction('ready', 0, deadline, deadline)).toBe('interrupted');
    expect(nextDeadlineAction('waiting', 0, deadline, deadline)).toBe('interrupted');
  });
  it('never expires an active or terminal consultation', () => {
    expect(nextDeadlineAction('in_progress', 2, deadline, deadline)).toBeNull();
    expect(nextDeadlineAction('completed', 2, deadline, deadline)).toBeNull();
  });
});
