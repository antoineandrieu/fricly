import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { recurringExpenses } from '../../domain/services/recurring-detector';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class RecurringService {
  constructor(private prisma: PrismaService) {}

  async get(householdId: string, accountWhere: Prisma.AccountWhereInput, today = new Date()) {
    const transactions = await this.prisma.transaction.findMany({
      where: { householdId, account: accountWhere },
      include: { account: { select: { type: true } } },
    });
    const report = recurringExpenses(transactions.map((tx) => ({
      id: tx.id,
      amount: tx.amount,
      date: tx.date,
      currency: tx.currency,
      description: tx.description,
      merchantName: tx.merchantName,
      accountType: tx.account?.type,
    })), today);

    return {
      totals: report.totals,
      series: report.series.map((series) => ({
        key: series.key,
        label: series.label,
        cadence: series.cadence,
        currency: series.currency,
        amount: series.amount,
        monthlyAmount: series.monthlyAmount,
        annualAmount: series.annualAmount,
        lastDate: series.lastDate.toISOString(),
        nextDate: series.nextDate.toISOString(),
        count: series.count,
        previousAmount: series.previousAmount,
      })),
      agenda: report.agenda.map((item) => ({
        date: item.date.toISOString(),
        label: item.label,
        amount: item.amount,
        currency: item.currency,
        direction: item.direction,
      })),
      unusual: report.unusual.map((item) => ({
        id: item.id,
        date: item.date.toISOString(),
        label: item.label,
        amount: item.amount,
        currency: item.currency,
        usualAmount: item.usualAmount,
      })),
    };
  }
}
