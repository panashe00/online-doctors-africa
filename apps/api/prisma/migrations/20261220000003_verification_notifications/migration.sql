-- CreateTable
CREATE TABLE "verification_notifications" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "status" "VerificationStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "verification_notifications_userId_createdAt_idx" ON "verification_notifications"("userId", "createdAt");

