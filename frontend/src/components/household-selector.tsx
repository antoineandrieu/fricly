'use client';

import { useHousehold } from '@/contexts/household-context';
import { primaryButtonClass } from '@/components/ui/chrome';

export function HouseholdSelector() {
  const { households, activeHouseholdId, setActiveHouseholdId } = useHousehold();
  if (households.length === 0) return null;

  return (
    <div className="text-xs font-medium text-fricly-ink/70">
      <label className="block text-xs font-bold uppercase tracking-wider">Famille active
        <select value={activeHouseholdId ?? ''} onChange={(event) => setActiveHouseholdId(event.target.value)} className="mt-1 block min-h-11 w-full rounded-xl border border-fricly-ink/15 bg-white px-3 text-sm font-semibold text-fricly-ink">
          {households.map((household) => <option key={household.id} value={household.id}>{household.name}</option>)}
        </select>
      </label>
    </div>
  );
}

/** Renders children only once a validated household is active, remounting them on switch so every page refetches under the new id. */
export function HouseholdGate({ children }: { children: React.ReactNode }) {
  const { activeHouseholdId, loading, error, refreshHouseholds } = useHousehold();
  if (loading) return <p role="status" className="text-sm text-fricly-ink/70">Chargement : familles</p>;
  if (error && !activeHouseholdId) {
    return (
      <div role="alert" className="space-y-2 text-sm text-fricly-ink">
        <p>Impossible de charger vos familles : {error}</p>
        <button type="button" onClick={() => refreshHouseholds()} className={primaryButtonClass}>Réessayer</button>
      </div>
    );
  }
  if (!activeHouseholdId) return <p className="text-sm text-fricly-ink/70">Aucune famille disponible.</p>;
  return <div key={activeHouseholdId}>{children}</div>;
}
