import { Injectable, OnModuleDestroy, OnModuleInit, ServiceUnavailableException, HttpException, HttpStatus } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { DEMO_TTL_MS } from './demo.config';

export interface ResolvedDemoSession {
  userId: string;
  householdId: string;
  expiresAt: Date;
}

const RATE_WINDOW_MS = 60 * 60 * 1000;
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
    const token = randomBytes(32).toString('base64url');
    const now = this.now();
    const expiresAt = new Date(now.getTime() + DEMO_TTL_MS);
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
    if (!token || token.length > 128) return null;
    const row = await this.prisma.demoSession.findUnique({ where: { tokenHash: hash(token) } });
    if (!row || row.expiresAt.getTime() <= this.now().getTime()) return null;
    return { userId: row.userId, householdId: row.householdId, expiresAt: row.expiresAt };
  }

  /** True when the token names a session that existed but has expired. */
  async isExpired(token: string): Promise<boolean> {
    if (!token || token.length > 128) return false;
    const row = await this.prisma.demoSession.findUnique({ where: { tokenHash: hash(token) } });
    return !!row && row.expiresAt.getTime() <= this.now().getTime();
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
