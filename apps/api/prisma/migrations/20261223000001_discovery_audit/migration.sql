CREATE TABLE discovery_writes (
  "actorId" uuid NOT NULL, key text NOT NULL, fingerprint text NOT NULL,
  response jsonb NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("actorId", key)
);
CREATE TABLE discovery_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "actorId" uuid NOT NULL,
  "profileId" uuid NOT NULL, action text NOT NULL, "createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX discovery_audit_profile_idx ON discovery_audit ("profileId", "createdAt");
