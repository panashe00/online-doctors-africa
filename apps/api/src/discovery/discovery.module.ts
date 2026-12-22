import { DiscoveryModule as NestDiscoveryModule } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { VerificationModule } from '../verification/verification.module';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryRepository } from './discovery.repository';
import { DiscoveryService } from './discovery.service';
import { FeeFilter, LanguageFilter, OnlineFilter, SpecialtyFilter } from './search-filter';

@Module({
  imports: [NestDiscoveryModule, IdentityModule, VerificationModule],
  controllers: [DiscoveryController],
  exports: [DiscoveryService],
  providers: [
    DiscoveryRepository,
    DiscoveryService,
    SpecialtyFilter,
    LanguageFilter,
    FeeFilter,
    OnlineFilter,
  ],
})
export class DiscoveryModule {}
