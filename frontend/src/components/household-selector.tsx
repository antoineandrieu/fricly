'use client';

import { useHousehold } from '@/contexts/household-context';

export function HouseholdSelector() {
  const { households, activeHouseholdId, setActiveHouseholdId } = useHousehold();
  if (households.length === 0) return null;

  return (
    <label className="block text-xs font-medium text-gray-500">
      Famille active
      <select
        value={activeHouseholdId ?? ''}
        onChange={(event) => setActiveHouseholdId(event.target.value)}
        className="mt-1 block w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900"
      >
        {households.map((household) => (
          <option key={household.id} value={household.id}>{household.name}</option>
        ))}
      </select>
    </label>
  );
}

/** Renders children only once a validated household is active, remounting them on switch so every page refetches under the new id. */
export function HouseholdGate({ children }: { children: React.ReactNode }) {
  const { activeHouseholdId, loading, error, refreshHouseholds } = useHousehold();
  if (loading) return <div className="animate-pulse text-gray-500">Loading...</div>;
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
