export const AFFILIATION_RESOLVERS = Symbol('AFFILIATION_RESOLVERS');
export const AFFILIATION_TYPES = Symbol('AFFILIATION_TYPES');

export interface AffiliationType {
  readonly id: string;
}

export class AffiliationTypeRegistry {
  private readonly types: ReadonlySet<string>;
  constructor(types: readonly AffiliationType[]) {
    const ids = types.map((item) => item.id);
    if (new Set(ids).size !== ids.length) throw new Error('Duplicate affiliation type');
    this.types = new Set(ids);
  }
  has(type: string) {
    return this.types.has(type);
  }
}

export interface AffiliationAccessResolver {
  readonly type: string;
  canAccess(sourceEntityId: string, targetEntityId: string): boolean;
}

export class AffiliationResolverRegistry {
  private readonly resolvers: ReadonlyMap<string, AffiliationAccessResolver>;

  constructor(resolvers: readonly AffiliationAccessResolver[]) {
    const byType = new Map<string, AffiliationAccessResolver>();
    for (const resolver of resolvers) {
      if (byType.has(resolver.type)) throw new Error('Duplicate affiliation resolver');
      byType.set(resolver.type, resolver);
    }
    this.resolvers = byType;
  }

  forType(type: string): AffiliationAccessResolver {
    const resolver = this.resolvers.get(type);
    if (!resolver) throw new Error('Affiliation resolver not registered');
    return resolver;
  }
}
