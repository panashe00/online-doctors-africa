-- CreateEnum
CREATE TYPE "VerificationStatus" AS ENUM ('draft', 'submitted', 'needs_info', 'approved', 'rejected');

-- CreateTable
CREATE TABLE "provider_types" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,

    CONSTRAINT "provider_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_requirement_sets" (
    "id" UUID NOT NULL,
    "providerTypeId" TEXT NOT NULL,
    "fields" JSONB NOT NULL,
    "documents" JSONB NOT NULL,
    "recommendPrescribe" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "verification_requirement_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provider_profiles" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "providerTypeId" TEXT NOT NULL,
    "canPrescribe" BOOLEAN NOT NULL DEFAULT false,
    "canRequestLabs" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "provider_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_submissions" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "status" "VerificationStatus" NOT NULL DEFAULT 'draft',
    "values" JSONB NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_documents" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "requirementKey" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "complete" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "verification_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_events" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_requests" (
    "actorId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "response" JSONB NOT NULL,

    CONSTRAINT "verification_requests_pkey" PRIMARY KEY ("actorId","key")
);

-- CreateIndex
CREATE UNIQUE INDEX "verification_requirement_sets_providerTypeId_key" ON "verification_requirement_sets"("providerTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "provider_profiles_userId_providerTypeId_key" ON "provider_profiles"("userId", "providerTypeId");

-- CreateIndex
CREATE UNIQUE INDEX "verification_submissions_profileId_key" ON "verification_submissions"("profileId");

-- CreateIndex
CREATE INDEX "verification_submissions_status_updatedAt_idx" ON "verification_submissions"("status", "updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "verification_documents_objectKey_key" ON "verification_documents"("objectKey");

-- CreateIndex
CREATE UNIQUE INDEX "verification_documents_submissionId_requirementKey_key" ON "verification_documents"("submissionId", "requirementKey");

-- CreateIndex
CREATE INDEX "verification_events_profileId_createdAt_idx" ON "verification_events"("profileId", "createdAt");

-- AddForeignKey
ALTER TABLE "verification_requirement_sets" ADD CONSTRAINT "verification_requirement_sets_providerTypeId_fkey" FOREIGN KEY ("providerTypeId") REFERENCES "provider_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provider_profiles" ADD CONSTRAINT "provider_profiles_providerTypeId_fkey" FOREIGN KEY ("providerTypeId") REFERENCES "provider_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_submissions" ADD CONSTRAINT "verification_submissions_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "provider_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_documents" ADD CONSTRAINT "verification_documents_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "verification_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE FUNCTION prevent_verification_event_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'verification_events is append-only';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER verification_events_append_only
BEFORE UPDATE OR DELETE ON verification_events
FOR EACH ROW EXECUTE FUNCTION prevent_verification_event_mutation();
