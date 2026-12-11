import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { AccessService } from '../../application/use-cases/access.service';
import { TransactionsService } from '../../application/use-cases/transactions.service';
import { PrismaService } from '../prisma/prisma.service';
import { sampleCsv } from './demo-sample-csv';

type Tx = Prisma.TransactionClient;

const DEFAULT_MAX_ROWS = 1500;

/** Global categories the demo needs. Fixed ids so the insert is idempotent; read-only through the gateway. */
const CATEGORIES = [
  { id: 'demo-cat-courses', name: 'Courses', icon: '🛒', color: '#22c55e', type: 'DEBIT' },
  { id: 'demo-cat-loisirs', name: 'Loisirs', icon: '🎬', color: '#a855f7', type: 'DEBIT' },
  { id: 'demo-cat-transport', name: 'Transport', icon: '🚗', color: '#f97316', type: 'DEBIT' },
  { id: 'demo-cat-restaurants', name: 'Restaurants', icon: '🍽️', color: '#eab308', type: 'DEBIT' },
  { id: 'demo-cat-factures', name: 'Factures', icon: '💡', color: '#3b82f6', type: 'DEBIT' },
  { id: 'demo-cat-shopping', name: 'Shopping', icon: '🛍️', color: '#ec4899', type: 'DEBIT' },
  { id: 'demo-cat-sante', name: 'Santé', icon: '🏥', color: '#ef4444', type: 'DEBIT' },
  { id: 'demo-cat-logement', name: 'Logement', icon: '🏠', color: '#0ea5e9', type: 'DEBIT' },
  { id: 'demo-cat-revenus', name: 'Revenus', icon: '💰', color: '#10b981', type: 'CREDIT' },
] as const;

type Recurring = { label: string; merchant: string; amount: number; cat: string; day: number; account: 'cc' | 'cb' };
const MONTHLY: Recurring[] = [
  { label: 'Salaire', merchant: 'Entreprise Démo SA', amount: 2850, cat: 'demo-cat-revenus', day: 1, account: 'cc' },
  { label: 'Loyer', merchant: 'Agence Immobilière Lumière', amount: -950, cat: 'demo-cat-logement', day: 3, account: 'cc' },
  { label: 'Électricité', merchant: 'Énergie Verte', amount: -78.4, cat: 'demo-cat-factures', day: 8, account: 'cc' },
  { label: 'Internet', merchant: 'Fibre Plus', amount: -29.99, cat: 'demo-cat-factures', day: 12, account: 'cc' },
  { label: 'Abonnement streaming', merchant: 'StreamFlix', amount: -13.49, cat: 'demo-cat-loisirs', day: 15, account: 'cb' },
  { label: 'Salle de sport', merchant: 'FitClub', amount: -29.9, cat: 'demo-cat-sante', day: 20, account: 'cb' },
];
const DAILY = [
  { label: 'Courses de la semaine', merchant: 'Supermarché Primeur', cat: 'demo-cat-courses', base: 58 },
  { label: 'Déjeuner', merchant: 'Brasserie du Coin', cat: 'demo-cat-restaurants', base: 16 },
  { label: 'Carburant', merchant: 'Station Azur', cat: 'demo-cat-transport', base: 47 },
  { label: 'Achat en ligne', merchant: 'Boutique Aurore', cat: 'demo-cat-shopping', base: 33 },
  { label: 'Café', merchant: 'Café des Arts', cat: 'demo-cat-restaurants', base: 4 },
];

const MONTHS_BACK = 4;
const utcMidnight = (d: Date, daysAgo = 0) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - daysAgo));

/** In-process FIFO lock: one write (or reset) per workspace at a time. Replicas are unsupported. */
class WorkspaceLocks {
  private tails = new Map<string, Promise<void>>();

  async acquire(householdId: string): Promise<() => void> {
    const previous = this.tails.get(householdId) ?? Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>((resolve) => { release = resolve; });
    const tail = previous.then(() => mine);
    this.tails.set(householdId, tail);
    await previous;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      release();
      if (this.tails.get(householdId) === tail) this.tails.delete(householdId);
    };
  }
}

