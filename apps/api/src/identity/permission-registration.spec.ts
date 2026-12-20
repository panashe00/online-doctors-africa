import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { PermissionRegistry, PERMISSION_RULES } from './permissions';

@Module({
  providers: [{ provide: PERMISSION_RULES, useValue: [{ permission: 'one', allows: () => true }] }],
})
class FirstRules {}
@Module({
  providers: [{ provide: PERMISSION_RULES, useValue: [{ permission: 'two', allows: () => true }] }],
})
class SecondRules {}

it('discovers permission rules registered by independent modules', async () => {
  const module = await Test.createTestingModule({
    imports: [DiscoveryModule, FirstRules, SecondRules],
    providers: [PermissionRegistry, { provide: PERMISSION_RULES, useValue: [] }],
  }).compile();
  const registry = module.get(PermissionRegistry);
  const principal = { userId: 'u', sessionId: 's', role: Role.patient, entityId: null };
  expect(registry.allows('one', principal)).toBe(true);
  expect(registry.allows('two', principal)).toBe(true);
  await module.close();
});
