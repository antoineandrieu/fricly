export type DashboardBase = '/dashboard' | '/demo';

export interface DashboardRoute {
  path: string;
  label: string;
  asset: { kind: 'category' | 'project'; name: string };
}

/** The ten dashboard screens, relative to the base path. Drives both /dashboard and /demo. */
export const DASHBOARD_GROUPS: { label: string; items: DashboardRoute[] }[] = [
  { label: 'Quotidien', items: [
    { path: '', label: 'Vue d’ensemble', asset: { kind: 'category', name: 'home' } },
    { path: '/transactions', label: 'Opérations', asset: { kind: 'category', name: 'transfers' } },
    { path: '/budgets', label: 'Budgets', asset: { kind: 'category', name: 'administration' } },
    { path: '/recurring', label: 'Dépenses régulières', asset: { kind: 'category', name: 'subscriptions' } },
  ] },
  { label: 'Projets', items: [
    { path: '/forecast', label: 'Prévision', asset: { kind: 'project', name: 'prevision' } },
    { path: '/scenarios', label: 'Scénario', asset: { kind: 'project', name: 'scenario' } },
    { path: '/savings', label: 'Épargne', asset: { kind: 'project', name: 'epargne' } },
    { path: '/patrimoine', label: 'Patrimoine', asset: { kind: 'project', name: 'patrimoine' } },
  ] },
  { label: 'Foyer', items: [
    { path: '/accounts', label: 'Comptes', asset: { kind: 'category', name: 'banking' } },
    { path: '/family', label: 'Famille', asset: { kind: 'category', name: 'family' } },
  ] },
];

export const DASHBOARD_ROUTE_PATHS = DASHBOARD_GROUPS.flatMap((g) => g.items.map((i) => i.path));
