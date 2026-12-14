import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Optional } from '@nestjs/common';
import { SavingsMilestoneService } from './savings-milestone.service';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { CategorizerService, merchantKey, suggestCategory } from '../../domain/services/categorizer.service';
import {
  CsvColumnMapping,
  CsvImportService,
  CsvPreview,
  CsvPreviewRow,
  MAX_CSV_ROWS,
  MAX_DESCRIPTION_LENGTH,
  fingerprintCsvTransaction,
  parseStrictDate,
} from './csv-import.service';

const IMPORT_BATCH_SIZE = 1000;

export interface ConfirmCsvRow {
  rowNumber: number;
  date: string;
  description: string;
  amountCents: number;
  occurrence?: number;
}

export interface CsvImportResult {
  imported: number;
  skippedDuplicates: number;
  errors: Array<{ rowNumber: number; message: string }>;
}

export interface CsvImportPreviewRow extends CsvPreviewRow {
  /** Position of this line among identical lines of the file (0 for the first). */
  occurrence: number;
  /** True when the account already holds a transaction with the same fingerprint. */
  duplicate: boolean;
}

export interface CsvImportPreview extends Omit<CsvPreview, 'rows'> {
  rows: CsvImportPreviewRow[];
}

@Injectable()
export class TransactionsService {
  constructor(
    private prisma: PrismaService,
    private categorizer: CategorizerService,
    private csvImport: CsvImportService = new CsvImportService(),
    @Optional() private milestones?: SavingsMilestoneService,
  ) {}

  private write<R>(householdId: string, run: (db: any) => Promise<R>): Promise<R> {
    return this.milestones ? this.milestones.capture(householdId, run) : run(this.prisma);
  }

