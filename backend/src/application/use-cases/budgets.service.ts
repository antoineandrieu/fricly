import { Injectable, NotFoundException } from '@nestjs/common';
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
      throw new NotFoundException('Budget not found');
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
      throw new NotFoundException('Budget not found');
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
      throw new NotFoundException('Budget not found');
    }

    return this.prisma.budget.delete({ where: { id } });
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