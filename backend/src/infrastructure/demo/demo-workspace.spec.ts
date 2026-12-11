import { execFileSync } from 'child_process';
import http from 'http';
import https from 'https';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { INestApplication, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';

/**
 * Real AppModule + disposable PostgreSQL. Needs DEMO_TEST_DATABASE_URL (name must contain "demo_test");
 * its public schema is dropped and rebuilt. Run with `npm run test:demo --prefix backend`.
 */
const databaseUrl = process.env.DEMO_TEST_DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;
const root = join(__dirname, '../../../..');

describe('ingress forwarded-address handling', () => {
  const conf = readFileSync(join(root, 'deploy/demo/nginx.conf'), 'utf8');
  const trusted = readFileSync(join(root, 'deploy/demo/trusted-front.conf'), 'utf8');
  const active = (text: string) => text.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));

  it('derives the client address from the connection, never from a caller-supplied header', () => {
    const lines = active(conf).join('\n');
    expect(lines).toContain('proxy_set_header X-Forwarded-For $remote_addr;');
    expect(lines).toContain('proxy_set_header X-Real-IP $remote_addr;');
    expect(lines).not.toMatch(/\$http_x_forwarded_for/i);
    expect(lines).not.toMatch(/\bmap\b/);
  });

  it('only honours a forwarded address from an explicitly trusted front gateway (none by default)', () => {
    expect(active(trusted)).toEqual([]);
    expect(active(conf).join('\n')).toContain('include /etc/nginx/demo/trusted-front.conf;');
    expect(active(conf).join('\n')).toContain('real_ip_header X-Forwarded-For;');
  });
});

describe('demo isolation in compose', () => {
  it('bounds per-request bodies and keeps the proxy as the only publisher', () => {
    expect(readFileSync(join(root, 'deploy/demo/nginx.conf'), 'utf8')).toMatch(/client_max_body_size 256k;/);
    expect(existsSync(join(root, 'backend/.dockerignore'))).toBe(true);
  });
});

