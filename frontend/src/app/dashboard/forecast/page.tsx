'use client';

import { useEffect, useState } from 'react';
import { useApi } from '@/contexts/dashboard-context';
import type { api as appApi } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { alertClass, PageHeader, PageLoading } from '@/components/ui/chrome';

type ForecastView = Awaited<ReturnType<typeof appApi.getForecast>>;
type Forecast = ForecastView['forecasts'][number];
type Margin = ForecastView['margins'][number];

function formatDate(iso: string) {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00.000Z`));
}

function formatMonths(months: number) {
  const label = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(months);
  return `${label} mois`;
}

export default function ForecastPage() {
  const api = useApi();
  const [data, setData] = useState<ForecastView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getForecast()
      .then(setData)
      .catch((err) => {
        console.error(err);
        setError('Impossible de charger la prévision.');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoading label="Prévision" />;

  if (!data) {
    return <p role="alert" className={alertClass}>{error || 'Impossible de charger la prévision.'}</p>;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Prévision" description="Ce qu’il reste sur les comptes courants jusqu’à la fin du mois. Les livrets servent à estimer combien de temps vous tenez, sans compter les revenus à venir." />

      {data.margins.length === 0 && data.forecasts.length === 0 ? (
        <p className="rounded-3xl border border-fricly-ink/10 bg-white px-6 py-8 text-fricly-ink/70">Ajoutez un compte courant pour voir s’il reste assez jusqu’à la fin du mois.</p>
      ) : (
        data.margins.map((margin) => (
          <section key={margin.currency} className="space-y-4">
            <MarginCards margin={margin} />
            {data.forecasts
              .filter((forecast) => forecast.currency === margin.currency)
              .map((forecast) => <ForecastCard key={forecast.currency} forecast={forecast} />)}
          </section>
        ))
      )}
    </div>
  );
}

function MarginCards({ margin }: { margin: Margin }) {
  const spend = margin.safeToSpend;
  const runway = margin.runwayMonths;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <article className={`rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm ${spend !== null && spend < 0 ? 'border-l-4 border-l-fricly-apricot' : ''}`}>
        <h2 className="text-sm font-semibold">Disponible {margin.currency}</h2>
        {spend === null ? (
          <p className="mt-2 text-lg font-semibold">Aucun compte courant. Le disponible ne se calcule pas.</p>
        ) : (
          <>
            <p className="mt-2 text-4xl font-black tabular-nums tracking-tight">{formatMoney(spend, margin.currency)}</p>
            <p className="mt-2 text-sm text-fricly-ink/70">{spend < 0 ? 'Les engagements dépassent le solde.' : 'À dépenser sans découvert d’ici la fin du mois.'}</p>
          </>
        )}
      </article>
      <article className="rounded-3xl bg-fricly-lilac p-6 shadow-sm">
        <h2 className="text-sm font-semibold">Autonomie {margin.currency}</h2>
        {runway === null ? (
          <p className="mt-2 text-lg font-semibold">Aucune dépense récurrente. L’autonomie ne se calcule pas.</p>
        ) : (
          <>
            <p className="mt-2 text-4xl font-black tabular-nums tracking-tight">{formatMonths(runway)}</p>
            <p className="mt-2 text-sm">Sans revenu. {formatMoney(margin.liquidBalance, margin.currency)} sur les comptes courants et les livrets, pour {formatMoney(margin.monthlyCommitments, margin.currency)} de dépenses récurrentes par mois. Les placements ne sont pas comptés.</p>
          </>
        )}
      </article>
    </div>
  );
}

type ForecastDay = Forecast['days'][number];

function forecastRows(days: ForecastDay[]) {
  const rows: Array<{ kind: 'day'; day: ForecastDay } | { kind: 'quiet'; from: string; to: string; count: number; balance: number }> = [];
  let quiet: ForecastDay[] = [];
  const flush = () => {
    if (quiet.length === 0) return;
    if (quiet.length === 1) rows.push({ kind: 'day', day: quiet[0] });
    else rows.push({ kind: 'quiet', from: quiet[0].date, to: quiet[quiet.length - 1].date, count: quiet.length, balance: quiet[quiet.length - 1].balance });
    quiet = [];
  };
  days.forEach((day, index) => {
    const edge = index === 0 || index === days.length - 1;
    if (edge || day.movements.length > 0 || day.balance < 0) {
      flush();
      rows.push({ kind: 'day', day });
    } else quiet.push(day);
  });
  flush();
  return rows;
}

function ForecastCard({ forecast }: { forecast: Forecast }) {
  const lastDay = forecast.days[forecast.days.length - 1]?.date;
  const rows = forecastRows(forecast.days);
  return (
    <section className="space-y-4">
      <div className={`rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm ${forecast.shortfallDate ? 'border-l-4 border-l-fricly-apricot' : ''}`}>
        <h2 className="text-sm font-semibold text-fricly-ink/70">Comptes courants {forecast.currency}</h2>
        <p className="mt-2 text-lg font-semibold text-fricly-ink">
          {forecast.shortfallDate
            ? `Découvert prévu le ${formatDate(forecast.shortfallDate)}.`
            : 'Aucun découvert prévu d’ici la fin du mois.'}
        </p>
        <p className="mt-2 text-sm text-fricly-ink/70">
          Solde actuel {formatMoney(forecast.openingBalance, forecast.currency)}.
          {lastDay ? ` Solde le ${formatDate(lastDay)} : ${formatMoney(forecast.endBalance, forecast.currency)}.` : ''}
        </p>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-fricly-ink/10 bg-white shadow-sm">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Solde jour par jour, {forecast.currency}</caption>
          <thead className="border-b border-fricly-ink/10 text-fricly-ink/70">
            <tr>
              <th scope="col" className="px-6 py-3 font-semibold">Jour</th>
              <th scope="col" className="px-6 py-3 font-semibold">Mouvements</th>
              <th scope="col" className="px-6 py-3 text-right font-semibold">Solde</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => row.kind === 'quiet' ? (
              <tr key={`${row.from}-${row.to}`} className="border-b border-fricly-ink/10 bg-fricly-canvas last:border-b-0">
                <th scope="row" className="px-6 py-3 font-medium">{row.count} jours sans mouvement</th>
                <td className="px-6 py-3 text-fricly-ink/70">Du {formatDate(row.from)} au {formatDate(row.to)}</td>
                <td className="px-6 py-3 text-right font-semibold tabular-nums">{formatMoney(row.balance, forecast.currency)} inchangé</td>
              </tr>
            ) : (
              <tr key={row.day.date} className={`border-b border-fricly-ink/10 last:border-b-0 ${row.day.balance < 0 ? 'bg-fricly-apricot/40' : ''}`}>
                <th scope="row" className="px-6 py-3 font-medium">{formatDate(row.day.date)}</th>
                <td className="px-6 py-3 text-fricly-ink/70">
                  {row.day.movements.length === 0
                    ? 'Aucun'
                    : row.day.movements.map((movement) => `${movement.label} ${formatMoney(movement.amount, forecast.currency)}`).join(', ')}
                </td>
                <td className="px-6 py-3 text-right font-semibold tabular-nums">
                  {formatMoney(row.day.balance, forecast.currency)}
                  {row.day.balance < 0 ? ' Découvert' : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
