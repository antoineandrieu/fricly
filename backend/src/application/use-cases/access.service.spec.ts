import { AccountAccessRole, HouseholdRole } from '@prisma/client';
import { NotFoundException } from '@nestjs/common';
import { AccessService } from './access.service';

describe('AccessService', () => {
  it('creates one owner access row for an imported account', async () => {
    const prisma: any = {
      accountAccess: {
        upsert: jest.fn().mockResolvedValue({
          accountId: 'imported-account',
          userId: 'alice',
          role: AccountAccessRole.OWNER,
        }),
      },
    };
    const service = new AccessService(prisma);

    await service.grantOwnerAccess('imported-account', ['alice']);

    expect(prisma.accountAccess.upsert).toHaveBeenCalledWith({
      where: { accountId_userId: { accountId: 'imported-account', userId: 'alice' } },
      create: { accountId: 'imported-account', userId: 'alice', role: AccountAccessRole.OWNER },
      update: { role: AccountAccessRole.OWNER },
    });
  });

  it('creates owner access rows for both joint-account owners', async () => {
    const prisma: any = {
      accountAccess: {
        upsert: jest.fn().mockResolvedValue({}),
      },
    };
    const service = new AccessService(prisma);

    await service.grantOwnerAccess('joint-account', ['alice', 'bob']);

    expect(prisma.accountAccess.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.accountAccess.upsert).toHaveBeenNthCalledWith(2, {
      where: { accountId_userId: { accountId: 'joint-account', userId: 'bob' } },
      create: { accountId: 'joint-account', userId: 'bob', role: AccountAccessRole.OWNER },
      update: { role: AccountAccessRole.OWNER },
    });
  });

  it('uses the account and user compound key so repeated grants remain one access row', async () => {
    const prisma: any = {
      accountAccess: {
        upsert: jest.fn().mockResolvedValue({}),
      },
    };
    const service = new AccessService(prisma);

    await service.grantOwnerAccess('imported-account', ['alice']);
    await service.grantOwnerAccess('imported-account', ['alice']);

    expect(prisma.accountAccess.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.accountAccess.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { accountId_userId: { accountId: 'imported-account', userId: 'alice' } },
    }));
  });

  it('allows a member to select each household they belong to', async () => {
    const prisma: any = {
      householdMember: { findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.MEMBER }) },
    };
    const service = new AccessService(prisma);

    await expect(service.requireHouseholdMember('alice', 'household-a')).resolves.toBeUndefined();
    await expect(service.requireHouseholdMember('alice', 'household-b')).resolves.toBeUndefined();

    expect(prisma.householdMember.findUnique).toHaveBeenNthCalledWith(1, {
      where: { userId_householdId: { userId: 'alice', householdId: 'household-a' } },
    });
    expect(prisma.householdMember.findUnique).toHaveBeenNthCalledWith(2, {
      where: { userId_householdId: { userId: 'alice', householdId: 'household-b' } },
    });
  });

  it('returns not found when a user selects an unjoined household', async () => {
    const prisma: any = {
      householdMember: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const service = new AccessService(prisma);

    await expect(service.requireHouseholdMember('alice', 'household-bob')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('builds an account predicate for explicit owner, viewer, and joint-owner access', () => {
    const service = new AccessService({} as any);

    expect(service.accessibleAccountWhere('alice', 'household-a')).toEqual({
      householdId: 'household-a',
      OR: [
        { access: { some: { userId: 'alice' } } },
        {
          access: {
            some: {
              role: AccountAccessRole.OWNER,
              user: {
                householdMemberships: {
                  some: { householdId: 'household-a', role: HouseholdRole.CHILD },
                },
                childGuardianships: {
                  some: {
                    householdId: 'household-a',
                    guardianUserId: 'alice',
                    guardianUser: {
                      householdMemberships: {
                        some: { householdId: 'household-a', role: HouseholdRole.ADMIN },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      ],
    });
  });

  it('denies guardian visibility when the account owner is an adult household member', () => {
    const service = new AccessService({} as any);

    expect(service.accessibleAccountWhere('guardian', 'household-a')).toMatchObject({
      OR: [
        {},
        {
          access: {
            some: {
              user: {
                householdMemberships: {
                  some: { householdId: 'household-a', role: HouseholdRole.CHILD },
                },
              },
            },
          },
        },
      ],
    });
  });

  it('allows an admin guardian to manage an account owned by their child', async () => {
    const prisma: any = {
      householdMember: { findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.ADMIN }) },
      account: { findFirst: jest.fn().mockResolvedValue({ id: 'child-account' }) },
    };
    const service = new AccessService(prisma);

    await expect(service.requireAccountOwner('guardian', 'child-account', 'household-a')).resolves.toBeUndefined();
    expect(prisma.account.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'child-account',
        householdId: 'household-a',
        OR: [
          { access: { some: { userId: 'guardian', role: AccountAccessRole.OWNER } } },
          {
            access: {
              some: {
                role: AccountAccessRole.OWNER,
                user: {
                  householdMemberships: {
                    some: { householdId: 'household-a', role: HouseholdRole.CHILD },
                  },
                  childGuardianships: {
                    some: {
                      householdId: 'household-a',
                      guardianUserId: 'guardian',
                      guardianUser: {
                        householdMemberships: {
                          some: { householdId: 'household-a', role: HouseholdRole.ADMIN },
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
  });

  it('denies guardian management when the account owner is an adult household member', async () => {
    const prisma: any = {
      householdMember: { findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.ADMIN }) },
      account: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new AccessService(prisma);

    await expect(service.requireAccountOwner('guardian', 'adult-account', 'household-a')).rejects.toBeInstanceOf(NotFoundException);
    const guardianOwner = prisma.account.findFirst.mock.calls[0][0].where.OR[1].access.some.user;
    expect(guardianOwner.householdMemberships).toEqual({
      some: { householdId: 'household-a', role: HouseholdRole.CHILD },
    });
  });

  it('returns not found when an adult is not guardian of the child owner', async () => {
    const prisma: any = {
      householdMember: { findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.ADMIN }) },
      account: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new AccessService(prisma);

    await expect(service.requireAccountOwner('other-adult', 'child-account', 'household-a')).rejects.toBeInstanceOf(NotFoundException);
  });
});
