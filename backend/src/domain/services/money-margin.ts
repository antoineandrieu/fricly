export interface MarginAccount {
  balance: number;
  currency?: string | null;
  type?: string | null;
}

export interface MarginCommitment {
  currency: string;
  monthlyAmount: number;
}

export interface MarginForecast {
  currency: string;
  lowestBalance: number;
}

export interface MoneyMargin {
  currency: string;
  safeToSpend: number | null;
  liquidBalance: number;
  monthlyCommitments: number;
  runwayMonths: number | null;
}

export function moneyMargins(
  accounts: MarginAccount[],
  commitments: MarginCommitment[],
  forecasts: MarginForecast[],
): MoneyMargin[] {
  const liquid = new Map<string, number>();
  for (const account of accounts) {
    if (!isLiquid(account)) continue;
    const currency = normalizeCurrency(account.currency);
    liquid.set(currency, (liquid.get(currency) ?? 0) + cents(account.balance));
  }

  const burn = new Map<string, number>();
  for (const item of commitments) {
    const currency = normalizeCurrency(item.currency);
    burn.set(currency, (burn.get(currency) ?? 0) + cents(item.monthlyAmount));
  }

  const safe = new Map<string, number>();
  for (const forecast of forecasts) safe.set(normalizeCurrency(forecast.currency), cents(forecast.lowestBalance));

  return [...new Set([...liquid.keys(), ...burn.keys(), ...safe.keys()])]
    .sort((a, b) => a.localeCompare(b))
    .map((currency) => {
      const liquidCents = liquid.get(currency) ?? 0;
      const burnCents = burn.get(currency) ?? 0;
      return {
        currency,
        safeToSpend: safe.has(currency) ? fromCents(safe.get(currency) as number) : null,
        liquidBalance: fromCents(liquidCents),
        monthlyCommitments: fromCents(burnCents),
        runwayMonths: runwayMonths(liquidCents, burnCents),
      };
    });
}

function isLiquid(account: MarginAccount) {
  return account.type !== 'INVESTMENT' && account.type !== 'CREDIT';
}

function runwayMonths(liquidCents: number, burnCents: number) {
  if (burnCents <= 0) return null;
  if (liquidCents <= 0) return 0;
  return Math.floor((liquidCents * 10) / burnCents) / 10;
}

function normalizeCurrency(currency?: string | null) {
  return (currency || 'EUR').toUpperCase();
}

function cents(amount: number) {
  return Math.round(amount * 100);
}

function fromCents(value: number) {
  return value / 100;
}
