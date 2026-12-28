import type { Context } from './auth-client';

export type Role = Context['role'];
export type Section =
  | 'discovery'
  | 'dashboard'
  | 'channels'
  | 'bookings'
  | 'records'
  | 'profile'
  | 'verification'
  | 'queue'
  | 'wallet'
  | 'ledger'
  | 'earnings'
  | 'team'
  | 'administration'
  | 'orders';

export const navigationRegistry: Record<Role, readonly Section[]> = {
  patient: [
    'dashboard',
    'discovery',
    'channels',
    'bookings',
    'records',
    'wallet',
    'orders',
    'profile',
    'verification',
  ],
  doctor_allied_health: [
    'dashboard',
    'queue',
    'records',
    'channels',
    'earnings',
    'profile',
    'verification',
  ],
  nurse: ['dashboard', 'records', 'bookings', 'channels', 'earnings', 'profile', 'verification'],
  entity_admin: ['dashboard', 'team', 'bookings', 'channels', 'earnings', 'profile'],
  platform_admin: ['dashboard', 'administration', 'queue', 'ledger', 'profile'],
};

export function contextKey(context: Context) {
  return `${context.role}:${context.entityId ?? ''}`;
}
