import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountAccessRole, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SAFE_CONNECTION_FIELDS } from './connections.service';
import { AccessService } from './access.service';

@Injectable()
export class AccountsService {
  constructor(private prisma: PrismaService, private accessService: AccessService) {}

  private readonly accessInclude = {
    select: { userId: true, role: true, user: { select: { id: true, name: true } } },
  } as const;

  async list(where: Prisma.AccountWhereInput, viewer?: { userId: string; householdId: string }) {
    const accounts = await this.prisma.account.findMany({
      where,
      include: { bankConnection: { select: SAFE_CONNECTION_FIELDS }, access: this.accessInclude },
      orderBy: { name: 'asc' },
    });
    return this.withMyRole(accounts, viewer);
  }

  async getById(id: string, where: Prisma.AccountWhereInput, viewer?: { userId: string; householdId: string }) {
    const account = await this.prisma.account.findFirst({
      where: { id, ...where },
      include: {
        bankConnection: { select: SAFE_CONNECTION_FIELDS },
        access: this.accessInclude,
        transactions: { take: 10, orderBy: { date: 'desc' } },
      },
    });

    if (!account) {
      throw new NotFoundException('Compte introuvable.');
    }

    return (await this.withMyRole([account], viewer))[0];
  }

  private async withMyRole<T extends { id: string }>(accounts: T[], viewer?: { userId: string; householdId: string }) {
    if (!viewer || accounts.length === 0) return accounts.map((account) => ({ ...account, myRole: AccountAccessRole.VIEWER }));
    const owned = await this.prisma.account.findMany({
      where: { id: { in: accounts.map((account) => account.id) }, ...this.accessService.ownerAccountWhere(viewer.userId, viewer.householdId) },
      select: { id: true },
    });
    const ownedIds = new Set(owned.map((account) => account.id));
    return accounts.map((account) => ({
      ...account,
      myRole: ownedIds.has(account.id) ? AccountAccessRole.OWNER : AccountAccessRole.VIEWER,
    }));
  }

  async grantAccess(accountId: string, targetUserId: string, role: AccountAccessRole, requesterId: string, householdId: string) {
    await this.accessService.requireAccountOwner(requesterId, accountId, householdId);
    await this.requireHouseholdTarget(targetUserId, householdId);

    const existing = await this.prisma.accountAccess.findUnique({
      where: { accountId_userId: { accountId, userId: targetUserId } },
    });
    if (existing) throw new ConflictException('Cette personne a déjà accès à ce compte.');

    return this.prisma.accountAccess.create({ data: { accountId, userId: targetUserId, role } });
  }

  async changeAccessRole(accountId: string, targetUserId: string, role: AccountAccessRole, requesterId: string, householdId: string) {
    await this.accessService.requireAccountOwner(requesterId, accountId, householdId);

    return this.serializable(async (tx) => {
      const row = await this.requireAccessRow(tx, accountId, targetUserId);
      if (row.role === AccountAccessRole.OWNER && role !== AccountAccessRole.OWNER) {
        await this.requireAnotherOwner(tx, accountId);
      }
      return tx.accountAccess.update({
        where: { accountId_userId: { accountId, userId: targetUserId } },
        data: { role },
      });
    });
  }

  async revokeAccess(accountId: string, targetUserId: string, requesterId: string, householdId: string) {
    await this.accessService.requireAccountOwner(requesterId, accountId, householdId);

    return this.serializable(async (tx) => {
      const row = await this.requireAccessRow(tx, accountId, targetUserId);
      if (row.role === AccountAccessRole.OWNER) {
        await this.requireAnotherOwner(tx, accountId);
      }
      return tx.accountAccess.delete({
        where: { accountId_userId: { accountId, userId: targetUserId } },
      });
    });
  }

  /** Serializable transaction; a concurrent-write conflict (P2034) is a client-visible 409, not a 500. */
  private async serializable<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw new ConflictException('Un autre changement est en cours. Réessayez.');
      }
      throw error;
    }
  }

  private async requireHouseholdTarget(userId: string, householdId: string) {
    const membership = await this.prisma.householdMember.findUnique({
      where: { userId_householdId: { userId, householdId } },
    });
    if (!membership) throw new BadRequestException('Cette personne doit faire partie du foyer.');
  }

  private async requireAccessRow(tx: Prisma.TransactionClient, accountId: string, userId: string) {
    const row = await tx.accountAccess.findUnique({
      where: { accountId_userId: { accountId, userId } },
    });
    if (!row) throw new NotFoundException('Accès introuvable.');
    return row;
  }

  private async requireAnotherOwner(tx: Prisma.TransactionClient, accountId: string) {
    const owners = await tx.accountAccess.count({
      where: { accountId, role: AccountAccessRole.OWNER },
    });
    if (owners <= 1) throw new BadRequestException('Un compte doit garder au moins un propriétaire.');
  }
}
