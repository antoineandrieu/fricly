BEGIN;

-- Persist family roles, invitations, guardians and explicit account access.
CREATE TYPE "HouseholdRole" AS ENUM ('ADMIN', 'MEMBER', 'VIEWER', 'CHILD');
CREATE TYPE "AccountAccessRole" AS ENUM ('OWNER', 'VIEWER');

ALTER TABLE "HouseholdMember" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "HouseholdMember"
  ALTER COLUMN "role" TYPE "HouseholdRole"
  USING (
    CASE "role"::text
      WHEN 'ADMIN' THEN 'ADMIN'
      WHEN 'VIEWER' THEN 'VIEWER'
      WHEN 'CHILD' THEN 'CHILD'
      ELSE 'MEMBER'
    END
  )::"HouseholdRole";
ALTER TABLE "HouseholdMember" ALTER COLUMN "role" SET DEFAULT 'MEMBER';

CREATE TABLE "AccountAccess" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "accountId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" "AccountAccessRole" NOT NULL DEFAULT 'VIEWER',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "AccountAccess_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ChildGuardian" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "householdId" TEXT NOT NULL,
  "childUserId" TEXT NOT NULL,
  "guardianUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ChildGuardian_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "HouseholdInvite" (
  "id" TEXT NOT NULL DEFAULT gen_random_uuid(),
  "householdId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "role" "HouseholdRole" NOT NULL DEFAULT 'MEMBER',
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "HouseholdInvite_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "AccountAccess" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "ChildGuardian" ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "HouseholdInvite" ALTER COLUMN "id" DROP DEFAULT;

CREATE UNIQUE INDEX "AccountAccess_accountId_userId_key" ON "AccountAccess"("accountId", "userId");
CREATE INDEX "AccountAccess_userId_accountId_idx" ON "AccountAccess"("userId", "accountId");
CREATE UNIQUE INDEX "ChildGuardian_householdId_childUserId_guardianUserId_key" ON "ChildGuardian"("householdId", "childUserId", "guardianUserId");
CREATE INDEX "ChildGuardian_guardianUserId_householdId_idx" ON "ChildGuardian"("guardianUserId", "householdId");
CREATE UNIQUE INDEX "HouseholdInvite_tokenHash_key" ON "HouseholdInvite"("tokenHash");
CREATE INDEX "HouseholdInvite_householdId_expiresAt_idx" ON "HouseholdInvite"("householdId", "expiresAt");

ALTER TABLE "AccountAccess" ADD CONSTRAINT "AccountAccess_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AccountAccess" ADD CONSTRAINT "AccountAccess_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChildGuardian" ADD CONSTRAINT "ChildGuardian_householdId_fkey"
  FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChildGuardian" ADD CONSTRAINT "ChildGuardian_childUserId_fkey"
  FOREIGN KEY ("childUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChildGuardian" ADD CONSTRAINT "ChildGuardian_guardianUserId_fkey"
  FOREIGN KEY ("guardianUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HouseholdInvite" ADD CONSTRAINT "HouseholdInvite_householdId_fkey"
  FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Account" AS account
    WHERE NOT EXISTS (
      SELECT 1
      FROM "HouseholdMember" AS member
      WHERE member."householdId" = account."householdId"
        AND member."role" = 'ADMIN'
    )
  ) THEN
    RAISE EXCEPTION 'Cannot backfill AccountAccess: every legacy account requires an ADMIN household membership';
  END IF;
END $$;

INSERT INTO "AccountAccess" ("id", "accountId", "userId", "role", "createdAt", "updatedAt")
SELECT gen_random_uuid(), account."id", admin."userId", 'OWNER', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Account" AS account
CROSS JOIN LATERAL (
  SELECT member."userId"
  FROM "HouseholdMember" AS member
  WHERE member."householdId" = account."householdId"
    AND member."role" = 'ADMIN'
  ORDER BY member."joinedAt" ASC, member."id" ASC
  LIMIT 1
) AS admin;

COMMIT;
