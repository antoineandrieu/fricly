import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class AccountsService {
  constructor(private prisma: PrismaService) {}

  async list(householdId: string) {
    return this.prisma.account.findMany({
      where: { householdId },
      include: { bankConnection: true },
      orderBy: { name: 'asc' },
    });
  }

  async getById(id: string, householdId: string) {
    const account = await this.prisma.account.findFirst({
      where: { id, householdId },
      include: { bankConnection: true, transactions: { take: 10, orderBy: { date: 'desc' } } },
    });

    if (!account) {
      throw new NotFoundException('Account not found');
    }

    return account;
  }
}
