CREATE TABLE "consent_commands" (
  "userId" UUID NOT NULL,
  "key" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "eventId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "consent_commands_pkey" PRIMARY KEY ("userId", "key"),
  CONSTRAINT "consent_commands_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "consent_commands_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "consent_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "consent_commands_eventId_idx" ON "consent_commands"("eventId");
