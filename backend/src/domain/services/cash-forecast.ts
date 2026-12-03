import { RecurringCadence } from './recurring-detector';

export interface ForecastAccount {
  balance: number;
  currency?: string | null;
  type?: string | null;
}

export interface ForecastSeries {
  label: string;
  cadence: RecurringCadence;
  currency: string;
  amount: number;
  direction: 'in' | 'out';
  nextDate: Date;
}

export interface ForecastMovement {
  label: string;
  amount: number;
}

export interface ForecastDay {
  date: string;
  balance: number;
  movements: ForecastMovement[];
}

export interface CurrencyForecast {
  currency: string;
  openingBalance: number;
  endBalance: number;
  shortfallDate: string | null;
  lowestBalance: number;
  days: ForecastDay[];
}

export function cashForecast(accounts: ForecastAccount[], series: ForecastSeries[], today: Date): CurrencyForecast[] {
  const cash = accounts.filter(isCashAccount);
  const byCurrency = new Map<string, number>();
  for (const account of cash) {
    const currency = normalizeCurrency(account.currency);
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + cents(account.balance));
  }

  return [...byCurrency.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, openingCents]) => buildForecast(currency, openingCents, series, today));
}

function buildForecast(currency: string, openingCents: number, series: ForecastSeries[], today: Date): CurrencyForecast {
  const start = utcDate(today);
  const end = monthEnd(today);
  const movements = new Map<string, ForecastMovement[]>();
  for (const item of series) {
    if (normalizeCurrency(item.currency) !== currency) continue;
    for (const occurrence of occurrences(item, start, end)) {
      const key = iso(occurrence.date);
      const bucket = movements.get(key) ?? [];
      bucket.push({ label: occurrence.label, amount: occurrence.amount });
      movements.set(key, bucket);
    }
  }

  const days: ForecastDay[] = [];
  let balance = openingCents;
  let lowest = openingCents;
  let shortfallDate: string | null = null;
  for (let cursor = start; +cursor <= +end; cursor = addDaysUtc(cursor, 1)) {
    const date = iso(cursor);
    for (const movement of movements.get(date) ?? []) balance += cents(movement.amount);
    if (balance < lowest) lowest = balance;
    if (shortfallDate === null && balance < 0) shortfallDate = date;
    days.push({ date, balance: fromCents(balance), movements: movements.get(date) ?? [] });
  }

  return {
    currency,
    openingBalance: fromCents(openingCents),
    endBalance: fromCents(balance),
    shortfallDate,
    lowestBalance: fromCents(lowest),
    days,
  };
}

function occurrences(series: ForecastSeries, start: Date, end: Date) {
  const signed = series.direction === 'out' ? -Math.abs(series.amount) : Math.abs(series.amount);
  const found: Array<{ date: Date; label: string; amount: number }> = [];
  let cursor = utcDate(series.nextDate);
  for (let guard = 0; guard < 48 && +cursor <= +end; guard += 1) {
    const when = +cursor < +start ? start : cursor;
    if (+when >= +start && +when <= +end) found.push({ date: when, label: series.label, amount: signed });
    const next = advance(cursor, series.cadence);
    if (+next <= +cursor) break;
    cursor = next;
  }
  return found;
}

function advance(date: Date, cadence: RecurringCadence) {
  if (cadence === 'weekly') return addDaysUtc(date, 7);
  const months = cadence === 'monthly' ? 1 : cadence === 'quarterly' ? 3 : 12;
  return addMonthsUtc(date, months);
}

function isCashAccount(account: ForecastAccount) {
  return account.type !== 'SAVINGS' && account.type !== 'INVESTMENT' && account.type !== 'CREDIT';
}

function normalizeCurrency(currency?: string | null) {
  return (currency || 'EUR').toUpperCase();
}

function monthEnd(today: Date) {
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0));
}

function iso(date: Date) {
  return date.toISOString().slice(0, 10);
}

function cents(amount: number) {
  return Math.round(amount * 100);
}

function fromCents(value: number) {
  return value / 100;
}

function utcDate(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDaysUtc(date: Date, days: number) {
  const next = utcDate(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function addMonthsUtc(date: Date, months: number) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const target = new Date(Date.UTC(year, month + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, last)));
}