  async list(accountWhere: Prisma.AccountWhereInput, filters?: {
    accountId?: string;
    categoryId?: string;
    startDate?: string;
    endDate?: string;
    limit?: number;
    offset?: number;
  }) {
    const where: any = { account: accountWhere };

    if (filters?.accountId) {
      await this.requireAccount(filters.accountId, accountWhere);
      where.accountId = filters.accountId;
    }
    if (filters?.categoryId) where.categoryId = filters.categoryId;
    if (filters?.startDate || filters?.endDate) {
      where.date = {};
      if (filters?.startDate) where.date.gte = new Date(filters.startDate);
      if (filters?.endDate) where.date.lte = new Date(filters.endDate);
    }

    const [transactions, total, categories] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include: { category: true, tags: true, account: true },
        orderBy: { date: 'desc' },
        take: filters?.limit || 50,
        skip: filters?.offset || 0,
      }),
      this.prisma.transaction.count({ where }),
      this.prisma.category.findMany({ select: { id: true, name: true, icon: true } }),
    ]);

    return {
      transactions: transactions.map((tx) => ({
        ...tx,
        suggestedCategory: tx.categoryId ? null : suggestCategory(tx.description, tx.merchantName, categories),
      })),
      total,
    };
  }

  async getById(id: string, accountWhere: Prisma.AccountWhereInput) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, account: accountWhere },
      include: { category: true, tags: true, account: true },
    });

    if (!transaction) {
      throw new NotFoundException('Opération introuvable.');
    }

    return transaction;
  }

  async createManual(data: {
    accountId: string;
    amount: number;
    description: string;
    merchantName?: string;
    date: string;
    categoryId?: string;
    tagIds?: string[];
  }, accountWhere: Prisma.AccountWhereInput) {
    const account = await this.requireAccount(data.accountId, accountWhere);
    if (data.categoryId) await this.requireCategory(data.categoryId);
    const tagIds = data.tagIds ? [...new Set(data.tagIds)] : undefined;
    if (tagIds?.length) await this.requireTags(tagIds, account.householdId);

    return this.write(account.householdId, (db) => db.transaction.create({
      data: {
        accountId: data.accountId,
        householdId: account.householdId,
        amount: data.amount,
        description: data.description,
        merchantName: data.merchantName,
        date: new Date(data.date),
        categoryId: data.categoryId,
        isManual: true,
        tags: tagIds ? { connect: tagIds.map(id => ({ id })) } : undefined,
      },
      include: { category: true, tags: true },
    }));
  }

  async updateCategory(transactionId: string, categoryId: string | null, accountWhere: Prisma.AccountWhereInput) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, account: accountWhere },
    });

    if (!tx) {
      throw new NotFoundException('Opération introuvable.');
    }
    if (categoryId) await this.requireCategory(categoryId);

    const updated = await this.prisma.transaction.update({
      where: { id: transactionId },
      data: { categoryId, categorySource: 'manual' },
      include: { category: true },
    });
    const key = merchantKey(tx.merchantName);
    const rules = (this.prisma as any).categoryRule;
    if (categoryId && key && rules) {
      await rules.upsert({
        where: { householdId_merchantKey: { householdId: tx.householdId, merchantKey: key } },
        create: { householdId: tx.householdId, merchantKey: key, categoryId },
        update: { categoryId },
      });
      const peers = await this.prisma.transaction.findMany({
        where: {
          householdId: tx.householdId,
          id: { not: tx.id },
          OR: [{ categorySource: null }, { categorySource: { in: ['rule', 'bank'] } }],
        },
      });
      for (const peer of peers) {
        if (merchantKey(peer.merchantName) !== key) continue;
        await this.prisma.transaction.update({
          where: { id: peer.id },
          data: { categoryId, categorySource: 'rule' },
        });
      }
    }
    return updated;
  }

  async addTag(transactionId: string, tagId: string, accountWhere: Prisma.AccountWhereInput) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, account: accountWhere },
    });

    if (!tx) {
      throw new NotFoundException('Opération introuvable.');
    }
    await this.requireTags([tagId], tx.householdId);

    return this.prisma.transaction.update({
      where: { id: transactionId },
      data: { tags: { connect: [{ id: tagId }] } },
      include: { tags: true },
    });
  }

  async removeTag(transactionId: string, tagId: string, accountWhere: Prisma.AccountWhereInput) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id: transactionId, account: accountWhere },
    });

    if (!tx) {
      throw new NotFoundException('Opération introuvable.');
    }

    return this.prisma.transaction.update({
      where: { id: transactionId },
      data: { tags: { disconnect: [{ id: tagId }] } },
      include: { tags: true },
    });
  }

  async delete(id: string, accountWhere: Prisma.AccountWhereInput) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id, account: accountWhere },
    });

    if (!tx) {
      throw new NotFoundException('Opération introuvable.');
    }

    if (!tx.isManual) {
      throw new BadRequestException('Une opération synchronisée ne peut pas être supprimée.');
    }

    return this.write(tx.householdId, (db) => db.transaction.delete({ where: { id } }));
  }

  /** 404s unless the caller may write to the account; call before touching any uploaded content. */
  async assertCanImport(accountId: string, ownerWhere: Prisma.AccountWhereInput): Promise<void> {
    await this.requireAccount(accountId, ownerWhere);
  }

  async previewCsvImport(
    accountId: string,
    input: Buffer,
    mapping: CsvColumnMapping | undefined,
    ownerWhere: Prisma.AccountWhereInput,
  ): Promise<CsvImportPreview> {
    await this.requireAccount(accountId, ownerWhere);
    const preview = this.csvImport.preview(input, mapping);

    const seen = new Map<string, number>();
    const rows = preview.rows.map((row) => {
      if (!row.normalized) return { ...row, occurrence: 0, duplicate: false };
      const base = fingerprintCsvTransaction(accountId, row.normalized);
      const occurrence = seen.get(base) ?? 0;
      seen.set(base, occurrence + 1);
      return { ...row, occurrence, duplicate: false, fingerprint: fingerprintCsvTransaction(accountId, row.normalized, occurrence) };
    });

    const fingerprints = rows.flatMap((r: any) => (r.fingerprint ? [r.fingerprint] : []));
    const existing = fingerprints.length
      ? await this.prisma.transaction.findMany({
          where: { accountId, externalId: { in: fingerprints } },
          select: { externalId: true },
        })
      : [];
    const known = new Set(existing.map((t: any) => t.externalId));

    return {
      ...preview,
      rows: rows.map(({ fingerprint, ...row }: any) => ({ ...row, duplicate: !!fingerprint && known.has(fingerprint) })),
    };
  }

  async confirmCsvImport(
    accountId: string,
    rows: ConfirmCsvRow[],
    ownerWhere: Prisma.AccountWhereInput,
  ): Promise<CsvImportResult> {
    const account = await this.requireAccount(accountId, ownerWhere);
    if (!rows.length) throw new BadRequestException('Aucune ligne sélectionnée.');
    if (rows.length > MAX_CSV_ROWS) throw new BadRequestException('Trop de lignes sélectionnées.');

    const errors: Array<{ rowNumber: number; message: string }> = [];
    const rowNumbers = new Set<number>();
    const byFingerprint = new Map<string, Prisma.TransactionCreateManyInput>();
    for (const row of rows) {
      const problem = this.validateConfirmRow(row, rowNumbers);
      if (problem) {
        errors.push({ rowNumber: row?.rowNumber, message: problem });
        continue;
      }
      const description = row.description.replace(/\s+/g, ' ').trim();
      const externalId = fingerprintCsvTransaction(
        accountId,
        { date: row.date, description, amountCents: row.amountCents },
        row.occurrence ?? 0,
      );
      if (byFingerprint.has(externalId)) continue;
      byFingerprint.set(externalId, {
        accountId,
        householdId: account.householdId,
        externalId,
        currency: account.currency,
        amount: row.amountCents / 100,
        description,
        date: new Date(`${row.date}T00:00:00.000Z`),
        isManual: true,
      });
    }
    if (errors.length) throw new BadRequestException({ message: 'Certaines lignes sélectionnées sont invalides.', errors });

    // Batches keep each INSERT under PostgreSQL's bind-parameter limit; the array form runs them in one transaction.
    const data = [...byFingerprint.values()];
    const slices = Array.from({ length: Math.ceil(data.length / IMPORT_BATCH_SIZE) }, (_, index) => data.slice(index * IMPORT_BATCH_SIZE, (index + 1) * IMPORT_BATCH_SIZE));
    const results = this.milestones
      ? await this.milestones.capture(account.householdId, async (db) => {
        const counts = [];
        for (const slice of slices) counts.push(await db.transaction.createMany({ data: slice, skipDuplicates: true }));
        return counts;
      })
      : await this.prisma.$transaction(slices.map((slice) => this.prisma.transaction.createMany({ data: slice, skipDuplicates: true })));
    const count = results.reduce((total, result) => total + result.count, 0);
    return { imported: count, skippedDuplicates: rows.length - count, errors: [] };
  }

  private validateConfirmRow(row: ConfirmCsvRow, rowNumbers: Set<number>): string | null {
    if (!row || !Number.isInteger(row.rowNumber) || row.rowNumber < 1) return 'Le numéro de ligne est invalide.';
    if (rowNumbers.has(row.rowNumber)) return 'Ce numéro de ligne est en double.';
    rowNumbers.add(row.rowNumber);
    if (typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) || parseStrictDate(row.date, false).error) {
      return 'La date est invalide.';
    }
    const description = typeof row.description === 'string' ? row.description.replace(/\s+/g, ' ').trim() : '';
    if (!description) return 'La description est obligatoire.';
    if (description.length > MAX_DESCRIPTION_LENGTH) return 'La description est trop longue.';
    if (!Number.isSafeInteger(row.amountCents)) return 'Le montant est invalide.';
    if (row.occurrence !== undefined && (!Number.isInteger(row.occurrence) || row.occurrence < 0)) return 'La ligne est invalide.';
    return null;
  }

  private async requireCategory(categoryId: string) {
    const category = await this.prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) throw new NotFoundException('Catégorie introuvable.');
  }

  private async requireTags(tagIds: string[], householdId: string) {
    const found = await this.prisma.tag.findMany({ where: { id: { in: tagIds }, householdId }, select: { id: true } });
    if (found.length !== new Set(tagIds).size) throw new NotFoundException('Étiquette introuvable.');
  }

  private async requireAccount(accountId: string, accountWhere: Prisma.AccountWhereInput) {
    const account = await this.prisma.account.findFirst({ where: { id: accountId, ...accountWhere } });
    if (!account) throw new NotFoundException('Compte introuvable.');
    return account;
  }
}
