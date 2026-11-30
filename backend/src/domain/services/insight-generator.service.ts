import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export interface SpendingInsight {
  type: 'overspending' | 'anomaly' | 'suggestion';
  severity: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  categoryId?: string;
  amount?: number;
}

@Injectable()
export class InsightGeneratorService {
  constructor(private prisma: PrismaService) {}

  async generateInsights(accountWhere: Prisma.AccountWhereInput): Promise<SpendingInsight[]> {
    const insights: SpendingInsight[] = [];
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const transactions = await this.prisma.transaction.findMany({
      where: {
        account: accountWhere,
        date: { gte: startOfMonth },
        amount: { lt: 0 },
      },
      include: { category: true },
    });

    const spendingByCategory = new Map<string, { total: number; count: number; avg: number }>();
    for (const tx of transactions) {
      const catId = tx.categoryId || 'uncategorized';
      const current = spendingByCategory.get(catId) || { total: 0, count: 0, avg: 0 };
      current.total += Math.abs(tx.amount);
      current.count += 1;
      current.avg = current.total / current.count;
      spendingByCategory.set(catId, current);
    }

    const budgets = await this.prisma.budget.findMany({
      where: { householdId: accountWhere.householdId as string, isActive: true },
      include: { category: true },
    });

    for (const budget of budgets) {
      const spending = spendingByCategory.get(budget.categoryId) || { total: 0 };
      const percentage = (spending.total / budget.amount) * 100;

      if (percentage > 100) {
        insights.push({
          type: 'overspending',
          severity: 'high',
          title: `Over budget: ${budget.category.name}`,
          description: `You've spent ${(percentage - 100).toFixed(0)}% more than planned for ${budget.category.name}.`,
          categoryId: budget.categoryId,
          amount: spending.total - budget.amount,
        });
      } else if (percentage > 80) {
        insights.push({
          type: 'overspending',
          severity: 'medium',
          title: `Warning: ${budget.category.name}`,
          description: `You've used ${percentage.toFixed(0)}% of your ${budget.category.name} budget.`,
          categoryId: budget.categoryId,
        });
      }
    }

    const threeMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    const pastTransactions = await this.prisma.transaction.findMany({
      where: {
        account: accountWhere,
        date: { gte: threeMonthsAgo, lt: startOfMonth },
        amount: { lt: 0 },
      },
      include: { category: true },
    });

    const avgSpendingByCategory = new Map<string, number[]>();
    for (const tx of pastTransactions) {
      const catId = tx.categoryId || 'uncategorized';
      const current = avgSpendingByCategory.get(catId) || [];
      current.push(Math.abs(tx.amount));
      avgSpendingByCategory.set(catId, current);
    }

    const currentSpendingByCategory = new Map<string, number>();
    for (const tx of transactions) {
      const catId = tx.categoryId || 'uncategorized';
      currentSpendingByCategory.set(catId, (currentSpendingByCategory.get(catId) || 0) + Math.abs(tx.amount));
    }

    for (const [catId, amounts] of avgSpendingByCategory) {
      const avg = amounts.reduce((a, b) => a + b, 0) / amounts.length;
      const current = currentSpendingByCategory.get(catId) || 0;
      
      if (current > avg * 1.5) {
        const category = await this.prisma.category.findUnique({ where: { id: catId } });
        insights.push({
          type: 'anomaly',
          severity: 'medium',
          title: `Spending spike: ${category?.name || 'Unknown'}`,
          description: `This month you're spending ${((current / avg - 1) * 100).toFixed(0)}% more than your 3-month average.`,
          categoryId: catId,
        });
      }
    }

    if (insights.length === 0) {
      insights.push({
        type: 'suggestion',
        severity: 'low',
        title: 'Great job!',
        description: 'Your spending looks healthy this month. Keep it up!',
      });
    }

    return insights;
  }

  async getSpendingTrends(accountWhere: Prisma.AccountWhereInput, months: number = 6): Promise<{
    month: string;
    income: number;
    expenses: number;
  }[]> {
    const trends: { month: string; income: number; expenses: number }[] = [];
    const now = new Date();

    for (let i = months - 1; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);

      const transactions = await this.prisma.transaction.findMany({
        where: {
          account: accountWhere,
          date: { gte: monthStart, lte: monthEnd },
        },
      });

      const income = transactions
        .filter(t => t.amount > 0)
        .reduce((sum, t) => sum + t.amount, 0);

      const expenses = transactions
        .filter(t => t.amount < 0)
        .reduce((sum, t) => sum + Math.abs(t.amount), 0);

      trends.push({
        month: monthStart.toLocaleString('default', { month: 'short', year: 'numeric' }),
        income: Math.round(income * 100) / 100,
        expenses: Math.round(expenses * 100) / 100,
      });
    }

    return trends;
  }

  async getCategoryBreakdown(accountWhere: Prisma.AccountWhereInput, month?: Date): Promise<{
    categoryId: string;
    categoryName: string;
    amount: number;
    percentage: number;
  }[]> {
    const targetMonth = month || new Date();
    const startOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
    const endOfMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0);

    const transactions = await this.prisma.transaction.findMany({
      where: {
        account: accountWhere,
        date: { gte: startOfMonth, lte: endOfMonth },
        amount: { lt: 0 },
      },
      include: { category: true },
    });

    const spendingByCategory = new Map<string, number>();
    for (const tx of transactions) {
      const catId = tx.categoryId || 'uncategorized';
      spendingByCategory.set(catId, (spendingByCategory.get(catId) || 0) + Math.abs(tx.amount));
    }

    const totalExpenses = Array.from(spendingByCategory.values()).reduce((a, b) => a + b, 0);

    const breakdown: { categoryId: string; categoryName: string; amount: number; percentage: number }[] = [];
    
    for (const [catId, amount] of spendingByCategory) {
      const category = await this.prisma.category.findUnique({ where: { id: catId } });
      breakdown.push({
        categoryId: catId,
        categoryName: category?.name || 'Uncategorized',
        amount: Math.round(amount * 100) / 100,
        percentage: Math.round((amount / totalExpenses) * 100),
      });
    }

    return breakdown.sort((a, b) => b.amount - a.amount);
  }
}