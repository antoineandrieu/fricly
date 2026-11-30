import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountAccessRole, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AccessService } from './access.service';

@Injectable()
export class AccountsService {
  constructor(private prisma: PrismaService, private accessService: AccessService) {}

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

  async grantAccess(accountId: string, targetUserId: string, role: AccountAccessRole, requesterId: string, householdId: string) {
    await this.accessService.requireAccountOwner(requesterId, accountId, householdId);
    await this.requireHouseholdTarget(targetUserId, householdId);

    const existing = await this.prisma.accountAccess.findUnique({
      where: { accountId_userId: { accountId, userId: targetUserId } },
    });
    if (existing) throw new ConflictException('User already has access to this account');

    return this.prisma.accountAccess.create({ data: { accountId, userId: targetUserId, role } });
  }

  async changeAccessRole(accountId: string, targetUserId: string, role: AccountAccessRole, requesterId: string, householdId: string) {
    await this.accessService.requireAccountOwner(requesterId, accountId, householdId);
    const row = await this.requireAccessRow(accountId, targetUserId);

    if (row.role === AccountAccessRole.OWNER && role !== AccountAccessRole.OWNER) {
      await this.requireAnotherOwner(accountId);
    }

    return this.prisma.accountAccess.update({
      where: { accountId_userId: { accountId, userId: targetUserId } },
      data: { role },
    });
  }

  async revokeAccess(accountId: string, targetUserId: string, requesterId: string, householdId: string) {
    await this.accessService.requireAccountOwner(requesterId, accountId, householdId);
    const row = await this.requireAccessRow(accountId, targetUserId);

    if (row.role === AccountAccessRole.OWNER) {
      await this.requireAnotherOwner(accountId);
    }

    return this.prisma.accountAccess.delete({
      where: { accountId_userId: { accountId, userId: targetUserId } },
    });
  }

  private async requireHouseholdTarget(userId: string, householdId: string) {
    const membership = await this.prisma.householdMember.findUnique({
      where: { userId_householdId: { userId, householdId } },
    });
    if (!membership) throw new BadRequestException('Target user must be a member of the household');
  }

  private async requireAccessRow(accountId: string, userId: string) {
    const row = await this.prisma.accountAccess.findUnique({
      where: { accountId_userId: { accountId, userId } },
    });
    if (!row) throw new NotFoundException('Access not found');
    return row;
  }

  private async requireAnotherOwner(accountId: string) {
    const owners = await this.prisma.accountAccess.count({
      where: { accountId, role: AccountAccessRole.OWNER },
    });
    if (owners <= 1) throw new BadRequestException('An account must keep at least one owner');
  }
}