describeDb('demo workspaces (real AppModule, PostgreSQL)', () => {
  let app: INestApplication;
  let base: string;
  let db: PrismaClient;
  let workspaces: any;
  let sessions: any;
  let outbound: string[] = [];
  const realHttpsRequest = https.request;
  const realHttpRequest = http.request;
  const realFetch = globalThis.fetch;

  const cookieOf = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0];
  let ipCounter = 0;
  const open = async () => {
    ipCounter += 1;
    const res = await fetch(`${base}/demo/session`, { method: 'POST', headers: { 'x-forwarded-for': `10.20.0.${ipCounter}` } });
    expect(res.status).toBe(201);
    const cookie = cookieOf(res);
    const resolved = await sessions.resolve(cookie.split('=')[1]);
    return { cookie, ...resolved };
  };
  const call = (method: string, path: string, cookie?: string, body?: unknown, headers: Record<string, string> = {}) =>
    fetch(`${base}${path}`, {
      method,
      headers: { ...(cookie ? { cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  const json = async (method: string, path: string, cookie: string, body?: unknown) => {
    const res = await call(method, path, cookie, body);
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const counts = async (householdId: string) => ({
    accounts: await db.account.count({ where: { householdId } }),
    transactions: await db.transaction.count({ where: { householdId } }),
    budgets: await db.budget.count({ where: { householdId } }),
    assets: await db.asset.count({ where: { householdId } }),
    members: await db.householdMember.count({ where: { householdId } }),
    invites: await db.householdInvite.count({ where: { householdId } }),
    tags: await db.tag.count({ where: { householdId } }),
    goals: await db.savingsGoal.count({ where: { householdId } }),
  });

  beforeAll(async () => {
    const dbName = new URL(databaseUrl!).pathname.slice(1);
    if (!dbName.includes('demo_test')) throw new Error(`Refusing to wipe "${dbName}": name must contain "demo_test"`);
    execFileSync('psql', [databaseUrl!, '-v', 'ON_ERROR_STOP=1', '-qc', 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'], { stdio: 'pipe' });
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'pipe', env: { ...process.env, DATABASE_URL: databaseUrl }, cwd: process.cwd() });
    process.env.DATABASE_URL = databaseUrl;
    process.env.DEMO_RUNTIME = 'true';
    process.env.JWT_SECRET = 'demo-workspace-secret';
    process.env.DEMO_SESSION_RATE_LIMIT = '1000';
    // A production-looking provider must be ignored by the demo runtime.
    process.env.BANKING_PROVIDER = 'enable-banking';
    process.env.ENABLE_BANKING_ENABLED = 'true';
    const { AppModule } = await import('../../app.module');
    const { DemoSessionService } = await import('./demo-session.service');
    const { DemoWorkspaceService } = await import('./demo-workspace.service');
    app = await NestFactory.create(AppModule, { logger: false });
    (app as any).set('trust proxy', true);
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
    sessions = app.get(DemoSessionService);
    workspaces = app.get(DemoWorkspaceService);
    db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });

    // Record every outbound request that is not to this test server.
    (https as any).request = (...args: any[]) => { outbound.push(`https:${String(args[0]?.hostname ?? args[0])}`); return (realHttpsRequest as any)(...args); };
    (http as any).request = (...args: any[]) => {
      const host = String(args[0]?.hostname ?? args[0]?.host ?? args[0]);
      if (!/127\.0\.0\.1|localhost/.test(host) && !String(args[0]).includes('127.0.0.1')) outbound.push(`http:${host}`);
      return (realHttpRequest as any)(...args);
    };
    globalThis.fetch = ((input: any, init?: any) => {
      const url = String(input?.url ?? input);
      if (!url.startsWith(base)) outbound.push(`fetch:${url}`);
      return realFetch(input, init);
    }) as any;
  });

  beforeEach(async () => {
    outbound = [];
    process.env.DEMO_MAX_ROWS_PER_WORKSPACE = '';
    await db.demoSession.deleteMany();
  });

  afterAll(async () => {
    (https as any).request = realHttpsRequest;
    (http as any).request = realHttpRequest;
    globalThis.fetch = realFetch;
    await app?.close();
    await db?.$disconnect();
  });

  it('seeds every dashboard section at session creation', async () => {
    const s = await open();
    const c = await counts(s.householdId);
    expect(c.accounts).toBeGreaterThanOrEqual(3);
    expect(c.transactions).toBeGreaterThanOrEqual(80);
    expect(c.budgets).toBeGreaterThanOrEqual(4);
    expect(c.assets).toBeGreaterThanOrEqual(3);
    expect(c.members).toBeGreaterThanOrEqual(2);
    expect(c.invites).toBeGreaterThanOrEqual(1);
    expect(c.goals).toBe(1);

    const get = async (path: string) => {
      const r = await json('GET', path, s.cookie);
      expect(r.status).toBe(200);
      return r.body;
    };
    expect(JSON.stringify(await get('/accounts'))).toContain('Livret');
    const txs = await get('/transactions?limit=200');
    expect(JSON.stringify(txs)).toContain('Loyer');
    expect(JSON.stringify(await get('/budgets'))).toContain('amount');
    expect(JSON.stringify(await get('/households'))).toContain('Foyer démo');
    expect(JSON.stringify(await get(`/households/${s.householdId}/members`))).toContain('Camille');
    expect(JSON.stringify(await get(`/households/${s.householdId}/invites`))).toContain('@example.invalid');
    expect(JSON.stringify(await get('/forecast'))).not.toBe('{}');
    expect(JSON.stringify(await get('/assets'))).toContain('PEA');
    expect((await get('/recurring')).series.length).toBeGreaterThan(0);
    expect(JSON.stringify(await get('/savings'))).toContain('Vacances');
    expect((await get('/scenarios')).suggestions.length).toBeGreaterThan(0);
    expect(JSON.stringify(await get('/insights/overview'))).not.toBe('{}');
  });

  it('seeding uses relative dates: recent data exists regardless of the calendar', async () => {
    const s = await open();
    const newest = await db.transaction.findFirstOrThrow({ where: { householdId: s.householdId }, orderBy: { date: 'desc' } });
    expect(Date.now() - newest.date.getTime()).toBeLessThan(10 * 24 * 3600 * 1000);
  });

  it('two sessions edit independently', async () => {
    const a = await open();
    const b = await open();
    const before = await counts(b.householdId);
    const created = await json('POST', '/assets', a.cookie, { name: 'Scooter', kind: 'OTHER', amount: 900, valuedAt: '2026-12-01' });
    expect(created.status).toBe(201);
    expect((await counts(a.householdId)).assets).toBe(before.assets + 1);
    expect(await counts(b.householdId)).toEqual(before);
  });

  it('confirmed reset restores only the caller workspace and leaves the cookie lifetime unchanged', async () => {
    const a = await open();
    const b = await open();
    const seeded = await counts(a.householdId);
    await json('POST', '/assets', a.cookie, { name: 'A extra', kind: 'OTHER', amount: 1, valuedAt: '2026-12-01' });
    await json('POST', '/assets', b.cookie, { name: 'B extra', kind: 'OTHER', amount: 1, valuedAt: '2026-12-01' });
    await db.transaction.deleteMany({ where: { householdId: a.householdId, description: { contains: 'Loyer' } } });
    const bAfterEdit = await counts(b.householdId);
    const row = await db.demoSession.findFirstOrThrow({ where: { householdId: a.householdId } });

    const usersBeforeReset = await db.user.count();
    const res = await call('POST', '/demo/reset', a.cookie, { confirm: true });
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(await counts(a.householdId)).toEqual(seeded);
    expect(await counts(b.householdId)).toEqual(bAfterEdit);
    const after = await db.demoSession.findFirstOrThrow({ where: { householdId: a.householdId } });
    expect(after.expiresAt).toEqual(row.expiresAt);
    expect(after.id).toBe(row.id);
    // The session still resolves to the same user and household.
    expect(await sessions.resolve(a.cookie.split('=')[1])).toMatchObject({ userId: a.userId, householdId: a.householdId });
    // Seeded extra members are rebuilt, not leaked: the user count is unchanged by the reset.
    expect(await db.user.count()).toBe(usersBeforeReset);
  });

  it('reset requires explicit confirmation and an active session', async () => {
    const a = await open();
    await json('POST', '/assets', a.cookie, { name: 'Keep me', kind: 'OTHER', amount: 1, valuedAt: '2026-12-01' });
    const edited = await counts(a.householdId);
    for (const body of [undefined, {}, { confirm: false }, { confirm: 'true' }]) {
      expect((await call('POST', '/demo/reset', a.cookie, body)).status).toBe(400);
    }
    expect(await counts(a.householdId)).toEqual(edited);
    expect((await call('POST', '/demo/reset', undefined, { confirm: true })).status).toBe(401);
  });

  it('a failing seed rolls the reset back and keeps the previous edits', async () => {
    const a = await open();
    await json('POST', '/assets', a.cookie, { name: 'Survivor', kind: 'OTHER', amount: 1, valuedAt: '2026-12-01' });
    const edited = await counts(a.householdId);
    const spy = jest.spyOn(workspaces, 'seed').mockImplementation(async (tx: any, householdId: string) => {
      await tx.asset.create({ data: { householdId, name: 'half-seeded', kind: 'OTHER', amount: 1, valuedAt: new Date() } });
      throw new Error('boom');
    });
    try {
      expect((await call('POST', '/demo/reset', a.cookie, { confirm: true })).status).toBe(500);
    } finally {
      spy.mockRestore();
    }
    expect(await counts(a.householdId)).toEqual(edited);
    expect(await db.asset.count({ where: { householdId: a.householdId, name: 'Survivor' } })).toBe(1);
  });

  it('a failing seed at session creation leaves no session, user or household behind', async () => {
    const users = await db.user.count();
    const households = await db.household.count();
    const spy = jest.spyOn(workspaces, 'seed').mockImplementation(async () => { throw new Error('boom'); });
    try {
      const res = await fetch(`${base}/demo/session`, { method: 'POST', headers: { 'x-forwarded-for': '10.99.0.1' } });
      expect(res.status).toBe(500);
    } finally {
      spy.mockRestore();
    }
    expect(await db.demoSession.count()).toBe(0);
    expect(await db.user.count()).toBe(users);
    expect(await db.household.count()).toBe(households);
  });

  it('imports only the bundled sample CSV, once, into the caller workspace', async () => {
    const a = await open();
    const b = await open();
    const bBefore = await counts(b.householdId);
    const aBefore = await counts(a.householdId);
    // Caller-supplied content is ignored: the endpoint takes no file.
    const first = await json('POST', '/demo/import-example', a.cookie, { csv: 'date,description,amount\n2026-01-01,evil,1' });
    expect(first.status).toBe(201);
    expect(first.body.imported).toBeGreaterThan(5);
    expect(await db.transaction.count({ where: { householdId: a.householdId, description: { contains: 'evil' } } })).toBe(0);
    expect((await counts(a.householdId)).transactions).toBe(aBefore.transactions + first.body.imported);
    const second = await json('POST', '/demo/import-example', a.cookie, {});
    expect(second.body.imported).toBe(0);
    expect(await counts(b.householdId)).toEqual(bBefore);
    expect((await call('POST', '/demo/import-example')).status).toBe(401);
  });

  it('rejects arbitrary CSV payloads on the regular import routes', async () => {
    const a = await open();
    const account = await db.account.findFirstOrThrow({ where: { householdId: a.householdId, type: 'CURRENT' } });
    const form = new FormData();
    form.append('file', new Blob(['date,description,amount\n2026-01-01,x,1'], { type: 'text/csv' }), 'x.csv');
    form.append('accountId', account.id);
    const prev = await fetch(`${base}/transactions/import/preview`, { method: 'POST', headers: { cookie: a.cookie }, body: form });
    expect(prev.status).toBe(404);
    const conf = await json('POST', '/transactions/import/confirm', a.cookie, { accountId: account.id, rows: [{ rowNumber: 2, date: '2026-01-01', description: 'x', amountCents: 100 }] });
    expect(conf.status).toBe(404);
  });

  it('uses simulated banking and invitations without any outbound request', async () => {
    const { BANKING_PROVIDER } = await import('../../integration/interfaces/banking-provider.interface');
    const { MockAdapter } = await import('../../integration/adapters/mock.adapter');
    expect(app.get(BANKING_PROVIDER, { strict: false })).toBeInstanceOf(MockAdapter);

    const a = await open();
    const start = await json('POST', '/connections', a.cookie);
    expect(start.status).toBeLessThan(300);
    const list = await json('GET', '/connections', a.cookie);
    expect(list.status).toBe(200);
    const invite = await json('POST', `/households/${a.householdId}/invites`, a.cookie, { email: 'friend@example.invalid', role: 'MEMBER' });
    expect(invite.status).toBe(201);
    expect(await db.householdInvite.count({ where: { householdId: a.householdId, email: 'friend@example.invalid' } })).toBe(1);
    expect(outbound).toEqual([]);
  });

  it('blocks real integrations, auth and shared-data writes at the gateway', async () => {
    const a = await open();
    const blocked: Array<[string, string]> = [
      ['POST', '/auth/login'], ['POST', '/auth/register'], ['POST', '/invites/abc/accept'],
      ['POST', '/categories'], ['POST', `/households/${a.householdId}/members`],
      ['POST', '/households'], ['DELETE', `/households/${a.householdId}/members/${a.userId}`],
    ];
    for (const [method, path] of blocked) {
      expect((await call(method, path, a.cookie, {})).status).toBe(404);
    }
    expect((await call('GET', '/categories', a.cookie)).status).toBe(200);
  });

  it('cross-workspace identifiers stay unreachable after seeding', async () => {
    const a = await open();
    const b = await open();
    const bAccount = await db.account.findFirstOrThrow({ where: { householdId: b.householdId } });
    const bTx = await db.transaction.findFirstOrThrow({ where: { householdId: b.householdId } });
    for (const headers of [{}, { 'x-household-id': b.householdId }]) {
      expect((await call('GET', `/accounts/${bAccount.id}`, a.cookie, undefined, headers)).status).toBe(404);
      expect((await call('GET', `/transactions/${bTx.id}`, a.cookie, undefined, headers)).status).toBe(404);
      expect((await call('GET', `/households/${b.householdId}/members`, a.cookie, undefined, headers)).status).toBeGreaterThanOrEqual(400);
      expect((await call('DELETE', `/transactions/${bTx.id}`, a.cookie, undefined, headers)).status).toBe(404);
    }
    expect(await db.transaction.count({ where: { id: bTx.id } })).toBe(1);
  });

  it('caps rows per workspace for writes but still allows reads and reset', async () => {
    const a = await open();
    const total = Object.values(await counts(a.householdId)).reduce((x, y) => x + y, 0);
    process.env.DEMO_MAX_ROWS_PER_WORKSPACE = String(total + 1);
    expect((await json('POST', '/assets', a.cookie, { name: 'one', kind: 'OTHER', amount: 1, valuedAt: '2026-12-01' })).status).toBe(201);
    const full = await call('POST', '/assets', a.cookie, { name: 'two', kind: 'OTHER', amount: 1, valuedAt: '2026-12-01' });
    expect(full.status).toBe(413);
    expect((await call('GET', '/assets', a.cookie)).status).toBe(200);
    expect((await call('POST', '/demo/reset', a.cookie, { confirm: true })).status).toBe(204);
    expect((await counts(a.householdId)).assets).toBeLessThan(total);
  });

  it('serializes reset with concurrent writes in the same workspace', async () => {
    const a = await open();
    const seeded = await counts(a.householdId);
    const writes = Array.from({ length: 5 }, (_, i) => call('POST', '/assets', a.cookie, { name: `w${i}`, kind: 'OTHER', amount: 1, valuedAt: '2026-12-01' }));
    const reset = call('POST', '/demo/reset', a.cookie, { confirm: true });
    const results = await Promise.all([...writes, reset]);
    expect(results.every((r) => r.status === 201 || r.status === 204)).toBe(true);
    const after = await counts(a.householdId);
    expect(after.assets).toBeGreaterThanOrEqual(seeded.assets);
    expect(after.assets).toBeLessThanOrEqual(seeded.assets + 5);
    expect({ ...after, assets: 0 }).toEqual({ ...seeded, assets: 0 });
    // A reset issued after the writes settle always restores the exact seed.
    expect((await call('POST', '/demo/reset', a.cookie, { confirm: true })).status).toBe(204);
    expect(await counts(a.householdId)).toEqual(seeded);
  });

  it('cleanup also removes seeded members and invites of expired workspaces only', async () => {
    const a = await open();
    const b = await open();
    const usersBefore = await db.user.count();
    await db.demoSession.update({ where: { userId: b.userId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await sessions.cleanupExpired()).toBe(1);
    expect(await db.household.count({ where: { id: b.householdId } })).toBe(0);
    expect(await db.householdMember.count({ where: { householdId: b.householdId } })).toBe(0);
    expect(await db.user.count()).toBe(usersBefore - 2); // owner and seeded member of b are gone
    expect((await counts(a.householdId)).members).toBeGreaterThanOrEqual(2);
  });

  it('reports the caller identity so shared screens can find their own member row', async () => {
    const a = await open();
    const me = await json('GET', '/demo/me', a.cookie);
    expect(me.body).toEqual({ id: a.userId, name: 'Démo' });
    expect((await call('GET', '/demo/me')).status).toBe(401);
  });

  it('an expired session can neither reset nor import', async () => {
    const a = await open();
    await db.demoSession.update({ where: { userId: a.userId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call('POST', '/demo/reset', a.cookie, { confirm: true })).status).toBe(401);
    expect((await call('POST', '/demo/import-example', a.cookie, {})).status).toBe(401);
  });
});
