-- One row per signed-in device. Existing sign-ins are carried over.
CREATE TABLE "Session" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenDigest" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Session_tokenDigest_key" ON "Session"("tokenDigest");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "Session" ("id", "userId", "tokenDigest", "expiresAt")
SELECT "id", "id", "refreshTokenDigest", "refreshTokenExpiresAt" FROM "User"
WHERE "refreshTokenDigest" IS NOT NULL AND "refreshTokenExpiresAt" IS NOT NULL;

DROP INDEX "User_refreshTokenDigest_key";
ALTER TABLE "User" DROP COLUMN "refreshTokenDigest", DROP COLUMN "refreshTokenExpiresAt";
