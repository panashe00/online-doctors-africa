import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../identity/permissions';
import { OriginGuard, SessionAuthGuard, type AuthRequest } from '../identity/session-auth.guard';
import { EntitiesService } from './entities.service';
import {
  EntityPortalDto,
  CreateEntityDto,
  CreateProductDto,
  CreateServiceDto,
  EntityCatalogDto,
  EntityResultDto,
  InviteAffiliationDto,
  InviteStaffDto,
  LinkPharmacyVerificationDto,
  AffiliationInboxDto,
} from './entities.dto';

@ApiTags('entities')
@Controller('entities')
@UseGuards(SessionAuthGuard, OriginGuard)
export class EntitiesController {
  constructor(private readonly entities: EntitiesService) {}

  @Post()
  @Roles(Role.platform_admin)
  @ApiCreatedResponse({ type: EntityResultDto })
  create(@Body() body: CreateEntityDto) {
    return this.entities.create(body);
  }

  @Get('portal')
  @Roles(Role.entity_admin)
  @ApiOkResponse({ type: EntityPortalDto })
  portal(@Req() req: AuthRequest) {
    return this.entities.portal(req.principal!);
  }

  @Get('affiliations/mine')
  @Roles(Role.doctor_allied_health, Role.nurse, Role.entity_admin)
  @ApiOkResponse({ type: AffiliationInboxDto })
  myAffiliations(@Req() req: AuthRequest) {
    return this.entities.myAffiliations(req.principal!);
  }

  @Get('catalog')
  @Roles(Role.patient)
  @ApiOkResponse({ type: EntityCatalogDto })
  catalog() {
    return this.entities.catalog();
  }

  @Get(':id')
  @ApiOkResponse({ type: EntityResultDto })
  get(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.entities.get(id, req.principal);
  }

  @Get(':id/services')
  @ApiOkResponse()
  services(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.entities.services(req.principal!, id);
  }

  @Get(':id/products')
  @ApiOkResponse()
  products(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.entities.products(req.principal!, id);
  }

  @Post(':id/services')
  @Roles(Role.entity_admin)
  @ApiCreatedResponse()
  addService(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
    @Body() body: CreateServiceDto
  ) {
    return this.entities.addService(req.principal!, id, body);
  }

  @Post(':id/products')
  @Roles(Role.entity_admin)
  @ApiCreatedResponse()
  addProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
    @Body() body: CreateProductDto
  ) {
    return this.entities.addProduct(req.principal!, id, body);
  }

  @Post(':id/affiliations')
  @Roles(Role.entity_admin)
  @ApiCreatedResponse()
  invite(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
    @Body() body: InviteAffiliationDto
  ) {
    return this.entities.invite(req.principal!, id, body);
  }

  @Post('affiliations/:id/accept')
  @Roles(Role.entity_admin, Role.doctor_allied_health, Role.nurse)
  @ApiCreatedResponse()
  accept(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.entities.respond(req.principal!, id, 'accept');
  }

  @Post('affiliations/:id/decline')
  @Roles(Role.entity_admin, Role.doctor_allied_health, Role.nurse)
  @ApiCreatedResponse()
  decline(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.entities.respond(req.principal!, id, 'decline');
  }

  @Post('affiliations/:id/revoke')
  @Roles(Role.entity_admin)
  @ApiCreatedResponse()
  revoke(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.entities.revoke(req.principal!, id);
  }

  @Post(':id/pharmacy-department/verification')
  @Roles(Role.entity_admin)
  @ApiCreatedResponse()
  linkPharmacyVerification(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
    @Body() body: LinkPharmacyVerificationDto
  ) {
    return this.entities.linkPharmacyVerification(req.principal!, id, body.submissionId);
  }

  @Post(':id/pharmacy-department/revoke')
  @Roles(Role.platform_admin)
  @ApiCreatedResponse()
  revokePharmacyDepartment(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.entities.revokePharmacyDepartment(req.principal!, id);
  }

  @Post(':id/staff')
  @Roles(Role.entity_admin)
  @ApiCreatedResponse()
  inviteStaff(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
    @Body() body: InviteStaffDto
  ) {
    return this.entities.inviteStaff(req.principal!, id, body.userId, body.role);
  }

  @Post('staff/:id/accept')
  @UseGuards(SessionAuthGuard)
  @ApiCreatedResponse()
  acceptStaff(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthRequest) {
    return this.entities.acceptStaff(req.principal!, id);
  }

  @Post(':entityId/staff/:id/revoke')
  @Roles(Role.entity_admin)
  @ApiCreatedResponse()
  revokeStaff(
    @Param('entityId', ParseUUIDPipe) entityId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthRequest
  ) {
    return this.entities.revokeStaff(req.principal!, entityId, id);
  }
}
