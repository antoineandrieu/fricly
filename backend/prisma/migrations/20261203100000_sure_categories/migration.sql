ALTER TABLE "Transaction" ADD COLUMN "merchantCategoryCode" TEXT;
ALTER TABLE "Transaction" ADD COLUMN "bankTransactionCode" TEXT;
ALTER TABLE "Transaction" ADD COLUMN "categorySource" TEXT;

CREATE TABLE "CategoryRule" (
    "id" TEXT NOT NULL,
    "householdId" TEXT NOT NULL,
    "merchantKey" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CategoryRule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CategoryRule_householdId_merchantKey_key" ON "CategoryRule"("householdId", "merchantKey");

ALTER TABLE "CategoryRule" ADD CONSTRAINT "CategoryRule_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CategoryRule" ADD CONSTRAINT "CategoryRule_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "Category" ("id", "name", "icon", "color", "type", "isDefault", "createdAt")
SELECT gen_random_uuid()::text, 'Logement', '🏠', '#0ea5e9', 'DEBIT', true, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Category" WHERE "name" = 'Logement');

INSERT INTO "Category" ("id", "name", "icon", "color", "type", "isDefault", "createdAt")
SELECT gen_random_uuid()::text, 'Impôts', '🏛️', '#64748b', 'DEBIT', true, CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Category" WHERE "name" = 'Impôts');
