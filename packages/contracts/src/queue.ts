export const queueStatuses = [
  'waiting',
  'ready',
  'ringing',
  'grace',
  'in_progress',
  'completed',
  'interrupted',
  'cancelled',
] as const;
export type QueueStatus = (typeof queueStatuses)[number];
export type ConsultationFormat = 'video' | 'audio' | 'chat';
export const queueEventNames = { subscribe: 'queue.subscribe', update: 'queue.updated' } as const;
export type QueueSubscription = { doctorId: string };
export type QueueUpdate = { doctorId: string; revision: string };
