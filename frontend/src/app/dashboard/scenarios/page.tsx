'use client';

import { useEffect, useState } from 'react';
import { useApi } from '@/contexts/dashboard-context';
import type { api as appApi } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { alertClass, fieldClass, PageHeader, PageLoading } from '@/components/ui/chrome';

type Suggestions = Awaited<ReturnType<typeof appApi.getScenarioSuggestions>>;
type Suggestion = Suggestions['suggestions'][number];
type Projection = Awaited<ReturnType<typeof appApi.previewScenario>>;

const inputClass = fieldClass;

function amountToField(value: number | null) {
  if (value === null) return '';
  return (Math.round(value * 100) / 100).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

function parseAmount(raw: string) {
  const trimmed = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value > 1_000_000_000) return null;
  return value;
}

function monthLabel(offset: number) {
  if (offset === 0) return "Aujourd'hui";
  const now = new Date();
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1)));
}

export default function ScenarioPage() {
  const api = useApi();
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [currency, setCurrency] = useState('EUR');
  const [income, setIncome] = useState('');
  const [expenses, setExpenses] = useState('');
  const [savings, setSavings] = useState('');
  const [project, setProject] = useState('0');
  const [projection, setProjection] = useState<Projection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getScenarioSuggestions()
      .then((data) => {
        setSuggestions(data.suggestions);
        const first = data.suggestions.find((item) => item.currency === 'EUR') ?? data.suggestions[0];
        if (first) {
          setCurrency(first.currency);
          setIncome(amountToField(first.monthlyIncome));
          setExpenses(amountToField(first.monthlyExpenses));
          setSavings(amountToField(first.currentSavings));
        }
      })
      .catch((err) => {
        console.error(err);
        setError('Impossible de charger le scénario.');
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const input = {
      monthlyIncome: parseAmount(income),
      monthlyExpenses: parseAmount(expenses),
      currentSavings: parseAmount(savings),
      projectCost: parseAmount(project),
    };
    if (Object.values(input).some((value) => value === null)) {
      setProjection(null);
      return;
    }
    let cancelled = false;
    api.previewScenario({
      monthlyIncome: input.monthlyIncome as number,
      monthlyExpenses: input.monthlyExpenses as number,
      currentSavings: input.currentSavings as number,
      projectCost: input.projectCost as number,
    })
      .then((result) => {
        if (!cancelled) {
          setProjection(result);
          setError('');
        }
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) {
          setProjection(null);
          setError('Impossible de calculer le scénario.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [income, expenses, savings, project]);

  function selectCurrency(next: string) {
    setCurrency(next);
    const suggestion = suggestions.find((item) => item.currency === next);
    if (!suggestion) return;
    setIncome(amountToField(suggestion.monthlyIncome));
    setExpenses(amountToField(suggestion.monthlyExpenses));
    setSavings(amountToField(suggestion.currentSavings));
    setProject('0');
  }

  if (loading) return <PageLoading label="Scénario" />;

  const ready = projection !== null;
  const incomplete = !ready && !error;

  return (
    <div className="space-y-6">
      <PageHeader title="Scénario" description="Comparez les 12 prochains mois, avec ou sans une grosse dépense aujourd’hui. Rien n’est enregistré." />

      {error && <p role="alert" className={alertClass}>{error}</p>}

      <form className="grid gap-4 rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm md:grid-cols-2" onSubmit={(event) => event.preventDefault()}>
        {suggestions.length > 1 && (
          <label className="block text-sm font-semibold text-fricly-ink md:col-span-2">
            Devise
            <select value={currency} onChange={(event) => selectCurrency(event.target.value)} className={`${inputClass} mt-1`}>
              {suggestions.map((item) => <option key={item.currency} value={item.currency}>{item.currency}</option>)}
            </select>
          </label>
        )}
        <AmountField id="scenario-income" label="Revenus mensuels" value={income} onChange={setIncome} placeholder="Non détecté" />
        <AmountField id="scenario-expenses" label="Dépenses mensuelles" value={expenses} onChange={setExpenses} placeholder="Non détecté" />
        <AmountField id="scenario-savings" label="Épargne actuelle" value={savings} onChange={setSavings} placeholder="0" />
        <AmountField id="scenario-project" label="Coût du projet" value={project} onChange={setProject} placeholder="0" />
        <p className="text-sm text-fricly-ink/70 md:col-span-2">Les montants proposés viennent des récurrences et des comptes courants et livrets. Les placements ne sont pas comptés.</p>
      </form>

      {incomplete && (
        <p className="text-sm text-fricly-ink/70">Indique les revenus, les dépenses, l’épargne et le coût du projet pour voir les deux trajectoires.</p>
      )}

      {projection && <ProjectionResult projection={projection} currency={currency} />}
    </div>
  );
}

function AmountField({ id, label, value, onChange, placeholder }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label htmlFor={id} className="block text-sm font-semibold text-fricly-ink">
      {label}
      <input
        id={id}
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} mt-1`}
      />
    </label>
  );
}

function IndependenceCard({ projection, currency }: { projection: Projection; currency: string }) {
  const plan = projection.independence;
  return (
    <article className="rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
      <h2 className="text-sm font-semibold text-fricly-ink/70">Indépendance {currency}</h2>
      {plan.target === null ? (
        <p className="mt-2 text-lg font-semibold text-fricly-ink">Sans dépenses mensuelles, l’indépendance ne se calcule pas.</p>
      ) : (
        <>
          <p className="mt-2 text-3xl font-black tabular-nums tracking-tight">{formatMoney(plan.target, currency)}</p>
          <p className="mt-2 text-sm text-fricly-ink/70">Cible : 25 fois les dépenses annuelles, sans rendement. Sans projet : {independencePhrase(plan.withoutMonths)} Avec le projet : {independencePhrase(plan.withMonths)}</p>
        </>
      )}
    </article>
  );
}

function independencePhrase(months: number | null) {
  if (months === null) return 'inaccessible avec cette capacité d’épargne.';
  if (months === 0) return 'déjà atteinte.';
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const span = years === 0
    ? (rest === 1 ? '1 mois' : `${rest} mois`)
    : rest === 0
      ? (years === 1 ? '1 an' : `${years} ans`)
      : `${years === 1 ? '1 an' : `${years} ans`} et ${rest === 1 ? '1 mois' : `${rest} mois`}`;
  return `dans ${span}, en ${monthLabel(months)}.`;
}

function ProjectionResult({ projection, currency }: { projection: Projection; currency: string }) {
  const shortfall = projection.shortfallMonth;
  return (
    <section className="space-y-4">
      <div className={`rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm ${shortfall !== null ? 'border-l-4 border-l-fricly-apricot' : ''}`}>
        <h2 className="text-sm font-semibold text-fricly-ink/70">Trajectoires {currency}</h2>
        <p className="mt-2 text-sm text-fricly-ink/70">
          {projection.monthlyCapacity < 0
            ? `Les dépenses dépassent les revenus de ${formatMoney(Math.abs(projection.monthlyCapacity), currency)} par mois.`
            : `Capacité d’épargne : ${formatMoney(projection.monthlyCapacity, currency)} par mois.`}
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl bg-fricly-canvas p-4">
            <p className="text-sm font-semibold">Sans projet</p>
            <p className="mt-1 text-2xl font-black tabular-nums tracking-tight">{formatMoney(projection.withoutEnd, currency)}</p>
            <p className="text-xs text-fricly-ink/70">Dans 12 mois</p>
          </div>
          <div className="rounded-2xl bg-fricly-lilac p-4">
            <p className="text-sm font-semibold">Avec le projet</p>
            <p className="mt-1 text-2xl font-black tabular-nums tracking-tight">{formatMoney(projection.withEnd, currency)}</p>
            <p className="text-xs text-fricly-ink/70">Dans 12 mois · Projection</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-fricly-ink/70">
          {shortfall === null
            ? 'Le projet ne passe pas sous zéro sur ces 12 mois.'
            : shortfall === 0
              ? 'Le projet passe sous zéro dès aujourd’hui.'
              : `Le projet passe sous zéro en ${monthLabel(shortfall)}.`}
        </p>
      </div>

      <IndependenceCard projection={projection} currency={currency} />

      <div className="overflow-x-auto rounded-3xl border border-fricly-ink/10 bg-white shadow-sm">
        <table className="w-full min-w-[36rem] text-left text-sm">
          <caption className="sr-only">Épargne mois par mois, sans projet et avec projet, {currency}</caption>
          <thead className="border-b border-fricly-ink/10 text-fricly-ink/70">
            <tr>
              <th scope="col" className="px-6 py-3 font-semibold">Mois</th>
              <th scope="col" className="px-6 py-3 text-right font-semibold">Sans projet</th>
              <th scope="col" className="px-6 py-3 text-right font-semibold">Avec projet</th>
            </tr>
          </thead>
          <tbody>
            {projection.months.map((month) => (
              <tr key={month.month} className={`border-b border-fricly-ink/10 last:border-b-0 ${month.with < 0 ? 'bg-fricly-apricot/40' : ''}`}>
                <th scope="row" className="px-6 py-3 font-medium">{monthLabel(month.month)}</th>
                <td className="px-6 py-3 text-right">{formatMoney(month.without, currency)}</td>
                <td className="px-6 py-3 text-right font-semibold">
                  {formatMoney(month.with, currency)}
                  {month.with < 0 ? ' Sous zéro' : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
