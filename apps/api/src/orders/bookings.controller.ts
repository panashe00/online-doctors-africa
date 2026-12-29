import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../identity/permissions';
import { OriginGuard, type AuthRequest } from '../identity/session-auth.guard';
import { ActiveVisitsDto, ArrivalCodeDto, BookingResultDto, BookingSlotResultDto, BookingSlotsDto, CreateBookingDto, CreateSlotDto, DecisionDto, LocationPingDto, NearestNursesDto } from './bookings.dto';
import { BookingsService } from './bookings.service';

@ApiTags('bookings')
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}
  @Post() @Roles(Role.patient) @UseGuards(OriginGuard) @ApiCreatedResponse({ type: BookingResultDto })
  create(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Body() body: CreateBookingDto) { return this.bookings.create(req.principal!, key, body); }
  @Get('mine') @Roles(Role.patient, Role.nurse, Role.doctor_allied_health) @ApiOkResponse({ type: [BookingResultDto] })
  mine(@Req() req: AuthRequest) { return this.bookings.mine(req.principal!); }
  @Get('active') @Roles(Role.platform_admin) @ApiOkResponse({ type: ActiveVisitsDto }) active(@Req() req: AuthRequest) { return this.bookings.active(req.principal!); }
  @Post('slots') @Roles(Role.doctor_allied_health, Role.nurse) @UseGuards(OriginGuard) @ApiCreatedResponse({ type: BookingSlotResultDto }) createSlot(@Req() req: AuthRequest, @Body() body: CreateSlotDto) { return this.bookings.createSlot(req.principal!, body); }
  @Get('providers/:providerId/slots') @Roles(Role.patient) @ApiOkResponse({ type: BookingSlotsDto }) providerSlots(@Req() req: AuthRequest, @Param('providerId', ParseUUIDPipe) providerId: string) { return this.bookings.providerSlots(req.principal!, providerId); }
  @Get('nearest') @Roles(Role.patient) @ApiQuery({ name: 'latitude' }) @ApiQuery({ name: 'longitude' }) @ApiQuery({ name: 'radiusMeters' })
  @ApiOkResponse({ type: NearestNursesDto }) nearest(@Req() req: AuthRequest, @Query('latitude') latitude: string, @Query('longitude') longitude: string, @Query('radiusMeters') radius: string) { return this.bookings.nearest(req.principal!, Number(latitude), Number(longitude), Number(radius)); }
  @Get(':id') @Roles(Role.patient, Role.nurse, Role.doctor_allied_health) get(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.bookings.get(req.principal!, id); }
  @Post(':id/accept') @Roles(Role.nurse, Role.doctor_allied_health) @UseGuards(OriginGuard) @ApiCreatedResponse({ type: BookingResultDto }) accept(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Param('id', ParseUUIDPipe) id: string) { return this.bookings.decide(req.principal!, key, id, true); }
  @Post(':id/decline') @Roles(Role.nurse, Role.doctor_allied_health) @UseGuards(OriginGuard) decline(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Param('id', ParseUUIDPipe) id: string, @Body() _body: DecisionDto) { return this.bookings.decide(req.principal!, key, id, false); }
  @Post(':id/en-route') @Roles(Role.nurse) @UseGuards(OriginGuard) enRoute(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Param('id', ParseUUIDPipe) id: string) { return this.bookings.enRoute(req.principal!, key, id); }
  @Post(':id/arrival') @Roles(Role.nurse) @UseGuards(OriginGuard) arrival(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Param('id', ParseUUIDPipe) id: string, @Body() body: ArrivalCodeDto) { return this.bookings.verifyArrival(req.principal!, key, id, body.code); }
  @Post(':id/start') @Roles(Role.nurse) @UseGuards(OriginGuard) start(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Param('id', ParseUUIDPipe) id: string) { return this.bookings.start(req.principal!, key, id); }
  @Post(':id/complete') @Roles(Role.nurse) @UseGuards(OriginGuard) complete(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Param('id', ParseUUIDPipe) id: string) { return this.bookings.complete(req.principal!, key, id); }
  @Post(':id/cancel') @Roles(Role.patient, Role.nurse, Role.doctor_allied_health) @UseGuards(OriginGuard) cancel(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Param('id', ParseUUIDPipe) id: string) { return this.bookings.cancel(req.principal!, key, id); }
  @Post(':id/location-pings') @Roles(Role.nurse) @UseGuards(OriginGuard) ping(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Param('id', ParseUUIDPipe) id: string, @Body() body: LocationPingDto) { return this.bookings.ping(req.principal!, key, id, body.latitude, body.longitude); }
  @Post('availability-location') @Roles(Role.nurse) @UseGuards(OriginGuard) providerPing(@Req() req: AuthRequest, @Headers('idempotency-key') key: string, @Body() body: LocationPingDto) { return this.bookings.providerPing(req.principal!, key, body.latitude, body.longitude); }
}
