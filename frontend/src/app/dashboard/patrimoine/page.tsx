'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Landmark, Loader2 } from 'lucide-react';

type PatrimoineView = Awaited<ReturnType<typeof api.getPatrimoine>>;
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

function monthLabel(month: string) {
  const [year, index] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, index - 1, 1)));
}

function History({ history, formatCurrency }: { history: PatrimoineView['history']; formatCurrency: (amount: number) => string }) {
  const first = history.points[0];
  const now = history.points.find((point) => point.phase === 'now');
  const last = history.points[history.points.length - 1];
  const past = history.pastChange === 0
    ? `Aucun changement reconstruit depuis ${monthLabel(first.month)}.`
    : history.pastChange > 0
      ? `Depuis ${monthLabel(first.month)}, le patrimoine a augmenté de ${formatCurrency(history.pastChange)}.`
      : `Depuis ${monthLabel(first.month)}, le patrimoine a baissé de ${formatCurrency(Math.abs(history.pastChange))}.`;
  const future = history.futureChange === 0
    ? `Dans six mois, la projection reste à ${formatCurrency(last.balance)}.`
    : `Dans six mois, la projection est ${formatCurrency(last.balance)}.`;

  return (
    <section className="rounded-3xl border border-fricly-ink/10 bg-white shadow-sm">
      <div className="border-b border-fricly-ink/10 px-6 py-4">
        <h2 className="text-lg font-semibold">Évolution</h2>
        <p className="mt-1 text-sm text-fricly-ink/70">{past} {future} Sans rendement. Les mois passés partent du solde actuel moins les transactions plus récentes.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[24rem] text-left text-sm">
          <caption className="sr-only">Patrimoine mois par mois</caption>
          <thead className="border-b border-fricly-ink/10 text-fricly-ink/70">
            <tr>
              <th scope="col" className="px-6 py-3 font-semibold">Mois</th>
              <th scope="col" className="px-6 py-3 text-right font-semibold">Patrimoine</th>
            </tr>
          </thead>
          <tbody>
            {history.points.map((point) => (
              <tr key={`${point.phase}-${point.month}`} className="border-b border-fricly-ink/10 last:border-b-0">
                <th scope="row" className="px-6 py-3 font-medium capitalize">{monthLabel(point.month)}</th>
                <td className="px-6 py-3 text-right font-semibold">
                  {formatCurrency(point.balance)}
                  {point.phase === 'now' ? ' Aujourd’hui' : ''}
                  {point.phase === 'future' ? ' Projection' : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {now && <p className="sr-only">Aujourd’hui : {formatCurrency(now.balance)}</p>}
    </section>
  );
}

export default function PatrimoinePage() {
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

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-fricly-ink" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-fricly-ink">Patrimoine</h1>
        <p className="text-fricly-ink/70">Soldes des comptes visibles et biens saisis à la main</p>
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <section className="rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-fricly-lilac"><Landmark className="h-6 w-6" /></span>
          <div>
            <p className="text-sm text-fricly-ink/70">Total</p>
            <p className="text-2xl font-bold text-fricly-ink">{formatCurrency(data.total)}</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-fricly-ink/70">
          {formatCurrency(data.accountsTotal)} sur les comptes · {formatCurrency(data.assetsTotal)} en biens
        </p>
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
            <input id="asset-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required className="w-full rounded-xl border border-fricly-ink/30 px-4 py-2 focus:ring-2 focus:ring-fricly-ink" />
          </div>
          <div>
            <label htmlFor="asset-kind" className="mb-2 block text-sm font-medium text-fricly-ink">Type</label>
            <select id="asset-kind" value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })} className="w-full rounded-xl border border-fricly-ink/30 px-4 py-2 focus:ring-2 focus:ring-fricly-ink">
              {KINDS.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="asset-amount" className="mb-2 block text-sm font-medium text-fricly-ink">Montant</label>
            <input id="asset-amount" type="number" min="0.01" step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} required className="w-full rounded-xl border border-fricly-ink/30 px-4 py-2 focus:ring-2 focus:ring-fricly-ink" />
          </div>
          <div>
            <label htmlFor="asset-date" className="mb-2 block text-sm font-medium text-fricly-ink">Valeur au</label>
            <input id="asset-date" type="date" value={form.valuedAt} onChange={(event) => setForm({ ...form, valuedAt: event.target.value })} required className="w-full rounded-xl border border-fricly-ink/30 px-4 py-2 focus:ring-2 focus:ring-fricly-ink" />
          </div>
        </div>
        <div className="flex gap-2">
          <button type="submit" className="rounded-xl bg-fricly-ink px-4 py-2 text-white hover:bg-fricly-ink/90">Enregistrer</button>
          {editingId && (
            <button type="button" onClick={cancel} className="rounded-xl border border-fricly-ink/30 px-4 py-2 hover:bg-fricly-lilac/40">Annuler</button>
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
                  <button type="button" onClick={() => remove(asset.id)} className="text-sm text-red-700 underline">Supprimer</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
