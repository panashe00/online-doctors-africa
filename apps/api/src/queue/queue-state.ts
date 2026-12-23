import type { QueueStatus } from '@oda/contracts/queue';

export const queueTransitions: Record<QueueStatus, readonly QueueStatus[]> = {
  waiting: ['ready', 'cancelled', 'interrupted'],
  ready: ['ringing', 'cancelled', 'interrupted'],
  ringing: ['grace', 'in_progress', 'interrupted'],
  grace: ['ringing', 'interrupted'],
  in_progress: ['completed', 'interrupted'],
  completed: [],
  interrupted: [],
  cancelled: [],
};

export function transition(from: QueueStatus, to: QueueStatus): QueueStatus {
  if (from === to || queueTransitions[from].includes(to)) return to;
  throw new Error('Illegal queue transition');
}
