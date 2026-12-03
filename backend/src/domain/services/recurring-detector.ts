import { mentionsSavingsAccount } from './savings-detector';

export type RecurringCadence = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface RecurringChargeInput {
  id: string;
  amount: number;
  date: Date;
  currency?: string | null;
  description?: string | null;
  merchantName?: string | null;
  accountType?: string | null;
}

export interface RecurringSeries {
  key: string;
  label: string;
  cadence: RecurringCadence;
  currency: string;
  amount: number;
  monthlyAmount: number;
  annualAmount: number;
  lastDate: Date;
  nextDate: Date;
  count: number;
  previousAmount: number | null;
}

export interface RecurringOccurrence {
  date: Date;
  label: string;
  amount: number;
  currency: string;
  direction: 'in' | 'out';
}

export interface UnusualDebit {
  id: string;
  date: Date;
  label: string;
  amount: number;
  currency: string;
  usualAmount: number | null;
}

export interface RecurringReport {
  series: RecurringSeries[];
  totals: Array<{ currency: string; monthlyTotal: number; annualTotal: number }>;
  agenda: RecurringOccurrence[];
  unusual: UnusualDebit[];
}

const CADENCES: Array<{
  id: RecurringCadence;
  min: number;
  max: number;
  months: number;
  overdueDays: number;
}> = [
  { id: 'weekly', min: 6, max: 9, months: 0, overdueDays: 14 },
  { id: 'monthly', min: 26, max: 35, months: 1, overdueDays: 50 },
  { id: 'quarterly', min: 80, max: 100, months: 3, overdueDays: 150 },
  { id: 'yearly', min: 350, max: 380, months: 12, overdueDays: 548 },
];

const LABEL_NOISE = new Set(['prlv', 'prelevement', 'prelevements', 'sepa', 'cb', 'carte', 'paiement', 'vir', 'virement']);

export function recurringExpenses(transactions: RecurringChargeInput[], today: Date): RecurringReport {
  return collectRecurring(transactions, today, 'out');
}

export function recurringIncomes(transactions: RecurringChargeInput[], today: Date): RecurringReport {
  return collectRecurring(transactions, today, 'in');
}

function collectRecurring(transactions: RecurringChargeInput[], today: Date, direction: 'in' | 'out'): RecurringReport {
  const groups = new Map<string, RecurringChargeInput[]>();
  for (const tx of transactions) {
    if (!isRecurringCandidate(tx, direction)) continue;
    const key = seriesKey(tx);
    if (!key) continue;
    const currency = (tx.currency || 'EUR').toUpperCase();
    const groupKey = `${currency}\u0000${key}`;
    const group = groups.get(groupKey) ?? [];
    group.push({ ...tx, currency });
    groups.set(groupKey, group);
  }

  const series = [...groups.entries()]
    .map(([groupKey, charges]) => detectSeries(groupKey, charges, today))
    .filter((item): item is RecurringSeries => item !== null)
    .sort((a, b) => +a.nextDate - +b.nextDate || a.label.localeCompare(b.label, 'fr'));
  const spikes = direction === 'out'
    ? [...groups.entries()].flatMap(([groupKey, charges]) => {
      const spike = spikeCharge(groupKey, charges, today);
      return spike ? [toUnusual(spike.tx, spike.usual)] : [];
    })
    : [];

  const totals = new Map<string, { monthly: number; annual: number }>();
  for (const item of series) {
    const bucket = totals.get(item.currency) ?? { monthly: 0, annual: 0 };
    bucket.monthly += cents(item.monthlyAmount);
    bucket.annual += cents(item.annualAmount);
    totals.set(item.currency, bucket);
  }

  return {
    series,
    totals: [...totals.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([currency, amounts]) => ({
        currency,
        monthlyTotal: amounts.monthly / 100,
        annualTotal: amounts.annual / 100,
      })),
    agenda: agenda(series, today, direction),
    unusual: direction === 'out' ? unusualDebits(transactions, series, spikes, today) : [],
  };
}

function isRecurringCandidate(tx: RecurringChargeInput, direction: 'in' | 'out') {
  if (direction === 'out' ? !(tx.amount < -0.009) : !(tx.amount > 0.009)) return false;
  if (tx.accountType === 'SAVINGS' || tx.accountType === 'INVESTMENT') return false;
  return !mentionsSavingsAccount(tx);
}

