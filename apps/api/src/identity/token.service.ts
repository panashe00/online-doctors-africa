import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export interface AuthPrincipal {
  userId: string;
  sessionId: string;
  role: Role;
  entityId: string | null;
}

@Injectable()
export class TokenService {
  private readonly secret: string;
  constructor(@Inject(ConfigService) config: ConfigService) {
    this.secret = config.getOrThrow<string>('AUTH_SECRET');
  }

  hash(value: string): string {
    return createHmac('sha256', this.secret).update(value).digest('hex');
  }

  refreshToken(): string {
    return randomBytes(32).toString('base64url');
  }

  issue(principal: AuthPrincipal): string {
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ ...principal, exp: Math.floor(Date.now() / 1000) + 300 })
    ).toString('base64url');
    const content = `${header}.${payload}`;
    return `${content}.${createHmac('sha256', this.secret).update(content).digest('base64url')}`;
  }

  verify(token: string): AuthPrincipal | null {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const [header, payload, signature] = parts;
      const expected = createHmac('sha256', this.secret).update(`${header}.${payload}`).digest();
      const actual = Buffer.from(signature, 'base64url');
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
      const metadata = JSON.parse(Buffer.from(header, 'base64url').toString()) as {
        alg?: string;
        typ?: string;
      };
      const data = JSON.parse(Buffer.from(payload, 'base64url').toString()) as AuthPrincipal & {
        exp: number;
      };
      if (
        metadata.alg !== 'HS256' ||
        metadata.typ !== 'JWT' ||
        !Number.isFinite(data.exp) ||
        data.exp <= Date.now() / 1000 ||
        typeof data.userId !== 'string' ||
        typeof data.sessionId !== 'string' ||
        !Object.values(Role).includes(data.role) ||
        !(data.entityId === null || typeof data.entityId === 'string')
      )
        return null;
      return {
        userId: data.userId,
        sessionId: data.sessionId,
        role: data.role,
        entityId: data.entityId,
      };
    } catch {
      return null;
    }
  }
}
