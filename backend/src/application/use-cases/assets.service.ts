import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AssetKind, Prisma } from '@prisma/client';
import { netWorthPath } from '../../domain/services/net-worth-path';
import { recurringExpenses, recurringIncomes } from '../../domain/services/recurring-detector';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

const KINDS = new Set<string>(Object.values(AssetKind));

export interface AssetInput {
  name: string;
  kind: string;
  amount: number;
  valuedAt: string;
}

@Injectable()
export class AssetsService {
  constructor(private prisma: PrismaService) {}

  async get(householdId: string, accountWhere: Prisma.AccountWhereInput) {
    const [accounts, assets, transactions] = await Promise.all([
      this.prisma.account.findMany({
        where: accountWhere,
        select: { id: true, name: true, type: true, balance: true, currency: true },
      }),
      this.prisma.asset.findMany({ where: { householdId } }),
      this.prisma.transaction.findMany({
        where: { account: accountWhere },
        include: { account: { select: { type: true } } },
      }),
    ]);
    const visibleAccounts = [...accounts].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'fr') || a.id.localeCompare(b.id));
    const manualAssets = [...assets].sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id));
    const accountsTotal = money(visibleAccounts.reduce((sum, account) => sum + accountContribution(account), 0));
    const assetsTotal = money(manualAssets.reduce((sum, asset) => sum + assetContribution(asset), 0));
    const charges = transactions.map((tx) => ({
      id: tx.id,
      amount: tx.amount,
      date: tx.date,
      currency: tx.currency,
      description: tx.description,
      merchantName: tx.merchantName,
      accountType: tx.account?.type,
    }));
    const today = new Date();
    const capacity = monthlyTotal(recurringIncomes(charges, today)) - monthlyTotal(recurringExpenses(charges, today));
    return {
      accounts: visibleAccounts,
      assets: manualAssets,
      accountsTotal,
      assetsTotal,
      total: money(accountsTotal + assetsTotal),
      history: netWorthPath(
        visibleAccounts.map((account) => ({ id: account.id, balance: account.balance, type: account.type })),
        transactions.map((tx) => ({ accountId: tx.accountId, amount: tx.amount, date: tx.date })),
        manualAssets.map((asset) => ({ amount: asset.amount, kind: asset.kind, valuedAt: asset.valuedAt })),
        capacity,
        today,
      ),
    };
  }

  async create(householdId: string, input: AssetInput) {
    return this.prisma.asset.create({ data: { householdId, ...this.fields(input) } });
  }

  async update(id: string, householdId: string, input: AssetInput) {
    await this.findOwned(id, householdId);
    return this.prisma.asset.update({ where: { id }, data: this.fields(input) });
  }

  async remove(id: string, householdId: string) {
    await this.findOwned(id, householdId);
    await this.prisma.asset.delete({ where: { id } });
  }

  private async findOwned(id: string, householdId: string) {
    const asset = await this.prisma.asset.findFirst({ where: { id, householdId } });
    if (!asset) throw new NotFoundException('Bien introuvable.');
    return asset;
  }

  private fields(input: AssetInput) {
    const name = input.name?.trim();
    if (!name) throw new BadRequestException('Le nom du bien est obligatoire.');
    if (!KINDS.has(input.kind)) throw new BadRequestException('Le type de bien est obligatoire.');
    if (!Number.isFinite(input.amount) || input.amount <= 0) throw new BadRequestException('Le montant du bien est obligatoire.');
    return { name, kind: input.kind as AssetKind, amount: input.amount, valuedAt: parseValuedAt(input.valuedAt) };
  }
}

function parseValuedAt(value: string) {
  const day = value?.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) throw new BadRequestException('La date de valeur est obligatoire.');
  return new Date(`${day}T12:00:00.000Z`);
}

function accountContribution(account: { type: string; balance: number }) {
  return account.type === 'CREDIT' ? -Math.abs(account.balance) : account.balance;
}

function assetContribution(asset: { kind: string; amount: number }) {
  return asset.kind === 'CREDIT' ? -Math.abs(asset.amount) : asset.amount;
}

function money(value: number) {
  return Math.round(value * 100) / 100;
}

function monthlyTotal(report: { totals: Array<{ monthlyTotal: number }> }) {
  return report.totals.reduce((sum, item) => sum + Math.round(item.monthlyTotal * 100), 0) / 100;
}
