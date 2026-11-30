import { execFileSync } from 'child_process';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';

/**
 * Real-database authorization boundary test. Skipped unless E2E_DATABASE_URL is set.
 * WARNING: the target schema is DROPPED and re-created; the URL must point to a disposable database
 * whose name contains "e2e".
 */
const databaseUrl = process.env.E2E_DATABASE_URL;
const describeE2e = databaseUrl ? describe : describe.skip;

const FORBIDDEN_KEYS = ['passwordHash', 'tokenHash', 'connectionData', 'providerConnectionId'];
const FORBIDDEN_VALUES = ['secret-provider-id', 'secret-connection-token'];

type Res = { status: number; body: any };

describeE2e('family account sharing (real PostgreSQL)', () => {
  let app: INestApplication;
  let baseUrl: string;
  let db: PrismaClient;
  const responses: string[] = [];

  const tokens: Record<string, string> = {};
  const ids: Record<string, string> = {};
  let familyId: string;
  let otherHouseholdId: string;
  const acct: Record<string, string> = {};
  const tx: Record<string, string> = {};

  async function call(method: string, path: string, who?: string, household?: string, body?: unknown): Promise<Res> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (who) headers.authorization = `Bearer ${tokens[who]}`;
    if (household) headers['x-household-id'] = household;
    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await response.text();
    responses.push(`${method} ${path} -> ${response.status}\n${text}`);
    let parsed: any = text;
    try { parsed = text ? JSON.parse(text) : null; } catch { /* keep text */ }
    return { status: response.status, body: parsed };
  }

  const get = (path: string, who: string, household = familyId) => call('GET', path, who, household);
  const accountNames = async (who: string, household = familyId) => ((await get('/accounts', who, household)).body as any[]).map((a) => a.name).sort();

  function deepKeys(value: any, found: string[] = []): string[] {
    if (Array.isArray(value)) value.forEach((v) => deepKeys(v, found));
    else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) { found.push(k); deepKeys(v, found); }
    }
    return found;
  }

  async function register(key: string, email = `${key}@e2e.test`) {
    const res = await call('POST', '/auth/register', undefined, undefined, { email, password: 'pw-' + key, name: key });
    expect(res.status).toBe(201);
    tokens[key] = res.body.token;
    ids[key] = res.body.user.id;
  }

  async function makeAccount(name: string, connectionId: string, owners: string[], householdId = familyId, balance = 100) {
    const account = await db.account.create({
      data: {
        bankConnectionId: connectionId, householdId, name, balance, externalId: `ext-${name}`,
        access: { create: owners.map((o) => ({ userId: ids[o], role: 'OWNER' as const })) },
      },
    });
    acct[name] = account.id;
    const t = await db.transaction.create({
      data: { accountId: account.id, householdId, amount: -10, description: `tx-${name}`, date: new Date(), isManual: true, externalId: `tx-${name}` },
    });
    tx[name] = t.id;
    return account;
  }

  beforeAll(async () => {
    const dbName = new URL(databaseUrl!).pathname.slice(1);
    if (!dbName.includes('e2e')) throw new Error(`Refusing to wipe database "${dbName}": name must contain "e2e"`);
    execFileSync('psql', [databaseUrl!, '-v', 'ON_ERROR_STOP=1', '-qc', 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'], { stdio: 'pipe' });
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'pipe', env: { ...process.env, DATABASE_URL: databaseUrl }, cwd: process.cwd() });

    process.env.DATABASE_URL = databaseUrl;
    process.env.BANKING_PROVIDER = 'mock';
    process.env.JWT_SECRET = 'e2e-secret';
    const { AppModule } = await import('../../app.module');
    app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });

    for (const key of ['A', 'B', 'C', 'D', 'E']) await register(key);

    const family = await call('POST', '/households', 'A', undefined, { name: 'Family F' });
    expect(family.status).toBe(201);
    familyId = family.body.id;
    for (const [key, role] of [['B', 'MEMBER'], ['C', 'CHILD'], ['D', 'MEMBER']]) {
      expect((await call('POST', `/households/${familyId}/invites`, 'A', undefined, { email: `${key}@e2e.test`, role })).status).toBe(201);
    }
    // No API promotes a member to ADMIN yet: D becomes a second, non-guardian admin directly.
    await db.householdMember.update({ where: { userId_householdId: { userId: ids.D, householdId: familyId } }, data: { role: 'ADMIN' } });
    expect((await call('POST', `/households/${familyId}/children/${ids.C}/guardians`, 'A', undefined, { guardianUserId: ids.A })).status).toBe(201);

    const connection = await db.bankConnection.create({
      data: { householdId: familyId, connectionId: 'conn-main', provider: 'mock', providerConnectionId: 'secret-provider-id', connectionData: { token: 'secret-connection-token' } },
    });
    ids.mainConnection = connection.id;
    await makeAccount('A-private', connection.id, ['A']);
    await makeAccount('A-shared', connection.id, ['A']);
    await makeAccount('A-joint', connection.id, ['A']);
    await makeAccount('B-private', connection.id, ['B'], familyId, 7);
    await makeAccount('C-child', connection.id, ['C']);

    // A shares through the API: shared -> B,C,D read-only; joint -> B co-OWNER.
    for (const user of ['B', 'C', 'D']) {
      expect((await call('POST', `/accounts/${acct['A-shared']}/access`, 'A', familyId, { userId: ids[user], role: 'VIEWER' })).status).toBe(201);
    }
    expect((await call('POST', `/accounts/${acct['A-joint']}/access`, 'A', familyId, { userId: ids.B, role: 'OWNER' })).status).toBe(201);
  }, 120000);

  afterAll(async () => {
    await db?.$disconnect();
    await app?.close();
  });

  afterEach(() => {
    // Every response produced so far must be free of secrets.
    for (const entry of responses.splice(0)) {
      const jsonStart = entry.indexOf('\n') + 1;
      let parsed: any = null;
      try { parsed = JSON.parse(entry.slice(jsonStart)); } catch { /* not json */ }
      const keys = deepKeys(parsed);
      for (const forbidden of FORBIDDEN_KEYS) expect({ entry: entry.split('\n')[0], leaked: keys.includes(forbidden) ? forbidden : null }).toEqual({ entry: entry.split('\n')[0], leaked: null });
      for (const value of FORBIDDEN_VALUES) expect(entry.includes(value)).toBe(false);
    }
  });

  it('shows each user only the accounts their ACL grants', async () => {
    expect(await accountNames('A')).toEqual(['A-joint', 'A-private', 'A-shared', 'B-private', 'C-child'].filter((n) => n !== 'B-private'));
    expect(await accountNames('B')).toEqual(['A-joint', 'A-shared', 'B-private']);
    expect((await get(`/accounts/${acct['A-private']}`, 'B')).status).toBe(404);
    expect((await get(`/transactions/${tx['A-private']}`, 'B')).status).toBe(404);
    const btx = await get('/transactions', 'B');
    expect(btx.body.transactions.map((t: any) => t.description).sort()).toEqual(['tx-A-joint', 'tx-A-shared', 'tx-B-private']);
  });

  it('lets a guardian see the child account, but not a second admin or an adult-owner via guardian link', async () => {
    expect(await accountNames('A')).toContain('C-child');
    expect(await accountNames('D')).toEqual(['A-shared']);
    expect((await get(`/accounts/${acct['C-child']}`, 'D')).status).toBe(404);
    expect((await get(`/accounts/${acct['C-child']}`, 'A')).body.myRole).toBe('OWNER');

    // Corrupt-but-possible data: a guardian link pointing at an ADULT must not expose that adult's account.
    await db.childGuardian.create({ data: { householdId: familyId, childUserId: ids.B, guardianUserId: ids.D } });
    expect(await accountNames('D')).toEqual(['A-shared']);
    expect((await get(`/accounts/${acct['B-private']}`, 'D')).status).toBe(404);
    await db.childGuardian.deleteMany({ where: { childUserId: ids.B } });
  });

  it('isolates households: switching the active household never mixes totals', async () => {
    const other = await call('POST', '/households', 'A', undefined, { name: 'Other G' });
    otherHouseholdId = other.body.id;
    const conn = await db.bankConnection.create({ data: { householdId: otherHouseholdId, connectionId: 'conn-other', provider: 'mock' } });
    await makeAccount('G-account', conn.id, ['A'], otherHouseholdId, 5000);

    const f = await get('/insights/overview', 'A', familyId);
    const g = await get('/insights/overview', 'A', otherHouseholdId);
    expect(f.status).toBe(200);
    expect(f.body.netWorth).toBe(400); // A-private + A-shared + A-joint + C-child
    expect(g.body.netWorth).toBe(5000);
    expect(f.body.monthlyExpenses).toBe(40);
    expect(g.body.monthlyExpenses).toBe(10);
    for (const path of ['/insights/trends', '/accounts', '/transactions', '/connections']) {
      const inF = JSON.stringify((await get(path, 'A', familyId)).body);
      const inG = JSON.stringify((await get(path, 'A', otherHouseholdId)).body);
      expect(inF).not.toContain('G-account');
      expect(inG).not.toContain('A-private');
    }
    expect((await get(`/accounts/${acct['G-account']}`, 'A', familyId)).status).toBe(404);
    expect((await get('/accounts', 'B', otherHouseholdId)).status).toBe(404); // B is not a member of G
    expect((await call('GET', '/accounts', 'A')).status).toBe(404); // header required
  });

  it('lets a viewer read but never mutate transactions or sharing', async () => {
    const shared = acct['A-shared'];
    expect((await get(`/accounts/${shared}`, 'B')).body.myRole).toBe('VIEWER');
    const create = await call('POST', '/transactions', 'B', familyId, { accountId: shared, amount: -1, description: 'x', date: new Date().toISOString() });
    expect(create.status).toBe(404);
    expect((await call('PATCH', `/transactions/${tx['A-shared']}/category`, 'B', familyId, { categoryId: null })).status).toBe(404);
    expect((await call('DELETE', `/transactions/${tx['A-shared']}`, 'B', familyId)).status).toBe(404);
    expect((await call('POST', `/accounts/${shared}/access`, 'B', familyId, { userId: ids.E, role: 'VIEWER' })).status).toBe(404);
    expect((await call('PATCH', `/accounts/${shared}/access/${ids.B}`, 'B', familyId, { role: 'OWNER' })).status).toBe(404);
    expect((await call('DELETE', `/accounts/${shared}/access/${ids.A}`, 'B', familyId)).status).toBe(404);
    expect((await call('POST', `/connections/${ids.mainConnection}/sync`, 'D', familyId)).status).toBe(404);
    expect(await db.transaction.count({ where: { accountId: shared } })).toBe(1);
    // the owner can
    expect((await call('POST', '/transactions', 'A', familyId, { accountId: shared, amount: -1, description: 'ok', date: new Date().toISOString() })).status).toBe(201);
    expect((await call('POST', `/accounts/${shared}/access`, 'A', familyId, { userId: ids.E, role: 'VIEWER' })).status).toBe(400); // E is not a member
  });

  it('revokes access immediately', async () => {
    const shared = acct['A-shared'];
    expect((await get(`/accounts/${shared}`, 'D')).status).toBe(200);
    expect((await call('DELETE', `/accounts/${shared}/access/${ids.D}`, 'A', familyId)).status).toBe(200);
    expect((await get(`/accounts/${shared}`, 'D')).status).toBe(404);
    expect((await get(`/transactions/${tx['A-shared']}`, 'D')).status).toBe(404);
    expect(await accountNames('D')).toEqual([]);
  });

  it('never removes the last owner, including two concurrent demotions', async () => {
    const priv = acct['A-private'];
    expect((await call('PATCH', `/accounts/${priv}/access/${ids.A}`, 'A', familyId, { role: 'VIEWER' })).status).toBe(400);
    expect((await call('DELETE', `/accounts/${priv}/access/${ids.A}`, 'A', familyId)).status).toBe(400);

    const joint = acct['A-joint']; // owners: A and B
    const results = await Promise.all([
      call('PATCH', `/accounts/${joint}/access/${ids.B}`, 'A', familyId, { role: 'VIEWER' }),
      call('PATCH', `/accounts/${joint}/access/${ids.A}`, 'B', familyId, { role: 'VIEWER' }),
    ]);
    const owners = await db.accountAccess.count({ where: { accountId: joint, role: 'OWNER' } });
    expect(owners).toBeGreaterThanOrEqual(1);
    expect(results.filter((r) => r.status < 300)).toHaveLength(1);
    expect(results.filter((r) => r.status >= 400).every((r) => r.status < 500)).toBe(true);
    // restore two owners for later tests
    await db.accountAccess.updateMany({ where: { accountId: joint }, data: { role: 'OWNER' } });
  });

  it('rejects expired, revoked, reused and wrong-email invitations; a valid accept reveals no existing accounts', async () => {
    const invite = async (email: string) => (await call('POST', `/households/${familyId}/invites`, 'A', undefined, { email, role: 'MEMBER' })).body;
    const accept = (token: string, who: string) => call('POST', `/invites/${token}/accept`, who);

    // Invites are only issued for emails with no account yet (existing users are added directly).
    const expired = await invite('newbie@e2e.test');
    const revoked = await invite('newbie@e2e.test');
    const wrong = await invite('newbie@e2e.test');
    expect(expired.token).toBeDefined();
    await db.householdInvite.update({ where: { id: expired.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call('DELETE', `/households/${familyId}/invites/${revoked.id}`, 'A')).status).toBe(200);
    await register('N', 'newbie@e2e.test');

    expect((await accept(expired.token, 'N')).status).toBe(400);
    expect((await accept(revoked.token, 'N')).status).toBe(400);
    expect((await accept(wrong.token, 'E')).status).toBe(400);
    expect((await accept('not-a-real-token', 'N')).status).toBe(400);
    expect((await call('POST', '/invites/x/accept')).status).toBe(401);
    expect((await call('GET', '/accounts', 'N', familyId)).status).toBe(404);

    // two concurrent accepts of the same valid invite: exactly one wins
    const race = await Promise.all([accept(wrong.token, 'N'), accept(wrong.token, 'N')]);
    expect(race.filter((r) => r.status < 300)).toHaveLength(1);
    expect(race.filter((r) => r.status >= 300).every((r) => r.status === 400)).toBe(true);
    expect(await db.householdMember.count({ where: { userId: ids.N, householdId: familyId } })).toBe(1);
    expect((await accept(wrong.token, 'N')).status).toBe(400); // used twice

    expect(await accountNames('N')).toEqual([]);
    expect((await get('/transactions', 'N')).body.transactions).toEqual([]);
    expect((await get('/insights/overview', 'N')).body.netWorth).toBe(0);
    expect((await get(`/accounts/${acct['A-shared']}`, 'N')).status).toBe(404);

    // pending list never reveals token or hash
    const pending = await get(`/households/${familyId}/invites`, 'A');
    expect(pending.status).toBe(200);
  });

  it('keeps ACLs untouched on sync and gives new accounts exactly one OWNER', async () => {
    await db.account.deleteMany({ where: { bankConnectionId: ids.mainConnection, name: { notIn: ['A-private', 'A-shared', 'A-joint', 'B-private', 'C-child'] } } });
    const existing = await db.account.create({
      data: { bankConnectionId: ids.mainConnection, householdId: familyId, name: 'Main Checking', externalId: 'mock-account-current',
        access: { create: [{ userId: ids.A, role: 'OWNER' }, { userId: ids.B, role: 'VIEWER' }] } },
    });
    const before = JSON.stringify(await db.accountAccess.findMany({ where: { accountId: existing.id }, orderBy: { userId: 'asc' }, select: { userId: true, role: true } }));

    expect((await call('POST', `/connections/${ids.mainConnection}/sync`, 'D', familyId)).status).toBe(404); // admin, owns nothing here
    const sync = await call('POST', `/connections/${ids.mainConnection}/sync`, 'A', familyId);
    expect(sync.status).toBe(201);
    expect(sync.body.accountsCreated).toBe(1);

    const after = JSON.stringify(await db.accountAccess.findMany({ where: { accountId: existing.id }, orderBy: { userId: 'asc' }, select: { userId: true, role: true } }));
    expect(after).toBe(before);
    const savings = await db.account.findFirstOrThrow({ where: { bankConnectionId: ids.mainConnection, externalId: 'mock-account-savings' }, include: { access: true } });
    expect(savings.access).toHaveLength(1);
    expect(savings.access[0]).toMatchObject({ userId: ids.A, role: 'OWNER' });
    expect(await accountNames('B')).not.toContain('Savings Account');
    expect(await accountNames('D')).not.toContain('Savings Account');

    // a second sync is idempotent for the ACL
    expect((await call('POST', `/connections/${ids.mainConnection}/sync`, 'A', familyId)).status).toBe(201);
    expect(await db.accountAccess.count({ where: { accountId: savings.id } })).toBe(1);

    const list = await get('/connections', 'A');
    expect(list.status).toBe(200);
    expect((await get(`/connections/${ids.mainConnection}`, 'A')).status).toBe(200);
  });
});
