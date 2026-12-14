'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useApi } from '@/contexts/dashboard-context';
import type { api as appApi } from '@/lib/api';
import Image from 'next/image';
import { SavingsCelebration } from '@/components/ui/savings-celebration';
import { alertClass, fieldClass, PageHeader, PageLoading, primaryButtonClass, secondaryButtonClass } from '@/components/ui/chrome';

type SavingsView = Awaited<ReturnType<typeof appApi.getSavings>>;

export default function SavingsPage() {
  const api = useApi();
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

  if (loading) return <PageLoading label="Épargne" />;
  if (!data) return <p role="alert" className={alertClass}>{error || 'Impossible de charger l’épargne.'}</p>;

  const targetAmount = data.goal?.targetAmount ?? 0;
  const progress = targetAmount > 0 ? Math.max(0, Math.min(100, (data.saved / targetAmount) * 100)) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Épargne"
        description="Un objectif, et les virements qui y vont"
        action={data.goal && !editing ? (
          <button type="button" onClick={() => setEditing(true)} className={secondaryButtonClass}>Modifier l’objectif</button>
        ) : undefined}
      />

      {data.goal && !editing ? <SavingsCelebration achievementId={data.achievement?.id} goalName={data.goal.name} /> : null}

      {error && <p role="alert" className={alertClass}>{error}</p>}

      {(editing || !data.goal) && (
        <form onSubmit={save} className="space-y-4 rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold">{data.goal ? 'Modifier l’objectif' : 'Créer un objectif'}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="savings-name" className="mb-2 block text-sm font-medium text-fricly-ink">Nom</label>
              <input id="savings-name" value={name} onChange={(event) => setName(event.target.value)} required className={fieldClass} />
            </div>
            <div>
              <label htmlFor="savings-target" className="mb-2 block text-sm font-medium text-fricly-ink">Objectif</label>
              <input id="savings-target" type="number" min="0.01" step="0.01" value={target} onChange={(event) => setTarget(event.target.value)} required placeholder="10000" className={fieldClass} />
            </div>
          </div>
          <div className="flex gap-2">
            <button type="submit" className={primaryButtonClass}>Enregistrer</button>
            {data.goal && (
              <button type="button" onClick={() => setEditing(false)} className={secondaryButtonClass}>Annuler</button>
            )}
          </div>
        </form>
      )}

      {data.goal && !editing && (
        <section className="rounded-3xl border border-fricly-ink/10 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center gap-3">
            <Image src="/brand/projects/epargne.png" alt="" width={48} height={48} />
            <div>
              <h2 className="text-lg font-semibold">{data.goal.name}</h2>
              <p className="text-sm text-fricly-ink/70">{formatCurrency(data.saved)} mis de côté sur {formatCurrency(targetAmount)}</p>
            </div>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-fricly-lilac" aria-hidden="true">
            <div className="h-full rounded-full bg-fricly-apricot" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-sm text-fricly-ink/70">{Math.round(progress)} %</p>
          <button type="button" onClick={remove} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-fricly-ink underline">Supprimer l’objectif</button>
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
                <p className="font-semibold tabular-nums text-fricly-ink">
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
