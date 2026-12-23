-- CreateTable
CREATE TABLE "encounters" (
    "id" UUID NOT NULL,
    "consultationId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "doctorProfileId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "encounters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinical_notes" (
    "id" UUID NOT NULL,
    "encounterId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinical_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vitals" (
    "id" UUID NOT NULL,
    "encounterId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vitals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL,
    "encounterId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "objectKey" TEXT NOT NULL,
    "metadata" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "access_grants" (
    "id" UUID NOT NULL,
    "encounterId" UUID NOT NULL,
    "nurseId" UUID NOT NULL,
    "grantedBy" UUID NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "access_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ehr_audit_log" (
    "id" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "patientId" UUID,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "targetId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ehr_audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formulary_items" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "formulary_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescriptions" (
    "id" UUID NOT NULL,
    "encounterId" UUID NOT NULL,
    "prescriberId" UUID NOT NULL,
    "instructions" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prescriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "prescription_items" (
    "id" UUID NOT NULL,
    "prescriptionId" UUID NOT NULL,
    "formularyItemId" UUID NOT NULL,
    "instructions" TEXT NOT NULL,

    CONSTRAINT "prescription_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pharmacy_quotes" (
    "id" UUID NOT NULL,
    "prescriptionId" UUID NOT NULL,
    "pharmacyId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pharmacy_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ehr_write_requests" (
    "actorId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "referenceId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ehr_write_requests_pkey" PRIMARY KEY ("actorId","key")
);

-- CreateIndex
CREATE UNIQUE INDEX "encounters_consultationId_key" ON "encounters"("consultationId");

-- CreateIndex
CREATE INDEX "encounters_patientId_createdAt_idx" ON "encounters"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "encounters_doctorProfileId_patientId_idx" ON "encounters"("doctorProfileId", "patientId");

-- CreateIndex
CREATE INDEX "clinical_notes_encounterId_createdAt_idx" ON "clinical_notes"("encounterId", "createdAt");

-- CreateIndex
CREATE INDEX "vitals_encounterId_createdAt_idx" ON "vitals"("encounterId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "attachments_objectKey_key" ON "attachments"("objectKey");

-- CreateIndex
CREATE INDEX "attachments_encounterId_createdAt_idx" ON "attachments"("encounterId", "createdAt");

-- CreateIndex
CREATE INDEX "access_grants_nurseId_idx" ON "access_grants"("nurseId");

-- CreateIndex
CREATE UNIQUE INDEX "access_grants_encounterId_nurseId_key" ON "access_grants"("encounterId", "nurseId");

-- CreateIndex
CREATE INDEX "ehr_audit_log_patientId_createdAt_idx" ON "ehr_audit_log"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "ehr_audit_log_actorId_createdAt_idx" ON "ehr_audit_log"("actorId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "formulary_items_code_key" ON "formulary_items"("code");

-- CreateIndex
CREATE INDEX "formulary_items_name_idx" ON "formulary_items"("name");

-- CreateIndex
CREATE INDEX "prescriptions_encounterId_createdAt_idx" ON "prescriptions"("encounterId", "createdAt");

-- CreateIndex
CREATE INDEX "prescription_items_prescriptionId_idx" ON "prescription_items"("prescriptionId");

-- CreateIndex
CREATE INDEX "pharmacy_quotes_prescriptionId_idx" ON "pharmacy_quotes"("prescriptionId");

-- AddForeignKey
ALTER TABLE "clinical_notes" ADD CONSTRAINT "clinical_notes_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vitals" ADD CONSTRAINT "vitals_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "access_grants" ADD CONSTRAINT "access_grants_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "encounters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescription_items" ADD CONSTRAINT "prescription_items_formularyItemId_fkey" FOREIGN KEY ("formularyItemId") REFERENCES "formulary_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pharmacy_quotes" ADD CONSTRAINT "pharmacy_quotes_prescriptionId_fkey" FOREIGN KEY ("prescriptionId") REFERENCES "prescriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE FUNCTION reject_ehr_audit_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'EHR audit log is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ehr_audit_immutable
BEFORE UPDATE OR DELETE OR TRUNCATE ON ehr_audit_log
FOR EACH STATEMENT EXECUTE FUNCTION reject_ehr_audit_mutation();
