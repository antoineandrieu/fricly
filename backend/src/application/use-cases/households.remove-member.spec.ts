import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { matches } from '../../test-utils/fake-prisma';
import { AccessService } from './access.service';
import { HouseholdsService } from './households.service';

type Row = Record<string, any>;
const H1 = 'h1';
const H2 = 'h2';

/**
 * alice ADMIN h1+h2, adm2 ADMIN h1, bob MEMBER h1 + MEMBER h2, kid CHILD h1 (guardian alice), co MEMBER h1
 * Accounts (h1): J joint(bob OWNER, co OWNER, alice VIEWER) | S sole(bob OWNER, co VIEWER) | K kid-owned
 * Account (h2): X owned by bob
 */
function world() {
  const data = {
    users: [
      { id: 'alice', email: 'alice@x.io' }, { id: 'adm2', email: 'adm2@x.io' }, { id: 'bob', email: 'bob@x.io' },
      { id: 'kid', email: 'kid@x.io' }, { id: 'co', email: 'co@x.io' },
    ] as Row[],
    members: [
      { userId: 'alice', householdId: H1, role: 'ADMIN' }, { userId: 'alice', householdId: H2, role: 'ADMIN' },
      { userId: 'adm2', householdId: H1, role: 'ADMIN' }, { userId: 'bob', householdId: H1, role: 'MEMBER' },
      { userId: 'bob', householdId: H2, role: 'MEMBER' }, { userId: 'kid', householdId: H1, role: 'CHILD' },
      { userId: 'co', householdId: H1, role: 'MEMBER' },
    ] as Row[],
    accounts: [
      { id: 'J', householdId: H1 }, { id: 'S', householdId: H1 }, { id: 'K', householdId: H1 }, { id: 'X', householdId: H2 },
    ] as Row[],
    access: [
      { accountId: 'J', userId: 'bob', role: 'OWNER' }, { accountId: 'J', userId: 'co', role: 'OWNER' },
      { accountId: 'J', userId: 'alice', role: 'VIEWER' }, { accountId: 'S', userId: 'bob', role: 'OWNER' },
      { accountId: 'S', userId: 'co', role: 'VIEWER' }, { accountId: 'K', userId: 'kid', role: 'OWNER' },
      { accountId: 'X', userId: 'bob', role: 'OWNER' }, { accountId: 'X', userId: 'alice', role: 'VIEWER' },
    ] as Row[],
    guardians: [
      { householdId: H1, childUserId: 'kid', guardianUserId: 'alice' },
      { householdId: H1, childUserId: 'bob', guardianUserId: 'adm2' },
      { householdId: H2, childUserId: 'bob', guardianUserId: 'alice' },
    ] as Row[],
    invites: [
      { id: 'i1', householdId: H1, email: 'bob@x.io', acceptedAt: null, revokedAt: null },
      { id: 'i2', householdId: H2, email: 'bob@x.io', acceptedAt: null, revokedAt: null },
    ] as Row[],
  };
  const accessGraph = (a: Row) => ({ ...a, account: data.accounts.find((x) => x.id === a.accountId) });
  const prisma: any = {
    $transaction: jest.fn(async (fn: any) => {
      const snap = JSON.stringify(data);
      try { return await fn(prisma); } catch (e) { Object.assign(data, JSON.parse(snap)); throw e; }
    }),
    user: { findUnique: async ({ where }: Row) => data.users.find((u) => u.id === where.id) ?? null },
    householdMember: {
      findUnique: async ({ where: { userId_householdId: k } }: Row) => data.members.find((m) => m.userId === k.userId && m.householdId === k.householdId) ?? null,
      count: async ({ where }: Row) => data.members.filter((m) => matches(m, where)).length,
      create: async ({ data: d }: Row) => { data.members.push({ ...d }); return d; },
      delete: async ({ where: { userId_householdId: k } }: Row) => {
        const i = data.members.findIndex((m) => m.userId === k.userId && m.householdId === k.householdId);
        if (i < 0) throw new Error('P2025');
        return data.members.splice(i, 1)[0];
      },
    },
    accountAccess: {
      findMany: async ({ where }: Row) => data.access.map(accessGraph).filter((a) => matches(a, where)),
      count: async ({ where }: Row) => data.access.map(accessGraph).filter((a) => matches(a, where)).length,
      deleteMany: async ({ where }: Row) => {
        const doomed = data.access.filter((a) => matches(accessGraph(a), where));
        data.access = data.access.filter((a) => !doomed.includes(a));
        return { count: doomed.length };
      },
    },
    childGuardian: {
      deleteMany: async ({ where }: Row) => {
        const before = data.guardians.length;
        data.guardians = data.guardians.filter((g) => !matches(g, where));
        return { count: before - data.guardians.length };
      },
    },
    householdInvite: {
      updateMany: async ({ where, data: d }: Row) => {
        const hit = data.invites.filter((i) => matches(i, where));
        hit.forEach((i) => Object.assign(i, d));
        return { count: hit.length };
      },
    },
  };
  const service = new HouseholdsService(prisma, new AccessService(prisma));
  return { data, prisma, service };
}
const accessOf = (d: any, user: string, hh?: string) =>
  d.access.filter((a: Row) => a.userId === user && (!hh || d.accounts.find((x: Row) => x.id === a.accountId).householdId === hh))
    .map((a: Row) => `${a.accountId}:${a.role}`).sort();

