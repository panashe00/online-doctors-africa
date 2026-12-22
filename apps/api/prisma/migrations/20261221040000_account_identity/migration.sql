CREATE FUNCTION ledger_protect_account_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR NEW.id <> OLD.id OR NEW."ownerKey" <> OLD."ownerKey"
    OR NEW.type <> OLD.type OR NEW.currency <> OLD.currency OR NEW."createdAt" <> OLD."createdAt" THEN
    RAISE EXCEPTION 'Ledger account identity is immutable' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER account_identity_immutable BEFORE UPDATE OR DELETE ON ledger_accounts
  FOR EACH ROW EXECUTE FUNCTION ledger_protect_account_identity();
