import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { VerificationModule } from '../verification/verification.module';
import { EntitiesController } from './entities.controller';
import { EntitiesRepository } from './entities.repository';
import { EntitiesService } from './entities.service';
import { AFFILIATION_RESOLVERS, AFFILIATION_TYPES, AffiliationResolverRegistry, AffiliationTypeRegistry, type AffiliationAccessResolver, type AffiliationType } from './affiliation-resolver';

const partnerResolver: AffiliationAccessResolver = {
  type: 'partner',
  canAccess: () => false,
};

@Module({
  imports: [IdentityModule, VerificationModule],
  controllers: [EntitiesController],
  providers: [
    EntitiesRepository,
    EntitiesService,
    { provide: AFFILIATION_RESOLVERS, useValue: [partnerResolver] },
    { provide: AFFILIATION_TYPES, useValue: [{ id: 'partner' } satisfies AffiliationType] },
    {
      provide: AffiliationResolverRegistry,
      inject: [AFFILIATION_RESOLVERS],
      useFactory: (resolvers: readonly AffiliationAccessResolver[]) => new AffiliationResolverRegistry(resolvers),
    },
    {
      provide: AffiliationTypeRegistry,
      inject: [AFFILIATION_TYPES],
      useFactory: (types: readonly AffiliationType[]) => new AffiliationTypeRegistry(types),
    },
  ],
  exports: [EntitiesService],
})
export class EntitiesModule {}
