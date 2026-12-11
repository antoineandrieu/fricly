'use client';

import { FormEvent, useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useApi } from '@/contexts/dashboard-context';
import type { api as appApi } from '@/lib/api';
import { WalletMascot } from '@/components/ui/wallet-mascot';
import { alertClass, fieldClass, PageHeader, PageLoading, primaryButtonClass, secondaryButtonClass } from '@/components/ui/chrome';

type PatrimoineView = Awaited<ReturnType<typeof appApi.getPatrimoine>>;
type Asset = PatrimoineView['assets'][number];

const KINDS = [
  { value: 'PEA', label: 'PEA' },
  { value: 'LIFE_INSURANCE', label: 'Assurance-vie' },
  { value: 'REAL_ESTATE', label: 'Immobilier' },
  { value: 'CREDIT', label: 'Crédit' },
  { value: 'OTHER', label: 'Autre' },
] as const;

const ACCOUNT_LABELS: Record<string, string> = {
  CURRENT: 'Courant',
  SAVINGS: 'Épargne',
  CREDIT: 'Crédit',
  INVESTMENT: 'Investissement',
  OTHER: 'Autre',
};

const emptyForm = () => ({ name: '', kind: 'PEA', amount: '', valuedAt: new Date().toISOString().slice(0, 10) });

const PHASE = { past: 'Passé', now: 'Aujourd’hui', future: 'Projection' } as const;
const BAR = { past: '#231B2C', now: '#D8F781', future: '#EEE7FC' } as const;

function monthDate(month: string) {
  const [year, index] = month.split('-').map(Number);
  return new Date(Date.UTC(year, index - 1, 1));
}

function monthLabel(month: string) {
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(monthDate(month));
}

function shortMonth(month: string) {
  return new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' }).format(monthDate(month));
}

