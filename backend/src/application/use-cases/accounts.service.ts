import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { MockAdapter } from '../../integration/adapters/mock.adapter';

@Injectable()
export class AccountsService {
  constructor(private prisma: PrismaService, private mockAdapter: MockAdapter) {}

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

  async createFromConnection(householdId: string, bankConnectionId: string, mockAccounts?: any[]) {
    const accounts = mockAccounts || this.mockAdapter.getMockAccounts();
    
    const createdAccounts = [];
    for (const acc of accounts) {
      const account = await this.prisma.account.create({
        data: {
          bankConnectionId,
          householdId,
          iban: acc.iban,
          bic: acc.bic,
          name: acc.name,
          displayName: acc.displayName,
          currency: acc.currency,
          type: (acc.type as any) || 'CURRENT',
          balance: 0,
        },
      });
      createdAccounts.push(account);
    }

    return createdAccounts;
  }

  async updateBalance(id: string, balance: number) {
    return this.prisma.account.update({
      where: { id },
      data: { balance, lastSyncAt: new Date() },
    });
  }

  async syncBalances(householdId: string) {
    const accounts = await this.prisma.account.findMany({
      where: { householdId },
      include: { bankConnection: true },
    });

    for (const account of accounts) {
      const balances = this.mockAdapter.getMockBalances(account.iban || '');
      if (balances.length > 0) {
        const bookedBalance = balances[0].balances.find((b: any) => b.balanceType === 'Booked');
        if (bookedBalance) {
          await this.updateBalance(account.id, parseFloat(bookedBalance.amount));
        }
      }
    }

    return accounts;
  }
}