import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

interface CategoryRule {
  keywords: string[];
  categoryId: string;
}

@Injectable()
export class CategorizerService {
  private rules: CategoryRule[] = [
    { keywords: ['grocery', 'supermarket', 'whole foods', 'trader joe', 'aldi', 'lidl'], categoryId: '' },
    { keywords: ['uber', 'lyft', 'taxi', 'gas', 'shell', 'bp', 'fuel', 'parking'], categoryId: '' },
    { keywords: ['netflix', 'spotify', 'hulu', 'disney', 'hbo', 'prime video', 'movie', 'cinema'], categoryId: '' },
    { keywords: ['restaurant', 'cafe', 'coffee', 'starbucks', 'mcdonalds', 'burger', 'pizza'], categoryId: '' },
    { keywords: ['electric', 'water', 'gas bill', 'internet', 'phone', 'utility'], categoryId: '' },
    { keywords: ['salary', 'payroll', 'income', 'freelance', 'payment'], categoryId: '' },
    { keywords: ['amazon', 'ebay', 'target', 'walmart', 'shop', 'store'], categoryId: '' },
    { keywords: ['gym', 'fitness', 'health', 'pharmacy', 'doctor', 'medical'], categoryId: '' },
    { keywords: ['insurance', 'car insurance', 'life insurance'], categoryId: '' },
  ];

  constructor(private prisma: PrismaService) {}

  async initializeRules() {
    const categories = await this.prisma.category.findMany();
    const categoryMap = new Map(categories.map(c => [c.name.toLowerCase(), c.id]));
    
    this.rules = this.rules.map(rule => ({
      ...rule,
      categoryId: categoryMap.get(rule.keywords[0]) || '',
    }));
  }

  async categorize(description: string, merchantName?: string): Promise<string | null> {
    const searchText = `${description} ${merchantName || ''}`.toLowerCase();

    for (const rule of this.rules) {
      for (const keyword of rule.keywords) {
        if (searchText.includes(keyword)) {
          if (rule.categoryId) {
            return rule.categoryId;
          }
          const category = await this.prisma.category.findFirst({
            where: { name: { contains: keyword, mode: 'insensitive' } },
          });
          return category?.id || null;
        }
      }
    }

    return null;
  }

  async categorizeBatch(transactions: { id: string; description: string; merchantName?: string }[]): Promise<void> {
    await this.initializeRules();

    for (const tx of transactions) {
      const categoryId = await this.categorize(tx.description, tx.merchantName);
      if (categoryId) {
        await this.prisma.transaction.update({
          where: { id: tx.id },
          data: { categoryId },
        });
      }
    }
  }

  async suggestCategory(description: string, merchantName?: string): Promise<{ categoryId: string; confidence: number }[]> {
    const searchText = `${description} ${merchantName || ''}`.toLowerCase();
    const suggestions: { categoryId: string; confidence: number }[] = [];

    const categories = await this.prisma.category.findMany();
    const categoryMap = new Map(categories.map(c => [c.id, c.name.toLowerCase()]));

    for (const [catId, catName] of categoryMap) {
      let matches = 0;
      const words = catName.split(' ');
      for (const word of words) {
        if (searchText.includes(word)) {
          matches++;
        }
      }
      if (matches > 0) {
        suggestions.push({
          categoryId: catId,
          confidence: matches / words.length,
        });
      }
    }

    return suggestions.sort((a, b) => b.confidence - a.confidence).slice(0, 3);
  }
}