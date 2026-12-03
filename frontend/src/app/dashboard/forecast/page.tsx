'use client';

import { useEffect, useState } from 'react';
import { CalendarDays, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';

type ForecastView = Awaited<ReturnType<typeof api.getForecast>>;
type Forecast = ForecastView['forecasts'][number];

function formatDate(iso: string) {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00.000Z`));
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
          <p className="text-fricly-ink/70">Solde des comptes courants jusqu’à la fin du mois, d’après les récurrences connues. Les livrets ne sont pas comptés.</p>
        </div>
      </div>

      {data.forecasts.length === 0 ? (
        <p className="rounded-3xl border border-fricly-ink/10 bg-white px-6 py-8 text-fricly-ink/70">Aucun compte courant visible. Le découvert ne peut pas être calculé.</p>
      ) : (
        data.forecasts.map((forecast) => <ForecastCard key={forecast.currency} forecast={forecast} />)
      )}
    </div>
  );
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
