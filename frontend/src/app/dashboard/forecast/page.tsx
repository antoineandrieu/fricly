'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';

type ForecastView = Awaited<ReturnType<typeof api.getForecast>>;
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

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-fricly-ink" />
      </div>
    );
  }

  if (!data) {
    return <p role="alert" className="text-sm text-red-700">{error || 'Impossible de charger la prévision.'}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-fricly-apricot"><CalendarDays className="h-6 w-6" /></span>
        <div>
          <h1 className="text-2xl font-bold text-fricly-ink">Prévision</h1>
          <p className="text-fricly-ink/70">Le disponible vient des comptes courants jusqu’à la fin du mois. L’autonomie ajoute les livrets et ignore les revenus.</p>
        </div>
      </div>

      {data.margins.length === 0 && data.forecasts.length === 0 ? (
        <p className="rounded-3xl border border-fricly-ink/10 bg-white px-6 py-8 text-fricly-ink/70">Aucun compte courant visible. Le découvert ne peut pas être calculé.</p>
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
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <article className="rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-fricly-ink/70">Disponible {margin.currency}</h2>
        <p className="mt-2 text-lg font-semibold text-fricly-ink">{safeToSpendText(margin)}</p>
      </article>
      <article className="rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
        <h2 className="text-sm font-semibold text-fricly-ink/70">Autonomie {margin.currency}</h2>
        <p className="mt-2 text-lg font-semibold text-fricly-ink">{runwayText(margin)}</p>
        {margin.runwayMonths !== null && (
          <p className="mt-2 text-sm text-fricly-ink/70">
            {formatMoney(margin.liquidBalance, margin.currency)} sur les comptes courants et les livrets, pour {formatMoney(margin.monthlyCommitments, margin.currency)} de dépenses récurrentes par mois. Les placements ne sont pas comptés.
          </p>
        )}
      </article>
    </div>
  );
}

function safeToSpendText(margin: Margin) {
  if (margin.safeToSpend === null) return 'Aucun compte courant. Le disponible ne se calcule pas.';
  if (margin.safeToSpend < 0) return `Les engagements dépassent le solde de ${formatMoney(Math.abs(margin.safeToSpend), margin.currency)}.`;
  return `${formatMoney(margin.safeToSpend, margin.currency)} à dépenser sans découvert d’ici la fin du mois.`;
}

function runwayText(margin: Margin) {
  if (margin.runwayMonths === null) return 'Aucune dépense récurrente. L’autonomie ne se calcule pas.';
  return `${formatMonths(margin.runwayMonths)} sans revenu.`;
}

function ForecastCard({ forecast }: { forecast: Forecast }) {
  const lastDay = forecast.days[forecast.days.length - 1]?.date;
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
            {forecast.days.map((day) => (
              <tr key={day.date} className="border-b border-fricly-ink/10 last:border-b-0">
                <th scope="row" className="px-6 py-3 font-medium">{formatDate(day.date)}</th>
                <td className="px-6 py-3 text-fricly-ink/70">
                  {day.movements.length === 0
                    ? 'Aucun'
                    : day.movements.map((movement) => `${movement.label} ${formatMoney(movement.amount, forecast.currency)}`).join(', ')}
                </td>
                <td className="px-6 py-3 text-right font-semibold">
                  {formatMoney(day.balance, forecast.currency)}
                  {day.balance < 0 ? ' Découvert' : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
