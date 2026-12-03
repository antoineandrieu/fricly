import { includesTerm } from './categorizer.service';

const SAVINGS_TERMS = ['livret', 'épargne', 'epargne', 'pel', 'ldds', 'cel'];

export interface SavingsMovementInput {
  id: string;
  amount: number;
  date: Date;
  description?: string | null;
  merchantName?: string | null;
  accountType?: string | null;
}

export interface SavingsMovement extends SavingsMovementInput {
  direction: 'in' | 'out';
}

export function savingsMovements(transactions: SavingsMovementInput[]): SavingsMovement[] {
  const fromCurrent = transactions.filter((tx) => tx.accountType !== 'SAVINGS' && tx.amount < 0 && mentionsSavings(tx));
  const intoSavings = transactions.filter((tx) => tx.accountType === 'SAVINGS' && tx.amount > 0);
  const withdrawals = transactions.filter((tx) => tx.accountType === 'SAVINGS' && tx.amount < 0);
  const paired = new Set<string>();

  for (const debit of fromCurrent) {
    const match = intoSavings.find((credit) => !paired.has(credit.id) && sameAmount(credit.amount, debit.amount) && sameDay(credit.date, debit.date));
    if (match) paired.add(match.id);
  }

  return [
    ...fromCurrent.map((tx) => ({ ...tx, direction: 'in' as const })),
    ...intoSavings.filter((tx) => !paired.has(tx.id)).map((tx) => ({ ...tx, direction: 'in' as const })),
    ...withdrawals.map((tx) => ({ ...tx, direction: 'out' as const })),
  ].sort((a, b) => +b.date - +a.date);
}

export function savedAmount(movements: SavingsMovement[]) {
  const net = movements.reduce((sum, tx) => sum + (tx.direction === 'in' ? Math.abs(tx.amount) : -Math.abs(tx.amount)), 0);
  return Math.round(net * 100) / 100;
}

export function mentionsSavingsAccount(tx: Pick<SavingsMovementInput, 'description' | 'merchantName'>) {
  const text = `${tx.description ?? ''} ${tx.merchantName ?? ''}`;
  return SAVINGS_TERMS.some((term) => includesTerm(text, term));
}

function mentionsSavings(tx: SavingsMovementInput) {
  return mentionsSavingsAccount(tx);
}

function sameAmount(credit: number, debit: number) {
  return Math.abs(Math.abs(credit) - Math.abs(debit)) < 0.001;
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
