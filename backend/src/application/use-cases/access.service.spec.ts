import { AccountAccessRole } from '@prisma/client';
import { AccessService } from './access.service';

describe('AccessService.grantOwnerAccess', () => {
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
});
