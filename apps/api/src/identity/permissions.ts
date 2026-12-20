import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { SessionAuthGuard, type AuthPrincipal } from './session-auth.guard';

export const PERMISSION_RULES = Symbol('PERMISSION_RULES');
export interface PermissionRule {
  permission: string;
  allows(context: AuthPrincipal): boolean;
}

export const Roles = (...roles: Role[]) =>
  applyDecorators(SetMetadata('identity:roles', roles), UseGuards(SessionAuthGuard, RolesGuard));
export const RequirePermission = (...permissions: string[]) =>
  applyDecorators(
    SetMetadata('identity:permissions', permissions),
    UseGuards(SessionAuthGuard, PermissionsGuard)
  );

@Injectable()
export class PermissionRegistry {
  constructor(@Inject(DiscoveryService) private readonly discovery: DiscoveryService) {}

  allows(permission: string, principal: AuthPrincipal): boolean {
    return this.discovery
      .getProviders()
      .filter((provider) => provider.token === PERMISSION_RULES)
      .flatMap((provider) => (provider.instance ?? []) as readonly PermissionRule[])
      .some((rule) => rule.permission === permission && rule.allows(principal));
  }
}

export const defaultPermissionRules: readonly PermissionRule[] = [
  { permission: 'dashboard:read', allows: () => true },
  { permission: 'entity:manage', allows: (p) => p.role === Role.entity_admin && !!p.entityId },
  { permission: 'platform:manage', allows: (p) => p.role === Role.platform_admin },
];

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>('identity:roles', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles?.length) return true;
    const principal = context.switchToHttp().getRequest<{ principal?: AuthPrincipal }>().principal;
    if (!principal || !roles.includes(principal.role)) throw new ForbiddenException();
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly registry: PermissionRegistry
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const permissions = this.reflector.getAllAndOverride<string[]>('identity:permissions', [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!permissions?.length) return true;
    const principal = context.switchToHttp().getRequest<{ principal?: AuthPrincipal }>().principal;
    if (
      !principal ||
      !permissions.every((permission) => this.registry.allows(permission, principal))
    )
      throw new ForbiddenException();
    return true;
  }
}
