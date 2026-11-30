import { Injectable } from '@nestjs/common';
import { BudgetCalculatorService } from '../../domain/services/budget-calculator.service';
import { InsightGeneratorService, SpendingInsight } from '../../domain/services/insight-generator.service';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class InsightsService {
  constructor(
    private prisma: PrismaService,
    private budgetCalculator: BudgetCalculatorService,
    private insightGenerator: InsightGeneratorService,
  ) {}

  async getOverview(accountWhere: Prisma.AccountWhereInput) {
    const accounts = await this.prisma.account.findMany({
      where: accountWhere,
    });

    const totalBalance = accounts.reduce((sum, acc) => sum + acc.balance, 0);
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const transactions = await this.prisma.transaction.findMany({
      where: {
        account: accountWhere,
        date: { gte: startOfMonth },
      },
    });

    const income = transactions
      .filter(t => t.amount > 0)
      .reduce((sum, t) => sum + t.amount, 0);

    const expenses = transactions
      .filter(t => t.amount < 0)
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);

    const budgetHealth = await this.budgetCalculator.getOverallBudgetHealth(accountWhere.householdId as string, undefined, accountWhere);
    const trends = await this.insightGenerator.getSpendingTrends(accountWhere);
    const breakdown = await this.insightGenerator.getCategoryBreakdown(accountWhere);

    return {
      netWorth: totalBalance,
      monthlyIncome: Math.round(income * 100) / 100,
      monthlyExpenses: Math.round(expenses * 100) / 100,
      budgetHealth,
      trends,
      categoryBreakdown: breakdown,
    };
  }

  async getInsights(accountWhere: Prisma.AccountWhereInput): Promise<SpendingInsight[]> {
    return this.insightGenerator.generateInsights(accountWhere);
  }

  async getTrends(accountWhere: Prisma.AccountWhereInput, months: number = 6) {
    return this.insightGenerator.getSpendingTrends(accountWhere, months);
  }

  async getAnomalies(accountWhere: Prisma.AccountWhereInput) {
    const insights = await this.insightGenerator.generateInsights(accountWhere);
    return insights.filter(i => i.type === 'anomaly');
  }

  async getSuggestions(accountWhere: Prisma.AccountWhereInput) {
    const insights = await this.insightGenerator.generateInsights(accountWhere);
    return insights.filter(i => i.type === 'suggestion');
  }
}