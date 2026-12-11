'use client';

import { createContext, ReactNode, useContext } from 'react';
import { api, type ApiClient } from '@/lib/api';
import type { DashboardBase } from '@/lib/dashboard-routes';

/** Which client the screens talk through. Defaults to the signed-in app's singleton. */
const ApiContext = createContext<ApiClient>(api);
const BaseContext = createContext<DashboardBase>('/dashboard');

export function ApiProvider({ client, children }: { client: ApiClient; children: ReactNode }) {
  return <ApiContext.Provider value={client}>{children}</ApiContext.Provider>;
}

export function DashboardBaseProvider({ base, children }: { base: DashboardBase; children: ReactNode }) {
  return <BaseContext.Provider value={base}>{children}</BaseContext.Provider>;
}

export const useApi = () => useContext(ApiContext);
export const useDashboardBase = () => useContext(BaseContext);
/** Builds a link inside the current dashboard (`/dashboard/...` or `/demo/...`). */
export function useDashboardHref() {
  const base = useDashboardBase();
  return (path: string) => `${base}${path}`;
}
