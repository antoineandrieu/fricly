import { includesTerm, merchantKey, suggestCategory, sureCategory } from './categorizer.service';

const categories = [
  { id: 'groceries', name: 'Groceries' },
  { id: 'food', name: 'Food & Drink' },
  { id: 'income', name: 'Income' },
  { id: 'housing', name: 'Logement' },
  { id: 'tax', name: 'Impôts' },
];

describe('sure categorization', () => {
  it('matches a keyword only as a whole word', () => {
    expect(includesTerm('Téléphone Free', 'free')).toBe(true);
    expect(includesTerm('Freelance Payment', 'free')).toBe(false);
  });

  it('suggests from the label and does not treat that suggestion as sure', () => {
    expect(suggestCategory('Courses Carrefour', 'Carrefour', categories)?.id).toBe('groceries');
    expect(sureCategory({
      merchantName: 'Carrefour',
      rules: [],
      categories,
    })).toBeNull();
  });

  it('applies an exact merchant rule before a bank code', () => {
    expect(merchantKey(' Carrefour ')).toBe('carrefour');
    expect(sureCategory({
      merchantName: 'Carrefour',
      merchantCategoryCode: '5812',
      rules: [{ merchantKey: 'carrefour', categoryId: 'groceries' }],
      categories,
    })).toEqual({ categoryId: 'groceries', source: 'rule' });
  });

  it('maps a merchant category code and a purpose code only when that category exists', () => {
    expect(sureCategory({
      merchantName: 'Cafe',
      merchantCategoryCode: '5812',
      rules: [],
      categories,
    })).toEqual({ categoryId: 'food', source: 'bank' });
    expect(sureCategory({
      merchantName: 'ACME',
      bankTransactionCode: 'sala',
      rules: [],
      categories,
    })).toEqual({ categoryId: 'income', source: 'bank' });
    expect(sureCategory({
      bankTransactionCode: 'RENT',
      rules: [],
      categories: categories.filter((category) => category.name !== 'Logement'),
    })).toBeNull();
  });
});
