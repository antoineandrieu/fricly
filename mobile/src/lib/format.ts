export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency,
    currencyDisplay: 'symbol',
    signDisplay: amount < 0 ? 'always' : 'auto',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** One sentence for the only question that matters: is there money left this month? */
export function monthVerdict(income: number, expenses: number, currency: string): string {
  const leftCents = Math.round(income * 100) - Math.round(expenses * 100);
  if (leftCents > 0) {
    return `Ce mois-ci, il reste ${formatMoney(leftCents / 100, currency)} après les dépenses.`;
  }
  if (leftCents < 0) {
    return `Ce mois-ci, les dépenses dépassent les revenus de ${formatMoney(Math.abs(leftCents) / 100, currency)}.`;
  }
  return 'Ce mois-ci, les revenus couvrent exactement les dépenses.';
}

export function balanceFreshnessLabel(asOf: string | null, stale: boolean): string | null {
  if (!stale && !asOf) return null;
  if (!asOf) return 'Pas encore synchronisé.';
  const date = new Date(asOf).toLocaleDateString('fr-FR');
  return stale ? `Synchronisation ancienne, mise à jour le ${date}.` : `Mis à jour le ${date}.`;
}

export function formatMonth(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatMonthShort(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)))
    .replace('.', '');
}

export function currentPeriod(now = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function shiftPeriod(period: string, delta: number): string {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}
