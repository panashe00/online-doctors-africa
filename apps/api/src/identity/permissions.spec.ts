import { DiscoveryService, Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import {
  PermissionRegistry,
  PermissionsGuard,
  PERMISSION_RULES,
  RequirePermission,
  Roles,
  RolesGuard,
} from './permissions';
import type { AuthPrincipal } from './token.service';

const principal: AuthPrincipal = {
  userId: 'user',
  sessionId: 'session',
  role: Role.patient,
  entityId: null,
};

function context(handler: () => void): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => Object,
    switchToHttp: () => ({ getRequest: () => ({ principal }) }),
  } as unknown as ExecutionContext;
}

describe('authorization', () => {
  it('denies a role outside the declared roles', () => {
    class Example {
      @Roles(Role.platform_admin) action() {}
    }
    expect(() =>
      new RolesGuard(new Reflector()).canActivate(context(Example.prototype.action))
    ).toThrow(ForbiddenException);
  });

  it('uses registered rules for new permissions and denies unknown permissions', () => {
    const discovery = {
      getProviders: () => [
        {
          token: PERMISSION_RULES,
          instance: [
            { permission: 'custom:read', allows: (p: AuthPrincipal) => p.role === Role.patient },
          ],
        },
      ],
    } as unknown as DiscoveryService;
    const registry = new PermissionRegistry(discovery);
    class Example {
      @RequirePermission('custom:read') allowed() {}
      @RequirePermission('missing:read') denied() {}
    }
    const guard = new PermissionsGuard(new Reflector(), registry);
    expect(guard.canActivate(context(Example.prototype.allowed))).toBe(true);
    expect(() => guard.canActivate(context(Example.prototype.denied))).toThrow(ForbiddenException);
  });
});
