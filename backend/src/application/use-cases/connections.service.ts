import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { AccountAccessRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { BANKING_PROVIDER, BankingProvider } from '../../integration/interfaces/banking-provider.interface';

@Injectable()
export class ConnectionsService {
  constructor(
    private prisma: PrismaService,
    @Inject(BANKING_PROVIDER) private bankingProvider: BankingProvider,
  ) {}

  async list(householdId: string) {
    return this.prisma.bankConnection.findMany({
      where: { householdId },
      include: { accounts: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(id: string, householdId: string) {
    const connection = await this.prisma.bankConnection.findFirst({
      where: { id, householdId },
      include: { accounts: true },
    });

    if (!connection) {
      throw new NotFoundException('Connection not found');
    }

    return connection;
  }

  async disconnect(id: string, householdId: string) {
    const connection = await this.prisma.bankConnection.findFirst({
      where: { id, householdId },
    });

    if (!connection) {
      throw new NotFoundException('Connection not found');
    }

    await this.prisma.account.deleteMany({ where: { bankConnectionId: id } });
    
    return this.prisma.bankConnection.update({
      where: { id },
      data: { status: 'disconnected' },
    });
  }

  async sync(connectionId: string, householdId: string, connectingUserId: string) {
    const connection = await this.prisma.bankConnection.findFirst({
      where: { id: connectionId, householdId },
      include: { accounts: true },
    }) as any;

    if (!connection) throw new NotFoundException('Connection not found');

    if (connection.consentExpiresAt && connection.consentExpiresAt <= new Date()) {
      await (this.prisma.bankConnection as any).update({
        where: { id: connectionId },
        data: { status: 'reconnect_required' },
      });
      return { accountsCreated: 0, accountsUpdated: 0, transactionsCreated: 0, transactionsUpdated: 0, syncedAt: null };
    }

    const providerResult = await this.bankingProvider.sync({
      provider: connection.provider,
      providerConnectionId: connection.providerConnectionId,
      status: connection.status,
      consentExpiresAt: connection.consentExpiresAt,
    });
    let accountsCreated = 0;
    let transactionsCreated = 0;

    for (const account of providerResult.accounts) {
      const accountData = {
        externalId: account.externalId,
        iban: account.iban,
        bic: account.bic,
        name: account.name,
        displayName: account.displayName,
        currency: account.currency,
        type: account.type,
        balance: account.balance,
      };
      const existing = await (this.prisma.account as any).findUnique?.({
        where: { bankConnectionId_externalId: { bankConnectionId: connectionId, externalId: account.externalId } },
      });
      const stored = await (this.prisma.account as any).upsert({
        where: { bankConnectionId_externalId: { bankConnectionId: connectionId, externalId: account.externalId } },
        create: {
          ...accountData,
          bankConnectionId: connectionId,
          householdId,
          access: { create: { userId: connectingUserId, role: AccountAccessRole.OWNER } },
        },
        update: { ...accountData, lastSyncAt: new Date() },
      });
      if (!existing) accountsCreated++;

      for (const transaction of providerResult.transactions.filter((item) => item.accountExternalId === account.externalId)) {
        const transactionData = {
          externalId: transaction.externalId,
          amount: transaction.amount,
          currency: transaction.currency,
          description: transaction.description,
          merchantName: transaction.merchantName,
          date: transaction.date,
        };
        const transactionExisting = await (this.prisma.transaction as any).findUnique?.({
          where: { accountId_externalId: { accountId: stored.id, externalId: transaction.externalId } },
        });
        await (this.prisma.transaction as any).upsert({
          where: { accountId_externalId: { accountId: stored.id, externalId: transaction.externalId } },
          create: { ...transactionData, accountId: stored.id, householdId },
          update: { ...transactionData },
        });
        if (!transactionExisting) transactionsCreated++;
      }
    }

    const syncedAt = new Date();
    await this.prisma.bankConnection.update({ where: { id: connectionId }, data: { lastSyncAt: syncedAt, status: 'active' } });
    return { accountsCreated, accountsUpdated: providerResult.accounts.length - accountsCreated, transactionsCreated, transactionsUpdated: providerResult.transactions.length - transactionsCreated, syncedAt };
  }
}