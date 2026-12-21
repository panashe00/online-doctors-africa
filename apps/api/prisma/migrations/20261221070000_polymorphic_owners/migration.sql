BEGIN;
CREATE TYPE "LedgerOwnerType" AS ENUM ('user', 'entity', 'platform');

-- Preserve account IDs and all journal lines. Provider accounts previously used profile IDs.
-- Refuse ambiguous consolidation so an operator can reconcile it with compensating entries.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM ledger_accounts a
    LEFT JOIN provider_profiles p ON p.id::text = a."ownerKey"
    WHERE a.type::text IN ('provider_pending', 'provider_available') AND p.id IS NULL
  ) THEN RAISE EXCEPTION 'Provider ledger account has no matching profile'; END IF;
  IF EXISTS (
    SELECT 1 FROM ledger_accounts a
    LEFT JOIN provider_profiles p ON p.id::text = a."ownerKey"
    GROUP BY CASE WHEN a.type::text IN ('provider_pending', 'provider_available')
      THEN p."userId"::text ELSE a."ownerKey" END, a.type, a.currency
    HAVING count(*) > 1
  ) THEN RAISE EXCEPTION 'Provider accounts require reconciliation before owner migration'; END IF;
END;
$$;

ALTER TABLE ledger_accounts DISABLE TRIGGER account_immutable;
ALTER TABLE ledger_accounts ADD COLUMN owner_type "LedgerOwnerType";
ALTER TABLE ledger_accounts ADD COLUMN owner_id TEXT;
UPDATE ledger_accounts a SET
  owner_type = CASE WHEN a.type::text IN ('patient_wallet', 'provider_pending', 'provider_available')
    THEN 'user'::"LedgerOwnerType" ELSE 'platform'::"LedgerOwnerType" END,
  owner_id = CASE WHEN a.type::text IN ('provider_pending', 'provider_available')
    THEN (SELECT p."userId"::text FROM provider_profiles p WHERE p.id::text = a."ownerKey")
    ELSE a."ownerKey" END;
ALTER TABLE ledger_accounts ALTER COLUMN owner_type SET NOT NULL;
ALTER TABLE ledger_accounts ALTER COLUMN owner_id SET NOT NULL;
DROP INDEX "ledger_accounts_ownerKey_type_currency_key";
ALTER TABLE ledger_accounts DROP COLUMN "ownerKey";
CREATE UNIQUE INDEX "ledger_accounts_owner_type_owner_id_type_currency_key"
  ON ledger_accounts(owner_type, owner_id, type, currency);
ALTER TABLE ledger_accounts ADD CONSTRAINT ledger_account_owner_kind CHECK (
  (owner_type = 'user' AND type::text IN ('patient_wallet', 'provider_pending', 'provider_available')) OR
  (owner_type = 'entity' AND type::text IN ('entity_pending', 'entity_available')) OR
  (owner_type = 'platform' AND type::text IN ('platform_revenue', 'gateway_clearing', 'platform_adjustment', 'platform_deferred'))
);
ALTER TABLE ledger_accounts ENABLE TRIGGER account_immutable;
COMMIT;