function History({ history, formatCurrency }: { history: PatrimoineView['history']; formatCurrency: (amount: number) => string }) {
  const first = history.points[0];
  const last = history.points[history.points.length - 1];
  const chart = history.points.map((point) => ({ ...point, label: shortMonth(point.month) }));
  const pastText = history.pastChange === 0
    ? 'Aucun changement'
    : history.pastChange > 0
      ? `+ ${formatCurrency(history.pastChange)}`
      : formatCurrency(history.pastChange);

  return (
    <section className="rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-bold">Évolution</h2>
      <p className="text-sm text-fricly-ink/70">Six mois reconstruits, puis six mois sans rendement.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <article className="rounded-2xl bg-fricly-canvas px-4 py-3">
          <h3 className="text-sm font-semibold text-fricly-ink/70">Depuis {monthLabel(first.month)}</h3>
          <p className="mt-1 text-2xl font-black tabular-nums tracking-tight">{pastText}</p>
        </article>
        <article className="rounded-2xl bg-fricly-lilac px-4 py-3">
          <h3 className="text-sm font-semibold text-fricly-ink/70">Dans six mois</h3>
          <p className="mt-1 text-2xl font-black tabular-nums tracking-tight">{formatCurrency(last.balance)}</p>
          <p className="text-sm text-fricly-ink/70">Projection</p>
        </article>
      </div>

      <div className="mt-4 h-56" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#231B2C22" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#231B2C' }} stroke="#231B2C" />
            <YAxis tick={{ fontSize: 12, fill: '#231B2C' }} stroke="#231B2C" width={48} />
            <Tooltip content={<WorthTip formatCurrency={formatCurrency} />} />
            <Bar dataKey="balance" radius={[6, 6, 0, 0]}>
              {chart.map((point) => <Cell key={`${point.phase}-${point.month}`} fill={BAR[point.phase]} stroke="#231B2C" />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="mt-3 flex flex-wrap gap-4 text-sm">
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-fricly-ink" aria-hidden="true" />Passé</li>
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border border-fricly-ink bg-fricly-lime" aria-hidden="true" />Aujourd’hui</li>
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border border-fricly-ink bg-fricly-lilac" aria-hidden="true" />Projection</li>
      </ul>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Patrimoine mois par mois</caption>
          <thead className="border-b border-fricly-ink/10 text-fricly-ink/70">
            <tr>
              <th scope="col" className="py-2 pr-4 font-semibold">Mois</th>
              <th scope="col" className="py-2 pr-4 font-semibold">Repère</th>
              <th scope="col" className="py-2 text-right font-semibold">Patrimoine</th>
            </tr>
          </thead>
          <tbody>
            {history.points.map((point) => (
              <tr key={`${point.phase}-${point.month}`} className={`border-b border-fricly-ink/10 last:border-b-0 ${point.phase === 'now' ? 'bg-fricly-lime/70' : point.phase === 'future' ? 'bg-fricly-lilac/50' : ''}`}>
                <th scope="row" className="py-2 pr-4 font-medium capitalize">{monthLabel(point.month)}</th>
                <td className="py-2 pr-4">{PHASE[point.phase]}</td>
                <td className="py-2 text-right font-semibold tabular-nums">{formatCurrency(point.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function WorthTip({ active, payload, formatCurrency }: { active?: boolean; payload?: Array<{ payload: PatrimoineView['history']['points'][number] }>; formatCurrency: (amount: number) => string }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-xl border border-fricly-ink/10 bg-white px-3 py-2 text-sm shadow-sm">
      <p className="font-semibold capitalize">{monthLabel(point.month)}</p>
      <p className="tabular-nums">{formatCurrency(point.balance)}</p>
      <p className="text-fricly-ink/70">{PHASE[point.phase]}</p>
    </div>
  );
}

export default function PatrimoinePage() {
  const api = useApi();
  const [data, setData] = useState<PatrimoineView | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setData(await api.getPatrimoine());
    } catch (err) {
      console.error(err);
      setError('Impossible de charger le patrimoine.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const formatCurrency = (amount: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(amount);
  const kindLabel = (kind: string) => KINDS.find((item) => item.value === kind)?.label ?? kind;
  const accountValue = (account: PatrimoineView['accounts'][number]) => account.type === 'CREDIT' ? -Math.abs(account.balance) : account.balance;
  const assetValue = (asset: Asset) => asset.kind === 'CREDIT' ? -Math.abs(asset.amount) : asset.amount;

  const edit = (asset: Asset) => {
    setEditingId(asset.id);
    setForm({ name: asset.name, kind: asset.kind, amount: String(asset.amount), valuedAt: asset.valuedAt.slice(0, 10) });
    setError('');
  };

  const cancel = () => {
    setEditingId(null);
    setForm(emptyForm());
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const payload = { name: form.name, kind: form.kind, amount: Number(form.amount), valuedAt: form.valuedAt };
    try {
      if (editingId) await api.updateAsset(editingId, payload);
      else await api.createAsset(payload);
      cancel();
      await load();
    } catch (err) {
      console.error(err);
      setError('Le bien n’a pas pu être enregistré.');
    }
  };

  const remove = async (id: string) => {
    if (!confirm('Supprimer ce bien ?')) return;
    await api.deleteAsset(id);
    if (editingId === id) cancel();
    await load();
  };

  if (loading) return <PageLoading label="Patrimoine" />;
  if (!data) return <p role="alert" className={alertClass}>{error || 'Impossible de charger le patrimoine.'}</p>;

  return (
    <div className="space-y-6">
      <PageHeader title="Patrimoine" description="Soldes des comptes visibles et biens saisis à la main" />

      {error && <p role="alert" className={alertClass}>{error}</p>}

      <section className="relative overflow-hidden rounded-3xl bg-fricly-lime p-6">
        <h2 className="text-sm font-semibold">Total</h2>
        <p className="mt-2 text-4xl font-black tabular-nums tracking-tight sm:text-5xl">{formatCurrency(data.total)}</p>
        <p className="mt-3 max-w-xl text-sm min-[360px]:pr-28">
          {formatCurrency(data.accountsTotal)} sur les comptes · {formatCurrency(data.assetsTotal)} en biens
        </p>
        <WalletMascot className="pointer-events-none absolute bottom-3 right-3 hidden h-24 w-28 min-[360px]:block" />
      </section>

      <History history={data.history} formatCurrency={formatCurrency} />

      <section className="rounded-3xl border border-fricly-ink/10 bg-white shadow-sm">
        <h2 className="border-b border-fricly-ink/10 px-6 py-4 text-lg font-semibold">Comptes connectés</h2>
        {data.accounts.length === 0 ? (
          <p className="px-6 py-8 text-fricly-ink/70">Aucun compte visible.</p>
        ) : (
          <ul>
            {data.accounts.map((account) => (
              <li key={account.id} className="flex items-center justify-between border-b border-fricly-ink/10 px-6 py-4 last:border-b-0">
                <div>
                  <p className="font-medium">{account.name}</p>
                  <p className="text-sm text-fricly-ink/70">{ACCOUNT_LABELS[account.type] ?? account.type}</p>
                </div>
                <p className="font-semibold">{formatCurrency(accountValue(account))}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form onSubmit={save} className="space-y-4 rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold">{editingId ? 'Modifier le bien' : 'Ajouter un bien'}</h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="asset-name" className="mb-2 block text-sm font-medium text-fricly-ink">Nom</label>
            <input id="asset-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required className={fieldClass} />
          </div>
          <div>
            <label htmlFor="asset-kind" className="mb-2 block text-sm font-medium text-fricly-ink">Type</label>
            <select id="asset-kind" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })} className={fieldClass}>
              {KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="asset-amount" className="mb-2 block text-sm font-medium text-fricly-ink">Montant</label>
            <input id="asset-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} required className={fieldClass} />
          </div>
          <div>
            <label htmlFor="asset-date" className="mb-2 block text-sm font-medium text-fricly-ink">Valeur au</label>
            <input id="asset-date" type="date" value={form.valuedAt} onChange={(event) => setForm({ ...form, valuedAt: event.target.value })} required className={fieldClass} />
          </div>
        </div>
        <div className="flex gap-2">
          <button type="submit" className={primaryButtonClass}>Enregistrer</button>
          {editingId && (
            <button type="button" onClick={cancel} className={secondaryButtonClass}>Annuler</button>
          )}
        </div>
      </form>

      <section className="rounded-3xl border border-fricly-ink/10 bg-white shadow-sm">
        <h2 className="border-b border-fricly-ink/10 px-6 py-4 text-lg font-semibold">Biens</h2>
        {data.assets.length === 0 ? (
          <p className="px-6 py-8 text-fricly-ink/70">Aucun bien saisi. Un PEA, une assurance-vie, un bien immobilier ou un crédit se met à jour ici.</p>
        ) : (
          <ul>
            {data.assets.map((asset) => (
              <li key={asset.id} className="flex items-center justify-between gap-4 border-b border-fricly-ink/10 px-6 py-4 last:border-b-0">
                <div>
                  <p className="font-medium">{asset.name}</p>
                  <p className="text-sm text-fricly-ink/70">{kindLabel(asset.kind)} · valeur au {new Date(asset.valuedAt).toLocaleDateString('fr-FR')}</p>
                </div>
                <div className="flex items-center gap-4">
                  <p className="font-semibold">{formatCurrency(assetValue(asset))}</p>
                  <button type="button" onClick={() => edit(asset)} className="text-sm underline">Modifier</button>
                  <button type="button" onClick={() => remove(asset.id)} className="inline-flex min-h-11 items-center text-sm font-semibold text-fricly-ink underline">Supprimer</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
