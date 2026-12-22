-- CreateEnum
CREATE TYPE "QueueStatus" AS ENUM ('waiting', 'ready', 'ringing', 'grace', 'in_progress', 'completed', 'interrupted', 'cancelled');

-- CreateEnum
CREATE TYPE "ConsultationFormat" AS ENUM ('video', 'audio', 'chat');

-- CreateTable
CREATE TABLE "queue_entries" (
    "id" UUID NOT NULL,
    "doctorId" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "format" "ConsultationFormat" NOT NULL,
    "status" "QueueStatus" NOT NULL,
    "currency" "LedgerCurrency" NOT NULL,
    "minorUnits" BIGINT NOT NULL,
    "holdId" UUID NOT NULL,
    "earningId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deadline" TIMESTAMP(3),
    "attempt" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "queue_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultations" (
    "id" UUID NOT NULL,
    "queueEntryId" UUID NOT NULL,
    "status" "QueueStatus" NOT NULL,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "consultations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultation_events" (
    "id" UUID NOT NULL,
    "queueEntryId" UUID NOT NULL,
    "consultationId" UUID,
    "actorId" UUID,
    "fromStatus" "QueueStatus",
    "toStatus" "QueueStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consultation_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "call_sessions" (
    "id" UUID NOT NULL,
    "consultationId" UUID NOT NULL,
    "attempt" INTEGER NOT NULL,
    "roomRef" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "call_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "queue_writes" (
    "actorId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "response" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "queue_writes_pkey" PRIMARY KEY ("actorId","key")
);

-- CreateIndex
CREATE UNIQUE INDEX "queue_entries_holdId_key" ON "queue_entries"("holdId");

-- CreateIndex
CREATE UNIQUE INDEX "queue_entries_earningId_key" ON "queue_entries"("earningId");

-- CreateIndex
CREATE INDEX "queue_entries_doctorId_status_createdAt_id_idx" ON "queue_entries"("doctorId", "status", "createdAt", "id");

-- CreateIndex
CREATE INDEX "queue_entries_patientId_createdAt_idx" ON "queue_entries"("patientId", "createdAt");

-- CreateIndex
CREATE INDEX "queue_entries_status_deadline_idx" ON "queue_entries"("status", "deadline");

-- CreateIndex
CREATE UNIQUE INDEX "consultations_queueEntryId_key" ON "consultations"("queueEntryId");

-- CreateIndex
CREATE INDEX "consultation_events_queueEntryId_createdAt_idx" ON "consultation_events"("queueEntryId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "call_sessions_consultationId_attempt_key" ON "call_sessions"("consultationId", "attempt");

-- AddForeignKey
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_queueEntryId_fkey" FOREIGN KEY ("queueEntryId") REFERENCES "queue_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_events" ADD CONSTRAINT "consultation_events_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "consultations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "call_sessions" ADD CONSTRAINT "call_sessions_consultationId_fkey" FOREIGN KEY ("consultationId") REFERENCES "consultations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE queue_entries ADD CONSTRAINT queue_doctor_fk FOREIGN KEY ("doctorId") REFERENCES provider_profiles(id);
ALTER TABLE queue_entries ADD CONSTRAINT queue_patient_fk FOREIGN KEY ("patientId") REFERENCES users(id);
ALTER TABLE queue_entries ADD CONSTRAINT queue_hold_fk FOREIGN KEY ("holdId") REFERENCES holds(id);
ALTER TABLE queue_entries ADD CONSTRAINT queue_earning_fk FOREIGN KEY ("earningId") REFERENCES ledger_earnings(id);
ALTER TABLE consultation_events ADD CONSTRAINT event_queue_fk FOREIGN KEY ("queueEntryId") REFERENCES queue_entries(id);
ALTER TABLE queue_entries ADD CONSTRAINT queue_amount_positive CHECK ("minorUnits" > 0);
CREATE UNIQUE INDEX queue_one_active_patient ON queue_entries ("patientId")
  WHERE status IN ('waiting','ready','ringing','grace','in_progress');
CREATE UNIQUE INDEX queue_one_active_call ON queue_entries ("doctorId")
  WHERE status IN ('ringing','grace','in_progress');
CREATE FUNCTION consultation_event_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Consultation events are append-only' USING ERRCODE = '55000';
END;
$$;
CREATE TRIGGER consultation_event_immutable BEFORE UPDATE OR DELETE ON consultation_events
FOR EACH ROW EXECUTE FUNCTION consultation_event_immutable();
