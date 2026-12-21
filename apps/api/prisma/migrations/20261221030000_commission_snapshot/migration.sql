ALTER TABLE ledger_earnings ADD COLUMN "commissionBps" INTEGER;
ALTER TABLE ledger_earnings ADD CONSTRAINT earning_basis_points
  CHECK ("commissionBps" BETWEEN 0 AND 10000);
