export function canManageEntity(
  principal: { role: string; entityId: string | null },
  entityId: string
): boolean {
  return principal.role === 'entity_admin' && principal.entityId === entityId;
}
