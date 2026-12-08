import { Injectable, NotFoundException } from '@nestjs/common';
import { AccountAccessRole, HouseholdRole, Prisma } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class AccessService {
  constructor(private prisma: PrismaService) {}

  async grantOwnerAccess(accountId: string, userIds: string[]) {
    return Promise.all(userIds.map((userId) => this.prisma.accountAccess.upsert({
      where: { accountId_userId: { accountId, userId } },
      create: { accountId, userId, role: AccountAccessRole.OWNER },
      update: { role: AccountAccessRole.OWNER },
    })));
  }

  async requireHouseholdMember(userId: string, householdId: string): Promise<void> {
    const membership = await this.prisma.householdMember.findUnique({
      where: { userId_householdId: { userId, householdId } },
    });

    if (!membership) {
      throw new NotFoundException('Foyer introuvable.');
    }
  }

  /** Household-level writes (budgets, tags, categories): ADMIN and MEMBER only. 404 for everyone else. */
  async requireHouseholdWriter(userId: string, householdId: string): Promise<void> {
    const membership = await this.prisma.householdMember.findUnique({
      where: { userId_householdId: { userId, householdId } },
    });
    if (!membership || (membership.role !== HouseholdRole.ADMIN && membership.role !== HouseholdRole.MEMBER)) {
      throw new NotFoundException('Foyer introuvable.');
    }
  }

  accessibleAccountWhere(userId: string, householdId: string): Prisma.AccountWhereInput {
    return {
      householdId,
      OR: [
        { access: { some: { userId } } },
        {
          access: {
            some: {
              role: AccountAccessRole.OWNER,
              user: {
                householdMemberships: {
                  some: { householdId, role: HouseholdRole.CHILD },
                },
                childGuardianships: {
                  some: {
                    householdId,
                    guardianUserId: userId,
                    guardianUser: {
                      householdMemberships: {
                        some: { householdId, role: 'ADMIN' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      ],
    };
  }

  ownerAccountWhere(userId: string, householdId: string): Prisma.AccountWhereInput {
    return {
      householdId,
      OR: [
        { access: { some: { userId, role: AccountAccessRole.OWNER } } },
        {
          access: {
            some: {
              role: AccountAccessRole.OWNER,
              user: {
                householdMemberships: {
                  some: { householdId, role: HouseholdRole.CHILD },
                },
                childGuardianships: {
                  some: {
                    householdId,
                    guardianUserId: userId,
                    guardianUser: {
                      householdMemberships: {
                        some: { householdId, role: 'ADMIN' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      ],
    };
  }

  async requireAccountOwner(userId: string, accountId: string, householdId: string): Promise<void> {
    await this.requireHouseholdMember(userId, householdId);

    const account = await this.prisma.account.findFirst({
      where: { id: accountId, ...this.ownerAccountWhere(userId, householdId) },
    });

    if (!account) {
      throw new NotFoundException('Compte introuvable.');
    }
  }

  /**
   * Sync needs ownership of at least one account of the connection. Disconnected
   * connections can never be synced. A connection without accounts has no known
   * owner, so only a household ADMIN may sync it (fail closed for everyone else).
   */
  async requireConnectionSyncAccess(userId: string, connectionId: string, householdId: string): Promise<void> {
    await this.requireHouseholdMember(userId, householdId);
    const connection = await this.prisma.bankConnection.findFirst({ where: { id: connectionId, householdId } });
    if (!connection || connection.status === 'disconnected') throw new NotFoundException('Connexion introuvable.');

    const anyAccount = await this.prisma.account.findFirst({ where: { bankConnectionId: connectionId, householdId } });
    if (!anyAccount) {
      const membership = await this.prisma.householdMember.findUnique({
        where: { userId_householdId: { userId, householdId } },
      });
      if (membership?.role !== HouseholdRole.ADMIN) throw new NotFoundException('Connexion introuvable.');
      return;
    }

    const owned = await this.prisma.account.findFirst({
      where: { bankConnectionId: connectionId, ...this.ownerAccountWhere(userId, householdId) },
    });
    if (!owned) throw new NotFoundException('Connexion introuvable.');
  }

  /** Disconnecting deletes every account of the connection: require owning all of them. */
  async requireConnectionFullOwner(userId: string, connectionId: string, householdId: string): Promise<void> {
    await this.requireHouseholdMember(userId, householdId);
    const connection = await this.prisma.bankConnection.findFirst({ where: { id: connectionId, householdId } });
    if (!connection) throw new NotFoundException('Connexion introuvable.');

    const notOwned = await this.prisma.account.findFirst({
      where: { bankConnectionId: connectionId, householdId, NOT: this.ownerAccountWhere(userId, householdId) },
    });
    const owned = await this.prisma.account.findFirst({
      where: { bankConnectionId: connectionId, ...this.ownerAccountWhere(userId, householdId) },
    });
    if (notOwned || !owned) throw new NotFoundException('Connexion introuvable.');
  }
}
