import type { Context } from './auth-client';

export type Role = Context['role'];
export type Section =
  | 'dashboard'
  | 'channels'
  | 'bookings'
  | 'records'
  | 'profile'
  | 'verification'
  | 'queue'
  | 'earnings'
  | 'team'
  | 'administration';

export const navigationRegistry: Record<Role, readonly Section[]> = {
  patient: ['dashboard', 'channels', 'bookings', 'records', 'profile', 'verification'],
  doctor_allied_health: ['dashboard', 'queue', 'channels', 'earnings', 'profile', 'verification'],
  nurse: ['dashboard', 'bookings', 'channels', 'profile', 'verification'],
  entity_admin: ['dashboard', 'team', 'bookings', 'channels', 'profile'],
  platform_admin: ['dashboard', 'administration', 'profile'],
};

export function contextKey(context: Context) {
  return `${context.role}:${context.entityId ?? ''}`;
}
