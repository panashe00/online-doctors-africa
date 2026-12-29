import { canManageEntity } from './entity-access';

describe('entity access', () => {
  it('permits entity staff only for the entity in their active context', () => {
    expect(canManageEntity({ role: 'entity_admin', entityId: 'entity-a' }, 'entity-a')).toBe(true);
    expect(canManageEntity({ role: 'entity_admin', entityId: 'entity-a' }, 'entity-b')).toBe(false);
    expect(canManageEntity({ role: 'patient', entityId: null }, 'entity-a')).toBe(false);
  });
});
