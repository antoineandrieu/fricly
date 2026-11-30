import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class AccountsService {
  constructor(private prisma: PrismaService) {}

  async list(where: Prisma.AccountWhereInput) {
    return this.prisma.account.findMany({
      where,
      include: { bankConnection: true },
      orderBy: { name: 'asc' },
    });
  }

  async getById(id: string, where: Prisma.AccountWhereInput) {
    const account = await this.prisma.account.findFirst({
      where: { id, ...where },
      include: { bankConnection: true, transactions: { take: 10, orderBy: { date: 'desc' } } },
    });

    if (!account) {
      throw new NotFoundException('Account not found');
    }

    return account;
  }
}
