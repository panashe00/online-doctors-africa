import { expect, it } from 'vitest';
import { navigationRegistry } from './navigation-registry';

it('routes platform admins to visit oversight and entity admins to their orders portal', () => {
  expect(navigationRegistry.platform_admin).toContain('bookings');
  expect(navigationRegistry.entity_admin).toContain('orders');
  expect(navigationRegistry.entity_admin).not.toContain('bookings');
});
