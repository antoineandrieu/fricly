import { execFileSync } from 'child_process';
import { Controller, Get, Headers, INestApplication, Module, Post, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { NestFactory } from '@nestjs/core';
import { PrismaClient } from '@prisma/client';
import { demoModules, isDemoRuntime } from './demo.config';

/**
 * Database-backed cases need DEMO_TEST_DATABASE_URL pointing at a DISPOSABLE database whose name
 * contains "demo_test"; its public schema is dropped and rebuilt from the migrations.
 */
const databaseUrl = process.env.DEMO_TEST_DATABASE_URL;
const describeDb = databaseUrl ? describe : describe.skip;

describe('demo runtime flag', () => {
  it('is closed by default and mounts nothing', () => {
    expect(isDemoRuntime({})).toBe(false);
    expect(isDemoRuntime({ DEMO_RUNTIME: 'yes' })).toBe(false);
    expect(demoModules({})).toEqual([]);
    expect(isDemoRuntime({ DEMO_RUNTIME: 'true' })).toBe(true);
    expect(demoModules({ DEMO_RUNTIME: 'true' })).toHaveLength(1);
  });

  it('does not expose demo routes when disabled', async () => {
    @Module({ imports: demoModules({}) })
    class DisabledModule {}
    const app = await NestFactory.create(DisabledModule, { logger: false });
    await app.listen(0, '127.0.0.1');
    try {
      const res = await fetch(`${await app.getUrl()}/demo/session`, { method: 'POST' });
      expect(res.status).toBe(404);
    } finally {
      await app.close();
    }
  });
});

@Controller('accounts')
@UseGuards(AuthGuard('jwt'))
class EchoController {
  @Get()
  who(@Request() req: any, @Headers('x-household-id') householdId?: string) {
    return { userId: req.user.userId, householdId };
  }
}

@Controller('connections')
class ForbiddenController {
  @Post()
  connect() {
    return { reached: true };
  }
}

@Module({ controllers: [EchoController, ForbiddenController] })
class EchoModule {}

describeDb('demo sessions (real PostgreSQL)', () => {
  let app: INestApplication;
  let base: string;
  let db: PrismaClient;
  let service: any;
  let clock: Date;

  const cookieOf = (res: Response) => {
    const raw = res.headers.get('set-cookie') ?? '';
    return { raw, pair: raw.split(';')[0] };
  };
  const open = (ip = '10.0.0.1', cookie?: string) =>
    fetch(`${base}/demo/session`, { method: 'POST', headers: { 'x-forwarded-for': ip, ...(cookie ? { cookie } : {}) } });
  const who = (cookie?: string, headers: Record<string, string> = {}) =>
    fetch(`${base}/accounts`, { headers: { ...(cookie ? { cookie } : {}), ...headers } });

  beforeAll(async () => {
    const dbName = new URL(databaseUrl!).pathname.slice(1);
    if (!dbName.includes('demo_test')) throw new Error(`Refusing to wipe "${dbName}": name must contain "demo_test"`);
    execFileSync('psql', [databaseUrl!, '-v', 'ON_ERROR_STOP=1', '-qc', 'DROP SCHEMA public CASCADE; CREATE SCHEMA public;'], { stdio: 'pipe' });
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'pipe', env: { ...process.env, DATABASE_URL: databaseUrl }, cwd: process.cwd() });
    process.env.DATABASE_URL = databaseUrl;
    process.env.DEMO_RUNTIME = 'true';
    process.env.JWT_SECRET = 'demo-test-secret';
    process.env.DEMO_SESSION_RATE_LIMIT = '3';
    const { DemoSessionService } = await import('./demo-session.service');
    const { AppModule } = await import('../../app.module');
    @Module({ imports: [EchoModule, AppModule] })
    class TestAppModule {}
    app = await NestFactory.create(TestAppModule, { logger: false });
    (app as any).set?.('trust proxy', true);
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
    service = app.get(DemoSessionService);
    db = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  });

  beforeEach(async () => {
    clock = new Date('2026-12-11T10:00:00Z');
    service.now = () => clock;
    service.resetRateLimit();
    await db.demoSession.deleteMany();
  });

  afterAll(async () => {
    await app?.close();
    await db?.$disconnect();
  });

  it('sets an opaque HttpOnly SameSite=Lax cookie with a 24h non-renewing expiry', async () => {
    const res = await open();
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toEqual({ expiresAt: '2026-12-12T10:00:00.000Z', replacedExpiredSession: false });
    const { raw, pair } = cookieOf(res);
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Lax/i);
    expect(raw).not.toMatch(/Secure/i);
    expect(pair).toMatch(/^fricly_demo=[A-Za-z0-9_-]{43,}$/);

    clock = new Date('2026-12-11T20:00:00Z');
    const again = await open('10.0.0.1', pair);
    expect((await again.json()).expiresAt).toBe('2026-12-12T10:00:00.000Z');
    expect(await db.demoSession.count()).toBe(1);
  });

  it('stores only a hash of the token', async () => {
    const { pair } = cookieOf(await open());
    const token = pair.split('=')[1];
    const row = await db.demoSession.findFirstOrThrow();
    expect(JSON.stringify(row)).not.toContain(token);
  });

  it('resolves two cookies to different users and households', async () => {
    const a = cookieOf(await open('10.0.0.1')).pair;
    const b = cookieOf(await open('10.0.0.2')).pair;
    const ra = await service.resolve(a.split('=')[1]);
    const rb = await service.resolve(b.split('=')[1]);
    expect(ra.householdId).not.toBe(rb.householdId);
    expect(ra.userId).not.toBe(rb.userId);
    expect(await service.resolve('not-a-token')).toBeNull();
    const wa = await (await who(a)).json();
    const wb = await (await who(b)).json();
    expect(wa).toEqual({ userId: ra.userId, householdId: ra.householdId });
    expect(wb.householdId).toBe(rb.householdId);
  });

  it('refuses an expired cookie, never renews it, and flags the replacement', async () => {
    const { pair } = cookieOf(await open());
    const token = pair.split('=')[1];
    clock = new Date('2026-12-12T10:00:01Z');
    expect(await service.resolve(token)).toBeNull();
    expect((await who(pair)).status).toBe(401);
    const res = await open('10.0.0.1', pair);
    const body = await res.json();
    expect(body.replacedExpiredSession).toBe(true);
    expect(cookieOf(res).pair).not.toBe(pair);
    expect(await service.resolve(token)).toBeNull();
  });

  it('ignores production tokens and caller household headers', async () => {
    const a = cookieOf(await open('10.0.0.1')).pair;
    const b = cookieOf(await open('10.0.0.2')).pair;
    const rb = await service.resolve(b.split('=')[1]);
    const ra = await service.resolve(a.split('=')[1]);
    const { JwtService } = await import('@nestjs/jwt');
    const prod = new JwtService({ secret: 'prod-secret' }).sign({ sub: rb.userId, email: 'x@y.z' });
    const res = await who(a, { authorization: `Bearer ${prod}`, 'x-household-id': rb.householdId });
    expect(await res.json()).toEqual({ userId: ra.userId, householdId: ra.householdId });
    expect((await who(undefined, { authorization: `Bearer ${prod}`, 'x-household-id': rb.householdId })).status).toBe(401);
  });

  it('blocks routes outside the allowlist, even with a valid session', async () => {
    const a = cookieOf(await open()).pair;
    for (const path of ['/auth/login', '/connections', '/invites/x']) {
      const res = await fetch(`${base}${path}`, { method: 'POST', headers: { cookie: a } });
      expect(res.status).toBe(404);
    }
  });

  it('throttles session creation per client', async () => {
    for (let i = 0; i < 3; i++) expect((await open('10.9.9.9')).status).toBe(201);
    expect((await open('10.9.9.9')).status).toBe(429);
    expect((await open('10.9.9.8')).status).toBe(201);
  });

  it('cleanup removes only expired workspaces', async () => {
    const old = await service.resolve(cookieOf(await open('10.0.0.1')).pair.split('=')[1]);
    clock = new Date('2026-12-11T12:00:00Z');
    const live = await service.resolve(cookieOf(await open('10.0.0.2')).pair.split('=')[1]);
    await db.account.create({
      data: {
        household: { connect: { id: old.householdId } },
        name: 'x',
        bankConnection: { create: { householdId: old.householdId, connectionId: 'c' } },
      },
    });
    clock = new Date('2026-12-12T10:30:00Z');
    expect(await service.cleanupExpired()).toBe(1);
    expect(await db.household.findUnique({ where: { id: old.householdId } })).toBeNull();
    expect(await db.user.findUnique({ where: { id: old.userId } })).toBeNull();
    expect(await db.household.findUnique({ where: { id: live.householdId } })).not.toBeNull();
    expect(await db.user.findUnique({ where: { id: live.userId } })).not.toBeNull();
    expect(await db.demoSession.count()).toBe(1);
  });
});
