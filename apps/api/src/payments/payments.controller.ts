import {
  Body,
  Controller,
  Get,
  Headers,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../identity/permissions';
import { OriginGuard, type AuthRequest } from '../identity/session-auth.guard';
import { PaymentIntentDto, PaymentMethodsDto, StartPaymentDto } from './payment.dto';
import { PaymentMethods } from './payment-methods';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name);
  constructor(
    private readonly payments: PaymentsService,
    private readonly methods: PaymentMethods
  ) {}

  @Get('methods')
  @Roles(Role.patient)
  @ApiOkResponse({ type: PaymentMethodsDto })
  list() {
    return this.methods.list().then((methods) => ({ methods }));
  }

  @Post('top-ups')
  @Roles(Role.patient)
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: PaymentIntentDto })
  start(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Body() body: StartPaymentDto
  ) {
    return this.payments.startTopUp(req.principal!.userId, key, body);
  }

  @Get('requests/:key')
  @Roles(Role.patient)
  @ApiOkResponse({ type: PaymentIntentDto })
  getByRequest(@Req() req: AuthRequest, @Param('key') key: string) {
    return this.payments.getByRequest(req.principal!.userId, key);
  }

  @Get(':id')
  @Roles(Role.patient)
  @ApiOkResponse({ type: PaymentIntentDto })
  get(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.get(req.principal!.userId, id);
  }

  @Post(':id/confirm')
  @Roles(Role.patient)
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: PaymentIntentDto })
  confirm(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string
  ) {
    return this.payments.confirm(req.principal!.userId, id, key);
  }

  @Post(':id/cancel')
  @Roles(Role.patient)
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: PaymentIntentDto })
  cancel(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string
  ) {
    return this.payments.cancel(req.principal!.userId, id, key);
  }

  @Post('webhooks/:provider')
  async webhook(
    @Param('provider') provider: string,
    @Body() body: unknown,
    @Req() req: { rawBody?: Buffer }
  ) {
    try {
      return await this.payments.webhook(provider, body, req.rawBody ?? Buffer.from(JSON.stringify(body)));
    } catch (error) {
      this.logger.error(JSON.stringify({ event: 'webhook_processing_failure' }));
      throw error;
    }
  }
}
