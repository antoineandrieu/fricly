/**
 * Minimal in-memory Prisma double that really evaluates `where` predicates
 * (AND/OR/NOT, operators, to-one and to-many relation filters) against a
 * hydrated object graph. It lets access-control tests exercise the real
 * predicates built by AccessService instead of asserting on mock calls.
 */
type Row = Record<string, any>;

export interface FakeData {
  users: Row[];
  memberships: Row[]; // userId, householdId, role
  guardianships: Row[]; // householdId, childUserId, guardianUserId
  connections: Row[]; // id, householdId, ...
  accounts: Row[]; // id, householdId, bankConnectionId, externalId, balance...
  access: Row[]; // accountId, userId, role
  transactions: Row[];
  budgets?: Row[];
  categories?: Row[];
  tags?: Row[];
  savingsGoals?: Row[];
  assets?: Row[];
}

const OPERATORS = ['equals', 'in', 'notIn', 'lt', 'lte', 'gt', 'gte', 'not'];

function cmp(value: any, op: string, arg: any): boolean {
  const v = value instanceof Date ? value.getTime() : value;
  const a = arg instanceof Date ? arg.getTime() : arg;
  switch (op) {
    case 'equals': return v === a;
    case 'in': return (arg as any[]).includes(value);
    case 'notIn': return !(arg as any[]).includes(value);
    case 'lt': return v < a;
    case 'lte': return v <= a;
    case 'gt': return v > a;
    case 'gte': return v >= a;
    case 'not': return v !== a;
    default: throw new Error(`unsupported operator ${op}`);
  }
}

export function matches(obj: Row | null | undefined, where: Row | undefined): boolean {
  if (!where) return true;
  if (!obj) return false;
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === 'AND') {
      if (!([] as Row[]).concat(cond).every((c) => matches(obj, c))) return false;
    } else if (key === 'OR') {
      if (!(cond as Row[]).some((c) => matches(obj, c))) return false;
    } else if (key === 'NOT') {
      if (([] as Row[]).concat(cond).some((c) => matches(obj, c))) return false;
    } else {
      const value = obj[key];
      if (Array.isArray(value)) {
        if (cond.some !== undefined) {
          if (!value.some((v) => matches(v, cond.some))) return false;
        } else if (cond.none !== undefined) {
          if (value.some((v) => matches(v, cond.none))) return false;
        } else if (cond.every !== undefined) {
          if (!value.every((v) => matches(v, cond.every))) return false;
        } else throw new Error(`unsupported list filter on ${key}`);
      } else if (
        cond !== null && typeof cond === 'object' && !(cond instanceof Date)
        && Object.keys(cond).every((k) => OPERATORS.includes(k))
      ) {
        for (const [op, arg] of Object.entries(cond)) if (!cmp(value, op, arg)) return false;
      } else if (cond !== null && typeof cond === 'object' && !(cond instanceof Date)) {
        if (!matches(value, cond)) return false; // to-one relation
      } else if (value !== cond) return false;
    }
  }
  return true;
}

