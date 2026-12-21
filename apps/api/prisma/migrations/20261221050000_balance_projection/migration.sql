BEGIN;
CREATE TABLE account_balances (
  "accountId" UUID PRIMARY KEY REFERENCES ledger_accounts(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  balance BIGINT NOT NULL DEFAULT 0
);
INSERT INTO account_balances ("accountId", balance) SELECT id, balance FROM ledger_accounts;
ALTER TABLE ledger_accounts DROP COLUMN balance;
DROP TRIGGER account_identity_immutable ON ledger_accounts;
CREATE TRIGGER account_immutable BEFORE UPDATE OR DELETE ON ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION ledger_immutable();

CREATE FUNCTION ledger_create_balance() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO account_balances ("accountId", balance) VALUES (NEW.id, 0);
  RETURN NEW;
END;
$$;
CREATE TRIGGER account_balance_create AFTER INSERT ON ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION ledger_create_balance();

CREATE FUNCTION ledger_check_balance_projection() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_type "LedgerAccountType";
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Balance projections cannot be deleted' USING ERRCODE = '55000';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."accountId" <> OLD."accountId" THEN
    RAISE EXCEPTION 'Balance projection identity is immutable' USING ERRCODE = '55000';
  END IF;
  SELECT type INTO account_type FROM ledger_accounts WHERE id = NEW."accountId";
  IF NEW.balance < 0 AND account_type NOT IN ('gateway_clearing', 'platform_adjustment') THEN
    RAISE EXCEPTION 'Protected balance cannot be negative' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER balance_projection_guard BEFORE INSERT OR UPDATE OR DELETE ON account_balances
  FOR EACH ROW EXECUTE FUNCTION ledger_check_balance_projection();
COMMIT;
