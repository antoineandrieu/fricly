import { AccountsService } from './accounts.service';

describe('AccountsService visibility metadata', () => {
  it('returns access rows with user names and the caller role without secrets', async () => {
    const prisma: any = {
      account: {
        findMany: jest.fn()
          .mockResolvedValueOnce([
            { id: 'a1', name: 'Mine', access: [{ userId: 'u1', role: 'OWNER', user: { id: 'u1', name: 'Alice' } }] },
            { id: 'a2', name: 'Shared', access: [{ userId: 'u2', role: 'OWNER', user: { id: 'u2', name: 'Bob' } }] },
          ])
          .mockResolvedValueOnce([{ id: 'a1' }]),
      },
    };
    const accessService: any = { ownerAccountWhere: jest.fn().mockReturnValue({ householdId: 'h1' }) };
    const service = new AccountsService(prisma, accessService);

    const result = await service.list({ householdId: 'h1' }, { userId: 'u1', householdId: 'h1' });

    expect(prisma.account.findMany.mock.calls[0][0].include.access).toEqual({
      select: { userId: true, role: true, user: { select: { id: true, name: true } } },
    });
    expect(result.map((a: any) => a.myRole)).toEqual(['OWNER', 'VIEWER']);
    expect(accessService.ownerAccountWhere).toHaveBeenCalledWith('u1', 'h1');
  });
});

describe('AccountsService concurrent owner changes', () => {
  it.each(['changeAccessRole', 'revokeAccess'] as const)('%s maps a Serializable conflict (P2034) to 409 instead of 500', async (method) => {
    const { ConflictException } = await import('@nestjs/common');
    const { Prisma } = await import('@prisma/client');
    const prisma: any = {
      $transaction: jest.fn().mockRejectedValue(new Prisma.PrismaClientKnownRequestError('conflict', { code: 'P2034', clientVersion: 'x' })),
    };
    const accessService: any = { requireAccountOwner: jest.fn().mockResolvedValue(undefined) };
    const service = new AccountsService(prisma, accessService);

    const call = method === 'changeAccessRole'
      ? service.changeAccessRole('a1', 'u2', 'VIEWER' as any, 'u1', 'h1')
      : service.revokeAccess('a1', 'u2', 'u1', 'h1');
    await expect(call).rejects.toBeInstanceOf(ConflictException);
  });
});
