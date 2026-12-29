CREATE TYPE "ConsentPurpose" AS ENUM ('terms', 'privacy', 'health_data', 'telemedicine');
CREATE TYPE "ConsentDecision" AS ENUM ('granted', 'withdrawn');
CREATE TYPE "DataSubjectRequestType" AS ENUM ('access', 'correction', 'deletion', 'restriction');
CREATE TYPE "DataSubjectRequestStatus" AS ENUM ('received', 'reviewing', 'fulfilled', 'rejected');

CREATE TABLE "consent_events" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "purpose" "ConsentPurpose" NOT NULL,
  "decision" "ConsentDecision" NOT NULL,
  "noticeVersion" TEXT NOT NULL,
  "noticeText" TEXT NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "consent_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "consent_events_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "consent_events_userId_purpose_createdAt_idx" ON "consent_events"("userId", "purpose", "createdAt");

CREATE TABLE "data_subject_requests" (
  "id" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "type" "DataSubjectRequestType" NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "data_subject_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "data_subject_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "data_subject_requests_userId_createdAt_idx" ON "data_subject_requests"("userId", "createdAt");

CREATE TABLE "data_subject_request_events" (
  "id" UUID NOT NULL,
  "requestId" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "status" "DataSubjectRequestStatus" NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "data_subject_request_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "data_subject_request_events_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "data_subject_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "data_subject_request_events_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "data_subject_request_events_requestId_createdAt_idx" ON "data_subject_request_events"("requestId", "createdAt");
CREATE INDEX "data_subject_request_events_status_createdAt_idx" ON "data_subject_request_events"("status", "createdAt");

CREATE TABLE "privacy_audit" (
  "id" UUID NOT NULL,
  "actorId" UUID NOT NULL,
  "action" TEXT NOT NULL,
  "subjectId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "privacy_audit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "privacy_audit_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "privacy_audit_subjectId_createdAt_idx" ON "privacy_audit"("subjectId", "createdAt");

CREATE FUNCTION "reject_privacy_history_mutation"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'privacy history is append-only';
END;
$$;
CREATE TRIGGER "consent_events_append_only" BEFORE UPDATE OR DELETE ON "consent_events" FOR EACH ROW EXECUTE FUNCTION "reject_privacy_history_mutation"();
CREATE TRIGGER "data_subject_request_events_append_only" BEFORE UPDATE OR DELETE ON "data_subject_request_events" FOR EACH ROW EXECUTE FUNCTION "reject_privacy_history_mutation"();
CREATE TRIGGER "privacy_audit_append_only" BEFORE UPDATE OR DELETE ON "privacy_audit" FOR EACH ROW EXECUTE FUNCTION "reject_privacy_history_mutation"();

INSERT INTO "data_subject_request_events" ("id", "requestId", "actorId", "status")
SELECT gen_random_uuid(), request."id", request."userId", 'received'::"DataSubjectRequestStatus"
FROM "data_subject_requests" AS request;

