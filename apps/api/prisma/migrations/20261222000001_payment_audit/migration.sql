-- CreateTable
CREATE TABLE "payment_audit" (
    "id" UUID NOT NULL,
    "actor" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "reference" UUID NOT NULL,
    "key" TEXT,
    "fingerprint" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_audit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_audit_reference_createdAt_idx" ON "payment_audit"("reference", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "payment_audit_actor_key_key" ON "payment_audit"("actor", "key");


CREATE FUNCTION payment_audit_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Payment audit is append-only';
END;
$$;
CREATE TRIGGER payment_audit_immutable BEFORE UPDATE OR DELETE ON payment_audit
FOR EACH ROW EXECUTE FUNCTION payment_audit_immutable();
