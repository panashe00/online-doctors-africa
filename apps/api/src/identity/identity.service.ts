import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomInt, randomUUID } from 'node:crypto';
import { RedisService } from '../redis/redis.service';
import { AuthIntent, SwitchContextDto } from './identity.dto';
import { IdentityRepository } from './identity.repository';
import { OTP_SENDER, type OtpSender } from './otp-sender';
import { TokenService, type AuthPrincipal } from './token.service';

@Injectable()
export class IdentityService {
  constructor(
    @Inject(IdentityRepository) private readonly repository: IdentityRepository,
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(OTP_SENDER) private readonly sender: OtpSender,
    @Inject(RedisService) private readonly redis: RedisService
  ) {}

  grantPractitioner(tx: Prisma.TransactionClient, userId: string) {
    return this.repository.grantPractitioner(tx, userId);
  }

  async isPatient(userId: string) {
    return !!(await this.repository.hasPatientRole(userId));
  }

  async requestOtp(raw: string, intent: AuthIntent, ip: string) {
    const identifier = raw.trim().toLowerCase();
    if (
      !(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier) && identifier.length <= 254) &&
      !/^\+[1-9]\d{7,14}$/.test(identifier)
    )
      throw new BadRequestException('Invalid identifier');
    await this.limit('otp-ip', ip, 30);
    await this.limit('otp-identifier', identifier, 5);
    const id = randomUUID();
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    await this.repository.createChallenge({
      id,
      identifier,
      purpose: intent,
      codeHash: this.tokens.hash(`otp:${id}:${code}`),
      expiresAt: new Date(Date.now() + 5 * 60_000),
    });
    await this.sender.send(identifier, code);
    return { challengeId: id };
  }

  async verify(id: string, code: string, ip: string) {
    await this.limit('verify-ip', ip, 60);
    const result = await this.repository.consumeChallenge(
      id,
      this.tokens.hash(`otp:${id}:${code}`)
    );
    if (result.kind === 'locked')
      throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
    if (result.kind !== 'valid') throw new UnauthorizedException('Invalid or expired code');
    const refresh = this.tokens.refreshToken();
    const session = await this.repository.startSession(
      result.challenge.identifier,
      result.challenge.purpose,
      this.tokens.hash(`refresh:${refresh}`)
    );
    if (!session) throw new UnauthorizedException('Invalid or expired code');
    return this.result(session, refresh);
  }

  async refresh(token?: string) {
    if (!token) throw new UnauthorizedException();
    const refresh = this.tokens.refreshToken();
    const session = await this.repository.rotate(
      this.tokens.hash(`refresh:${token}`),
      this.tokens.hash(`refresh:${refresh}`)
    );
    if (!session) throw new UnauthorizedException();
    return this.result(session, refresh);
  }

  async session(principal: AuthPrincipal) {
    const { userId, activeContext, contexts } = await this.repository.principalSession(principal);
    return { userId, activeContext, contexts };
  }

  async switchContext(principal: AuthPrincipal, input: SwitchContextDto) {
    const session = await this.repository.switchContext(principal, {
      role: input.role,
      entityId: input.entityId ?? null,
    });
    if (!session) throw new ForbiddenException();
    return { ...this.result(session), refresh: undefined };
  }

  async logout(token?: string) {
    if (token) await this.repository.revoke(this.tokens.hash(`refresh:${token}`));
  }

  private result(
    session: Awaited<ReturnType<IdentityRepository['startSession']>> & {},
    refresh?: string
  ) {
    const { principal, ...body } = session;
    return { body, access: this.tokens.issue(principal), refresh };
  }

  private async limit(kind: string, value: string, max: number) {
    const namespace = process.env.NODE_ENV === 'test' ? `test-${process.pid}:` : '';
    const key = `identity:${namespace}${kind}:${this.tokens.hash(value)}`;
    if ((await this.redis.incrementWindow(key, 60)) > max)
      throw new HttpException('Too many requests', HttpStatus.TOO_MANY_REQUESTS);
  }
}
