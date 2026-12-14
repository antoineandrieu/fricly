import { randomUUID } from 'crypto';
import { Injectable, NotFoundException, BadRequestException, Inject } from '@nestjs/common';
import { AccountAccessRole, Prisma } from '@prisma/client';
import { Optional } from '@nestjs/common';
import { SavingsMilestoneService } from './savings-milestone.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AccessService } from './access.service';
import { BANKING_PROVIDER, BankingProvider } from '../../integration/interfaces/banking-provider.interface';
import { sureCategory } from '../../domain/services/categorizer.service';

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
    @Optional() private milestones?: SavingsMilestoneService,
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
      throw new NotFoundException('Connexion introuvable.');
    }

    return connection;
  }

  async start(userId: string, householdId: string) {
    await this.accessService.requireHouseholdWriter(userId, householdId);
    const id = randomUUID();
    const started = await this.bankingProvider.beginConnection({ householdId, state: id });
    const connection = await this.prisma.bankConnection.create({
      data: {
        id,
        householdId,
        connectionId: id,
        provider: started.provider,
        providerConnectionId: started.providerConnectionId,
        status: started.status,
        consentExpiresAt: started.consentExpiresAt,
      },
    });
    if (!started.authorizationUrl) await this.applySync(connection, userId, 'import');
    return {
      id: connection.id,
      status: started.authorizationUrl ? connection.status : 'active',
      authorizationUrl: started.authorizationUrl ?? null,
    };
  }

  async complete(userId: string, householdId: string, code: string, state: string) {
    await this.accessService.requireHouseholdWriter(userId, householdId);
    if (!code?.trim() || !state?.trim()) throw new BadRequestException("Le code d'autorisation bancaire est obligatoire.");

    const claimed = await this.prisma.bankConnection.updateMany({
      where: { id: state, householdId, status: 'pending' },
      data: { status: 'failed' },
    });
    if (claimed.count !== 1) {
      const existing = await this.prisma.bankConnection.findFirst({ where: { id: state, householdId, status: 'active' } });
      if (existing) {
        return emptySync(state, existing.lastSyncAt);
      }
      throw new NotFoundException('Connexion introuvable.');
    }

    const pending = await this.prisma.bankConnection.findFirst({ where: { id: state, householdId } });
    if (!pending) throw new NotFoundException('Connexion introuvable.');

    let completed;
    try {
      completed = await this.bankingProvider.completeConnection({ householdId, state }, { code, state });
    } catch {
      throw new BadRequestException("L'autorisation bancaire a échoué.");
    }

    const connection = await this.prisma.bankConnection.update({
      where: { id: state },
      data: {
        provider: completed.provider,
        providerConnectionId: completed.providerConnectionId,
        status: 'active',
        consentExpiresAt: completed.consentExpiresAt,
      },
    });
    const result = await this.applySync(connection, userId, 'import');
    return { connectionId: state, status: 'synced' as const, ...result };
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

    if (!connection) throw new NotFoundException('Connexion introuvable.');

    if (connection.consentExpiresAt && connection.consentExpiresAt <= new Date()) {
      await (this.prisma.bankConnection as any).update({
        where: { id: connectionId },
        data: { status: 'reconnect_required' },
      });
      return { accountsCreated: 0, accountsUpdated: 0, transactionsCreated: 0, transactionsUpdated: 0, syncedAt: null };
    }

    return this.applySync(connection, connectingUserId, 'refresh');
  }

  private async applySync(connection: { id: string; householdId: string; provider: string; providerConnectionId: string; status: string; consentExpiresAt?: Date | null; accounts?: LinkedAccount[] }, connectingUserId: string, mode: 'import' | 'refresh') {
    const providerResult = await this.bankingProvider.sync({
      provider: connection.provider,
      providerConnectionId: connection.providerConnectionId,
      status: connection.status as any,
      consentExpiresAt: connection.consentExpiresAt ?? undefined,
    });
    const linkedAccounts = connection.accounts ?? [];
    const categories = await (this.prisma.category as any)?.findMany?.({ select: { id: true, name: true, icon: true } }) ?? [];
    const rules = await (this.prisma as any).categoryRule?.findMany?.({
      where: { householdId: connection.householdId },
      select: { merchantKey: true, categoryId: true },
    }) ?? [];
    const apply = async (db: any) => {
    let accountsCreated = 0;
    let accountsUpdated = 0;
    let accountsSkipped = 0;
    let transactionsCreated = 0;
    let transactionsUpdated = 0;

    for (const account of providerResult.accounts) {
      const iban = normalizeIban(account.iban);
      const accountData = {
        externalId: account.externalId,
        iban,
        bic: account.bic,
        name: account.name,
        displayName: account.displayName,
        currency: account.currency,
        type: account.type,
        balance: account.balance,
      };
      const linked = linkedAccounts.find((item) => item.externalId === account.externalId || (iban !== null && normalizeIban(item.iban) === iban));
      // A refresh only updates accounts already on this connection, so a bank session that includes more accounts cannot recreate one the household removed.
      if (mode === 'refresh' && !linked) continue;
      if (mode === 'import' && !linked && iban) {
        const duplicate = await (db.account as any).findFirst?.({
          where: { householdId: connection.householdId, iban },
        });
        if (duplicate && duplicate.bankConnectionId !== connection.id) {
          accountsSkipped++;
          continue;
        }
      }

      const existing = linked ?? await (db.account as any).findUnique?.({
        where: { bankConnectionId_externalId: { bankConnectionId: connection.id, externalId: account.externalId } },
      });
      const externalIdChanged = Boolean(existing?.externalId) && existing.externalId !== account.externalId;
      const stored = existing?.id && externalIdChanged
        ? await (db.account as any).update({
          where: { id: existing.id },
          data: { ...accountData, lastSyncAt: new Date() },
        })
        : await (db.account as any).upsert({
          where: { bankConnectionId_externalId: { bankConnectionId: connection.id, externalId: account.externalId } },
          create: {
            ...accountData,
            bankConnectionId: connection.id,
            householdId: connection.householdId,
            access: { create: { userId: connectingUserId, role: AccountAccessRole.OWNER } },
          },
          update: { ...accountData, lastSyncAt: new Date() },
        });
      if (existing) accountsUpdated++;
      else accountsCreated++;

      for (const transaction of providerResult.transactions.filter((item) => item.accountExternalId === account.externalId)) {
        const transactionData = {
          externalId: transaction.externalId,
          amount: transaction.amount,
          currency: transaction.currency,
          description: transaction.description,
          merchantName: transaction.merchantName,
          merchantCategoryCode: transaction.merchantCategoryCode ?? null,
          bankTransactionCode: transaction.bankTransactionCode ?? null,
          date: transaction.date,
        };
        const transactionExisting = await (db.transaction as any).findUnique?.({
          where: { accountId_externalId: { accountId: stored.id, externalId: transaction.externalId } },
        });
        const keptByHand = transactionExisting?.categorySource === 'manual';
        const decision = keptByHand ? null : sureCategory({
          merchantName: transaction.merchantName,
          merchantCategoryCode: transaction.merchantCategoryCode,
          bankTransactionCode: transaction.bankTransactionCode,
          rules,
          categories,
        });
        const categorized = keptByHand
          ? transactionData
          : { ...transactionData, categoryId: decision?.categoryId ?? null, categorySource: decision?.source ?? null };
        await (db.transaction as any).upsert({
          where: { accountId_externalId: { accountId: stored.id, externalId: transaction.externalId } },
          create: { ...categorized, accountId: stored.id, householdId: connection.householdId },
          update: categorized,
        });
        if (transactionExisting) transactionsUpdated++;
        else transactionsCreated++;
      }
    }

      return { accountsCreated, accountsUpdated, accountsSkipped, transactionsCreated, transactionsUpdated };
    };
    const applied = this.milestones ? await this.milestones.capture(connection.householdId, apply) : await apply(this.prisma);
    const { accountsCreated, accountsUpdated, accountsSkipped, transactionsCreated, transactionsUpdated } = applied;

    // Nothing new was attached to this consent: drop the empty connection instead of keeping a second copy of the bank.
    if (mode === 'import' && accountsCreated === 0 && accountsSkipped > 0 && linkedAccounts.length === 0) {
      await this.prisma.bankConnection.delete({ where: { id: connection.id } });
    }

    const syncedAt = new Date();
    if (!(mode === 'import' && accountsCreated === 0 && accountsSkipped > 0 && linkedAccounts.length === 0)) {
      await this.prisma.bankConnection.update({ where: { id: connection.id }, data: { lastSyncAt: syncedAt, status: 'active' } });
    }
    return { accountsCreated, accountsUpdated, accountsSkipped, transactionsCreated, transactionsUpdated, syncedAt };
  }
}

type LinkedAccount = { id: string; externalId: string; iban?: string | null; bankConnectionId?: string };

function normalizeIban(value?: string | null) {
  const compact = value?.replace(/\s+/g, '').toUpperCase();
  return compact || null;
}

function emptySync(connectionId: string, syncedAt: Date | null) {
  return {
    connectionId,
    status: 'synced' as const,
    accountsCreated: 0,
    accountsUpdated: 0,
    transactionsCreated: 0,
    transactionsUpdated: 0,
    syncedAt,
  };
}