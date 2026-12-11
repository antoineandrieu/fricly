'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useApi } from '@/contexts/dashboard-context';
import type { HouseholdSummary } from '@/types';

const STORAGE_KEY = 'activeHouseholdId';

interface HouseholdContextType {
  households: HouseholdSummary[];
  activeHouseholdId: string | null;
  loading: boolean;
  error: string | null;
  setActiveHouseholdId: (id: string) => void;
  refreshHouseholds: (preferredId?: string) => Promise<void>;
}

const HouseholdContext = createContext<HouseholdContextType | null>(null);

function readStoredId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function HouseholdProvider({ children }: { children: ReactNode }) {
  const api = useApi();
  // The demo derives its household from the server session: nothing is read from or written to localStorage.
  const persist = api.mode !== 'demo';
  const [households, setHouseholds] = useState<HouseholdSummary[]>([]);
  const [activeHouseholdId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const select = useCallback((id: string | null) => {
    api.setHouseholdId(id);
    if (persist) {
      if (id) localStorage.setItem(STORAGE_KEY, id);
      else localStorage.removeItem(STORAGE_KEY);
    }
    setActiveId(id);
  }, [api, persist]);

  const refreshHouseholds = useCallback(async (preferredId?: string) => {
    try {
      const fresh = await api.getHouseholds();
      setHouseholds(fresh);
      setError(null);
      const stored = persist ? readStoredId() : null;
      const pick = (id: string | null | undefined) => fresh.find((household) => household.id === id)?.id;
      select(pick(preferredId) ?? pick(stored) ?? fresh[0]?.id ?? null);
    } catch (err) {
      // Keep the stored selection: a network failure must not look like "no household".
      setError(err instanceof Error ? err.message : 'Chargement impossible');
    } finally {
      setLoading(false);
    }
  }, [api, persist, select]);

  useEffect(() => {
    refreshHouseholds();
  }, [refreshHouseholds]);

  useEffect(() => {
    api.setHouseholdNotFoundHandler(() => { refreshHouseholds(); });
    return () => api.setHouseholdNotFoundHandler(null);
  }, [api, refreshHouseholds]);

  const setActiveHouseholdId = useCallback((id: string) => {
    if (households.some((household) => household.id === id)) select(id);
  }, [households, select]);

  const value = useMemo(
    () => ({ households, activeHouseholdId, loading, error, setActiveHouseholdId, refreshHouseholds }),
    [households, activeHouseholdId, loading, error, setActiveHouseholdId, refreshHouseholds],
  );

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>;
}

export function useHousehold() {
  const context = useContext(HouseholdContext);
  if (!context) throw new Error('useHousehold must be used within a HouseholdProvider');
  return context;
}
