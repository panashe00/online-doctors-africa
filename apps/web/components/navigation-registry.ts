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
  | 'orders'
  | 'affiliations';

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
    'bookings',
    'records',
    'channels',
    'earnings',
    'affiliations',
    'profile',
    'verification',
  ],
  nurse: [
    'dashboard',
    'records',
    'bookings',
    'channels',
    'earnings',
    'affiliations',
    'profile',
    'verification',
  ],
  entity_admin: ['dashboard', 'team', 'orders', 'channels', 'earnings', 'profile'],
  platform_admin: ['dashboard', 'administration', 'queue', 'bookings', 'ledger', 'profile'],
};

export function contextKey(context: Context) {
  return `${context.role}:${context.entityId ?? ''}`;
}
