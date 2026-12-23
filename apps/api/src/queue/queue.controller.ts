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
import { Roles } from '../identity/permissions';
import { OriginGuard, SessionAuthGuard, type AuthRequest } from '../identity/session-auth.guard';
import { JoinQueueDto, QueueEntryDto, QueueListDto } from './queue.dto';
import { QueueService } from './queue.service';

@ApiTags('queue')
@Controller('queue')
@UseGuards(SessionAuthGuard)
export class QueueController {
  constructor(private readonly queue: QueueService) {}
  @Post('join')
  @UseGuards(OriginGuard)
  @ApiCreatedResponse({ type: QueueEntryDto })
  join(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Body() body: JoinQueueDto
  ) {
    return this.queue.join(req.principal!, key, body);
  }
  @Get('mine')
  @ApiOkResponse({ type: QueueListDto })
  mine(@Req() req: AuthRequest) {
    return this.queue.mine(req.principal!);
  }
  @Get('admin')
  @Roles('platform_admin')
  @ApiOkResponse({ type: QueueListDto })
  admin(@Req() req: AuthRequest) {
    return this.queue.admin(req.principal!);
  }
  @Get('doctors/:id')
  @ApiOkResponse({ type: QueueListDto })
  list(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.queue.list(req.principal!, id);
  }
  @Get('entries/:id')
  @ApiOkResponse({ type: QueueEntryDto })
  detail(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.queue.detail(req.principal!, id);
  }
  @Post('entries/:id/accept')
  @UseGuards(OriginGuard)
  @Roles('doctor_allied_health')
  @ApiCreatedResponse({ type: QueueEntryDto })
  accept(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string
  ) {
    return this.queue.action(req.principal!, id, key, 'accept');
  }
  @Post('entries/:id/start')
  @UseGuards(OriginGuard)
  @Roles('patient')
  @ApiCreatedResponse({ type: QueueEntryDto })
  start(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string
  ) {
    return this.queue.action(req.principal!, id, key, 'start');
  }
  @Post('entries/:id/complete')
  @UseGuards(OriginGuard)
  @Roles('doctor_allied_health')
  @ApiCreatedResponse({ type: QueueEntryDto })
  complete(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string
  ) {
    return this.queue.action(req.principal!, id, key, 'complete');
  }
  @Post('entries/:id/cancel')
  @UseGuards(OriginGuard)
  @Roles('patient')
  @ApiCreatedResponse({ type: QueueEntryDto })
  cancel(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string
  ) {
    return this.queue.action(req.principal!, id, key, 'cancel');
  }
}
