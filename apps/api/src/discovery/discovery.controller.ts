import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../identity/permissions';
import { OriginGuard, SessionAuthGuard, type AuthRequest } from '../identity/session-auth.guard';
import {
  DiscoveryFiltersDto,
  DiscoveryRevealDto,
  DiscoveryPageDto,
  DiscoveryProfileDto,
  DiscoverySearchDto,
  OwnedDiscoveryProfilesDto,
  UpdateDiscoveryProfileDto,
} from './discovery.dto';
import { DiscoveryService } from './discovery.service';

@ApiTags('discovery')
@Controller('discovery')
export class DiscoveryController {
  constructor(private readonly service: DiscoveryService) {}
  @Get('filters')
  @ApiOkResponse({ type: DiscoveryFiltersDto })
  filters() {
    return this.service.config();
  }
  @Get('providers')
  @ApiQuery({ type: DiscoverySearchDto })
  @ApiOkResponse({ type: DiscoveryPageDto })
  search(@Query() query: Record<string, unknown>) {
    return this.service.search(query);
  }
  @Get('providers/:id')
  @ApiOkResponse({ type: DiscoveryProfileDto })
  profile(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.publicProfile(id);
  }
  @Post('providers/:id/reveal')
  @HttpCode(200)
  @UseGuards(SessionAuthGuard, OriginGuard)
  @ApiOkResponse({ type: DiscoveryRevealDto })
  reveal(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.reveal(req.principal!.userId, id);
  }
  @Get('me/profiles')
  @Roles(Role.doctor_allied_health)
  @ApiOkResponse({ type: OwnedDiscoveryProfilesDto })
  mine(@Req() req: AuthRequest) {
    return this.service.mine(req.principal!.userId);
  }
  @Patch('me/profiles/:id')
  @Roles(Role.doctor_allied_health)
  @UseGuards(OriginGuard)
  @ApiOkResponse({ type: DiscoveryProfileDto })
  update(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') key: string,
    @Body() body: UpdateDiscoveryProfileDto
  ) {
    return this.service.update(req.principal!.userId, id, key, body);
  }
}
