import { Inject, Injectable } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthPrincipal } from './token.service';

type Transaction = Prisma.TransactionClient;
export type RoleContext = { role: Role; entityId: string | null };

@Injectable()
export class IdentityRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) {}

  async grantPractitioner(tx: Transaction, userId: string) {
    const result = await tx.userRole.createMany({
      data: [{ userId, role: Role.doctor_allied_health, entityId: null }],
      skipDuplicates: true,
    });
    if (result.count)
      await tx.identityAudit.create({ data: { userId, action: 'role.practitioner.granted' } });
  }

  hasPatientRole(userId: string) {
    return this.db.userRole.findFirst({
      where: { userId, role: Role.patient, status: 'active' },
      select: { id: true },
    });
  }

  createChallenge(data: {
    id: string;
    identifier: string;
    codeHash: string;
    purpose: string;
    expiresAt: Date;
  }) {
    return this.db.otpChallenge.create({ data });
  }

  async consumeChallenge(id: string, hash: string) {
    return this.db.$transaction(async (tx) => {
      const challenge = await tx.otpChallenge.findUnique({ where: { id } });
      if (!challenge || challenge.consumedAt || challenge.expiresAt <= new Date())
        return { kind: 'invalid' } as const;
      if (challenge.attempts >= 5) return { kind: 'locked' } as const;
      const consumed = await tx.otpChallenge.updateMany({
        where: {
          id,
          codeHash: hash,
          consumedAt: null,
          expiresAt: { gt: new Date() },
          attempts: { lt: 5 },
        },
        data: { consumedAt: new Date() },
      });
      if (consumed.count === 1) return { kind: 'valid', challenge } as const;
      await tx.otpChallenge.updateMany({
        where: { id, consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: 5 } },
        data: { attempts: { increment: 1 } },
      });
      return { kind: 'invalid' } as const;
    });
  }

  async startSession(identifier: string, intent: string, tokenHash: string) {
    return this.db.$transaction(async (tx) => {
      const isEmail = identifier.includes('@');
      const contact = isEmail ? { email: identifier } : { phone: identifier };
      let user = await tx.user.findUnique({
        where: isEmail ? { email: identifier } : { phone: identifier },
        include: { roles: true },
      });
      if (!user && intent === 'signup') {
        user = await tx.user.create({
          data: { ...contact, roles: { create: { role: Role.patient } } },
          include: { roles: true },
        });
      }
      const context =
        user?.roles.find((role) => role.status === 'active' && role.role === Role.patient) ??
        user?.roles.find((role) => role.status === 'active');
      if (!user || !context) return null;
      const session = await tx.session.create({
        data: {
          userId: user.id,
          activeRole: context.role,
          activeEntity: context.entityId,
          expiresAt: new Date(Date.now() + 30 * 86400_000),
          refreshTokens: { create: { tokenHash } },
        },
      });
      await this.audit(tx, 'session.created', user.id, session.id);
      return this.describe(tx, session);
    });
  }

  async rotate(tokenHash: string, nextHash: string) {
    return this.db.$transaction(async (tx) => {
      const token = await tx.refreshToken.findUnique({ where: { tokenHash } });
      if (!token) return null;
      const claimed = await tx.refreshToken.updateMany({
        where: { id: token.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (!claimed.count) {
        const session = await tx.session.update({
          where: { id: token.sessionId },
          data: { revokedAt: new Date() },
        });
        await this.audit(tx, 'session.refresh_reuse', session.userId, session.id);
        return null;
      }
      const session = await tx.session.findFirst({
        where: { id: token.sessionId, revokedAt: null, expiresAt: { gt: new Date() } },
      });
      if (!session) return null;
      const role = await tx.userRole.findFirst({
        where: {
          userId: session.userId,
          role: session.activeRole,
          entityId: session.activeEntity,
          status: 'active',
        },
      });
      if (!role) return null;
      await tx.refreshToken.create({ data: { sessionId: session.id, tokenHash: nextHash } });
      await this.audit(tx, 'session.refreshed', session.userId, session.id);
      return this.describe(tx, session);
    });
  }

  async principalSession(principal: AuthPrincipal) {
    const session = await this.db.session.findUniqueOrThrow({ where: { id: principal.sessionId } });
    return this.describe(this.db, session);
  }

  async switchContext(principal: AuthPrincipal, context: RoleContext) {
    return this.db.$transaction(async (tx) => {
      const role = await tx.userRole.findFirst({
        where: { userId: principal.userId, ...context, status: 'active' },
      });
      if (!role) return null;
      const session = await tx.session.updateMany({
        where: {
          id: principal.sessionId,
          userId: principal.userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          activeRole: principal.role,
          activeEntity: principal.entityId,
        },
        data: { activeRole: context.role, activeEntity: context.entityId },
      });
      if (!session.count) return null;
      await this.audit(tx, 'session.context_switched', principal.userId, principal.sessionId);
      const updated = await tx.session.findUniqueOrThrow({ where: { id: principal.sessionId } });
      return this.describe(tx, updated);
    });
  }

  async revoke(tokenHash: string) {
    await this.db.$transaction(async (tx) => {
      const token = await tx.refreshToken.findUnique({ where: { tokenHash } });
      if (!token) return;
      const session = await tx.session.update({
        where: { id: token.sessionId },
        data: { revokedAt: new Date() },
      });
      await this.audit(tx, 'session.logged_out', session.userId, session.id);
    });
  }

  private async describe(
    db: Transaction,
    session: { id: string; userId: string; activeRole: Role; activeEntity: string | null }
  ) {
    const roles = await db.userRole.findMany({
      where: { userId: session.userId, status: 'active' },
      orderBy: { role: 'asc' },
    });
    return {
      userId: session.userId,
      activeContext: { role: session.activeRole, entityId: session.activeEntity },
      contexts: roles.map(({ role, entityId }) => ({ role, entityId })),
      principal: {
        userId: session.userId,
        sessionId: session.id,
        role: session.activeRole,
        entityId: session.activeEntity,
      },
    };
  }

  private audit(tx: Transaction, action: string, userId: string, sessionId: string) {
    return tx.identityAudit.create({ data: { action, userId, sessionId } });
  }

  async isActive(principal: AuthPrincipal) {
    const session = await this.db.session.findFirst({
      where: {
        id: principal.sessionId,
        userId: principal.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        activeRole: principal.role,
        activeEntity: principal.entityId,
      },
    });
    if (!session) return false;
    return !!(await this.db.userRole.findFirst({
      where: {
        userId: principal.userId,
        role: principal.role,
        entityId: principal.entityId,
        status: 'active',
      },
    }));
  }
}
