import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { AccountAccessRole, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AccessService } from './access.service';
import { BANKING_PROVIDER, BankingProvider } from '../../integration/interfaces/banking-provider.interface';

/** Explicit projection: never return connectionData or providerConnectionId. */
export const SAFE_CONNECTION_FIELDS = {
  id: true, householdId: true, connectionId: true, provider: true, status: true,
  consentExpiresAt: true, lastSyncAt: true, createdAt: true, updatedAt: true,
} as const;

@Injectable()
export class ConnectionsService {
  constructor(
    private prisma: PrismaService,
    @Inject(BANKING_PROVIDER) private bankingProvider: BankingProvider,
    private accessService: AccessService,
  ) {}

  async list(accountWhere: Prisma.AccountWhereInput) {
    return this.prisma.bankConnection.findMany({
      where: { householdId: accountWhere.householdId as string, accounts: { some: accountWhere } },
      select: { ...SAFE_CONNECTION_FIELDS, accounts: { where: accountWhere } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getById(id: string, accountWhere: Prisma.AccountWhereInput) {
    const connection = await this.prisma.bankConnection.findFirst({
      where: { id, householdId: accountWhere.householdId as string, accounts: { some: accountWhere } },
      select: { ...SAFE_CONNECTION_FIELDS, accounts: { where: accountWhere } },
    });

    if (!connection) {
      throw new NotFoundException('Connection not found');
    }

    return connection;
  }

  async disconnect(id: string, userId: string, householdId: string) {
    await this.accessService.requireConnectionFullOwner(userId, id, householdId);

    return this.prisma.$transaction(async (tx) => {
      await tx.account.deleteMany({ where: { bankConnectionId: id } });
      return tx.bankConnection.update({
        where: { id },
        data: { status: 'disconnected' },
        select: SAFE_CONNECTION_FIELDS,
      });
    });
  }

  async sync(connectionId: string, householdId: string, connectingUserId: string) {
    await this.accessService.requireConnectionSyncAccess(connectingUserId, connectionId, householdId);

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