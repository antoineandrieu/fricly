import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { savedAmount, savingsMovements } from '../../domain/services/savings-detector';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AccessService } from './access.service';

type Db = Prisma.TransactionClient;

@Injectable()
export class SavingsMilestoneService {
  constructor(private prisma: PrismaService, private access: AccessService) {}

  /** Runs a financial write and records, per authorized viewer, a confirmed crossing of the goal. */
  async capture<T>(householdId: string, mutate: (db: Db) => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.$transaction(async (db) => {
          const goal = await db.savingsGoal.findUnique({ where: { householdId } });
          if (!goal) return mutate(db);
          const members = await db.householdMember.findMany({ where: { householdId }, select: { userId: true } });
          const before = await this.totals(db, householdId, members.map((member) => member.userId));
          const result = await mutate(db);
          const after = await this.totals(db, householdId, members.map((member) => member.userId));
          const crossed = [...after].filter(([userId, saved]) => (before.get(userId) ?? 0) < goal.targetAmount && saved >= goal.targetAmount).map(([viewerId]) => ({ goalId: goal.id, viewerId }));
          if (crossed.length) await db.savingsAchievement.createMany({ data: crossed, skipDuplicates: true });
          return result;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      } catch (error: any) {
        if (error?.code !== 'P2034' || attempt >= 2) throw error;
      }
    }
  }

  private async totals(db: Db, householdId: string, userIds: string[]) {
    const result = new Map<string, number>();
    for (const userId of userIds) {
      const rows = await db.transaction.findMany({
        where: { householdId, account: this.access.accessibleAccountWhere(userId, householdId) },
        include: { account: { select: { type: true } } },
      });
      result.set(userId, savedAmount(savingsMovements(rows.map((tx) => ({ id: tx.id, amount: tx.amount, date: tx.date, description: tx.description, merchantName: tx.merchantName, accountType: tx.account?.type })))));
    }
    return result;
  }
}
