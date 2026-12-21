import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { RequirePermission, Roles } from '../identity/permissions';
import { OriginGuard, SessionAuthGuard, type AuthRequest } from '../identity/session-auth.guard';
import { VerificationService } from '../verification/verification.service';
import {
  AdjustmentDto,
  JournalDetailDto,
  LedgerExplorerDto,
  LedgerResultDto,
  LedgerWriteDto,
  WalletViewDto,
} from './ledger.dto';
import { LedgerService } from './ledger.service';

@ApiTags('ledger')
@Controller('ledger')
@UseGuards(SessionAuthGuard, OriginGuard)
export class LedgerController {
  constructor(
    private readonly ledger: LedgerService,
    private readonly verification: VerificationService
  ) {}

  @Get('wallet')
  @Roles(Role.patient)
  @ApiOkResponse({ type: WalletViewDto })
  wallet(@Req() req: AuthRequest) {
    return this.ledger.view([req.principal!.userId], false);
  }

  @Get('earnings')
  @Roles(Role.doctor_allied_health, Role.nurse)
  @ApiOkResponse({ type: WalletViewDto })
  async earnings(@Req() req: AuthRequest) {
    return this.ledger.view(await this.verification.profileIds(req.principal!.userId), true);
  }

  @Get('explorer')
  @RequirePermission('ledger:read')
  @ApiOkResponse({ type: LedgerExplorerDto })
  explorer() {
    return this.ledger.explorer();
  }

  @Get('journals/:id')
  @RequirePermission('ledger:read')
  @ApiOkResponse({ type: JournalDetailDto })
  journal(@Param('id', ParseUUIDPipe) id: string) {
    return this.ledger.journal(id);
  }

  @Post('adjustments')
  @RequirePermission('ledger:adjust')
  @ApiCreatedResponse({ type: LedgerResultDto })
  adjust(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Body() body: AdjustmentDto
  ) {
    return this.ledger.adjust(
      { actor: req.principal!.userId, key },
      body.ownerId,
      { currency: body.currency, amount: BigInt(body.minorUnits) },
      body.direction,
      body.reason
    );
  }

  @Post('internal-funding')
  @RequirePermission('ledger:fund')
  @ApiCreatedResponse({ type: LedgerResultDto })
  fund(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Body() body: LedgerWriteDto
  ) {
    return this.ledger.topUp(
      { actor: req.principal!.userId, key },
      body.ownerId,
      { currency: body.currency, amount: BigInt(body.minorUnits) },
      body.reason
    );
  }
}
