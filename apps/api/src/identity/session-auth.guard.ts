import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IdentityRepository } from './identity.repository';
import { TokenService, type AuthPrincipal } from './token.service';
export type { AuthPrincipal } from './token.service';

export type AuthRequest = {
  headers: { cookie?: string; origin?: string };
  method: string;
  ip?: string;
  principal?: AuthPrincipal;
};

export function cookieValue(request: AuthRequest, name: string): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    @Inject(TokenService) private readonly tokens: TokenService,
    @Inject(IdentityRepository) private readonly repository: IdentityRepository
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const principal = this.tokens.verify(cookieValue(request, 'oda_access') ?? '');
    if (!principal) throw new UnauthorizedException();
    if (!(await this.repository.isActive(principal))) throw new UnauthorizedException();
    request.principal = principal;
    return true;
  }
}

@Injectable()
export class OriginGuard implements CanActivate {
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    if (request.method === 'GET') return true;
    const allowed = (this.config.get<string>('WEB_ALLOWED_ORIGINS') || this.config.getOrThrow<string>('WEB_ORIGIN'))
      .split(',').map((origin) => origin.trim()).filter(Boolean);
    if (!allowed.includes(request.headers.origin ?? ''))
      throw new ForbiddenException();
    return true;
  }
}
