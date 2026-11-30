import { createFakePrisma, FakeData } from './fake-prisma';

export const H = 'household-1';

/**
 * alice  ADMIN   owns A (shared read-only with bob) and B (private)
 * bob    MEMBER  viewer of A
 * carol  MEMBER  unrelated
 * dad    ADMIN   guardian of kid (CHILD) AND has a guardianship row pointing at eve (adult MEMBER)
 * kid    CHILD   owns K
 * eve    MEMBER  adult, owns E; dad's link to eve must NOT grant access
 */
export function buildWorld() {
  const month = new Date();
  const d = (day: number) => new Date(month.getFullYear(), month.getMonth(), day, 12);
  const data: FakeData = {
    users: ['alice', 'bob', 'carol', 'dad', 'kid', 'eve', 'outsider'].map((id) => ({ id })),
    memberships: [
      { userId: 'alice', householdId: H, role: 'ADMIN' },
      { userId: 'bob', householdId: H, role: 'MEMBER' },
      { userId: 'carol', householdId: H, role: 'MEMBER' },
      { userId: 'dad', householdId: H, role: 'ADMIN' },
      { userId: 'kid', householdId: H, role: 'CHILD' },
      { userId: 'eve', householdId: H, role: 'MEMBER' },
      { userId: 'outsider', householdId: 'household-2', role: 'ADMIN' },
    ],
    guardianships: [
      { householdId: H, childUserId: 'kid', guardianUserId: 'dad' },
      { householdId: H, childUserId: 'eve', guardianUserId: 'dad' },
    ],
    connections: [
      { id: 'c1', householdId: H, provider: 'mock', providerConnectionId: 'p1', connectionData: { token: 'secret' }, status: 'active' },
      { id: 'c2', householdId: H, provider: 'mock', providerConnectionId: 'p2', status: 'active' },
      { id: 'c3', householdId: H, provider: 'mock', providerConnectionId: 'p3', status: 'active' },
      { id: 'c4', householdId: H, provider: 'mock', providerConnectionId: 'p4', status: 'active' },
      { id: 'c5', householdId: H, provider: 'mock', providerConnectionId: 'p5', status: 'active' }, // no accounts yet
      { id: 'c6', householdId: H, provider: 'mock', providerConnectionId: 'p6', status: 'disconnected' },
    ],
    accounts: [
      { id: 'A', householdId: H, bankConnectionId: 'c1', externalId: 'xa', balance: 1000 },
      { id: 'B', householdId: H, bankConnectionId: 'c1', externalId: 'xb', balance: 200 },
      { id: 'K', householdId: H, bankConnectionId: 'c2', externalId: 'xk', balance: 50 },
      { id: 'E', householdId: H, bankConnectionId: 'c3', externalId: 'xe', balance: 7 },
    ],
    access: [
      { id: 'a1', accountId: 'A', userId: 'alice', role: 'OWNER' },
      { id: 'a2', accountId: 'A', userId: 'bob', role: 'VIEWER' },
      { id: 'a3', accountId: 'B', userId: 'alice', role: 'OWNER' },
      { id: 'a4', accountId: 'K', userId: 'kid', role: 'OWNER' },
      { id: 'a5', accountId: 'E', userId: 'eve', role: 'OWNER' },
    ],
    transactions: [
      { id: 'tA', accountId: 'A', householdId: H, amount: -10, date: d(2), isManual: true, externalId: null },
      { id: 'tB', accountId: 'B', householdId: H, amount: -100, date: d(3), isManual: true, externalId: null },
      { id: 'tK', accountId: 'K', householdId: H, amount: -5, date: d(4), isManual: false, externalId: 'k1' },
      { id: 'tE', accountId: 'E', householdId: H, amount: 1000, date: d(5), isManual: false, externalId: 'e1' },
    ],
    budgets: [],
    categories: [],
  };
  return { data, prisma: createFakePrisma(data) };
}
