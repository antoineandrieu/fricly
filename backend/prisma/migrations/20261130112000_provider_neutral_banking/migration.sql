-- Provider-neutral banking synchronization.
ALTER TABLE "BankConnection"
  ADD COLUMN "provider" TEXT NOT NULL DEFAULT 'mock',
  ADD COLUMN "providerConnectionId" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "consentExpiresAt" TIMESTAMP(3);

ALTER TABLE "Account"
  ADD COLUMN "externalId" TEXT NOT NULL DEFAULT '';

-- Existing accounts have no provider identity; retain their current ID as a stable fallback.
UPDATE "Account" SET "externalId" = "id" WHERE "externalId" = '';
ALTER TABLE "Account" ALTER COLUMN "externalId" DROP DEFAULT;

CREATE UNIQUE INDEX "Account_bankConnectionId_externalId_key"
  ON "Account"("bankConnectionId", "externalId");
