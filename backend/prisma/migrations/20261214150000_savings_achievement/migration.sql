-- CreateTable
CREATE TABLE "SavingsAchievement" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "viewerId" TEXT NOT NULL,

    CONSTRAINT "SavingsAchievement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SavingsAchievement_goalId_viewerId_key" ON "SavingsAchievement"("goalId", "viewerId");

-- AddForeignKey
ALTER TABLE "SavingsAchievement" ADD CONSTRAINT "SavingsAchievement_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "SavingsGoal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavingsAchievement" ADD CONSTRAINT "SavingsAchievement_viewerId_fkey" FOREIGN KEY ("viewerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;