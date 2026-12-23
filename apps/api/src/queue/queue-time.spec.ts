import { nextDeadlineAction, QueueClock, queueWindows } from './queue-time';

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
  it('interrupts an abandoned consultation at its deadline and leaves terminal entries alone', () => {
    expect(nextDeadlineAction('in_progress', 2, deadline, deadline)).toBe('interrupted');
    expect(nextDeadlineAction('completed', 2, deadline, deadline)).toBeNull();
  });
  it('advances countdown and grace with a controllable clock', () => {
    jest.useFakeTimers().setSystemTime(deadline);
    try {
      const clock = new QueueClock();
      const ringEnd = new Date(clock.now().getTime() + queueWindows.ring);
      jest.advanceTimersByTime(queueWindows.ring - 1);
      expect(nextDeadlineAction('ringing', 1, ringEnd, clock.now())).toBeNull();
      jest.advanceTimersByTime(1);
      expect(nextDeadlineAction('ringing', 1, ringEnd, clock.now())).toBe('grace');
      const graceEnd = new Date(clock.now().getTime() + queueWindows.grace);
      jest.advanceTimersByTime(queueWindows.grace);
      expect(nextDeadlineAction('grace', 1, graceEnd, clock.now())).toBe('ringing');
      const retryEnd = new Date(clock.now().getTime() + queueWindows.ring);
      jest.advanceTimersByTime(queueWindows.ring);
      expect(nextDeadlineAction('ringing', 2, retryEnd, clock.now())).toBe('interrupted');
    } finally {
      jest.useRealTimers();
    }
  });
});
