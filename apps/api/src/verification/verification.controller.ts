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
import { Roles } from '../identity/permissions';
import { OriginGuard, SessionAuthGuard, type AuthRequest } from '../identity/session-auth.guard';
import {
  DecisionDto,
  DownloadDto,
  DraftDto,
  NotificationsDto,
  PermissionsDto,
  ProviderTypesDto,
  ReviewQueueDto,
  SubmissionDto,
  UpdateDraftDto,
  UploadDto,
  UploadTicketDto,
} from './verification.dto';
import { VerificationService } from './verification.service';

@ApiTags('verification')
@Controller('verification')
@UseGuards(SessionAuthGuard, OriginGuard)
export class VerificationController {
  constructor(private readonly service: VerificationService) {}
  @Get('types')
  @ApiOkResponse({ type: ProviderTypesDto })
  types() {
    return this.service.types();
  }
  @Get('me')
  @ApiOkResponse({ type: ReviewQueueDto })
  mine(@Req() req: AuthRequest) {
    return this.service.mine(req.principal!.userId);
  }
  @Get('notifications')
  @ApiOkResponse({ type: NotificationsDto })
  notifications(@Req() req: AuthRequest) {
    return this.service.notifications(req.principal!.userId);
  }
  @Get('reviewed')
  @Roles(Role.platform_admin)
  @ApiOkResponse({ type: ReviewQueueDto })
  reviewed() {
    return this.service.reviewed();
  }
  @Get('review')
  @Roles(Role.platform_admin)
  @ApiOkResponse({ type: ReviewQueueDto })
  queue() {
    return this.service.queue();
  }
  @Get('submissions/:id')
  @ApiOkResponse({ type: SubmissionDto })
  detail(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const p = req.principal!;
    return this.service.detail(p.userId, p.role === Role.platform_admin, id);
  }
  @Get('submissions/:id/documents/:documentId')
  @ApiOkResponse({ type: DownloadDto })
  download(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string
  ) {
    const p = req.principal!;
    return this.service.download(p.userId, p.role === Role.platform_admin, id, documentId);
  }
  @Post('submissions')
  @ApiCreatedResponse({ type: SubmissionDto })
  create(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Body() body: DraftDto) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'create', body, undefined, (s) =>
      this.service.create(s, user, body.providerTypeId, body.values)
    );
  }
  @Post('submissions/:id/draft')
  @ApiCreatedResponse({ type: SubmissionDto })
  update(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateDraftDto
  ) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'draft', body, id, (s) =>
      this.service.update(s, user, id, body.values)
    );
  }
  @Post('submissions/:id/uploads')
  @ApiCreatedResponse({ type: UploadTicketDto })
  upload(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UploadDto
  ) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'upload', body, id, (s) =>
      this.service.upload(s, user, id, body)
    );
  }
  @Post('submissions/:id/documents/:documentId/complete')
  @ApiCreatedResponse({ type: SubmissionDto })
  complete(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string
  ) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'complete', { documentId }, id, (s) =>
      this.service.complete(s, user, id, documentId)
    );
  }
  @Post('submissions/:id/submit')
  @ApiCreatedResponse({ type: SubmissionDto })
  submit(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'submit', {}, id, (s) =>
      this.service.decide(s, user, id, 'submit')
    );
  }
  @Post('submissions/:id/reveal')
  @Roles(Role.platform_admin)
  @ApiCreatedResponse({ type: SubmissionDto })
  reveal(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'reveal', {}, id, (s) => this.service.reveal(s, user, id));
  }
  @Post('submissions/:id/approve')
  @Roles(Role.platform_admin)
  @ApiCreatedResponse({ type: SubmissionDto })
  approve(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string
  ) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'approve', {}, id, (s) =>
      this.service.decide(s, user, id, 'approve')
    );
  }
  @Post('submissions/:id/reject')
  @Roles(Role.platform_admin)
  @ApiCreatedResponse({ type: SubmissionDto })
  reject(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DecisionDto
  ) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'reject', body, id, (s) =>
      this.service.decide(s, user, id, 'reject', body.reason)
    );
  }
  @Post('submissions/:id/request-info')
  @Roles(Role.platform_admin)
  @ApiCreatedResponse({ type: SubmissionDto })
  requestInfo(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DecisionDto
  ) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'request_info', body, id, (s) =>
      this.service.decide(s, user, id, 'request_info', body.reason)
    );
  }
  @Post('submissions/:id/permissions')
  @Roles(Role.platform_admin)
  @ApiCreatedResponse({ type: SubmissionDto })
  permissions(
    @Req() req: AuthRequest,
    @Headers('idempotency-key') key: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PermissionsDto
  ) {
    const user = req.principal!.userId;
    return this.service.write(user, key, 'permissions', body, id, (s) =>
      this.service.permissions(s, user, id, body)
    );
  }
}
