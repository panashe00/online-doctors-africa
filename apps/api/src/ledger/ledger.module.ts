import { Module } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PERMISSION_RULES, type PermissionRule } from '../identity/permissions';
import { IdentityModule } from '../identity/identity.module';
import { VerificationModule } from '../verification/verification.module';
import {
  COMMISSION_POLICIES,
  CommissionRegistry,
  FlatCommissionPolicy,
  type ProviderCommissionPolicy,
} from './commission-policy';
import { LedgerController } from './ledger.controller';
import { LedgerRepository } from './ledger.repository';
import { LedgerService } from './ledger.service';
import {
  AdjustmentRule,
  CancellationRule,
  CaptureRule,
  FinalizationRule,
  POSTING_RULES,
  PostingRegistry,
  TopUpRule,
  TransferRule,
  type PostingRule,
} from './posting-rule';

@Module({
  imports: [IdentityModule, VerificationModule],
  controllers: [LedgerController],
  providers: [
    {
      provide: PERMISSION_RULES,
      useValue: [
        ...['ledger:read', 'ledger:adjust', 'ledger:fund'].map((permission): PermissionRule => ({
          permission,
          allows: (p) => p.role === Role.platform_admin,
        })),
        ...['entity:earnings:view', 'entity:earnings:withdraw'].map(
          (permission): PermissionRule => ({
            permission,
            allows: (p) => p.role === Role.entity_admin && !!p.entityId,
          })
        ),
      ],
    },
    LedgerRepository,
    LedgerService,
    FlatCommissionPolicy,
    { provide: COMMISSION_POLICIES, useValue: [] },
    {
      provide: CommissionRegistry,
      inject: [FlatCommissionPolicy, COMMISSION_POLICIES],
      useFactory: (fallback: FlatCommissionPolicy, policies: ProviderCommissionPolicy[]) =>
        new CommissionRegistry(fallback, policies),
    },
    TopUpRule,
    TransferRule,
    CaptureRule,
    CancellationRule,
    AdjustmentRule,
    FinalizationRule,
    {
      provide: POSTING_RULES,
      inject: [
        TopUpRule,
        TransferRule,
        CaptureRule,
        CancellationRule,
        AdjustmentRule,
        FinalizationRule,
      ],
      useFactory: (...rules: PostingRule[]) => rules,
    },
    {
      provide: PostingRegistry,
      inject: [POSTING_RULES],
      useFactory: (rules: PostingRule[]) => new PostingRegistry(rules),
    },
  ],
  exports: [LedgerService],
})
export class LedgerModule {}
