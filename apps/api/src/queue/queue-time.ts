import { Injectable } from '@nestjs/common';
import type { QueueStatus } from '@oda/contracts/queue';

@Injectable()
export class QueueClock {
  now(): Date {
    return new Date();
  }
}

export function nextDeadlineAction(
  status: QueueStatus,
  attempt: number,
  deadline: Date | null,
  now: Date
): QueueStatus | null {
  if (!deadline || now < deadline) return null;
  if (status === 'ringing') return attempt === 1 ? 'grace' : 'interrupted';
  if (status === 'grace') return 'ringing';
  if (status === 'ready' || status === 'waiting' || status === 'in_progress') return 'interrupted';
  return null;
}

export const queueWindows = {
  ring: 30000,
  grace: 15000,
  ready: 300000,
  waiting: 1800000,
  session: 7200000,
} as const;
