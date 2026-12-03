'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Loader2, PiggyBank } from 'lucide-react';

type SavingsView = Awaited<ReturnType<typeof api.getSavings>>;

export default function SavingsPage() {
  const [data, setData] = useState<SavingsView | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('Épargne');
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const next = await api.getSavings();
      setData(next);
      setName(next.goal?.name ?? 'Épargne');
      setTarget(next.goal ? String(next.goal.targetAmount) : '');
      setEditing(!next.goal);
    } catch (err) {
      console.error(err);
      setError('Impossible de charger l’épargne.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      await api.saveSavingsGoal({ name, targetAmount: Number(target) });
      await load();
      setEditing(false);
    } catch (err) {
      console.error(err);
      setError('L’objectif n’a pas pu être enregistré.');
    }
  };

  const remove = async () => {
    if (!confirm('Supprimer cet objectif ?')) return;
    await api.deleteSavingsGoal();
    await load();
  };

  const formatCurrency = (amount: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(amount);

  if (loading || !data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-fricly-ink" />
      </div>
    );
  }

  const targetAmount = data.goal?.targetAmount ?? 0;
  const progress = targetAmount > 0 ? Math.max(0, Math.min(100, (data.saved / targetAmount) * 100)) : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-fricly-ink">Épargne</h1>
          <p className="text-fricly-ink/70">Un objectif, et les virements qui y vont</p>
        </div>
        {data.goal && !editing && (
          <button type="button" onClick={() => setEditing(true)} className="rounded-xl border border-fricly-ink/30 px-4 py-2 hover:bg-fricly-lilac/40">
            Modifier l’objectif
          </button>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      {(editing || !data.goal) && (
        <form onSubmit={save} className="space-y-4 rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">{data.goal ? 'Modifier l’objectif' : 'Créer un objectif'}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="savings-name" className="mb-2 block text-sm font-medium text-fricly-ink">Nom</label>
              <input id="savings-name" value={name} onChange={(event) => setName(event.target.value)} required className="w-full rounded-xl border border-fricly-ink/30 px-4 py-2 focus:ring-2 focus:ring-fricly-ink" />
            </div>
            <div>
              <label htmlFor="savings-target" className="mb-2 block text-sm font-medium text-fricly-ink">Objectif</label>
              <input id="savings-target" type="number" min="0.01" step="0.01" value={target} onChange={(event) => setTarget(event.target.value)} required placeholder="10000" className="w-full rounded-xl border border-fricly-ink/30 px-4 py-2 focus:ring-2 focus:ring-fricly-ink" />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded-xl bg-fricly-ink px-4 py-2 text-white hover:bg-fricly-ink/90">Enregistrer</button>
            {data.goal && (
              <button type="button" onClick={() => setEditing(false)} className="rounded-xl border border-fricly-ink/30 px-4 py-2 hover:bg-fricly-lilac/40">Annuler</button>
            )}
          </div>
        </form>
      )}

      {data.goal && !editing && (
        <section className="rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-fricly-lilac"><PiggyBank className="h-6 w-6" /></span>
            <div>
              <h2 className="text-lg font-semibold">{data.goal.name}</h2>
              <p className="text-sm text-fricly-ink/70">{formatCurrency(data.saved)} mis de côté sur {formatCurrency(targetAmount)}</p>
            </div>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-fricly-lilac" aria-hidden="true">
            <div className="h-full rounded-full bg-fricly-lime" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-sm text-fricly-ink/70">{Math.round(progress)} %</p>
          <button type="button" onClick={remove} className="mt-4 text-sm text-red-700 underline">Supprimer l’objectif</button>
        </section>
      )}

      <section className="rounded-3xl border border-fricly-ink/10 bg-white shadow-sm">
        <h2 className="border-b border-fricly-ink/10 px-6 py-4 text-lg font-semibold">Virements détectés</h2>
        {data.transfers.length === 0 ? (
          <p className="px-6 py-8 text-fricly-ink/70">Aucun virement vers un livret ou un compte épargne.</p>
        ) : (
          <ul>
            {data.transfers.map((transfer) => (
              <li key={transfer.id} className="flex items-center justify-between border-b border-fricly-ink/10 px-6 py-4 last:border-b-0">
                <div>
                  <p className="font-medium">{transfer.merchantName || transfer.description || 'Virement'}</p>
                  <p className="text-sm text-fricly-ink/70">{transfer.description && transfer.description !== transfer.merchantName ? `${transfer.description} · ` : ''}{new Date(transfer.date).toLocaleDateString('fr-FR')}</p>
                </div>
                <p className={transfer.direction === 'in' ? 'font-semibold text-green-700' : 'font-semibold text-fricly-ink'}>
                  {transfer.direction === 'in' ? '+' : '−'}{formatCurrency(transfer.amount)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
