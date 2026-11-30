'use client';

import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import type { HouseholdSummary } from '@/types';

const STORAGE_KEY = 'activeHouseholdId';

interface HouseholdContextType {
  households: HouseholdSummary[];
  activeHouseholdId: string | null;
  loading: boolean;
  setActiveHouseholdId: (id: string) => void;
  refreshHouseholds: () => Promise<void>;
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
  const [households, setHouseholds] = useState<HouseholdSummary[]>([]);
  const [activeHouseholdId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const select = useCallback((id: string | null) => {
    api.setHouseholdId(id);
    if (id) localStorage.setItem(STORAGE_KEY, id);
    else localStorage.removeItem(STORAGE_KEY);
    setActiveId(id);
  }, []);

  const refreshHouseholds = useCallback(async () => {
    try {
      const fresh = await api.getHouseholds();
      setHouseholds(fresh);
      const stored = readStoredId();
      const valid = fresh.find((household) => household.id === stored)?.id ?? fresh[0]?.id ?? null;
      select(valid);
    } finally {
      setLoading(false);
    }
  }, [select]);

  useEffect(() => {
    refreshHouseholds().catch(() => select(null));
  }, [refreshHouseholds, select]);

  const setActiveHouseholdId = useCallback((id: string) => {
    if (households.some((household) => household.id === id)) select(id);
  }, [households, select]);

  const value = useMemo(
    () => ({ households, activeHouseholdId, loading, setActiveHouseholdId, refreshHouseholds }),
    [households, activeHouseholdId, loading, setActiveHouseholdId, refreshHouseholds],
  );

  return <HouseholdContext.Provider value={value}>{children}</HouseholdContext.Provider>;
}

export function useHousehold() {
  const context = useContext(HouseholdContext);
  if (!context) throw new Error('useHousehold must be used within a HouseholdProvider');
  return context;
}
