import { ArrowLeftRight, CalendarDays, GitCompare, Landmark, LayoutDashboard, PieChart, PiggyBank, Repeat, Users, Wallet, type LucideIcon } from 'lucide-react';

export type DashboardBase = '/dashboard' | '/demo';

export interface DashboardRoute { path: string; label: string; icon: LucideIcon }

/** The ten dashboard screens, relative to the base path. Drives both /dashboard and /demo. */
export const DASHBOARD_GROUPS: { label: string; items: DashboardRoute[] }[] = [
  { label: 'Quotidien', items: [
    { path: '', label: 'Vue d’ensemble', icon: LayoutDashboard },
    { path: '/transactions', label: 'Opérations', icon: ArrowLeftRight },
  ] },
  { label: 'Le mois', items: [
    { path: '/budgets', label: 'Budgets', icon: PieChart },
    { path: '/recurring', label: 'Dépenses régulières', icon: Repeat },
    { path: '/forecast', label: 'Prévision', icon: CalendarDays },
    { path: '/scenarios', label: 'Scénario', icon: GitCompare },
  ] },
  { label: 'Avoirs', items: [
    { path: '/savings', label: 'Épargne', icon: PiggyBank },
    { path: '/patrimoine', label: 'Patrimoine', icon: Landmark },
    { path: '/accounts', label: 'Comptes', icon: Wallet },
  ] },
  { label: 'Foyer', items: [{ path: '/family', label: 'Famille', icon: Users }] },
];

export const DASHBOARD_ROUTE_PATHS = DASHBOARD_GROUPS.flatMap((g) => g.items.map((i) => i.path));
