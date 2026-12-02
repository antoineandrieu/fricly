import { BadRequestException, ConflictException } from '@nestjs/common';
import { HouseholdRole } from '@prisma/client';
import { createHash } from 'crypto';
import { HouseholdsService } from './households.service';

const normalizedEmail = 'child@example.com';

function createPrisma(overrides: any = {}) {
  const prisma: any = {
    household: {
      create: jest.fn(),
      ...overrides.household,
    },
    category: {
      create: jest.fn(),
      ...overrides.category,
    },
    householdMember: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      ...overrides.householdMember,
    },
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      ...overrides.user,
    },
    householdInvite: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      ...overrides.householdInvite,
    },
    childGuardian: {
      upsert: jest.fn(),
      delete: jest.fn(),
      ...overrides.childGuardian,
    },
    $transaction: jest.fn((callback: any) => callback(prisma)),
  };
  return prisma;
}

describe('HouseholdsService family workflows', () => {
  it('creates a seven-day, hashed invitation for an unregistered normalized email', async () => {
    const prisma = createPrisma({
      householdMember: { findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.ADMIN }) },
      user: { findUnique: jest.fn().mockResolvedValue(null) },
      householdInvite: { create: jest.fn().mockResolvedValue({ id: 'invite-1' }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    const result = await service.createInvite({ householdId: 'household-1', email: ' Child@Example.COM ', role: HouseholdRole.CHILD }, 'admin-1');

    const rawToken = (result as any).token;
    expect(result).toEqual(expect.objectContaining({ id: 'invite-1', token: expect.any(String) }));
    const input = prisma.householdInvite.create.mock.calls[0][0].data;
    expect(input).toEqual(expect.objectContaining({
      householdId: 'household-1',
      email: normalizedEmail,
      role: HouseholdRole.CHILD,
      tokenHash: createHash('sha256').update(rawToken).digest('hex'),
    }));
    expect(input.tokenHash).not.toBe(rawToken);
    expect(input.expiresAt.getTime() - Date.now()).toBeGreaterThan(6 * 24 * 60 * 60 * 1000);
    expect(input.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000);
  });

  it('adds a registered user with the matching email immediately', async () => {
    const prisma = createPrisma({
      householdMember: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce({ role: HouseholdRole.ADMIN })
          .mockResolvedValueOnce(null),
        create: jest.fn().mockResolvedValue({ userId: 'child-1', role: HouseholdRole.CHILD }),
      },
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'child-1', email: normalizedEmail }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    const result = await service.createInvite({ householdId: 'household-1', email: normalizedEmail, role: HouseholdRole.CHILD }, 'admin-1');

    expect(result).toEqual({ userId: 'child-1', role: HouseholdRole.CHILD });
    expect(prisma.householdMember.create).toHaveBeenCalledWith({
      data: { householdId: 'household-1', userId: 'child-1', role: HouseholdRole.CHILD },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
    expect(prisma.householdInvite.create).not.toHaveBeenCalled();
  });

  it('rejects invite creation by a non-admin', async () => {
    const prisma = createPrisma({
      householdMember: { findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.MEMBER }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await expect(service.createInvite({ householdId: 'household-1', email: normalizedEmail, role: HouseholdRole.MEMBER }, 'member-1'))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it.each([
    ['expired', { expiresAt: new Date('2026-01-01'), acceptedAt: null, revokedAt: null }],
    ['revoked', { expiresAt: new Date('2099-01-01'), acceptedAt: null, revokedAt: new Date('2026-01-01') }],
    ['already accepted', { expiresAt: new Date('2099-01-01'), acceptedAt: new Date('2026-01-01'), revokedAt: null }],
  ])('rejects a %s invitation', async (_state, state) => {
    const prisma = createPrisma({
      householdInvite: { findUnique: jest.fn().mockResolvedValue({ id: 'invite-1', email: normalizedEmail, householdId: 'household-1', role: HouseholdRole.MEMBER, ...state }) },
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'member-1', email: normalizedEmail }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await expect(service.acceptInvite('raw-token', 'member-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.householdMember.create).not.toHaveBeenCalled();
  });

  it('rejects an invitation accepted by a different normalized email', async () => {
    const prisma = createPrisma({
      householdInvite: { findUnique: jest.fn().mockResolvedValue({ id: 'invite-1', email: normalizedEmail, householdId: 'household-1', role: HouseholdRole.MEMBER, expiresAt: new Date('2099-01-01'), acceptedAt: null, revokedAt: null }) },
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'other-1', email: 'other@example.com' }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await expect(service.acceptInvite('raw-token', 'other-1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts an invitation once and records the acceptance', async () => {
    const prisma = createPrisma({
      householdInvite: {
        findUnique: jest.fn().mockResolvedValue({ id: 'invite-1', email: normalizedEmail, householdId: 'household-1', role: HouseholdRole.MEMBER, expiresAt: new Date('2099-01-01'), acceptedAt: null, revokedAt: null }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'member-1', email: normalizedEmail }) },
      householdMember: { create: jest.fn().mockResolvedValue({ userId: 'member-1' }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await service.acceptInvite('raw-token', 'member-1');

    expect(prisma.householdMember.create).toHaveBeenCalledWith({
      data: { householdId: 'household-1', userId: 'member-1', role: HouseholdRole.MEMBER },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
    expect(prisma.householdInvite.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'invite-1', acceptedAt: null, revokedAt: null }),
      data: { acceptedAt: expect.any(Date) },
    }));
  });

  it('lists members only for a household member', async () => {
    const prisma = createPrisma({
      householdMember: {
        findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.MEMBER }),
        findMany: jest.fn().mockResolvedValue([{ userId: 'member-1' }]),
      },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await expect(service.listMembers('household-1', 'member-1')).resolves.toEqual([{ userId: 'member-1' }]);
    expect(prisma.householdMember.findMany).toHaveBeenCalledWith({
      where: { householdId: 'household-1' },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
  });

  it('returns member profiles without password hashes', async () => {
    const prisma = createPrisma({
      householdMember: {
        findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.MEMBER }),
        findMany: jest.fn().mockResolvedValue([]),
      },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await service.listMembers('household-1', 'member-1');

    expect(prisma.householdMember.findMany).toHaveBeenCalledWith({
      where: { householdId: 'household-1' },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
  });

  it('revokes an invitation only as a household admin', async () => {
    const prisma = createPrisma({
      householdMember: { findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.ADMIN }) },
      householdInvite: { findUnique: jest.fn().mockResolvedValue({ id: 'invite-1', householdId: 'household-1' }), update: jest.fn().mockResolvedValue({ id: 'invite-1' }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await service.revokeInvite('invite-1', 'admin-1');

    expect(prisma.householdInvite.update).toHaveBeenCalledWith({
      where: { id: 'invite-1' },
      data: { revokedAt: expect.any(Date) },
      select: { id: true, householdId: true, email: true, role: true, expiresAt: true, revokedAt: true },
    });
  });

  it('allows an admin to assign two admin guardians to a child in the same household', async () => {
    const prisma = createPrisma({
      householdMember: {
        findUnique: jest.fn(({ where }: any) => {
          const { userId } = where.userId_householdId;
          return Promise.resolve({ role: userId === 'child-1' ? HouseholdRole.CHILD : HouseholdRole.ADMIN });
        }),
      },
      childGuardian: { upsert: jest.fn().mockResolvedValue({ id: 'guardian-link' }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await service.setGuardian('child-1', 'guardian-1', 'household-1', 'admin-1');
    await service.setGuardian('child-1', 'guardian-2', 'household-1', 'admin-1');

    expect(prisma.childGuardian.upsert).toHaveBeenCalledTimes(2);
    expect(prisma.childGuardian.upsert).toHaveBeenNthCalledWith(2, {
      where: { householdId_childUserId_guardianUserId: { householdId: 'household-1', childUserId: 'child-1', guardianUserId: 'guardian-2' } },
      create: { householdId: 'household-1', childUserId: 'child-1', guardianUserId: 'guardian-2' },
      update: {},
    });
  });

  it('rejects a guardian who is not an admin or a member of the household', async () => {
    const prisma = createPrisma({
      householdMember: {
        findUnique: jest.fn(({ where }: any) => {
          const { userId } = where.userId_householdId;
          return Promise.resolve({ role: userId === 'child-1' ? HouseholdRole.CHILD : userId === 'admin-1' ? HouseholdRole.ADMIN : HouseholdRole.MEMBER });
        }),
      },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await expect(service.setGuardian('child-1', 'member-1', 'household-1', 'admin-1')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('uses the shared access service for household membership checks', async () => {
    const prisma = createPrisma({
      householdMember: { findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.ADMIN }) },
      householdInvite: { create: jest.fn().mockResolvedValue({ id: 'invite-1' }) },
    });
    const accessService: any = { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) };
    const service = new HouseholdsService(prisma as any, accessService);

    await service.createInvite({ householdId: 'household-1', email: normalizedEmail, role: HouseholdRole.MEMBER }, 'admin-1');

    expect(accessService.requireHouseholdMember).toHaveBeenCalledWith('admin-1', 'household-1');
  });

  it('looks up registered direct-add users case-insensitively', async () => {
    const prisma = createPrisma({
      householdMember: {
        findUnique: jest.fn().mockResolvedValueOnce({ role: HouseholdRole.ADMIN }).mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'member-1' }),
      },
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'child-1', email: 'Child@Example.com' }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await service.createInvite({ householdId: 'household-1', email: normalizedEmail, role: HouseholdRole.CHILD }, 'admin-1');

    expect(prisma.user.findFirst).toHaveBeenCalledWith({ where: { email: { equals: normalizedEmail, mode: 'insensitive' } }, select: { id: true } });
    expect(prisma.householdInvite.create).not.toHaveBeenCalled();
  });

  it('direct-adds by trimmed, case-insensitive email without loading auth secrets', async () => {
    const prisma = createPrisma({
      householdMember: {
        findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.ADMIN }),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'member-1' }),
      },
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'child-1' }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await service.addMember('household-1', '  Child@EXAMPLE.com ', HouseholdRole.CHILD, 'admin-1');

    expect(prisma.user.findFirst).toHaveBeenCalledWith({ where: { email: { equals: normalizedEmail, mode: 'insensitive' } }, select: { id: true } });
    expect(JSON.stringify(prisma.householdMember.create.mock.calls[0][0])).not.toContain('passwordHash');
  });

  it('selects public member fields when creating a household', async () => {
    const prisma = createPrisma({ household: { create: jest.fn().mockResolvedValue({ id: 'household-1' }) } });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn() } as any);

    await service.create('Family', 'admin-1');

    expect(prisma.household.create).toHaveBeenCalledWith(expect.objectContaining({
      include: { members: { include: { user: { select: { id: true, email: true, name: true } } } } },
    }));
  });

  it('selects public member fields when getting a household', async () => {
    const prisma = createPrisma({
      householdMember: { findFirst: jest.fn().mockResolvedValue({ household: { id: 'household-1' } }) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn() } as any);

    await service.getById('household-1', 'member-1');

    expect(prisma.householdMember.findFirst).toHaveBeenCalledWith({
      where: { householdId: 'household-1', userId: 'member-1' },
      include: { household: { include: { members: { include: { user: { select: { id: true, email: true, name: true } } } } } } },
    });
  });

  it('lists only pending invitations without token hashes for admins', async () => {
    const prisma = createPrisma({
      householdMember: { findUnique: jest.fn().mockResolvedValue({ role: HouseholdRole.ADMIN }) },
      householdInvite: { findMany: jest.fn().mockResolvedValue([]) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await service.listInvites('household-1', 'admin-1');

    expect(prisma.householdInvite.findMany).toHaveBeenCalledWith({
      where: { householdId: 'household-1', acceptedAt: null, revokedAt: null, expiresAt: { gt: expect.any(Date) } },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('lists guardian links for household members', async () => {
    const prisma = createPrisma({
      childGuardian: { findMany: jest.fn().mockResolvedValue([{ childUserId: 'c', guardianUserId: 'g' }]) },
    });
    const service = new HouseholdsService(prisma as any, { requireHouseholdMember: jest.fn().mockResolvedValue(undefined) } as any);

    await expect(service.listGuardians('household-1', 'member-1')).resolves.toEqual([{ childUserId: 'c', guardianUserId: 'g' }]);
    expect(prisma.childGuardian.findMany).toHaveBeenCalledWith({
      where: { householdId: 'household-1' },
      select: { childUserId: true, guardianUserId: true },
    });
  });
});

describe('HouseholdsService.acceptInvite duplicate membership', () => {
  it('returns 409 instead of a 500 when the user is already a member', async () => {
    const email = 'child@example.com';
    const prisma = createPrisma({
      householdInvite: {
        findUnique: jest.fn().mockResolvedValue({ id: 'i', householdId: 'h', email, role: HouseholdRole.CHILD, expiresAt: new Date(Date.now() + 1e6), acceptedAt: null, revokedAt: null }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      user: { findUnique: jest.fn().mockResolvedValue({ id: 'u', email }) },
      householdMember: { create: jest.fn().mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' })) },
    });
    const service = new HouseholdsService(prisma, {} as any);
    await expect(service.acceptInvite('tok', 'u')).rejects.toBeInstanceOf(ConflictException);
  });
});