export function createFakePrisma(data: FakeData) {
  let seq = 0;
  const id = (p: string) => `${p}-${++seq}`;

  const userGraph = (userId: string): Row => {
    const user = data.users.find((u) => u.id === userId) ?? { id: userId };
    return {
      ...user,
      householdMemberships: data.memberships.filter((m) => m.userId === userId),
      childGuardianships: data.guardianships
        .filter((g) => g.childUserId === userId)
        .map((g) => ({ ...g, guardianUser: userGraph(g.guardianUserId) })),
    };
  };
  const accountGraph = (a: Row): Row => ({
    ...a,
    access: data.access.filter((x) => x.accountId === a.id).map((x) => ({ ...x, user: userGraph(x.userId) })),
    bankConnection: data.connections.find((c) => c.id === a.bankConnectionId),
  });
  const txGraph = (t: Row): Row => {
    const account = data.accounts.find((a) => a.id === t.accountId);
    return { ...t, account: account ? accountGraph(account) : undefined, tags: t.tags ?? [], category: null };
  };
  const connGraph = (c: Row, includeWhere?: Row): Row => ({
    ...c,
    accounts: data.accounts
      .filter((a) => a.bankConnectionId === c.id)
      .map(accountGraph)
      .filter((a) => matches(a, includeWhere)),
  });
  const unfiltered = (c: Row) => connGraph(c);

  const paginate = (rows: Row[], args: Row) =>
    rows.slice(args.skip ?? 0, args.take === undefined ? undefined : (args.skip ?? 0) + args.take);
  const strip = (r: Row) => {
    const { account, tags, category, access, bankConnection, accounts, ...rest } = r;
    return rest;
  };

  const shapeAccount = (a: Row, args: Row) => {
    const sel = args.include?.bankConnection?.select;
    return sel && a.bankConnection ? { ...a, bankConnection: Object.fromEntries(Object.keys(sel).filter((k) => sel[k]).map((k) => [k, a.bankConnection[k]])) } : a;
  };
  const pick = (row: Row, select?: Row) => {
    if (!select) return row;
    return Object.fromEntries(Object.keys(select).filter((k) => select[k] && k in row).map((k) => [k, row[k]]));
  };
  const prisma: any = {
    $transaction: async (fn: any) => {
      if (!Array.isArray(fn)) return fn(prisma);
      const results = [];
      for (const op of fn) results.push(await op);
      return results;
    },
    householdMember: {
      findUnique: async ({ where }: Row) => {
        const k = where.userId_householdId;
        return data.memberships.find((m) => m.userId === k.userId && m.householdId === k.householdId) ?? null;
      },
    },
    account: {
      findMany: async (args: Row = {}) =>
        paginate(data.accounts.map(accountGraph).filter((a) => matches(a, args.where)), args).map((a) => shapeAccount(a, args)),
      findFirst: async (args: Row = {}) => {
        const a = data.accounts.map(accountGraph).find((x) => matches(x, args.where));
        return a ? shapeAccount(a, args) : null;
      },
      findUnique: async ({ where }: Row) => {
        const k = where.bankConnectionId_externalId;
        const a = data.accounts.find((x) => x.bankConnectionId === k.bankConnectionId && x.externalId === k.externalId);
        return a ? accountGraph(a) : null;
      },
      upsert: async ({ where, create, update }: Row) => {
        const k = where.bankConnectionId_externalId;
        const existing = data.accounts.find((x) => x.bankConnectionId === k.bankConnectionId && x.externalId === k.externalId);
        if (existing) {
          if (update.access) throw new Error('resync must not touch ACL');
          Object.assign(existing, update);
          return existing;
        }
        const { access, ...rest } = create;
        const row = { id: id('account'), ...rest };
        data.accounts.push(row);
        if (access?.create) data.access.push({ id: id('access'), accountId: row.id, ...access.create });
        return row;
      },
      deleteMany: async ({ where }: Row) => {
        data.accounts = data.accounts.filter((a) => !matches(a, where));
      },
    },
    accountAccess: {
      findUnique: async ({ where }: Row) => {
        const k = where.accountId_userId;
        return data.access.find((x) => x.accountId === k.accountId && x.userId === k.userId) ?? null;
      },
      count: async ({ where }: Row = {}) => data.access.filter((x) => matches(x, where)).length,
      create: async ({ data: d }: Row) => {
        if (data.access.some((x) => x.accountId === d.accountId && x.userId === d.userId)) throw new Error('unique');
        const row = { id: id('access'), ...d };
        data.access.push(row);
        return row;
      },
      update: async ({ where, data: d }: Row) => {
        const k = where.accountId_userId;
        const row = data.access.find((x) => x.accountId === k.accountId && x.userId === k.userId);
        if (!row) throw new Error('not found');
        Object.assign(row, d);
        return row;
      },
      delete: async ({ where }: Row) => {
        const k = where.accountId_userId;
        const i = data.access.findIndex((x) => x.accountId === k.accountId && x.userId === k.userId);
        if (i < 0) throw new Error('not found');
        return data.access.splice(i, 1)[0];
      },
    },
    transaction: {
      findMany: async (args: Row = {}) => {
        let rows = data.transactions.map(txGraph).filter((t) => matches(t, args.where));
        if (args.orderBy?.date === 'desc') rows = rows.sort((a, b) => +b.date - +a.date);
        return paginate(rows, args);
      },
      findFirst: async (args: Row = {}) => data.transactions.map(txGraph).find((t) => matches(t, args.where)) ?? null,
      count: async ({ where }: Row = {}) => data.transactions.map(txGraph).filter((t) => matches(t, where)).length,
      findUnique: async ({ where }: Row) => {
        const k = where.accountId_externalId;
        return data.transactions.find((t) => t.accountId === k.accountId && t.externalId === k.externalId) ?? null;
      },
      upsert: async ({ where, create, update }: Row) => {
        const k = where.accountId_externalId;
        const existing = data.transactions.find((t) => t.accountId === k.accountId && t.externalId === k.externalId);
        if (existing) return Object.assign(existing, update);
        const row = { id: id('tx'), ...create };
        data.transactions.push(row);
        return row;
      },
      create: async ({ data: d }: Row) => {
        const { tags, ...rest } = d;
        const row = { id: id('tx'), ...rest };
        data.transactions.push(row);
        return row;
      },
      createMany: async ({ data: rows, skipDuplicates }: Row) => {
        let count = 0;
        for (const d of rows as Row[]) {
          const clash = d.externalId != null
            && data.transactions.some((t) => t.accountId === d.accountId && t.externalId === d.externalId);
          if (clash) {
            if (skipDuplicates) continue;
            throw new Error('Unique constraint failed on (accountId, externalId)');
          }
          data.transactions.push({ id: id('tx'), ...d });
          count++;
        }
        return { count };
      },
      update: async ({ where, data: d }: Row) => {
        const row = data.transactions.find((t) => t.id === where.id)!;
        const { tags, ...rest } = d;
        Object.assign(row, rest);
        if (tags?.connect) row.tags = [...(row.tags ?? []), ...tags.connect];
        if (tags?.disconnect) row.tags = (row.tags ?? []).filter((t: Row) => !tags.disconnect.some((x: Row) => x.id === t.id));
        return strip(row);
      },
      delete: async ({ where }: Row) => {
        const i = data.transactions.findIndex((t) => t.id === where.id);
        return data.transactions.splice(i, 1)[0];
      },
    },
    bankConnection: {
      findMany: async (args: Row = {}) => data.connections
        .filter((c) => matches(unfiltered(c), args.where))
        .map((c) => pick(connGraph(c, (args.select ?? args.include)?.accounts?.where), args.select)),
      findFirst: async (args: Row = {}) => {
        const c = data.connections.find((x) => matches(unfiltered(x), args.where));
        return c ? pick(connGraph(c, (args.select ?? args.include)?.accounts?.where), args.select) : null;
      },
      update: async ({ where, data: d }: Row) => {
        const row = data.connections.find((c) => c.id === where.id)!;
        return Object.assign(row, d);
      },
    },
    budget: {
      findMany: async (args: Row = {}) => (data.budgets ??= []).filter((b) => matches(b, args.where)),
      findFirst: async (args: Row = {}) => (data.budgets ??= []).find((b) => matches(b, args.where)) ?? null,
      create: async ({ data: d }: Row) => {
        const row = { id: id('budget'), ...d };
        (data.budgets ??= []).push(row);
        return row;
      },
      update: async ({ where, data: d }: Row) => Object.assign((data.budgets ??= []).find((b) => b.id === where.id)!, d),
      delete: async ({ where }: Row) => {
        const list = (data.budgets ??= []);
        return list.splice(list.findIndex((b) => b.id === where.id), 1)[0];
      },
    },
    category: {
      findUnique: async ({ where }: Row) => (data.categories ?? []).find((c) => c.id === where.id) ?? null,
      findMany: async (args: Row = {}) => (data.categories ??= []).filter((c) => matches(c, args.where)),
      create: async ({ data: d }: Row) => {
        const row = { id: id('category'), ...d };
        (data.categories ??= []).push(row);
        return row;
      },
    },
    asset: {
      findMany: async (args: Row = {}) => (data.assets ??= []).filter((asset) => matches(asset, args.where)),
      findFirst: async (args: Row = {}) => (data.assets ??= []).find((asset) => matches(asset, args.where)) ?? null,
      create: async ({ data: d }: Row) => {
        const row = { id: id('asset'), ...d };
        (data.assets ??= []).push(row);
        return row;
      },
      update: async ({ where, data: d }: Row) => Object.assign((data.assets ??= []).find((asset) => asset.id === where.id)!, d),
      delete: async ({ where }: Row) => {
        const list = data.assets ??= [];
        return list.splice(list.findIndex((asset) => asset.id === where.id), 1)[0];
      },
    },
    savingsGoal: {
      findUnique: async ({ where }: Row) => (data.savingsGoals ??= []).find((g) => g.householdId === where.householdId) ?? null,
      upsert: async ({ where, create, update }: Row) => {
        const list = data.savingsGoals ??= [];
        const existing = list.find((g) => g.householdId === where.householdId);
        if (existing) return Object.assign(existing, update);
        const row = { id: id('goal'), ...create };
        list.push(row);
        return row;
      },
      delete: async ({ where }: Row) => {
        const list = data.savingsGoals ??= [];
        const index = list.findIndex((g) => g.id === where.id);
        return list.splice(index, 1)[0];
      },
    },
    tag: {
      findMany: async (args: Row = {}) => (data.tags ??= []).filter((t) => matches(t, args.where)),
      create: async ({ data: d }: Row) => {
        const row = { id: id('tag'), ...d };
        (data.tags ??= []).push(row);
        return row;
      },
    },
  };
  return prisma;
}
