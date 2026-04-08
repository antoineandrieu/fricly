import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { MockAdapter } from '../../integration/adapters/mock.adapter';
import { CategorizerService } from '../../domain/services/categorizer.service';

@Injectable()
export class TransactionsService {
  constructor(
    private prisma: PrismaService,
    private mockAdapter: MockAdapter,
    private categorizer: CategorizerService,
  ) {}

  async list(householdId: string, filters?: {
    accountId?: string;
    categoryId?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const where: any = { householdId };

    if (filters?.accountId) where.accountId = filters.accountId;
    if (filters?.categoryId) where.categoryId = filters.categoryId;
    if (filters?.startDate || filters?.endDate) {
      where.date = {};
      if (filters?.startDate) where.date.gte = new Date(filters.startDate);
      if (filters?.endDate) where.date.lte = new Date(filters.endDate);
    }

    const [transactions, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include: { category: true, tags: true, account: true },
        orderBy: { date: 'desc' },
        take: filters?.limit || 50,
        skip: filters?.offset || 0,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return { transactions, total };
  }

  async getById(id: string, householdId: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, householdId },
      include: { category: true, tags: true, account: true },
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    return transaction;
  }

  async createManual(data: {
    accountId: string;
    amount: number;
    description: string;
    merchantName?: string;
    date: string;
    categoryId?: string;
    tagIds?: string[];
  }, householdId: string) {
    return this.prisma.transaction.create({
      data: {
        accountId: data.accountId,
        householdId,
        amount: data.amount,
        description: data.description,
        merchantName: data.merchantName,
        date: new Date(data.date),
        categoryId: data.categoryId,
        isManual: true,
        tags: data.tagIds ? { connect: data.tagIds.map(id => ({ id })) } : undefined,
      },
      include: { category: true, tags: true },
    });
  }

  async updateCategory(transactionId: string, categoryId: string | null, householdId: string) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, householdId },
    });

    if (!tx) {
      throw new NotFoundException('Transaction not found');
    }

    return this.prisma.transaction.update({
      where: { id: transactionId },
      data: { categoryId },
      include: { category: true },
    });
  }

  async addTag(transactionId: string, tagId: string, householdId: string) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, householdId },
    });

    if (!tx) {
      throw new NotFoundException('Transaction not found');
    }

    return this.prisma.transaction.update({
      where: { id: transactionId },
      data: { tags: { connect: [{ id: tagId }] } },
      include: { tags: true },
    });
  }

  async removeTag(transactionId: string, tagId: string, householdId: string) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, householdId },
    });

    if (!tx) {
      throw new NotFoundException('Transaction not found');
    }

    return this.prisma.transaction.update({
      where: { id: transactionId },
      data: { tags: { disconnect: [{ id: tagId }] } },
      include: { tags: true },
    });
  }

  async delete(id: string, householdId: string) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id, householdId },
    });

    if (!tx) {
      throw new NotFoundException('Transaction not found');
    }

    if (!tx.isManual) {
      throw new Error('Cannot delete synced transactions');
    }

    return this.prisma.transaction.delete({ where: { id } });
  }

  async syncFromMock(accountId: string, householdId: string) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, householdId },
    });

    if (!account) {
      throw new NotFoundException('Account not found');
    }

    const rawTransactions = this.mockAdapter.getMockTransactions(account.iban || '');
    const categories = await this.prisma.category.findMany();
    const categoryMap = new Map(categories.map(c => [c.name.toLowerCase(), c.id]));

    const created = [];
    for (const raw of rawTransactions) {
      const amount = parseFloat(raw.amount.amount);
      const description = raw.remittanceInformation?.[0] || '';
      const merchantName = raw.creditor?.name || raw.debtor?.name || '';

      let categoryId = null;
      const searchText = `${description} ${merchantName}`.toLowerCase();
      for (const [catName, catId] of categoryMap) {
        if (searchText.includes(catName.toLowerCase())) {
          categoryId = catId;
          break;
        }
      }

      try {
        const tx = await this.prisma.transaction.create({
          data: {
            accountId,
            householdId,
            externalId: raw.endToEndId,
            amount,
            currency: raw.amount.currency,
            description,
            merchantName,
            categoryId,
            date: new Date(raw.bookingDate),
            isManual: false,
            rawData: raw,
          },
          include: { category: true },
        });
        created.push(tx);
      } catch (e: any) {
        if (e.code !== 'P2002') {
          console.error('Failed to create transaction:', e);
        }
      }
    }

    return { synced: created.length };
  }
}