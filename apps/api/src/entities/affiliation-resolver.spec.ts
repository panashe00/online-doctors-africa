import { AffiliationResolverRegistry, type AffiliationAccessResolver } from './affiliation-resolver';

describe('AffiliationResolverRegistry', () => {
  it('delegates access resolution to the registered affiliation type resolver', () => {
    const partner: AffiliationAccessResolver = {
      type: 'partner',
      canAccess: () => false,
    };
    const registry = new AffiliationResolverRegistry([partner]);
    expect(registry.forType('partner').canAccess('entity-a', 'entity-b')).toBe(false);
  });

  it('requires a resolver for every used affiliation type', () => {
    expect(() => new AffiliationResolverRegistry([]).forType('partner')).toThrow(
      'Affiliation resolver not registered'
    );
  });
});