describe('HouseholdsService.removeMember', () => {
  it('is admin-only', async () => {
    const { service, data } = world();
    await expect(service.removeMember(H1, 'co', 'bob')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.removeMember(H1, 'co', 'nobody')).rejects.toBeInstanceOf(NotFoundException);
    expect(data.members).toHaveLength(7);
  });

  it('404 for a target who is not a member of this household', async () => {
    const { service } = world();
    await expect(service.removeMember(H1, 'ghost', 'alice')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.removeMember(H2, 'kid', 'alice')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses to remove yourself', async () => {
    const { service, data } = world();
    await expect(service.removeMember(H1, 'alice', 'alice')).rejects.toBeInstanceOf(BadRequestException);
    expect(data.members.some((m) => m.userId === 'alice' && m.householdId === H1)).toBe(true);
  });

  it('refuses to remove the last ADMIN (409) and leaves everything intact', async () => {
    const { service, data } = world();
    data.members = data.members.filter((m) => !(m.userId === 'alice' && m.householdId === H1)); // adm2 is the only admin
    // a stale/racing requester that still passed the admin check
    jest.spyOn(service as any, 'requireAdmin').mockResolvedValue(undefined);
    const snapshot = JSON.stringify(data);
    await expect(service.removeMember(H1, 'adm2', 'racing-admin')).rejects.toBeInstanceOf(ConflictException);
    expect(JSON.stringify(data)).toBe(snapshot);
  });

  it('409 when the target is the last OWNER of an account, with no partial changes', async () => {
    const { service, data } = world();
    const snapshot = JSON.stringify(data);
    await expect(service.removeMember(H1, 'bob', 'alice')).rejects.toBeInstanceOf(ConflictException); // sole owner of S
    expect(JSON.stringify(data)).toBe(snapshot);
    await expect(service.removeMember(H1, 'kid', 'alice')).rejects.toBeInstanceOf(ConflictException); // sole owner of K
    expect(JSON.stringify(data)).toBe(snapshot);
  });

  it('removes the membership, ACL rows and guardian rows once owners are not orphaned', async () => {
    const { service, data } = world();
    data.access.find((a) => a.accountId === 'S' && a.userId === 'co')!.role = 'OWNER'; // S now has two owners
    await service.removeMember(H1, 'bob', 'alice');
    expect(data.members.some((m) => m.userId === 'bob' && m.householdId === H1)).toBe(false);
    expect(accessOf(data, 'bob', H1)).toEqual([]);
    expect(accessOf(data, 'co')).toEqual(['J:OWNER', 'S:OWNER']); // others untouched
    expect(data.guardians.filter((g) => g.householdId === H1 && (g.childUserId === 'bob' || g.guardianUserId === 'bob'))).toEqual([]);
    expect(data.guardians.some((g) => g.childUserId === 'kid')).toBe(true);
  });

  it('removes guardian rows where the target is the guardian', async () => {
    const { service, data } = world();
    await service.removeMember(H1, 'adm2', 'alice');
    expect(data.guardians.some((g) => g.guardianUserId === 'adm2')).toBe(false);
    expect(data.guardians).toHaveLength(2);
  });

  it('keeps cross-household rights intact', async () => {
    const { service, data } = world();
    data.access.find((a) => a.accountId === 'S' && a.userId === 'co')!.role = 'OWNER';
    await service.removeMember(H1, 'bob', 'alice');
    expect(data.members.some((m) => m.userId === 'bob' && m.householdId === H2)).toBe(true);
    expect(accessOf(data, 'bob', H2)).toEqual(['X:OWNER']);
    expect(data.guardians.some((g) => g.householdId === H2 && g.childUserId === 'bob')).toBe(true);
    expect(data.invites.find((i) => i.id === 'i2')!.revokedAt).toBeNull();
  });

  it('revokes pending invitations of the removed user for this household only', async () => {
    const { service, data } = world();
    data.access.find((a) => a.accountId === 'S' && a.userId === 'co')!.role = 'OWNER';
    await service.removeMember(H1, 'bob', 'alice');
    expect(data.invites.find((i) => i.id === 'i1')!.revokedAt).toBeInstanceOf(Date);
  });

  it('re-adding a removed user does not revive old access or guardianship', async () => {
    const { service, prisma, data } = world();
    data.access.find((a) => a.accountId === 'S' && a.userId === 'co')!.role = 'OWNER';
    await service.removeMember(H1, 'bob', 'alice');
    await prisma.householdMember.create({ data: { userId: 'bob', householdId: H1, role: 'MEMBER' } });
    expect(accessOf(data, 'bob', H1)).toEqual([]);
    expect(data.guardians.some((g) => g.householdId === H1 && g.childUserId === 'bob')).toBe(false);
  });
});
