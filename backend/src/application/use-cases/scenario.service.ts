import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { lifeProjection, LifeProjectionInput } from '../../domain/services/life-projection';
import { moneyMargins } from '../../domain/services/money-margin';
import { recurringExpenses, recurringIncomes } from '../../domain/services/recurring-detector';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

const MAX_AMOUNT = 1_000_000_000;

@Injectable()
export class ScenarioService {
  constructor(private prisma: PrismaService) {}

  async suggest(accountWhere: Prisma.AccountWhereInput, today = new Date()) {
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
    const incomes = recurringIncomes(charges, today);
    const margins = moneyMargins(
      accounts.map((account) => ({ balance: account.balance, currency: account.currency, type: account.type })),
      expenses.totals.map((item) => ({ currency: item.currency, monthlyAmount: item.monthlyTotal })),
      [],
    );
    const currencies = new Set([
      ...margins.map((item) => item.currency),
      ...incomes.totals.map((item) => item.currency),
    ]);

    return {
      suggestions: [...currencies].sort((a, b) => a.localeCompare(b)).map((currency) => ({
        currency,
        monthlyIncome: incomes.totals.find((item) => item.currency === currency)?.monthlyTotal ?? null,
        monthlyExpenses: expenses.totals.find((item) => item.currency === currency)?.monthlyTotal ?? null,
        currentSavings: margins.find((item) => item.currency === currency)?.liquidBalance ?? 0,
      })),
    };
  }

  preview(input: LifeProjectionInput) {
    for (const value of Object.values(input)) {
      if (!Number.isFinite(value) || value < 0 || value > MAX_AMOUNT) throw new BadRequestException('Le montant est invalide.');
    }
    return lifeProjection(input);
  }
}
