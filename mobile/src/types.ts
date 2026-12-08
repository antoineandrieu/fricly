export type BudgetStatus = 'ON_TRACK' | 'NEAR_LIMIT' | 'OVER_LIMIT';

export interface DashboardSnapshot {
  period: string;
  balance: { amount: number; currency: string; asOf: string | null; stale: boolean } | null;
  flows: { income: number; expenses: number; currency: string; unavailable: boolean };
  trends: Array<{ month: string; income: number; expenses: number; currency: string }>;
  budgets: Array<{
    id: string;
    categoryId: string;
    categoryName: string;
    spent: number;
    limit: number;
    currency: string;
    status: BudgetStatus;
  }>;
  recentTransactions: Array<{
    id: string;
    accountId: string;
    description: string | null;
    amount: number;
    currency: string;
    date: string;
    category: { name: string } | null;
  }>;
  availability: { balance: 'available' | 'unavailable'; flows: 'available' | 'unavailable'; budgets: 'available' | 'unavailable' };
}
