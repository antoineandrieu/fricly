import { Injectable } from '@nestjs/common';
import { BudgetCalculatorService } from '../../domain/services/budget-calculator.service';
import { InsightGeneratorService, SpendingInsight } from '../../domain/services/insight-generator.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class InsightsService {
  constructor(
    private prisma: PrismaService,
    private budgetCalculator: BudgetCalculatorService,
    private insightGenerator: InsightGeneratorService,
  ) {}

  async getOverview(householdId: string) {
    const accounts = await this.prisma.account.findMany({
      where: { householdId },
    });

    const totalBalance = accounts.reduce((sum, acc) => sum + acc.balance, 0);
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const transactions = await this.prisma.transaction.findMany({
      where: {
        householdId,
        date: { gte: startOfMonth },
      },
    });

    const income = transactions
      .filter(t => t.amount > 0)
      .reduce((sum, t) => sum + t.amount, 0);

    const expenses = transactions
      .filter(t => t.amount < 0)
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);

    const budgetHealth = await this.budgetCalculator.getOverallBudgetHealth(householdId);
    const trends = await this.insightGenerator.getSpendingTrends(householdId);
    const breakdown = await this.insightGenerator.getCategoryBreakdown(householdId);

    return {
      netWorth: totalBalance,
      monthlyIncome: Math.round(income * 100) / 100,
      monthlyExpenses: Math.round(expenses * 100) / 100,
      budgetHealth,
      trends,
      categoryBreakdown: breakdown,
    };
  }

  async getInsights(householdId: string): Promise<SpendingInsight[]> {
    return this.insightGenerator.generateInsights(householdId);
  }

  async getTrends(householdId: string, months: number = 6) {
    return this.insightGenerator.getSpendingTrends(householdId, months);
  }

  async getAnomalies(householdId: string) {
    const insights = await this.insightGenerator.generateInsights(householdId);
    return insights.filter(i => i.type === 'anomaly');
  }

  async getSuggestions(householdId: string) {
    const insights = await this.insightGenerator.generateInsights(householdId);
    return insights.filter(i => i.type === 'suggestion');
  }
}