@Injectable()
export class DemoWorkspaceService {
  readonly locks = new WorkspaceLocks();
  /** Overridable clock (tests). */
  now: () => Date = () => new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionsService,
    private readonly access: AccessService,
  ) {}

  /** Deterministic, relative-date fictional data covering every dashboard section. */
  async seed(tx: Tx, householdId: string, userId: string): Promise<void> {
    const now = utcMidnight(this.now());

    await tx.category.createMany({
      data: CATEGORIES.map((c) => ({ ...c, type: c.type as any, isDefault: true })),
      skipDuplicates: true,
    });

    const camille = await tx.user.create({
      data: { email: `demo-member-${randomUUID()}@demo.invalid`, passwordHash: '!', name: 'Camille' },
    });
    await tx.householdMember.create({ data: { householdId, userId: camille.id, role: 'MEMBER' } });
    await tx.householdInvite.create({
      data: {
        householdId,
        email: 'grand-parent@example.invalid',
        role: 'VIEWER',
        tokenHash: createHash('sha256').update(randomUUID()).digest('hex'),
        expiresAt: new Date(now.getTime() + 7 * 24 * 3600 * 1000),
      },
    });

    const connection = await tx.bankConnection.create({
      data: { householdId, connectionId: 'demo-connection-1', provider: 'mock', providerConnectionId: `mock-${householdId}`, connectionData: { demo: true }, status: 'active', lastSyncAt: this.now() },
    });
    const mkAccount = (externalId: string, name: string, displayName: string, type: any, balance: number, iban: string) =>
      tx.account.create({
        data: { bankConnectionId: connection.id, householdId, externalId, name, displayName, type, balance, iban, currency: 'EUR', lastSyncAt: this.now() },
      });
    const cc = await mkAccount('demo-current', 'Compte courant', 'Compte courant', 'CURRENT', 2480.35, 'FR7612345678901234567890123');
    const cb = await mkAccount('demo-card', 'Compte joint', 'Compte joint', 'CURRENT', 913.2, 'FR7698765432109876543210987');
    const livret = await mkAccount('demo-savings', 'Livret A', 'Livret A', 'SAVINGS', 8200, 'FR7611112222333344445555666');
    const credit = await mkAccount('demo-credit', 'Crédit consommation', 'Crédit consommation', 'CREDIT', 1450, 'FR7677778888999900001111222');
    await tx.accountAccess.createMany({
      data: [cc, cb, livret, credit].map((a) => ({ accountId: a.id, userId, role: 'OWNER' as const })),
    });
    await tx.accountAccess.create({ data: { accountId: cb.id, userId: camille.id, role: 'VIEWER' } });
    const accountIds = { cc: cc.id, cb: cb.id };

    const rows: Prisma.TransactionCreateManyInput[] = [];
    let n = 0;
    const push = (accountId: string, date: Date, amount: number, label: string, merchant: string, categoryId: string | null) => {
      n += 1;
      rows.push({ accountId, householdId, externalId: `demo-seed-${n}`, amount, currency: 'EUR', description: label, merchantName: merchant, categoryId, date, isManual: false, rawData: { demo: true } });
    };
    for (let m = 0; m < MONTHS_BACK; m += 1) {
      for (const r of MONTHLY) {
        const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, r.day));
        if (date.getTime() > now.getTime()) continue;
        push(accountIds[r.account], date, r.amount, r.label, r.merchant, r.cat);
      }
      const savedOn = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 5));
      if (savedOn.getTime() <= now.getTime()) push(livret.id, savedOn, 200, 'Virement épargne', 'Épargne mensuelle', 'demo-cat-revenus');
      const creditOn = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - m, 10));
      if (creditOn.getTime() <= now.getTime()) push(credit.id, creditOn, -145, 'Mensualité crédit', 'Banque Démo Crédit', 'demo-cat-factures');
    }
    // One everyday purchase a day over 90 days; amounts derive from the day index only.
    for (let day = 1; day <= 90; day += 1) {
      const kind = DAILY[(day * 7) % DAILY.length];
      const amount = -Math.round((kind.base * (0.7 + ((day * 13) % 7) / 10)) * 100) / 100;
      push(day % 4 === 1 ? accountIds.cc : accountIds.cb, utcMidnight(now, day), amount, kind.label, kind.merchant, kind.cat);
    }
    await tx.transaction.createMany({ data: rows });

    const tags = await Promise.all(['Vacances', 'Enfants'].map((name) => tx.tag.create({ data: { householdId, name } })));
    const tagged = await tx.transaction.findMany({ where: { householdId, description: { in: ['Achat en ligne', 'Déjeuner'] } }, take: 2, orderBy: { date: 'desc' }, select: { id: true } });
    for (const [i, t] of tagged.entries()) {
      await tx.transaction.update({ where: { id: t.id }, data: { tags: { connect: { id: tags[i % tags.length].id } } } });
    }

    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    await tx.budget.createMany({
      data: [
        ['demo-cat-courses', 400], ['demo-cat-restaurants', 120], ['demo-cat-transport', 180],
        ['demo-cat-loisirs', 80], ['demo-cat-shopping', 150],
      ].map(([categoryId, amount]) => ({ householdId, categoryId: categoryId as string, amount: amount as number, period: 'MONTHLY' as const, startDate: monthStart, isActive: true })),
    });

    await tx.savingsGoal.create({ data: { householdId, name: 'Vacances d’été', targetAmount: 3000 } });
    await tx.asset.createMany({
      data: [
        { householdId, name: 'PEA', kind: 'PEA', amount: 12400, valuedAt: now },
        { householdId, name: 'Assurance-vie', kind: 'LIFE_INSURANCE', amount: 9800, valuedAt: now },
        { householdId, name: 'Résidence principale', kind: 'REAL_ESTATE', amount: 185000, valuedAt: now },
        { householdId, name: 'Crédit immobilier', kind: 'CREDIT', amount: 142000, valuedAt: now },
      ],
    });
  }

  /** Removes everything a workspace owns except its household row, the kept user and the session. */
  async wipe(tx: Tx, householdId: string, keepUserId: string | null): Promise<void> {
    const members = await tx.householdMember.findMany({ where: { householdId }, select: { userId: true } });
    await tx.budgetAlert.deleteMany({ where: { budget: { householdId } } });
    await tx.budget.deleteMany({ where: { householdId } });
    await tx.transaction.deleteMany({ where: { householdId } });
    await tx.account.deleteMany({ where: { householdId } });
    await tx.bankConnection.deleteMany({ where: { householdId } });
    await tx.tag.deleteMany({ where: { householdId } });
    await tx.categoryRule.deleteMany({ where: { householdId } });
    await tx.savingsGoal.deleteMany({ where: { householdId } });
    await tx.asset.deleteMany({ where: { householdId } });
    await tx.householdInvite.deleteMany({ where: { householdId } });
    await tx.childGuardian.deleteMany({ where: { householdId } });
    await tx.householdMember.deleteMany({ where: { householdId, ...(keepUserId ? { userId: { not: keepUserId } } : {}) } });
    const extra = members.map((m) => m.userId).filter((id) => id !== keepUserId);
    if (extra.length) await tx.user.deleteMany({ where: { id: { in: extra } } });
  }

  /** Single transaction: a failure anywhere (including the seed) keeps the previous state. */
  async reset(householdId: string, userId: string): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        await this.wipe(tx, householdId, userId);
        await this.seed(tx, householdId, userId);
      },
      { timeout: 30_000, maxWait: 10_000 },
    );
  }

  /** Imports the bundled sample through the regular confirmed-import path. Takes no caller input. */
  async importExample(householdId: string, userId: string) {
    const ownerWhere = await this.access.ownerAccountWhere(userId, householdId);
    const account = await this.prisma.account.findFirst({ where: { householdId, type: 'CURRENT', ...ownerWhere }, orderBy: { createdAt: 'asc' } });
    if (!account) throw new HttpException('Aucun compte courant dans cet espace démo.', HttpStatus.CONFLICT);
    const preview = await this.transactions.previewCsvImport(account.id, sampleCsv(this.now()), undefined, ownerWhere);
    const rows = preview.rows
      .filter((r: any) => r.normalized && !r.duplicate && !(r.errors?.length))
      .map((r: any) => ({ rowNumber: r.rowNumber, occurrence: r.occurrence, ...r.normalized }));
    if (!rows.length) return { imported: 0, skippedDuplicates: preview.rows.length, errors: [] };
    return this.transactions.confirmCsvImport(account.id, rows, ownerWhere);
  }

  /** Bounded storage: refuse further writes once a workspace holds too many rows. Reads and reset stay open. */
  async assertWithinQuota(householdId: string): Promise<void> {
    const max = Number(process.env.DEMO_MAX_ROWS_PER_WORKSPACE) || DEFAULT_MAX_ROWS;
    const where = { householdId };
    const parts = await Promise.all([
      this.prisma.transaction.count({ where }),
      this.prisma.account.count({ where }),
      this.prisma.bankConnection.count({ where }),
      this.prisma.budget.count({ where }),
      this.prisma.asset.count({ where }),
      this.prisma.tag.count({ where }),
      this.prisma.householdInvite.count({ where }),
      this.prisma.householdMember.count({ where }),
    ]);
    if (parts.reduce((a, b) => a + b, 0) >= max) {
      throw new HttpException('Cet espace démo est plein. Réinitialisez la démo pour repartir de zéro.', HttpStatus.PAYLOAD_TOO_LARGE);
    }
  }
}
