'use client';

import { useHousehold } from '@/contexts/household-context';
import Link from 'next/link';

export function HouseholdSelector() {
  const { households, activeHouseholdId, setActiveHouseholdId } = useHousehold();
  if (households.length === 0) return null;

  return (
    <div className="text-xs font-medium text-fricly-ink/70">
      <label className="block">Famille active
        <select value={activeHouseholdId ?? ''} onChange={(event) => setActiveHouseholdId(event.target.value)} className="mt-1 block w-full rounded-xl border border-fricly-ink/15 bg-white px-3 py-2 text-sm text-fricly-ink">
          {households.map((household) => <option key={household.id} value={household.id}>{household.name}</option>)}
        </select>
      </label>
      <Link href="/dashboard/family" className="mt-2 inline-block text-sm font-semibold text-fricly-ink underline underline-offset-4">Gérer la famille</Link>
    </div>
  );
}

/** Renders children only once a validated household is active, remounting them on switch so every page refetches under the new id. */
export function HouseholdGate({ children }: { children: React.ReactNode }) {
  const { activeHouseholdId, loading, error, refreshHouseholds } = useHousehold();
  if (loading) return <div className="animate-pulse text-gray-500">Chargement…</div>;
  if (error && !activeHouseholdId) {
    return (
      <div role="alert" className="space-y-2 text-gray-700">
        <p>Impossible de charger vos familles : {error}</p>
        <button onClick={() => refreshHouseholds()} className="rounded-lg bg-primary-600 px-3 py-1 text-white">Réessayer</button>
      </div>
    );
  }
  if (!activeHouseholdId) return <p className="text-gray-500">Aucune famille disponible.</p>;
  return <div key={activeHouseholdId}>{children}</div>;
}
