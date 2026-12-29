import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { AuthPrincipal } from '../identity/session-auth.guard';
import { canManageEntity } from './entity-access';
import { AffiliationResolverRegistry, AffiliationTypeRegistry } from './affiliation-resolver';
import { EntitiesRepository } from './entities.repository';
import { VerificationService } from '../verification/verification.service';
import { transitionPharmacyDepartment } from './pharmacy-department-state';

@Injectable()
export class EntitiesService {
  constructor(
    private readonly repo: EntitiesRepository,
    private readonly affiliations: AffiliationResolverRegistry,
    private readonly affiliationTypes: AffiliationTypeRegistry,
    private readonly verification: VerificationService
  ) {}
  async assertCanManage(actor: AuthPrincipal, entityId: string) {
    if (canManageEntity(actor, entityId)) return;
    if (actor.role === Role.entity_admin && actor.entityId) {
      const affiliation = await this.repo.activeAffiliationType(actor.entityId, entityId);
      if (
        affiliation &&
        this.affiliations.forType(affiliation.type).canAccess(actor.entityId, entityId)
      )
        return;
    }
    throw new ForbiddenException('Entity access denied');
  }
  private moneyRow<T extends { amount: bigint; currency: string }>(row: T) {
    const { amount, currency, ...rest } = row;
    return { ...rest, money: { minorUnits: amount.toString(), currency } };
  }
  async get(entityId: string, actor?: AuthPrincipal) {
    const entity = await this.repo.entity(entityId);
    if (!entity) throw new NotFoundException('Entity not found');
    if (actor?.role === Role.entity_admin) await this.assertCanManage(actor, entityId);
    return entity;
  }
  async portal(actor: AuthPrincipal) {
    if (actor.role !== Role.entity_admin || !actor.entityId) throw new ForbiddenException();
    const entity = await this.repo.entity(actor.entityId);
    if (!entity) throw new NotFoundException('Entity not found');
    const [services, products, affiliations, members] = await Promise.all([
      this.repo.services(entity.id),
      this.repo.products(entity.id),
      this.repo.affiliationsForEntity(entity.id),
      this.repo.members(entity.id),
    ]);
    return {
      entity,
      services: services.map((row) => this.moneyRow(row)),
      products: products.map((row) => this.moneyRow(row)),
      affiliations,
      members,
    };
  }
  create(data: { type: string; name: string; registeredName: string }) {
    return this.repo.create(data);
  }
  async catalog() {
    return {
      items: (await this.repo.catalog()).map(({ services, products, ...entity }) => ({
        ...entity,
        services: services.map((row) => this.moneyRow(row)),
        products: products.map((row) => this.moneyRow(row)),
      })),
    };
  }
  async services(actor: AuthPrincipal, entityId: string) {
    await this.get(entityId, actor);
    return { items: (await this.repo.services(entityId)).map((row) => this.moneyRow(row)) };
  }
  async products(actor: AuthPrincipal, entityId: string) {
    await this.get(entityId, actor);
    return { items: (await this.repo.products(entityId)).map((row) => this.moneyRow(row)) };
  }
  async addService(
    actor: AuthPrincipal,
    entityId: string,
    data: {
      name: string;
      description: string;
      amount: string;
      currency: 'USD' | 'ZWG';
      durationMin?: number;
      capacity?: number;
    }
  ) {
    await this.assertCanManage(actor, entityId);
    return this.moneyRow(
      await this.repo.createService(entityId, { ...data, amount: BigInt(data.amount) })
    );
  }
  async addProduct(
    actor: AuthPrincipal,
    entityId: string,
    data: {
      name: string;
      description: string;
      category: string;
      amount: string;
      currency: 'USD' | 'ZWG';
      quantity: number;
    }
  ) {
    await this.assertCanManage(actor, entityId);
    return this.moneyRow(
      await this.repo.createProduct(entityId, { ...data, amount: BigInt(data.amount) })
    );
  }
  async myAffiliations(actor: AuthPrincipal) {
    if (actor.role === Role.entity_admin) {
      if (!actor.entityId) throw new ForbiddenException();
      return { items: await this.repo.pendingAffiliationsForEntity(actor.entityId) };
    }
    if (actor.role !== Role.doctor_allied_health && actor.role !== Role.nurse)
      throw new ForbiddenException();
    return { items: await this.repo.affiliationsForProvider(actor.userId) };
  }
  async invite(
    actor: AuthPrincipal,
    entityId: string,
    input: { targetType: 'entity' | 'provider'; targetId: string; type?: string }
  ) {
    await this.assertCanManage(actor, entityId);
    const type = input.type ?? 'partner';
    if (!this.affiliationTypes.has(type))
      throw new BadRequestException('Affiliation type is not registered');
    if (input.targetType === 'entity') {
      if (input.targetId === entityId || !(await this.repo.entity(input.targetId)))
        throw new BadRequestException('Target entity is unavailable');
      return this.repo.inviteEntity(entityId, actor.userId, input.targetId, type);
    }
    return this.repo.inviteProvider(entityId, actor.userId, input.targetId, type);
  }
  async inviteStaff(
    actor: AuthPrincipal,
    entityId: string,
    userId: string,
    role: 'admin' | 'staff'
  ) {
    await this.assertCanManage(actor, entityId);
    if (!(await this.repo.entity(entityId))) throw new NotFoundException('Entity not found');
    return this.repo.inviteMember(entityId, userId, role);
  }
  async acceptStaff(actor: AuthPrincipal, memberId: string) {
    const member = await this.repo.acceptMember(memberId, actor.userId);
    if (!member) throw new NotFoundException('Staff invitation not found');
    return member;
  }
  async revokeStaff(actor: AuthPrincipal, entityId: string, memberId: string) {
    await this.assertCanManage(actor, entityId);
    const member = await this.repo.revokeMember(entityId, memberId);
    if (!member) throw new NotFoundException('Staff member not found');
    return member;
  }
  async respond(actor: AuthPrincipal, id: string, action: 'accept' | 'decline') {
    const affiliation = await this.repo.affiliation(id);
    if (!affiliation) throw new NotFoundException('Affiliation not found');
    const target = affiliation.targetEntityId
      ? actor.role === Role.entity_admin && actor.entityId === affiliation.targetEntityId
      : actor.userId === affiliation.targetUserId;
    if (!target) throw new ForbiddenException('Affiliation access denied');
    this.affiliations.forType(affiliation.type);
    if (affiliation.status !== 'pending')
      throw new BadRequestException('Affiliation is already resolved');
    return this.repo.updateAffiliation(id, action === 'accept' ? 'active' : 'declined');
  }
  async revoke(actor: AuthPrincipal, id: string) {
    const affiliation = await this.repo.affiliation(id);
    if (!affiliation) throw new NotFoundException('Affiliation not found');
    await this.assertCanManage(actor, affiliation.sourceEntityId);
    return this.repo.updateAffiliation(id, 'revoked');
  }
  async linkPharmacyVerification(actor: AuthPrincipal, entityId: string, submissionId: string) {
    await this.assertCanManage(actor, entityId);
    const entity = await this.repo.entity(entityId);
    if (!entity || !['clinic', 'hospital'].includes(entity.type))
      throw new NotFoundException('Facility not found');
    const submission = await this.verification.entityPharmacySubmission(actor.userId, submissionId);
    if (submission.status !== 'submitted')
      throw new BadRequestException('Submit the pharmacy licence verification first');
    transitionPharmacyDepartment(entity.pharmacyDepartmentStatus, 'submit');
    return this.repo.linkPharmacyVerification(entityId, actor.userId, submissionId);
  }
  async revokePharmacyDepartment(actor: AuthPrincipal, entityId: string) {
    if (actor.role !== Role.platform_admin) throw new ForbiddenException();
    const entity = await this.repo.entity(entityId);
    if (!entity) throw new NotFoundException('Entity not found');
    transitionPharmacyDepartment(entity.pharmacyDepartmentStatus, 'revoke');
    await this.repo.revokePharmacyDepartment(entityId, actor.userId);
    return { entityId, status: 'revoked' };
  }
}
