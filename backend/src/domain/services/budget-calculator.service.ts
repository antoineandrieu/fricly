import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export interface BudgetStatus {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  budgetAmount: number;
  spent: number;
  remaining: number;
  percentage: number;
  isOverBudget: boolean;
}

@Injectable()
export class BudgetCalculatorService {
  constructor(private prisma: PrismaService) {}

  async calculateBudgetStatus(householdId: string, month?: Date, accountWhere?: Prisma.AccountWhereInput): Promise<BudgetStatus[]> {
    const targetMonth = month || new Date();
    const startOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
    const endOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0);

    const budgets = await this.prisma.budget.findMany({
      where: {
        householdId,
        isActive: true,
        startDate: { lte: endOfMonth },
        OR: [{ endDate: null }, { endDate: { gte: startOfMonth } }],
      },
      include: { category: true },
    });

    const transactions = await this.prisma.transaction.findMany({
      where: {
        householdId,
        ...(accountWhere ? { account: accountWhere } : {}),
        date: { gte: startOfMonth, lte: endOfMonth },
        amount: { lt: 0 },
      },
    });

    const spendingByCategory = new Map<string, number>();
    for (const tx of transactions) {
      const current = spendingByCategory.get(tx.categoryId || '') || 0;
      spendingByCategory.set(tx.categoryId || '', current + Math.abs(tx.amount));
    }

    return budgets.map(budget => {
      const spent = spendingByCategory.get(budget.categoryId) || 0;
      const remaining = budget.amount - spent;
      const percentage = (spent / budget.amount) * 100;

      return {
        budgetId: budget.id,
        categoryId: budget.categoryId,
        categoryName: budget.category.name,
        budgetAmount: budget.amount,
        spent,
        remaining,
        percentage: Math.min(percentage, 100),
        isOverBudget: spent > budget.amount,
      };
    });
  }

  async getOverallBudgetHealth(householdId: string, month?: Date, accountWhere?: Prisma.AccountWhereInput): Promise<{
    totalBudgeted: number;
    totalSpent: number;
    healthScore: number;
    alerts: string[];
  }> {
    const statuses = await this.calculateBudgetStatus(householdId, month, accountWhere);
    
    const totalBudgeted = statuses.reduce((sum, s) => sum + s.budgetAmount, 0);
    const totalSpent = statuses.reduce((sum, s) => sum + s.spent, 0);
    
    let healthScore = 100;
    const alerts: string[] = [];
    
    for (const status of statuses) {
      if (status.percentage >= 100) {
        healthScore -= 20;
        alerts.push(`Over budget: ${status.categoryName}`);
      } else if (status.percentage >= 80) {
        healthScore -= 5;
        alerts.push(`Near limit: ${status.categoryName} (${status.percentage.toFixed(0)}%)`);
      }
    }

    return {
      totalBudgeted,
      totalSpent,
      healthScore: Math.max(healthScore, 0),
      alerts,
    };
  }
}