function detectSeries(groupKey: string, charges: RecurringChargeInput[], today: Date): RecurringSeries | null {
  const currency = groupKey.slice(0, groupKey.indexOf('\u0000'));
  const key = groupKey.slice(groupKey.indexOf('\u0000') + 1);
  const fitted = seriesCharges(charges);
  if (!fitted) return null;
  const unique = fitted.kept;

  const gaps = unique.slice(1).map((tx, index) => daysBetween(unique[index].date, tx.date));
  const cadence = CADENCES.find((item) => gaps.every((gap) => gap >= item.min && gap <= item.max));
  if (!cadence) return null;

  const latest = unique[unique.length - 1];
  if (daysBetween(latest.date, today) > cadence.overdueDays) return null;

  const amount = fromCents(cents(Math.abs(latest.amount)));
  const amountCents = cents(amount);
  const priorAmount = fromCents(cents(Math.abs(unique[unique.length - 2].amount)));
  return {
    key,
    label: (latest.merchantName || latest.description || key).trim(),
    cadence: cadence.id,
    currency,
    amount,
    monthlyAmount: fromCents(monthlyCents(amountCents, cadence.id)),
    annualAmount: fromCents(annualCents(amountCents, cadence.id)),
    lastDate: utcDate(latest.date),
    nextDate: nextDate(latest.date, cadence),
    count: unique.length,
    previousAmount: priorAmount === amount ? null : priorAmount,
  };
}

function seriesCharges(charges: RecurringChargeInput[]) {
  const unique = collapseSameDay(charges);
  if (unique.length < 3) return null;
  if (amountsClose(unique)) return { kept: unique, dropped: null as RecurringChargeInput | null };
  if (unique.length < 4) return null;
  for (let index = unique.length - 1; index >= 0; index -= 1) {
    const kept = unique.filter((_, item) => item !== index);
    if (amountsClose(kept)) return { kept, dropped: unique[index] };
  }
  return null;
}

function amountsClose(charges: RecurringChargeInput[]) {
  const amounts = charges.map((tx) => Math.abs(tx.amount));
  const reference = median(amounts);
  return amounts.every((amount) => closeAmount(amount, reference));
}

function spikeCharge(groupKey: string, charges: RecurringChargeInput[], today: Date) {
  const series = detectSeries(groupKey, charges, today);
  const dropped = seriesCharges(charges)?.dropped;
  if (!series || !dropped || !isRecent(dropped, today)) return null;
  return { tx: dropped, usual: series.amount };
}

function unusualDebits(
  transactions: RecurringChargeInput[],
  series: RecurringSeries[],
  spikes: UnusualDebit[],
  today: Date,
) {
  const spikeIds = new Set(spikes.map((item) => item.id));
  const ordinary = transactions.filter((tx) => (
    isRecurringCandidate(tx, 'out')
    && ageDays(tx, today) >= 0
    && ageDays(tx, today) <= 180
    && !spikeIds.has(tx.id)
    && !matchesSeries(tx, series)
  ));
  const outliers: UnusualDebit[] = [];
  if (ordinary.length >= 3) {
    const threshold = Math.max(10_000, cents(median(ordinary.map((tx) => Math.abs(tx.amount)))) * 2);
    for (const tx of ordinary) {
      if (ageDays(tx, today) > 45 || cents(Math.abs(tx.amount)) < threshold) continue;
      outliers.push(toUnusual(tx, null));
    }
  }
  return [...spikes, ...outliers].sort((a, b) => +b.date - +a.date || a.label.localeCompare(b.label, 'fr'));
}

function matchesSeries(tx: RecurringChargeInput, series: RecurringSeries[]) {
  const key = seriesKey(tx);
  if (!key) return false;
  const currency = (tx.currency || 'EUR').toUpperCase();
  return series.some((item) => item.key === key && item.currency === currency && closeAmount(Math.abs(tx.amount), item.amount));
}

