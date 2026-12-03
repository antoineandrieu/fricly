export interface WorthAccount {
  id: string;
  balance: number;
  type?: string | null;
}

export interface WorthTransaction {
  accountId: string;
  amount: number;
  date: Date;
}

export interface WorthAsset {
  amount: number;
  kind: string;
  valuedAt: Date;
}

export interface WorthPoint {
  month: string;
  balance: number;
  phase: 'past' | 'now' | 'future';
}

export interface WorthPath {
  points: WorthPoint[];
  pastChange: number;
  futureChange: number;
}

const PAST = 6;
const FUTURE = 6;

export function netWorthPath(
  accounts: WorthAccount[],
  transactions: WorthTransaction[],
  assets: WorthAsset[],
  monthlyCapacity: number,
  today: Date,
): WorthPath {
  const ids = new Set(accounts.map((account) => account.id));
  const txs = transactions.filter((tx) => ids.has(tx.accountId));
  const nowCents = accounts.reduce((sum, account) => sum + contributionCents(account.balance, account.type), 0);
  const todayUtc = utcDay(today);

  const at = (day: number, includeAllAssets: boolean) => {
    let total = nowCents;
    for (const tx of txs) {
      if (utcDay(tx.date) > day) total -= cents(tx.amount);
    }
    for (const asset of assets) {
      if (includeAllAssets || utcDay(asset.valuedAt) <= day) total += contributionCents(asset.amount, asset.kind);
    }
    return total;
  };

  const points: WorthPoint[] = [];
  for (let offset = PAST; offset >= 1; offset -= 1) {
    const end = monthEnd(today, -offset);
    points.push({ month: yearMonth(end), balance: fromCents(at(utcDay(end), false)), phase: 'past' });
  }
  const now = at(todayUtc, true);
  points.push({ month: yearMonth(today), balance: fromCents(now), phase: 'now' });
  const capacity = cents(monthlyCapacity);
  for (let offset = 1; offset <= FUTURE; offset += 1) {
    points.push({
      month: yearMonth(monthEnd(today, offset)),
      balance: fromCents(now + capacity * offset),
      phase: 'future',
    });
  }

  const first = at(utcDay(monthEnd(today, -PAST)), false);
  return {
    points,
    pastChange: fromCents(now - first),
    futureChange: fromCents(capacity * FUTURE),
  };
}

function contributionCents(amount: number, type?: string | null) {
  return type === 'CREDIT' ? -cents(Math.abs(amount)) : cents(amount);
}

function monthEnd(today: Date, offset: number) {
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset + 1, 0));
}

function yearMonth(date: Date) {
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${date.getUTCFullYear()}-${month}`;
}

function utcDay(date: Date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function cents(amount: number) {
  return Math.round(amount * 100);
}

function fromCents(value: number) {
  return value / 100;
}
