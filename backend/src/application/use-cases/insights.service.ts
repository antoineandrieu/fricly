import { Injectable } from '@nestjs/common';
import { BudgetCalculatorService } from '../../domain/services/budget-calculator.service';
import { InsightGeneratorService, SpendingInsight } from '../../domain/services/insight-generator.service';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { balanceStamp } from '../../domain/services/balance-freshness';

export interface DashboardSnapshot {
  period: string;
  balance: { amount: number; currency: string; asOf: string | null; stale: boolean } | null;
  flows: { income: number; expenses: number; currency: string; unavailable: boolean };
  trends: Array<{ month: string; income: number; expenses: number; currency: string }>;
  budgets: Array<{ id: string; categoryId: string; categoryName: string; spent: number; limit: number; currency: string; status: 'ON_TRACK' | 'NEAR_LIMIT' | 'OVER_LIMIT' }>;
  recentTransactions: Array<{ id: string; accountId: string; description: string | null; amount: number; currency: string; date: Date; category: unknown }>;
  availability: { balance: 'available' | 'unavailable'; flows: 'available' | 'unavailable'; budgets: 'available' | 'unavailable' };
}

function monthWindow(month: Date) {
  const year = month.getUTCFullYear();
  const index = month.getUTCMonth();
  return { start: new Date(Date.UTC(year, index, 1)), end: new Date(Date.UTC(year, index + 1, 1)), period: `${year}-${String(index + 1).padStart(2, '0')}` };
}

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

  async getDashboard(accountWhere: Prisma.AccountWhereInput, month: Date): Promise<DashboardSnapshot> {
    const { start, end, period } = monthWindow(month);
    const accounts = await this.prisma.account.findMany({ where: accountWhere });
    const currency = accounts[0]?.currency ?? 'EUR';
    const transactions = await this.prisma.transaction.findMany({ where: { account: accountWhere, date: { gte: start, lt: end } }, include: { category: true } });
    const sum = (rows: Array<{ amount: number }>, positive: boolean) => rows.filter((row) => positive ? row.amount > 0 : row.amount < 0).reduce((total, row) => total + Math.abs(row.amount), 0);
    const statuses = await this.budgetCalculator.calculateBudgetStatus(accountWhere.householdId as string, start, accountWhere);
    const trends = await Promise.all(Array.from({ length: 6 }, async (_, index) => {
      const window = monthWindow(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 5 + index, 1)));
      const rows = await this.prisma.transaction.findMany({ where: { account: accountWhere, date: { gte: window.start, lt: window.end } } });
      return { month: window.period, income: sum(rows, true), expenses: sum(rows, false), currency };
    }));
    const recent = await this.prisma.transaction.findMany({ where: { account: accountWhere }, include: { category: true }, orderBy: { date: 'desc' }, take: 5 });
    return {
      period,
      balance: accounts.length ? { amount: accounts.reduce((total, account) => total + account.balance, 0), currency, ...balanceStamp(accounts, new Date()) } : null,
      flows: { income: sum(transactions, true), expenses: sum(transactions, false), currency, unavailable: accounts.length === 0 },
      trends,
      budgets: statuses.map((status) => ({ id: status.budgetId, categoryId: status.categoryId, categoryName: status.categoryName, spent: status.spent, limit: status.budgetAmount, currency, status: status.isOverBudget ? 'OVER_LIMIT' : status.percentage >= 80 ? 'NEAR_LIMIT' : 'ON_TRACK' })),
      recentTransactions: recent.map((transaction) => ({ id: transaction.id, accountId: transaction.accountId, description: transaction.description ?? null, amount: transaction.amount, currency: transaction.currency ?? currency, date: transaction.date, category: transaction.category })),
      availability: { balance: accounts.length ? 'available' : 'unavailable', flows: accounts.length ? 'available' : 'unavailable', budgets: 'available' },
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