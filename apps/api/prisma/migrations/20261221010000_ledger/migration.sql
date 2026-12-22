-- CreateEnum
CREATE TYPE "LedgerCurrency" AS ENUM ('USD', 'ZWG');

-- CreateEnum
CREATE TYPE "LedgerAccountType" AS ENUM ('patient_wallet', 'provider_pending', 'provider_available', 'platform_revenue', 'gateway_clearing', 'platform_adjustment');

-- CreateEnum
CREATE TYPE "LedgerHoldStatus" AS ENUM ('active', 'captured', 'released');

-- CreateEnum
CREATE TYPE "LedgerEarningStatus" AS ENUM ('pending', 'finalized', 'cancelled');

-- CreateTable
CREATE TABLE "ledger_accounts" (
    "id" UUID NOT NULL,
    "ownerKey" TEXT NOT NULL,
    "type" "LedgerAccountType" NOT NULL,
    "currency" "LedgerCurrency" NOT NULL,
    "balance" BIGINT NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_entries" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "currency" "LedgerCurrency" NOT NULL,
    "reference" TEXT NOT NULL,
    "createdTx" BIGINT NOT NULL DEFAULT txid_current(),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journal_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_lines" (
    "id" UUID NOT NULL,
    "journalId" UUID NOT NULL,
    "accountId" UUID NOT NULL,
    "currency" "LedgerCurrency" NOT NULL,
    "amount" BIGINT NOT NULL,

    CONSTRAINT "ledger_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holds" (
    "id" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "currency" "LedgerCurrency" NOT NULL,
    "amount" BIGINT NOT NULL,
    "remaining" BIGINT NOT NULL,
    "status" "LedgerHoldStatus" NOT NULL DEFAULT 'active',
    "reference" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "holds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_earnings" (
    "id" UUID NOT NULL,
    "holdId" UUID NOT NULL,
    "providerId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "currency" "LedgerCurrency" NOT NULL,
    "gross" BIGINT NOT NULL,
    "commission" BIGINT NOT NULL,
    "status" "LedgerEarningStatus" NOT NULL DEFAULT 'pending',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_earnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "actor" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "response" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("actor","key")
);

-- CreateTable
CREATE TABLE "commission_policies" (
    "id" TEXT NOT NULL,
    "basisPoints" INTEGER NOT NULL,

    CONSTRAINT "commission_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_audit" (
    "id" UUID NOT NULL,
    "actor" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ledger_accounts_ownerKey_type_currency_key" ON "ledger_accounts"("ownerKey", "type", "currency");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_accounts_id_currency_key" ON "ledger_accounts"("id", "currency");

-- CreateIndex
CREATE INDEX "journal_entries_createdAt_id_idx" ON "journal_entries"("createdAt", "id");

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_id_currency_key" ON "journal_entries"("id", "currency");

-- CreateIndex
CREATE INDEX "ledger_lines_accountId_journalId_idx" ON "ledger_lines"("accountId", "journalId");

-- CreateIndex
CREATE INDEX "ledger_lines_journalId_idx" ON "ledger_lines"("journalId");

-- CreateIndex
CREATE INDEX "holds_patientId_currency_status_idx" ON "holds"("patientId", "currency", "status");

-- CreateIndex
CREATE INDEX "ledger_earnings_providerId_currency_status_idx" ON "ledger_earnings"("providerId", "currency", "status");

-- CreateIndex
CREATE INDEX "ledger_earnings_holdId_idx" ON "ledger_earnings"("holdId");

-- CreateIndex
CREATE INDEX "ledger_audit_createdAt_idx" ON "ledger_audit"("createdAt");

-- AddForeignKey
ALTER TABLE "ledger_lines" ADD CONSTRAINT "ledger_lines_journalId_currency_fkey" FOREIGN KEY ("journalId", "currency") REFERENCES "journal_entries"("id", "currency") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_lines" ADD CONSTRAINT "ledger_lines_accountId_currency_fkey" FOREIGN KEY ("accountId", "currency") REFERENCES "ledger_accounts"("id", "currency") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Journal contents can only be inserted in the transaction that creates the journal.
ALTER TABLE ledger_accounts ADD CONSTRAINT protected_balance_nonnegative
  CHECK (type IN ('gateway_clearing', 'platform_adjustment') OR balance >= 0);
ALTER TABLE ledger_lines ADD CONSTRAINT nonzero_line CHECK (amount <> 0);
ALTER TABLE holds ADD CONSTRAINT valid_hold_amount
  CHECK (amount > 0 AND remaining >= 0 AND remaining <= amount
    AND ((status = 'active' AND remaining > 0) OR (status <> 'active' AND remaining = 0)));
ALTER TABLE ledger_earnings ADD CONSTRAINT valid_earning
  CHECK (gross > 0 AND commission >= 0 AND commission <= gross);
ALTER TABLE commission_policies ADD CONSTRAINT valid_basis_points
  CHECK ("basisPoints" BETWEEN 0 AND 10000);

CREATE FUNCTION ledger_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Ledger records are immutable' USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER journal_immutable BEFORE UPDATE OR DELETE ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_immutable();
CREATE TRIGGER line_immutable BEFORE UPDATE OR DELETE ON ledger_lines
  FOR EACH ROW EXECUTE FUNCTION ledger_immutable();
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON ledger_audit
  FOR EACH ROW EXECUTE FUNCTION ledger_immutable();

CREATE FUNCTION ledger_stamp_transaction() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."createdTx" := txid_current();
  RETURN NEW;
END;
$$;
CREATE TRIGGER journal_transaction BEFORE INSERT ON journal_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_stamp_transaction();

CREATE FUNCTION ledger_check_line_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM journal_entries
    WHERE id = NEW."journalId" AND "createdTx" = txid_current()) THEN
    RAISE EXCEPTION 'Cannot append to a committed journal' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER line_insert_guard BEFORE INSERT ON ledger_lines
  FOR EACH ROW EXECUTE FUNCTION ledger_check_line_insert();

CREATE FUNCTION ledger_check_journal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE line_count bigint; total numeric;
BEGIN
  SELECT count(*), coalesce(sum(amount), 0) INTO line_count, total
    FROM ledger_lines WHERE "journalId" = NEW.id;
  IF line_count < 2 OR total <> 0 THEN
    RAISE EXCEPTION 'Journal must contain balanced lines' USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER journal_balanced AFTER INSERT ON journal_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ledger_check_journal();
