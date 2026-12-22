import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { IdentityController } from './identity.controller';
import { IdentityRepository } from './identity.repository';
import { IdentityService } from './identity.service';
import { ConsoleOtpSender, OTP_SENDER } from './otp-sender';
import {
  defaultPermissionRules,
  PermissionRegistry,
  PermissionsGuard,
  PERMISSION_RULES,
  RolesGuard,
} from './permissions';
import { OriginGuard, SessionAuthGuard } from './session-auth.guard';
import { TokenService } from './token.service';

@Module({
  imports: [DiscoveryModule],
  controllers: [IdentityController],
  providers: [
    IdentityRepository,
    IdentityService,
    TokenService,
    ConsoleOtpSender,
    { provide: OTP_SENDER, useExisting: ConsoleOtpSender },
    { provide: PERMISSION_RULES, useValue: defaultPermissionRules },
    PermissionRegistry,
    RolesGuard,
    PermissionsGuard,
    SessionAuthGuard,
    OriginGuard,
  ],
  exports: [
    TokenService,
    IdentityRepository,
    IdentityService,
    SessionAuthGuard,
    OriginGuard,
    RolesGuard,
    PermissionsGuard,
    PermissionRegistry,
  ],
})
export class IdentityModule {}
