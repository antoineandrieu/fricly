export type BudgetStatus = 'ON_TRACK' | 'NEAR_LIMIT' | 'OVER_LIMIT';

export interface SavingsSnapshot {
  goal: { id: string; name: string; targetAmount: number } | null;
  achievement?: { id: string } | null;
  saved: number;
  transfers: Array<{ id: string; date: string; description: string | null; merchantName: string | null; amount: number; direction: 'in' | 'out' }>;
}

export interface Transaction {
  id: string;
  accountId: string;
  description: string | null;
  amount: number;
  currency: string;
  date: string;
  category: { name: string } | null;
}

export interface Budget {
  id: string;
  categoryId: string;
  categoryName: string;
  spent: number;
  limit: number;
  currency: string;
  status: BudgetStatus;
  period?: string;
}

export type AccountType = 'checking' | 'savings' | 'credit' | 'cash';
export type AccountAccessRole = 'OWNER' | 'VIEWER';

export interface Account {
  id: string;
  name: string;
  bank: string;
  currency: string;
  type: AccountType;
  balance: number;
  access: Array<{ userId: string; role: AccountAccessRole }>;
  lastSync: string | null;
}

export type HouseholdRole = 'ADMIN' | 'MEMBER' | 'VIEWER' | 'CHILD';

export interface HouseholdMember {
  id: string;
  user: { name: string; email: string };
  role: HouseholdRole;
}

export interface DashboardSnapshot {
  period: string;
  balance: { amount: number; currency: string; asOf: string | null; stale: boolean } | null;
  flows: { income: number; expenses: number; currency: string; unavailable: boolean };
  trends: Array<{ month: string; income: number; expenses: number; currency: string }>;
  budgets: Array<Budget>;
  recentTransactions: Array<Transaction>;
  availability: { balance: 'available' | 'unavailable'; flows: 'available' | 'unavailable'; budgets: 'available' | 'unavailable' };
}
