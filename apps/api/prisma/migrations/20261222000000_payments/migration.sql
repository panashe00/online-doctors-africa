-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('created', 'pending', 'requires_confirmation', 'succeeded', 'failed', 'cancelled', 'expired');

-- CreateTable
CREATE TABLE "payment_intents" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "currency" "LedgerCurrency" NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'created',
    "method" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_intents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_attempts" (
    "id" UUID NOT NULL,
    "intentId" UUID NOT NULL,
    "orderReference" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "scenario" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_events" (
    "id" UUID NOT NULL,
    "provider" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "orderReference" UUID,
    "rawPayload" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_method_configs" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "labelKey" TEXT NOT NULL,
    "fields" JSONB NOT NULL,
    "flow" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "payment_method_configs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "payment_intents_status_expiresAt_idx" ON "payment_intents"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "payment_intents_ownerId_idempotencyKey_key" ON "payment_intents"("ownerId", "idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "payment_attempts_orderReference_key" ON "payment_attempts"("orderReference");

-- CreateIndex
CREATE INDEX "payment_attempts_intentId_idx" ON "payment_attempts"("intentId");

-- CreateIndex
CREATE INDEX "webhook_events_orderReference_idx" ON "webhook_events"("orderReference");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_events_provider_eventKey_key" ON "webhook_events"("provider", "eventKey");

-- AddForeignKey
ALTER TABLE "payment_attempts" ADD CONSTRAINT "payment_attempts_intentId_fkey" FOREIGN KEY ("intentId") REFERENCES "payment_intents"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE payment_intents ADD CONSTRAINT payment_amount_positive CHECK (amount > 0);
ALTER TABLE payment_method_configs ADD CONSTRAINT payment_method_flow CHECK (flow IN ('single', 'confirm'));
