import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  ChallengeDto,
  RequestOtpDto,
  SessionDto,
  SwitchContextDto,
  VerifyOtpDto,
} from './identity.dto';
import { IdentityService } from './identity.service';
import { cookieValue, OriginGuard, SessionAuthGuard, type AuthRequest } from './session-auth.guard';

type CookieOptions = {
  httpOnly: boolean;
  secure: boolean;
  sameSite: 'lax';
  path: string;
  maxAge?: number;
};
type CookieResponse = {
  cookie(name: string, value: string, options: CookieOptions): void;
  clearCookie(name: string, options: CookieOptions): void;
};

@ApiTags('identity')
@Controller('auth')
@UseGuards(OriginGuard)
export class IdentityController {
  constructor(
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(ConfigService) private readonly config: ConfigService
  ) {}

  @Post('otp')
  @Throttle({ default: { limit: Number(process.env.NODE_ENV === 'test' ? 10_000 : (process.env.AUTH_RATE_LIMIT_LIMIT ?? 5)), ttl: Number(process.env.RATE_LIMIT_TTL_MS ?? 60_000) } })
  @ApiBody({ type: RequestOtpDto })
  @ApiCreatedResponse({ type: ChallengeDto })
  requestOtp(@Body() body: RequestOtpDto, @Req() request: AuthRequest): Promise<ChallengeDto> {
    return this.identity.requestOtp(body.identifier, body.intent, request.ip ?? 'unknown');
  }

  @Post('verify')
  @Throttle({ default: { limit: Number(process.env.NODE_ENV === 'test' ? 10_000 : (process.env.AUTH_RATE_LIMIT_LIMIT ?? 5)), ttl: Number(process.env.RATE_LIMIT_TTL_MS ?? 60_000) } })
  @ApiBody({ type: VerifyOtpDto })
  @ApiCreatedResponse({ type: SessionDto })
  async verify(
    @Body() body: VerifyOtpDto,
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: CookieResponse
  ): Promise<SessionDto> {
    const result = await this.identity.verify(body.challengeId, body.code, request.ip ?? 'unknown');
    this.setCookies(response, result.access, result.refresh);
    return result.body;
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOkResponse({ type: SessionDto })
  async refresh(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: CookieResponse
  ): Promise<SessionDto> {
    const result = await this.identity.refresh(cookieValue(request, 'oda_refresh'));
    this.setCookies(response, result.access, result.refresh);
    return result.body;
  }

  @Get('session')
  @UseGuards(SessionAuthGuard)
  @ApiOkResponse({ type: SessionDto })
  session(@Req() request: AuthRequest): Promise<SessionDto> {
    return this.identity.session(request.principal!);
  }

  @Post('switch-context')
  @HttpCode(200)
  @UseGuards(SessionAuthGuard)
  @ApiBody({ type: SwitchContextDto })
  @ApiOkResponse({ type: SessionDto })
  async switchContext(
    @Body() body: SwitchContextDto,
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: CookieResponse
  ): Promise<SessionDto> {
    const result = await this.identity.switchContext(request.principal!, body);
    this.setCookies(response, result.access);
    return result.body;
  }

  @Post('logout')
  @HttpCode(204)
  @ApiNoContentResponse()
  async logout(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) response: CookieResponse
  ): Promise<void> {
    await this.identity.logout(cookieValue(request, 'oda_refresh'));
    response.clearCookie('oda_access', this.cookieOptions());
    response.clearCookie('oda_refresh', this.cookieOptions());
  }

  private cookieOptions() {
    return {
      httpOnly: true,
      secure: this.config.getOrThrow<string>('NODE_ENV') === 'production',
      sameSite: 'lax' as const,
      path: '/',
    };
  }

  private setCookies(response: CookieResponse, access: string, refresh?: string) {
    response.cookie('oda_access', access, { ...this.cookieOptions(), maxAge: 300_000 });
    if (refresh)
      response.cookie('oda_refresh', refresh, { ...this.cookieOptions(), maxAge: 30 * 86400_000 });
  }
}