function toUnusual(tx: RecurringChargeInput, usualAmount: number | null): UnusualDebit {
  return {
    id: tx.id,
    date: utcDate(tx.date),
    label: (tx.merchantName || tx.description || 'Prélèvement').trim(),
    amount: fromCents(-cents(Math.abs(tx.amount))),
    currency: (tx.currency || 'EUR').toUpperCase(),
    usualAmount,
  };
}

function isRecent(tx: RecurringChargeInput, today: Date) {
  const age = ageDays(tx, today);
  return age >= 0 && age <= 45;
}

function ageDays(tx: RecurringChargeInput, today: Date) {
  return daysBetween(tx.date, today);
}

function agenda(series: RecurringSeries[], today: Date, direction: 'in' | 'out'): RecurringOccurrence[] {
  const start = utcDate(today);
  const end = addMonthsUtc(start, 12);
  const found: RecurringOccurrence[] = [];
  for (const item of series) {
    let cursor = utcDate(item.nextDate);
    for (let guard = 0; guard < 60 && +cursor <= +end; guard += 1) {
      if (+cursor >= +start) {
        found.push({
          date: cursor,
          label: item.label,
          amount: direction === 'out' ? -item.amount : item.amount,
          currency: item.currency,
          direction,
        });
      }
      const next = advance(cursor, item.cadence);
      if (+next <= +cursor) break;
      cursor = next;
    }
  }
  return found.sort((a, b) => +a.date - +b.date || a.label.localeCompare(b.label, 'fr'));
}

function advance(date: Date, cadence: RecurringCadence) {
  if (cadence === 'weekly') return addDaysUtc(date, 7);
  const step = CADENCES.find((item) => item.id === cadence);
  return addMonthsUtc(date, step?.months || 1);
}

function collapseSameDay(charges: RecurringChargeInput[]) {
  const sorted = [...charges].sort((a, b) => +a.date - +b.date || a.id.localeCompare(b.id));
  const kept: RecurringChargeInput[] = [];
  for (const tx of sorted) {
    const previous = kept[kept.length - 1];
    if (previous && daysBetween(previous.date, tx.date) === 0 && closeAmount(Math.abs(tx.amount), Math.abs(previous.amount))) {
      kept[kept.length - 1] = tx;
      continue;
    }
    kept.push(tx);
  }
  return kept;
}

function seriesKey(tx: RecurringChargeInput) {
  const raw = (tx.merchantName || tx.description || '').trim();
  if (!raw) return null;
  const folded = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = folded.split(/[^a-z0-9]+/).filter((word) => word && !LABEL_NOISE.has(word));
  const key = words.join(' ');
  return key.length >= 2 ? key : null;
}

function closeAmount(amount: number, reference: number) {
  return Math.abs(amount - reference) <= Math.max(1, reference * 0.2);
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function nextDate(date: Date, cadence: (typeof CADENCES)[number]) {
  if (cadence.id === 'weekly') return addDaysUtc(date, 7);
  return addMonthsUtc(date, cadence.months);
}

function daysBetween(a: Date, b: Date) {
  return Math.round((utcDay(b) - utcDay(a)) / 86_400_000);
}

function utcDay(date: Date) {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function utcDate(date: Date) {
  return new Date(utcDay(date));
}

function addDaysUtc(date: Date, days: number) {
  const day = utcDate(date);
  day.setUTCDate(day.getUTCDate() + days);
  return day;
}

function addMonthsUtc(date: Date, months: number) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const day = date.getUTCDate();
  const target = new Date(Date.UTC(year, month + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(day, last)));
}

function cents(amount: number) {
  return Math.round(amount * 100);
}

function fromCents(value: number) {
  return value / 100;
}

function monthlyCents(amountCents: number, cadence: RecurringCadence) {
  switch (cadence) {
    case 'weekly': return Math.round(amountCents * 52 / 12);
    case 'monthly': return amountCents;
    case 'quarterly': return Math.round(amountCents / 3);
    case 'yearly': return Math.round(amountCents / 12);
  }
}

function annualCents(amountCents: number, cadence: RecurringCadence) {
  switch (cadence) {
    case 'weekly': return amountCents * 52;
    case 'monthly': return amountCents * 12;
    case 'quarterly': return amountCents * 4;
    case 'yearly': return amountCents;
  }
}
