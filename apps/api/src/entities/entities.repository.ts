import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class EntitiesRepository {
  constructor(private readonly db: PrismaService) {}
  entity(id: string) {
    return this.db.entity.findUnique({ where: { id } });
  }
  create(data: { type: string; name: string; registeredName: string }) {
    return this.db.entity.create({ data });
  }
  services(entityId: string) {
    return this.db.entityService.findMany({
      where: { entityId, active: true },
      orderBy: { name: 'asc' },
    });
  }
  products(entityId: string) {
    return this.db.product.findMany({
      where: { entityId, active: true },
      include: { inventory: true },
      orderBy: { name: 'asc' },
    });
  }
  catalog() {
    return this.db.entity.findMany({
      where: { OR: [{ type: { in: ['hospital', 'clinic', 'lab'] } }, { type: 'pharmacy' }] },
      include: {
        services: { where: { active: true }, orderBy: { name: 'asc' } },
        products: {
          where: { active: true, entity: { type: 'pharmacy' } },
          include: { inventory: true },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });
  }
  createService(
    entityId: string,
    data: {
      name: string;
      description: string;
      amount: bigint;
      currency: 'USD' | 'ZWG';
      durationMin?: number;
      capacity?: number;
    }
  ) {
    return this.db.entityService.create({ data: { entityId, ...data } });
  }
  createProduct(
    entityId: string,
    data: {
      name: string;
      description: string;
      category: string;
      amount: bigint;
      currency: 'USD' | 'ZWG';
      quantity: number;
    }
  ) {
    const { quantity, ...product } = data;
    return this.db.$transaction(async (tx) => {
      const created = await tx.product.create({ data: { entityId, ...product } });
      await tx.inventoryItem.create({ data: { productId: created.id, quantity } });
      return { ...created, inventory: { quantity } };
    });
  }
  inviteProvider(
    sourceEntityId: string,
    invitedByUserId: string,
    targetUserId: string,
    type: string
  ) {
    return this.db.affiliation.create({
      data: { sourceEntityId, invitedByUserId, targetUserId, type },
    });
  }
  inviteEntity(
    sourceEntityId: string,
    invitedByUserId: string,
    targetEntityId: string,
    type: string
  ) {
    return this.db.affiliation.create({
      data: { sourceEntityId, invitedByUserId, targetEntityId, type },
    });
  }
  affiliation(id: string) {
    return this.db.affiliation.findUnique({ where: { id } });
  }
  updateAffiliation(id: string, status: 'active' | 'declined' | 'revoked') {
    return this.db.affiliation.update({ where: { id }, data: { status } });
  }
  affiliationsForProvider(userId: string) {
    return this.db.affiliation.findMany({
      where: { targetUserId: userId, status: 'pending' },
      orderBy: { createdAt: 'desc' },
      include: { sourceEntity: { select: { name: true, type: true } } },
    });
  }

  pendingAffiliationsForEntity(entityId: string) {
    return this.db.affiliation.findMany({
      where: { targetEntityId: entityId, status: 'pending' },
      include: { sourceEntity: true },
      orderBy: { createdAt: 'desc' },
    });
  }
  affiliationsForEntity(id: string) {
    return this.db.affiliation.findMany({
      where: { OR: [{ sourceEntityId: id }, { targetEntityId: id }] },
      orderBy: { createdAt: 'desc' },
    });
  }
  members(entityId: string) {
    return this.db.entityMember.findMany({
      where: { entityId },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });
  }
  activeAffiliationType(sourceEntityId: string, targetEntityId: string) {
    return this.db.affiliation.findFirst({
      where: {
        status: 'active',
        OR: [
          { sourceEntityId, targetEntityId },
          { sourceEntityId: targetEntityId, targetEntityId: sourceEntityId },
        ],
      },
      select: { type: true },
    });
  }
  async linkPharmacyVerification(entityId: string, applicantId: string, submissionId: string) {
    return this.db.$transaction(async (tx) => {
      const link = await tx.entityPharmacyVerification.create({
        data: { entityId, applicantId, submissionId, status: 'pending' },
      });
      await tx.entity.update({
        where: { id: entityId },
        data: { pharmacyDepartmentStatus: 'pending' },
      });
      await tx.entityPharmacyEvent.create({
        data: { entityId, actorId: applicantId, action: 'submission.linked', status: 'pending' },
      });
      return link;
    });
  }
  async revokePharmacyDepartment(entityId: string, actorId: string) {
    return this.db.$transaction(async (tx) => {
      await tx.entity.update({
        where: { id: entityId },
        data: { pharmacyDepartmentStatus: 'revoked' },
      });
      await tx.entityPharmacyVerification.updateMany({
        where: { entityId, status: 'approved' },
        data: { status: 'revoked' },
      });
      await tx.entityPharmacyEvent.create({
        data: { entityId, actorId, action: 'revoked', status: 'revoked' },
      });
    });
  }
  async inviteMember(entityId: string, userId: string, role: 'admin' | 'staff') {
    return this.db.entityMember.upsert({
      where: { entityId_userId: { entityId, userId } },
      create: { entityId, userId, role, status: 'invited' },
      update: { role, status: 'invited' },
    });
  }
  acceptMember(id: string, userId: string) {
    return this.db.$transaction(async (tx) => {
      const member = await tx.entityMember.findUnique({ where: { id } });
      if (!member || member.userId !== userId) return null;
      const accepted = await tx.entityMember.update({ where: { id }, data: { status: 'active' } });
      const role = await tx.userRole.findFirst({
        where: { userId, role: 'entity_admin', entityId: member.entityId },
      });
      if (role) await tx.userRole.update({ where: { id: role.id }, data: { status: 'active' } });
      else
        await tx.userRole.create({
          data: { userId, role: 'entity_admin', entityId: member.entityId, status: 'active' },
        });
      await tx.identityAudit.create({ data: { userId, action: 'entity.member.accepted' } });
      return accepted;
    });
  }
  async revokeMember(entityId: string, id: string) {
    return this.db.$transaction(async (tx) => {
      const member = await tx.entityMember.findFirst({ where: { id, entityId } });
      if (!member) return null;
      const revoked = await tx.entityMember.update({ where: { id }, data: { status: 'revoked' } });
      await tx.userRole.updateMany({
        where: { userId: member.userId, role: 'entity_admin', entityId },
        data: { status: 'revoked' },
      });
      await tx.identityAudit.create({
        data: { userId: member.userId, action: 'entity.member.revoked' },
      });
      return revoked;
    });
  }
}
