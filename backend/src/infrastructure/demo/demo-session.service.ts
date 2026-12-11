import { Injectable, OnModuleDestroy, OnModuleInit, ServiceUnavailableException, HttpException, HttpStatus } from '@nestjs/common';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { DEMO_TTL_MS } from './demo.config';

export interface ResolvedDemoSession {
  userId: string;
  householdId: string;
  expiresAt: Date;
}

const RATE_WINDOW_MS = 60 * 60 * 1000;
const secret = () => process.env.JWT_SECRET || 'default-secret';
const sign = (payload: string) => createHmac('sha256', secret()).update(`demo-session:${payload}`).digest('base64url');
/** Token layout: random.expirySeconds.hmac. The client sees an opaque string; the HMAC lets the
 *  server tell a token it issued (expired or lost) from garbage without any stored state. */
function parseToken(token: string): { expiresAtMs: number } | null {
  const [rand, exp, sig, extra] = token.split('.');
  if (!rand || !exp || !sig || extra !== undefined || !/^\d{1,12}$/.test(exp)) return null;
  const want = Buffer.from(sign(`${rand}.${exp}`));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  return { expiresAtMs: Number(exp) * 1000 };
}
export type DemoTokenState = 'active' | 'expired' | 'lost' | 'unknown';
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class DemoSessionService implements OnModuleInit, OnModuleDestroy {
  /** Overridable clock (tests). */
  now: () => Date = () => new Date();
  private hits = new Map<string, number[]>();
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => this.cleanupExpired().catch(() => undefined), 10 * 60 * 1000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  resetRateLimit() {
    this.hits.clear();
  }

  private checkRate(clientKey: string) {
    const limit = Number(process.env.DEMO_SESSION_RATE_LIMIT) || 20;
    const t = this.now().getTime();
    const recent = (this.hits.get(clientKey) ?? []).filter((h) => t - h < RATE_WINDOW_MS);
    if (recent.length >= limit) {
      this.hits.set(clientKey, recent);
      throw new HttpException('Trop de démos créées. Réessayez plus tard.', HttpStatus.TOO_MANY_REQUESTS);
    }
    recent.push(t);
    this.hits.set(clientKey, recent);
    if (this.hits.size > 10_000) this.hits.clear();
  }

  /** Creates a fresh isolated workspace. The expiry is fixed here and never extended. */
  async create(clientKey: string): Promise<{ token: string; expiresAt: Date }> {
    this.checkRate(clientKey);
    await this.cleanupExpired();
    const maxActive = Number(process.env.DEMO_MAX_ACTIVE_SESSIONS) || 1000;
    if ((await this.prisma.demoSession.count()) >= maxActive) {
      throw new ServiceUnavailableException('La démo est momentanément complète.');
    }
    const now = this.now();
    const expiresAt = new Date(Math.floor((now.getTime() + DEMO_TTL_MS) / 1000) * 1000);
    const rand = randomBytes(32).toString('base64url');
    const exp = String(expiresAt.getTime() / 1000);
    const token = `${rand}.${exp}.${sign(`${rand}.${exp}`)}`;
    const id = randomUUID();
    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email: `demo-${id}@demo.invalid`, passwordHash: '!', name: 'Démo' },
      });
      const household = await tx.household.create({
        data: { name: 'Foyer démo', members: { create: { userId: user.id, role: 'ADMIN' } } },
      });
      await tx.demoSession.create({
        data: { tokenHash: hash(token), userId: user.id, householdId: household.id, createdAt: now, expiresAt },
      });
    });
    return { token, expiresAt };
  }

  async resolve(token: string): Promise<ResolvedDemoSession | null> {
    if (!token || token.length > 128 || !parseToken(token)) return null;
    const row = await this.prisma.demoSession.findUnique({ where: { tokenHash: hash(token) } });
    if (!row || row.expiresAt.getTime() <= this.now().getTime()) return null;
    return { userId: row.userId, householdId: row.householdId, expiresAt: row.expiresAt };
  }

  /**
   * Why a presented cookie is not usable: 'expired' (past its signed expiry, even if cleanup already
   * removed the row), 'lost' (validly issued and still in date, but the workspace is gone, e.g. the
   * demo database restarted), or 'unknown' (not issued by this server).
   */
  async classify(token: string): Promise<DemoTokenState> {
    if (!token || token.length > 128) return 'unknown';
    const parsed = parseToken(token);
    if (!parsed) return 'unknown';
    const row = await this.prisma.demoSession.findUnique({ where: { tokenHash: hash(token) } });
    const expiresAtMs = row ? row.expiresAt.getTime() : parsed.expiresAtMs;
    if (expiresAtMs <= this.now().getTime()) return 'expired';
    return row ? 'active' : 'lost';
  }

  /** Deletes only expired workspaces (sessions, data, household, user). Returns how many. */
  async cleanupExpired(): Promise<number> {
    const expired = await this.prisma.demoSession.findMany({ where: { expiresAt: { lte: this.now() } } });
    for (const s of expired) {
      const { householdId: h, userId, id } = s;
      await this.prisma.$transaction([
        this.prisma.budgetAlert.deleteMany({ where: { budget: { householdId: h } } }),
        this.prisma.budget.deleteMany({ where: { householdId: h } }),
        this.prisma.transaction.deleteMany({ where: { householdId: h } }),
        this.prisma.account.deleteMany({ where: { householdId: h } }),
        this.prisma.bankConnection.deleteMany({ where: { householdId: h } }),
        this.prisma.tag.deleteMany({ where: { householdId: h } }),
        this.prisma.householdMember.deleteMany({ where: { householdId: h } }),
        this.prisma.household.deleteMany({ where: { id: h } }),
        this.prisma.user.deleteMany({ where: { id: userId } }),
        this.prisma.demoSession.deleteMany({ where: { id } }),
      ]);
    }
    return expired.length;
  }
}
