'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { MoreHorizontal, X } from 'lucide-react';
import { HouseholdProvider } from '@/contexts/household-context';
import { HouseholdGate, HouseholdSelector } from '@/components/household-selector';
import { AccountMenu, NavigationAppearance, RouteIcon, SidebarContent } from '@/components/dashboard-sidebar';
import { useDashboardBase } from '@/contexts/dashboard-context';
import { DASHBOARD_GROUPS } from '@/lib/dashboard-routes';

const APPEARANCE_KEY = 'fricly-navigation-appearance';

export function DashboardShell({ userName, onLogout, banner, notice, children }: { userName: string; onLogout?: () => void; banner?: ReactNode; notice?: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const base = useDashboardBase();
  const [moreOpen, setMoreOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [tabletRail, setTabletRail] = useState(false);
  const [appearance, setAppearance] = useState<NavigationAppearance>('system');
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const primary = DASHBOARD_GROUPS[0].items.slice(0, 4);
  const secondary = DASHBOARD_GROUPS.slice(1).flatMap((group) => group.items);

  useEffect(() => {
    const stored = localStorage.getItem(APPEARANCE_KEY);
    if (stored === 'light' || stored === 'dark' || stored === 'system') setAppearance(stored);
    if (!window.matchMedia) return;
    const query = window.matchMedia('(min-width: 768px) and (max-width: 1023px)');
    const updateTabletRail = () => setTabletRail(query.matches);
    updateTabletRail();
    query.addEventListener('change', updateTabletRail);
    return () => query.removeEventListener('change', updateTabletRail);
  }, []);
  const changeAppearance = (value: NavigationAppearance) => { setAppearance(value); localStorage.setItem(APPEARANCE_KEY, value); };

  useEffect(() => {
    if (!moreOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setMoreOpen(false); return; }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []);
      if (!focusable.length) return;
      const first = focusable[0]; const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', handleKeyDown); moreButtonRef.current?.focus(); };
  }, [moreOpen]);

  return <HouseholdProvider><div className="min-h-screen bg-fricly-canvas text-fricly-ink">
    <aside aria-label="Navigation du tableau de bord" data-collapsed={tabletRail || sidebarCollapsed} data-navigation-theme={appearance} className={`navigation-theme fixed inset-y-0 left-0 z-30 hidden border-r border-nav-border bg-nav-surface transition-[width] duration-200 md:block ${tabletRail || sidebarCollapsed ? 'w-[5.5rem]' : 'w-64'}`}>
      <SidebarContent pathname={pathname} userName={userName} collapsed={tabletRail || sidebarCollapsed} onCollapsedChange={tabletRail ? undefined : setSidebarCollapsed} onLogout={onLogout} appearance={appearance} onAppearanceChange={changeAppearance} />
    </aside>

    <nav aria-label="Navigation mobile" data-navigation-theme={appearance} className="navigation-theme fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-nav-border bg-nav-surface px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
      {primary.map((route) => { const href = `${base}${route.path}`; const active = pathname === href; return <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={`group flex min-h-[4rem] flex-col items-center justify-center gap-0.5 rounded-lg text-[0.7rem] leading-tight text-center min-w-0 px-0.5 font-semibold focus-visible:outline-nav-focus ${active ? 'text-nav-selected-foreground' : 'text-nav-muted'}`}><span className={`grid h-8 w-10 place-items-center rounded-xl ${active ? 'bg-nav-selected' : ''}`}><RouteIcon route={route} active={active} /></span>{route.label === 'Dépenses régulières' ? 'Régulier' : route.label}</Link>; })}
      <button ref={moreButtonRef} type="button" aria-label="Plus" aria-expanded={moreOpen} onClick={() => setMoreOpen(true)} className="flex min-h-[4rem] flex-col items-center justify-center gap-0.5 rounded-lg text-[0.7rem] leading-tight text-center min-w-0 px-0.5 font-semibold text-nav-muted focus-visible:outline-nav-focus"><MoreHorizontal aria-hidden="true" size={24} />Plus</button>
    </nav>

    {moreOpen && <div className="fixed inset-0 z-50 md:hidden"><div className="absolute inset-0 bg-fricly-ink/45" onClick={() => setMoreOpen(false)} aria-hidden="true" /><div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Plus de destinations" data-navigation-theme={appearance} className="navigation-theme motion-from-bottom absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-nav-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-nav-foreground shadow-xl"><div className="mb-3 flex items-center justify-between"><p className="text-lg font-bold">Navigation</p><button type="button" aria-label="Fermer" autoFocus onClick={() => setMoreOpen(false)} className="grid min-h-11 min-w-11 place-items-center rounded-xl hover:bg-nav-hover focus-visible:outline-nav-focus"><X aria-hidden="true" /></button></div><HouseholdSelector /><div className="my-4 grid grid-cols-2 gap-2">{secondary.map((route) => { const href = `${base}${route.path}`; return <Link key={href} href={href} onClick={() => setMoreOpen(false)} className="flex min-h-12 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-nav-hover focus-visible:outline-nav-focus"><RouteIcon route={route} active={pathname === href} />{route.label}</Link>; })}</div><AccountMenu userName={userName} onLogout={onLogout} onNavigate={() => setMoreOpen(false)} appearance={appearance} onAppearanceChange={changeAppearance} /></div></div>}

    <main className={`px-4 py-6 pb-24 transition-[padding] duration-200 sm:px-6 md:pb-6 md:pl-[7.5rem] md:pr-8 lg:py-10 ${sidebarCollapsed ? 'lg:pl-[7.5rem]' : 'lg:pl-72'}`}><div className="mx-auto w-full max-w-6xl">{banner && <div className="sticky top-0 z-20 -mx-4 mb-4 sm:-mx-6 md:mx-0">{banner}</div>}{notice}<HouseholdGate>{children}</HouseholdGate></div></main>
  </div></HouseholdProvider>;
}