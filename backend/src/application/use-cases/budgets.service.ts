import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class BudgetsService {
  constructor(private prisma: PrismaService) {}

  async list(householdId: string) {
    return this.prisma.budget.findMany({
      where: { householdId },
      include: { category: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(id: string, householdId: string) {
    const budget = await this.prisma.budget.findFirst({
      where: { id, householdId },
      include: { category: true },
    });

    if (!budget) {
      throw new NotFoundException('Budget introuvable.');
    }

    return budget;
  }

  async create(data: {
    categoryId: string;
    amount: number;
    period: string;
    startDate: string;
    endDate?: string;
  }, householdId: string) {
    return this.prisma.budget.create({
      data: {
        householdId,
        categoryId: data.categoryId,
        amount: data.amount,
        period: (data.period as any) || 'MONTHLY',
        startDate: new Date(data.startDate),
        endDate: data.endDate ? new Date(data.endDate) : null,
        isActive: true,
      },
      include: { category: true },
    });
  }

  async update(id: string, data: {
    amount?: number;
    period?: string;
    startDate?: string;
    endDate?: string;
    isActive?: boolean;
  }, householdId: string) {
    const budget = await this.prisma.budget.findFirst({
      where: { id, householdId },
    });

    if (!budget) {
      throw new NotFoundException('Budget introuvable.');
    }

    return this.prisma.budget.update({
      where: { id },
      data: {
        ...(data.amount !== undefined && { amount: data.amount }),
        ...(data.period && { period: data.period as any }),
        ...(data.startDate && { startDate: new Date(data.startDate) }),
        ...(data.endDate !== undefined && { endDate: data.endDate ? new Date(data.endDate) : null }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
      include: { category: true },
    });
  }

  async delete(id: string, householdId: string) {
    const budget = await this.prisma.budget.findFirst({
      where: { id, householdId },
    });

    if (!budget) {
      throw new NotFoundException('Budget introuvable.');
    }

    return this.prisma.budget.delete({ where: { id } });
  }

  async suggest(householdId: string, accountWhere: Prisma.AccountWhereInput, categoryId: string, period = 'MONTHLY', startDate?: string) {
    if (!categoryId?.trim()) throw new BadRequestException('La catégorie est obligatoire.');
    const anchor = startDate ? parseDay(startDate) : new Date();
    if (Number.isNaN(anchor.getTime())) throw new BadRequestException('La date de début est invalide.');
    const range = previousSpendingRange(anchor, period);
    const transactions = await this.prisma.transaction.findMany({
      where: {
        householdId,
        categoryId,
        amount: { lt: 0 },
        date: { gte: range.from, lte: range.to },
        account: accountWhere,
      },
      select: { amount: true },
    });
    const amount = Math.round(transactions.reduce((sum, tx) => sum + Math.abs(tx.amount), 0) * 100) / 100;
    return { amount, from: isoDay(range.from), to: isoDay(range.to), label: spendingLabel(period, range.from) };
  }

  async getActive(householdId: string) {
    const now = new Date();
    return this.prisma.budget.findMany({
      where: {
        householdId,
        isActive: true,
        startDate: { lte: now },
        OR: [{ endDate: null }, { endDate: { gte: now } }],
      },
      include: { category: true },
    });
  }
}

export function previousSpendingRange(anchor: Date, period: string) {
  if (period === 'WEEKLY') {
    const to = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - 1, 23, 59, 59, 999);
    const from = new Date(to.getFullYear(), to.getMonth(), to.getDate() - 6, 0, 0, 0, 0);
    return { from, to };
  }
  if (period === 'YEARLY') {
    const year = anchor.getFullYear() - 1;
    return { from: new Date(year, 0, 1), to: new Date(year, 11, 31, 23, 59, 59, 999) };
  }
  const from = new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1);
  const to = new Date(anchor.getFullYear(), anchor.getMonth(), 0, 23, 59, 59, 999);
  return { from, to };
}

function parseDay(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return new Date(value);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function isoDay(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function spendingLabel(period: string, from: Date) {
  if (period === 'WEEKLY') return 'Dépensé les 7 jours d’avant';
  if (period === 'YEARLY') return `Dépensé en ${from.getFullYear()}`;
  const month = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(from);
  return `Dépensé en ${month}`;
}