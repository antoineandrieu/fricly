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
      throw new NotFoundException('Household not found');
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

  async requireAccountOwner(userId: string, accountId: string, householdId: string): Promise<void> {
    await this.requireHouseholdMember(userId, householdId);

    const account = await this.prisma.account.findFirst({
      where: {
        id: accountId,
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
      },
    });

    if (!account) {
      throw new NotFoundException('Account not found');
    }
  }
}
