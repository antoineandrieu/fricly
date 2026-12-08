export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  createdAt: string;
}

export interface Household {
  id: string;
  name: string;
  members: HouseholdMember[];
  createdAt: string;
}

export interface HouseholdMember {
  id: string;
  userId: string;
  householdId: string;
  role: HouseholdRole;
  joinedAt: string;
  user: Pick<User, 'id' | 'name'> & Partial<Pick<User, 'email'>>;
}

export type HouseholdRole = 'ADMIN' | 'MEMBER' | 'VIEWER' | 'CHILD';
export type AccountAccessRole = 'OWNER' | 'VIEWER';
export type InvitableRole = 'MEMBER' | 'CHILD';

export interface HouseholdSummary {
  id: string;
  name: string;
}

export interface AccountAccess {
  userId: string;
  role: AccountAccessRole;
  user: { id: string; name: string };
}

export interface HouseholdInvite {
  id: string;
  email: string;
  role: HouseholdRole;
  expiresAt: string;
  createdAt?: string;
}

/** Creation response only: carries the raw token, which the API never returns again. */
export interface CreatedHouseholdInvite extends HouseholdInvite {
  householdId: string;
  token: string;
}

export interface ChildGuardianLink {
  childUserId: string;
  guardianUserId: string;
}

export interface AccessMutation {
  userId: string;
  role: AccountAccessRole;
}

export interface Account {
  id: string;
  bankConnectionId: string;
  householdId: string;
  iban: string | null;
  bic: string | null;
  name: string;
  displayName: string | null;
  currency: string;
  type: 'CURRENT' | 'SAVINGS' | 'CREDIT' | 'INVESTMENT' | 'OTHER';
  balance: number;
  lastSyncAt: string | null;
  access?: AccountAccess[];
  myRole?: AccountAccessRole;
}

export interface Transaction {
  id: string;
  accountId: string;
  householdId: string;
  externalId: string | null;
  amount: number;
  currency: string;
  description: string | null;
  merchantName: string | null;
  categoryId: string | null;
  date: string;
  isManual: boolean;
  category?: Category;
  suggestedCategory?: Pick<Category, 'id' | 'name' | 'icon'> | null;
  tags: Tag[];
  account?: Account;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: 'DEBIT' | 'CREDIT';
  isDefault: boolean;
}

export interface Tag {
  id: string;
  name: string;
  householdId: string;
}

export interface Budget {
  id: string;
  householdId: string;
  categoryId: string;
  amount: number;
  period: 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  startDate: string;
  endDate: string | null;
  isActive: boolean;
  category: Category;
}

export interface BudgetStatus {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  budgetAmount: number;
  spent: number;
  remaining: number;
  percentage: number;
  isOverBudget: boolean;
}

export interface BankConnection {
  id: string;
  householdId: string;
  connectionId: string;
  connectionData: any;
  lastSyncAt: string | null;
  status: string;
  accounts?: Account[];
}

export interface SpendingInsight {
  type: 'overspending' | 'anomaly' | 'suggestion';
  severity: 'low' | 'medium' | 'high';
  title: string;
  description: string;
  categoryId?: string;
  amount?: number;
}

export interface Overview {
  netWorth: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  budgetHealth: {
    totalBudgeted: number;
    totalSpent: number;
    healthScore: number;
    alerts: string[];
  };
  trends: { month: string; income: number; expenses: number }[];
  categoryBreakdown: { categoryId: string; categoryName: string; amount: number; percentage: number }[];
}

export interface AuthResponse {
  user: User;
  token: string;
}

export interface CsvColumnMapping {
  dateColumn: string;
  descriptionColumn: string;
  amountColumn?: string;
  debitColumn?: string;
  creditColumn?: string;
  /** Explicit user choice that resolves ambiguous DD/MM dates. */
  dateFormat?: 'DMY';
}

export interface CsvNormalizedRow {
  date: string;
  description: string;
  amountCents: number;
}

export interface CsvPreviewRow {
  rowNumber: number;
  raw: Record<string, string>;
  normalized?: CsvNormalizedRow;
  status: 'valid' | 'error';
  errors: string[];
  /** Position among identical lines of the file (0 for the first). */
  occurrence: number;
  /** The account already holds this line. */
  duplicate: boolean;
}

export interface CsvPreview {
  detectedMapping: CsvColumnMapping | null;
  headers: string[];
  rows: CsvPreviewRow[];
  totalRows: number;
}

export interface ConfirmCsvRow extends CsvNormalizedRow {
  rowNumber: number;
  occurrence: number;
}

export interface CsvImportResult {
  imported: number;
  skippedDuplicates: number;
  errors: Array<{ rowNumber: number; message: string }>;
}

export type DashboardAvailability = 'available' | 'unavailable';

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
    status: 'ON_TRACK' | 'NEAR_LIMIT' | 'OVER_LIMIT';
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
  availability: { balance: DashboardAvailability; flows: DashboardAvailability; budgets: DashboardAvailability };
}
