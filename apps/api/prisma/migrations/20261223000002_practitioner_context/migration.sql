-- Grant the practitioner context to previously approved practitioners.
-- Existing revoked contexts remain revoked.
WITH granted AS (
  INSERT INTO user_roles ("id", "userId", "role", "entityId", "status")
  SELECT gen_random_uuid(), p."userId", 'doctor_allied_health'::"Role", NULL, 'active'::"RoleStatus"
  FROM provider_profiles p
  JOIN verification_submissions s ON s."profileId" = p.id
  WHERE s.status = 'approved'
    AND p."providerTypeId" IN ('doctor', 'psychiatrist', 'physiotherapist', 'nutritionist', 'psychologist')
  ON CONFLICT ("userId", "role", "entityId") DO NOTHING
  RETURNING "userId"
)
INSERT INTO identity_audit (id, "userId", action)
SELECT gen_random_uuid(), "userId", 'role.practitioner.granted' FROM granted;
