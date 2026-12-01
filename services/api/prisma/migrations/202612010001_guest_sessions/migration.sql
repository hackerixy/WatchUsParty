ALTER TABLE "User"
  ADD COLUMN "isGuest" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "guestKey" TEXT,
  ADD COLUMN "guestLastSeenAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "User_guestKey_key" ON "User"("guestKey");
CREATE INDEX "User_isGuest_guestLastSeenAt_idx" ON "User"("isGuest", "guestLastSeenAt");
