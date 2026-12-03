'use client';

import { useEffect, useState } from 'react';
import { Repeat, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';

type RecurringView = Awaited<ReturnType<typeof api.getRecurring>>;
type Series = RecurringView['series'][number];
type Occurrence = RecurringView['agenda'][number];
type Unusual = RecurringView['unusual'][number];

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
          <p className="text-fricly-ink/70">Abonnements, hausses de prix, échéances et prélèvements qui sortent de l’habitude.</p>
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
        <h2 className="border-b border-fricly-ink/10 px-6 py-4 text-lg font-semibold">Abonnements</h2>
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
                    {priceChange(series)}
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

      <UnusualList unusual={data.unusual} />

      <Agenda agenda={data.agenda} />
    </div>
  );
}

function priceChange(series: Series) {
  if (series.previousAmount == null || series.previousAmount === series.amount) return null;
  const risen = series.amount > series.previousAmount;
  return (
    <p className="text-sm text-fricly-ink">
      {risen ? 'Hausse' : 'Baisse'} de {formatMoney(series.previousAmount, series.currency)} à {formatMoney(series.amount, series.currency)}.
    </p>
  );
}

function UnusualList({ unusual }: { unusual: Unusual[] }) {
  return (
    <section className="rounded-3xl border border-fricly-ink/10 bg-white shadow-sm">
      <h2 className="border-b border-fricly-ink/10 px-6 py-4 text-lg font-semibold">Prélèvements inhabituels</h2>
      {unusual.length === 0 ? (
        <p className="px-6 py-8 text-fricly-ink/70">Aucun sur les 45 derniers jours. Hors abonnement, un débit doit atteindre 100 € et le double de la dépense médiane.</p>
      ) : (
        <ul>
          {unusual.map((item) => (
            <li key={item.id} className="flex flex-col gap-1 border-b border-fricly-ink/10 px-6 py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium">{item.label}</p>
                <p className="text-sm text-fricly-ink/70">
                  {formatDate(item.date)} · {item.usualAmount == null
                    ? 'Au-dessus du niveau habituel'
                    : `Au lieu de ${formatMoney(item.usualAmount, item.currency)}`}
                </p>
              </div>
              <p className="font-semibold">{formatMoney(item.amount, item.currency)}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Agenda({ agenda }: { agenda: Occurrence[] }) {
  const months = new Map<string, Occurrence[]>();
  for (const item of agenda) {
    const key = item.date.slice(0, 7);
    const bucket = months.get(key) ?? [];
    bucket.push(item);
    months.set(key, bucket);
  }

  return (
    <section className="rounded-3xl border border-fricly-ink/10 bg-white shadow-sm">
      <h2 className="border-b border-fricly-ink/10 px-6 py-4 text-lg font-semibold">Calendrier</h2>
      {agenda.length === 0 ? (
        <p className="px-6 py-8 text-fricly-ink/70">Aucune échéance sur les douze prochains mois.</p>
      ) : (
        <div className="divide-y divide-fricly-ink/10">
          {[...months.entries()].map(([key, items]) => (
            <div key={key} className="px-6 py-4">
              <h3 className="text-sm font-semibold capitalize text-fricly-ink/70">{monthTitle(items[0].date)}</h3>
              <ul className="mt-2">
                {items.map((item, index) => (
                  <li key={`${item.date}-${item.label}-${index}`} className="flex items-baseline justify-between gap-4 py-1 text-sm">
                    <span>{formatDate(item.date)} · {item.label} · Sortie</span>
                    <span className="font-semibold">{formatMoney(item.amount, item.currency)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function monthTitle(iso: string) {
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
}
