import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CategorizerService } from '../../domain/services/categorizer.service';

@Injectable()
export class TransactionsService {
  constructor(
    private prisma: PrismaService,
    private categorizer: CategorizerService,
  ) {}

  async list(accountWhere: Prisma.AccountWhereInput, filters?: {
    accountId?: string;
    categoryId?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const where: any = { account: accountWhere };

    if (filters?.accountId) {
      await this.requireAccount(filters.accountId, accountWhere);
      where.accountId = filters.accountId;
    }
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

  async getById(id: string, accountWhere: Prisma.AccountWhereInput) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, account: accountWhere },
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
  }, accountWhere: Prisma.AccountWhereInput) {
    const account = await this.requireAccount(data.accountId, accountWhere);
    if (data.categoryId) await this.requireCategory(data.categoryId);
    const tagIds = data.tagIds ? [...new Set(data.tagIds)] : undefined;
    if (tagIds?.length) await this.requireTags(tagIds, account.householdId);

    return this.prisma.transaction.create({
      data: {
        accountId: data.accountId,
        householdId: account.householdId,
        amount: data.amount,
        description: data.description,
        merchantName: data.merchantName,
        date: new Date(data.date),
        categoryId: data.categoryId,
        isManual: true,
        tags: tagIds ? { connect: tagIds.map(id => ({ id })) } : undefined,
      },
      include: { category: true, tags: true },
    });
  }

  async updateCategory(transactionId: string, categoryId: string | null, accountWhere: Prisma.AccountWhereInput) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, account: accountWhere },
    });

    if (!tx) {
      throw new NotFoundException('Transaction not found');
    }
    if (categoryId) await this.requireCategory(categoryId);

    return this.prisma.transaction.update({
      where: { id: transactionId },
      data: { categoryId },
      include: { category: true },
    });
  }

  async addTag(transactionId: string, tagId: string, accountWhere: Prisma.AccountWhereInput) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, account: accountWhere },
    });

    if (!tx) {
      throw new NotFoundException('Transaction not found');
    }
    await this.requireTags([tagId], tx.householdId);

    return this.prisma.transaction.update({
      where: { id: transactionId },
      data: { tags: { connect: [{ id: tagId }] } },
      include: { tags: true },
    });
  }

  async removeTag(transactionId: string, tagId: string, accountWhere: Prisma.AccountWhereInput) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, account: accountWhere },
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

  async delete(id: string, accountWhere: Prisma.AccountWhereInput) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id, account: accountWhere },
    });

    if (!tx) {
      throw new NotFoundException('Transaction not found');
    }

    if (!tx.isManual) {
      throw new BadRequestException('Cannot delete synced transactions');
    }

    return this.prisma.transaction.delete({ where: { id } });
  }

  private async requireCategory(categoryId: string) {
    const category = await this.prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) throw new NotFoundException('Category not found');
  }

  private async requireTags(tagIds: string[], householdId: string) {
    const found = await this.prisma.tag.findMany({ where: { id: { in: tagIds }, householdId }, select: { id: true } });
    if (found.length !== new Set(tagIds).size) throw new NotFoundException('Tag not found');
  }

  private async requireAccount(accountId: string, accountWhere: Prisma.AccountWhereInput) {
    const account = await this.prisma.account.findFirst({ where: { id: accountId, ...accountWhere } });
    if (!account) throw new NotFoundException('Account not found');
    return account;
  }
}
