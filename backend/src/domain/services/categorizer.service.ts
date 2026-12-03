import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export interface CategoryRef {
  id: string;
  name: string;
  icon?: string;
}

export interface StoredMerchantRule {
  merchantKey: string;
  categoryId: string;
}

interface KeywordRule {
  category: string;
  keywords: string[];
}

const KEYWORD_RULES: KeywordRule[] = [
  { category: 'Groceries', keywords: ['carrefour', 'biocoop', 'courses', 'grocery', 'groceries', 'supermarket', 'whole foods', 'trader joe', 'aldi', 'lidl'] },
  { category: 'Transport', keywords: ['essence', 'totalenergies', 'sncf', 'train', 'uber', 'lyft', 'taxi', 'shell', 'fuel', 'parking'] },
  { category: 'Food & Drink', keywords: ['restaurant', 'café', 'cafe', 'coffee', 'starbucks', 'mcdonalds', 'burger', 'pizza'] },
  { category: 'Utilities', keywords: ['électricité', 'electricite', 'edf', 'téléphone', 'telephone', 'free', 'internet', 'utility', 'electric'] },
  { category: 'Health', keywords: ['mutuelle', 'alan', 'pharmacie', 'pharmacy', 'gym', 'fitness', 'doctor', 'medical'] },
  { category: 'Entertainment', keywords: ['netflix', 'spotify', 'cinema', 'disney', 'hulu'] },
  { category: 'Shopping', keywords: ['amazon', 'ebay', 'walmart', 'target'] },
  { category: 'Income', keywords: ['salaire', 'salary', 'payroll', 'freelance'] },
  { category: 'Logement', keywords: ['loyer'] },
];

const MCC_CATEGORIES: Record<string, string> = {
  '5411': 'Groceries',
  '5422': 'Groceries',
  '5441': 'Groceries',
  '5451': 'Groceries',
  '5499': 'Groceries',
  '5812': 'Food & Drink',
  '5814': 'Food & Drink',
  '4111': 'Transport',
  '4112': 'Transport',
  '4121': 'Transport',
  '4131': 'Transport',
  '4789': 'Transport',
  '5541': 'Transport',
  '5542': 'Transport',
  '4900': 'Utilities',
  '4814': 'Utilities',
  '5912': 'Health',
  '8011': 'Health',
  '8021': 'Health',
  '8062': 'Health',
  '4899': 'Entertainment',
  '7832': 'Entertainment',
  '7922': 'Entertainment',
  '5311': 'Shopping',
  '5399': 'Shopping',
  '5691': 'Shopping',
  '5732': 'Shopping',
};

const PURPOSE_CATEGORIES: Record<string, string> = {
  SALA: 'Income',
  RENT: 'Logement',
  TAXS: 'Impôts',
};

@Injectable()
export class CategorizerService {
  constructor(private prisma: PrismaService) {}

  async categorize(description?: string | null, merchantName?: string | null, categories?: CategoryRef[]): Promise<string | null> {
    const suggestion = suggestCategory(description, merchantName, categories ?? await this.loadCategories());
    return suggestion?.id ?? null;
  }

  async categorizeBatch(transactions: { id: string; description: string; merchantName?: string }[]): Promise<void> {
    const categories = await this.loadCategories();
    for (const tx of transactions) {
      const categoryId = await this.categorize(tx.description, tx.merchantName, categories);
      if (!categoryId) continue;
      const current = await this.prisma.transaction.findUnique({ where: { id: tx.id } });
      if (current?.categorySource === 'manual' || current?.categorySource === 'rule' || current?.categorySource === 'bank') continue;
      await this.prisma.transaction.update({ where: { id: tx.id }, data: { categoryId } });
    }
  }

  async suggestCategory(description: string, merchantName?: string): Promise<{ categoryId: string; confidence: number }[]> {
    const categoryId = await this.categorize(description, merchantName);
    return categoryId ? [{ categoryId, confidence: 1 }] : [];
  }

  private loadCategories() {
    return this.prisma.category.findMany({ select: { id: true, name: true, icon: true } });
  }
}

export function merchantKey(name?: string | null): string | null {
  const compact = name
    ?.normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
  return compact || null;
}

export function suggestCategory(description?: string | null, merchantName?: string | null, categories: CategoryRef[] = []): CategoryRef | null {
  const rule = KEYWORD_RULES.find((item) => item.keywords.some((keyword) => includesTerm(`${description ?? ''} ${merchantName ?? ''}`, keyword)));
  if (!rule) return null;
  return categories.find((category) => category.name.toLowerCase() === rule.category.toLowerCase()) ?? null;
}

export function sureCategory(input: {
  merchantName?: string | null;
  merchantCategoryCode?: string | null;
  bankTransactionCode?: string | null;
  rules: StoredMerchantRule[];
  categories: CategoryRef[];
}): { categoryId: string; source: 'rule' | 'bank' } | null {
  const key = merchantKey(input.merchantName);
  const rule = key ? input.rules.find((item) => item.merchantKey === key) : undefined;
  if (rule) return { categoryId: rule.categoryId, source: 'rule' };

  const categoryName = categoryNameFromBank(input.merchantCategoryCode, input.bankTransactionCode);
  if (!categoryName) return null;
  const category = input.categories.find((item) => item.name.toLowerCase() === categoryName.toLowerCase());
  return category ? { categoryId: category.id, source: 'bank' } : null;
}

export function includesTerm(text: string, term: string) {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`, 'iu').test(text);
}

function categoryNameFromBank(merchantCategoryCode?: string | null, bankTransactionCode?: string | null) {
  const purpose = bankTransactionCode?.trim().toUpperCase();
  if (purpose && PURPOSE_CATEGORIES[purpose]) return PURPOSE_CATEGORIES[purpose];
  const mcc = merchantCategoryCode?.trim();
  return mcc ? MCC_CATEGORIES[mcc] ?? null : null;
}
