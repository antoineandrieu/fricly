'use client';

import { useEffect, useState } from 'react';
import { Repeat, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';

type RecurringView = Awaited<ReturnType<typeof api.getRecurring>>;
type Series = RecurringView['series'][number];

const CADENCE: Record<Series['cadence'], string> = {
  weekly: 'Chaque semaine',
  monthly: 'Chaque mois',
  quarterly: 'Chaque trimestre',
  yearly: 'Chaque année',
};

function formatDate(iso: string) {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

function overdue(iso: string) {
  const date = new Date(iso);
  const due = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return due < today;
}

export default function RecurringPage() {
  const [data, setData] = useState<RecurringView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getRecurring()
      .then(setData)
      .catch((err) => {
        console.error(err);
        setError('Impossible de charger les récurrences.');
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
    return <p role="alert" className="text-sm text-red-700">{error || 'Impossible de charger les récurrences.'}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-fricly-lime"><Repeat className="h-6 w-6" /></span>
        <div>
          <h1 className="text-2xl font-bold text-fricly-ink">Récurrences</h1>
          <p className="text-fricly-ink/70">Abonnements détectés, coût sur l’année et prochaine échéance</p>
        </div>
      </div>

      {data.totals.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {data.totals.map((total) => (
            <section key={total.currency} className="rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
              <h2 className="text-sm font-semibold text-fricly-ink/70">Engagement {total.currency}</h2>
              <p className="mt-2 text-3xl font-bold text-fricly-ink">{formatMoney(total.monthlyTotal, total.currency)}</p>
              <p className="text-sm text-fricly-ink/70">par mois</p>
              <p className="mt-4 text-lg font-semibold">{formatMoney(total.annualTotal, total.currency)}</p>
              <p className="text-sm text-fricly-ink/70">sur un an</p>
            </section>
          ))}
        </div>
      )}

      <section className="rounded-3xl border border-fricly-ink/10 bg-white shadow-sm">
        <h2 className="border-b border-fricly-ink/10 px-6 py-4 text-lg font-semibold">Prochaines échéances</h2>
        {data.series.length === 0 ? (
          <p className="px-6 py-8 text-fricly-ink/70">Aucun abonnement détecté. Il en faut au moins trois, au même montant et au même rythme.</p>
        ) : (
          <ul>
            {data.series.map((series) => {
              const late = overdue(series.nextDate);
              return (
                <li key={`${series.currency}-${series.key}`} className="flex flex-col gap-1 border-b border-fricly-ink/10 px-6 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">{series.label}</p>
                    <p className="text-sm text-fricly-ink/70">
                      {CADENCE[series.cadence]} · {series.count} prélèvements · {late ? 'Échéance dépassée le' : 'Prochaine échéance le'} {formatDate(series.nextDate)}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-semibold">{formatMoney(series.amount, series.currency)}</p>
                    <p className="text-sm text-fricly-ink/70">{formatMoney(series.annualAmount, series.currency)} sur un an</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
