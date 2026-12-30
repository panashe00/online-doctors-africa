import { Body, Controller, Get, Headers, Inject, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '../identity/permissions';
import { OriginGuard, SessionAuthGuard, type AuthRequest } from '../identity/session-auth.guard';
import { PrivacyService } from './privacy.service';
import { ConsentInput, ConsentList, ConsentResult, DataSubjectRequestInput, DataSubjectRequestList, DataSubjectRequestResult, DataSubjectRequestStatusInput, PrivacyPolicyResult } from './privacy.dto';

@ApiTags('privacy')
@Controller('privacy')
@UseGuards(SessionAuthGuard, OriginGuard)
export class PrivacyController {
  constructor(@Inject(PrivacyService) private readonly privacy: PrivacyService) {}

  @Get('policy')
  @ApiOkResponse({ type: PrivacyPolicyResult })
  policy() { return this.privacy.policy(); }

  @Post('consents')
  @ApiCreatedResponse({ type: ConsentResult })
  consent(@Req() request: AuthRequest, @Headers('idempotency-key') key: string, @Body() body: ConsentInput) {
    return this.privacy.consent(request.principal!.userId, body.purpose, body.decision, key);
  }

  @Get('consents')
  @ApiOkResponse({ type: ConsentList })
  consents(@Req() request: AuthRequest) { return this.privacy.consents(request.principal!.userId); }

  @Post('data-subject-requests')
  @ApiCreatedResponse({ type: DataSubjectRequestResult })
  createRequest(@Req() request: AuthRequest, @Body() body: DataSubjectRequestInput) {
    return this.privacy.createRequest(request.principal!.userId, body.type);
  }

  @Get('data-subject-requests')
  @ApiOkResponse({ type: DataSubjectRequestList })
  ownRequests(@Req() request: AuthRequest) { return this.privacy.listRequests(request.principal!.userId); }

  @Get('admin/data-subject-requests')
  @RequirePermission('platform:manage')
  @ApiOkResponse({ type: DataSubjectRequestList })
  adminRequests() { return this.privacy.listRequests(); }

  @Patch('admin/data-subject-requests/:id/status')
  @RequirePermission('platform:manage')
  @ApiOkResponse({ type: DataSubjectRequestResult })
  transition(@Req() request: AuthRequest, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: DataSubjectRequestStatusInput) {
    return this.privacy.transitionRequest(id, request.principal!, body.status);
  }
}
