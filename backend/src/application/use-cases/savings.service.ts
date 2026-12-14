import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { savedAmount, savingsMovements } from '../../domain/services/savings-detector';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class SavingsService {
  constructor(private prisma: PrismaService) {}

  async get(householdId: string, accountWhere: Prisma.AccountWhereInput, viewerId?: string) {
    const [goal, transactions] = await Promise.all([
      this.prisma.savingsGoal.findUnique({ where: { householdId } }),
      this.prisma.transaction.findMany({
        where: { householdId, account: accountWhere },
        include: { account: { select: { type: true } } },
        orderBy: { date: 'desc' },
      }),
    ]);
    const movements = savingsMovements(transactions.map((tx) => ({
      id: tx.id,
      amount: tx.amount,
      date: tx.date,
      description: tx.description,
      merchantName: tx.merchantName,
      accountType: tx.account?.type,
    })));
    const byId = new Map(transactions.map((tx) => [tx.id, tx]));
    const saved = savedAmount(movements);
    const claim = goal && viewerId && saved >= goal.targetAmount
      ? await this.prisma.savingsAchievement.findUnique({ where: { goalId_viewerId: { goalId: goal.id, viewerId } } })
      : null;
    return {
      goal,
      achievement: claim ? { id: claim.id } : null,
      saved: savedAmount(movements),
      transfers: movements.map((movement) => {
        const tx = byId.get(movement.id)!;
        return {
          id: tx.id,
          date: tx.date,
          description: tx.description,
          merchantName: tx.merchantName,
          amount: Math.abs(tx.amount),
          direction: movement.direction,
        };
      }),
    };
  }

  async save(householdId: string, input: { name: string; targetAmount: number }) {
    const name = input.name?.trim();
    if (!name) throw new BadRequestException("Le nom de l'objectif est obligatoire.");
    if (!Number.isFinite(input.targetAmount) || input.targetAmount <= 0) {
      throw new BadRequestException("Le montant de l'objectif est obligatoire.");
    }
    return this.prisma.savingsGoal.upsert({
      where: { householdId },
      create: { householdId, name, targetAmount: input.targetAmount },
      update: { name, targetAmount: input.targetAmount },
    });
  }

  async remove(householdId: string) {
    const goal = await this.prisma.savingsGoal.findUnique({ where: { householdId } });
    if (!goal) throw new NotFoundException('Objectif introuvable.');
    await this.prisma.savingsGoal.delete({ where: { id: goal.id } });
  }
}
