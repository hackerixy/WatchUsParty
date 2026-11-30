CREATE TYPE "PartyVisibility" AS ENUM ('PUBLIC', 'PRIVATE');
CREATE TYPE "PartyRole" AS ENUM ('HOST', 'ADMIN', 'MEMBER');

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "username" VARCHAR(20) NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "acceptedTermsAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

CREATE TABLE "Session" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Session_userId_expiresAt_idx" ON "Session"("userId", "expiresAt");

CREATE TABLE "Party" (
  "id" TEXT NOT NULL,
  "name" VARCHAR(60) NOT NULL,
  "visibility" "PartyVisibility" NOT NULL,
  "inviteCode" VARCHAR(16),
  "hostId" TEXT NOT NULL,
  "locked" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Party_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Party_inviteCode_key" ON "Party"("inviteCode");
CREATE INDEX "Party_visibility_createdAt_idx" ON "Party"("visibility", "createdAt");

CREATE TABLE "PartyMember" (
  "partyId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" "PartyRole" NOT NULL DEFAULT 'MEMBER',
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PartyMember_pkey" PRIMARY KEY ("partyId", "userId")
);
CREATE INDEX "PartyMember_userId_idx" ON "PartyMember"("userId");

CREATE TABLE "ChatMessage" (
  "id" TEXT NOT NULL,
  "partyId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "message" VARCHAR(500) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChatMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ChatMessage_partyId_createdAt_idx" ON "ChatMessage"("partyId", "createdAt");

CREATE TABLE "PlaybackState" (
  "partyId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "action" TEXT NOT NULL,
  "mediaId" TEXT NOT NULL DEFAULT '',
  "positionMs" BIGINT NOT NULL DEFAULT 0,
  "playing" BOOLEAN NOT NULL DEFAULT false,
  "playbackRate" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "serverTimestampMs" BIGINT NOT NULL,
  "changedBy" TEXT NOT NULL,
  CONSTRAINT "PlaybackState_pkey" PRIMARY KEY ("partyId")
);

ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Party" ADD CONSTRAINT "Party_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PartyMember" ADD CONSTRAINT "PartyMember_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PartyMember" ADD CONSTRAINT "PartyMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaybackState" ADD CONSTRAINT "PlaybackState_partyId_fkey" FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE CASCADE ON UPDATE CASCADE;
