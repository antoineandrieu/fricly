import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { cashForecast, ForecastSeries } from '../../domain/services/cash-forecast';
import { moneyMargins } from '../../domain/services/money-margin';
import { recurringExpenses, recurringIncomes, RecurringSeries } from '../../domain/services/recurring-detector';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class ForecastService {
  constructor(private prisma: PrismaService) {}

  async get(accountWhere: Prisma.AccountWhereInput, today = new Date()) {
    const [accounts, transactions] = await Promise.all([
      this.prisma.account.findMany({ where: accountWhere }),
      this.prisma.transaction.findMany({
        where: { account: accountWhere },
        include: { account: { select: { type: true } } },
      }),
    ]);
    const charges = transactions.map((tx) => ({
      id: tx.id,
      amount: tx.amount,
      date: tx.date,
      currency: tx.currency,
      description: tx.description,
      merchantName: tx.merchantName,
      accountType: tx.account?.type,
    }));
    const expenses = recurringExpenses(charges, today);
    const series = [
      ...expenses.series.map((item) => toSeries(item, 'out')),
      ...recurringIncomes(charges, today).series.map((item) => toSeries(item, 'in')),
    ];
    const accountViews = accounts.map((account) => ({
      balance: account.balance,
      currency: account.currency,
      type: account.type,
    }));
    const forecasts = cashForecast(accountViews, series, today);
    return {
      forecasts,
      margins: moneyMargins(
        accountViews,
        expenses.totals.map((item) => ({ currency: item.currency, monthlyAmount: item.monthlyTotal })),
        forecasts,
      ),
    };
  }
}

function toSeries(series: RecurringSeries, direction: ForecastSeries['direction']): ForecastSeries {
  return {
    label: series.label,
    cadence: series.cadence,
    currency: series.currency,
    amount: series.amount,
    direction,
    nextDate: series.nextDate,
  };
}
