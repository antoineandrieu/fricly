'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, LogOut, Monitor, Moon, Sun, UserRound } from 'lucide-react';
import { useDashboardBase } from '@/contexts/dashboard-context';
import { DASHBOARD_GROUPS, type DashboardRoute } from '@/lib/dashboard-routes';
import { HouseholdSelector } from '@/components/household-selector';

export type NavigationAppearance = 'light' | 'dark' | 'system';

interface Props {
  pathname: string;
  userName: string;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  onNavigate?: () => void;
  onLogout?: () => void;
  appearance: NavigationAppearance;
  onAppearanceChange: (appearance: NavigationAppearance) => void;
}

export function RouteIcon({ route, active = false }: { route: DashboardRoute; active?: boolean }) {
  const folder = route.asset.kind === 'category' ? 'categories' : 'projects';
  const classes = 'h-6 w-6 object-contain transition-transform duration-150 group-hover:scale-105';
  return <span className={`grid place-items-center ${active ? 'is-active' : ''}`}>
    <Image src={`/brand/${folder}/${route.asset.name}.svg`} alt="" width={28} height={28} className={`nav-icon-ink ${classes}`} />
    <Image src={`/brand/nav-paper/${folder}/${route.asset.name}.svg`} alt="" width={28} height={28} className={`nav-icon-paper ${classes}`} />
  </span>;
}

function NavLinks({ items, pathname, collapsed, onNavigate }: { items: DashboardRoute[]; pathname: string; collapsed: boolean; onNavigate?: () => void }) {
  const base = useDashboardBase();
  return <ul className="space-y-0.5">{items.map((route) => {
    const href = `${base}${route.path}`;
    const active = pathname === href;
    return <li key={href}><Link href={href} onClick={onNavigate} aria-current={active ? 'page' : undefined} aria-label={collapsed ? route.label : undefined} data-tooltip={collapsed ? route.label : undefined} className={`nav-tooltip motion-press group relative flex min-h-11 items-center rounded-xl text-sm transition-colors focus-visible:outline-nav-focus ${collapsed ? 'justify-center px-2' : 'gap-3 px-3'} ${active ? 'bg-nav-selected font-semibold text-nav-selected-foreground' : 'font-medium text-nav-muted hover:bg-nav-hover hover:text-nav-foreground'}`}><span className="grid h-8 w-8 shrink-0 place-items-center" aria-hidden="true"><RouteIcon route={route} active={active} /></span>{!collapsed && <span className="min-w-0 flex-1 truncate">{route.label}</span>}</Link></li>;
  })}</ul>;
}

export function AccountMenu({ userName, collapsed = false, onLogout, onNavigate, appearance, onAppearanceChange }: Pick<Props, 'userName' | 'onLogout' | 'onNavigate' | 'appearance' | 'onAppearanceChange'> & { collapsed?: boolean }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const initial = userName.trim().charAt(0).toUpperCase() || '?';
  const options: { value: NavigationAppearance; label: string; icon: typeof Sun }[] = [{ value: 'light', label: 'Clair', icon: Sun }, { value: 'dark', label: 'Sombre', icon: Moon }, { value: 'system', label: 'Système', icon: Monitor }];

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  return <div className="relative">
    <button ref={triggerRef} type="button" aria-label={`Menu du compte de ${userName}`} aria-haspopup="menu" aria-expanded={open} data-tooltip={collapsed ? userName : undefined} onClick={() => setOpen((value) => !value)} className={`nav-tooltip motion-press flex min-h-11 w-full items-center rounded-xl text-nav-foreground hover:bg-nav-hover focus-visible:outline-nav-focus ${collapsed ? 'justify-center' : 'gap-3 px-2'}`}>
      <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-fricly-apricot font-bold text-fricly-ink">{initial}</span>{!collapsed && <><span className="min-w-0 flex-1 truncate text-left text-sm font-medium">{userName}</span><UserRound aria-hidden="true" size={17} /></>}
    </button>
    {open && <div role="menu" aria-label="Compte" className={`absolute z-50 min-w-56 rounded-xl border border-nav-border bg-nav-surface p-1.5 text-nav-foreground shadow-lg ${collapsed ? 'bottom-0 left-[calc(100%+0.75rem)]' : 'bottom-[calc(100%+0.5rem)] left-0 w-full'}`}>
      <p className="px-3 pb-1 pt-2 text-[0.68rem] font-semibold text-nav-muted">Apparence de la navigation</p>
      {options.map(({ value, label, icon: Icon }) => <button key={value} type="button" role="menuitemradio" aria-checked={appearance === value} onClick={() => onAppearanceChange(value)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-nav-hover focus-visible:outline-nav-focus"><Icon aria-hidden="true" size={16} /><span className="flex-1">{label}</span>{appearance === value && <Check aria-hidden="true" size={16} />}</button>)}
      <div className="my-1 border-t border-nav-border" />
      {onLogout ? <button type="button" role="menuitem" onClick={onLogout} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-nav-hover focus-visible:outline-nav-focus"><LogOut aria-hidden="true" size={16} />Se déconnecter</button> : <Link role="menuitem" href="/" onClick={onNavigate} className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-nav-hover focus-visible:outline-nav-focus"><LogOut aria-hidden="true" size={16} />Quitter la démo</Link>}
    </div>}
  </div>;
}

export function SidebarContent({ pathname, userName, collapsed = false, onCollapsedChange, onNavigate, onLogout, appearance, onAppearanceChange }: Props) {
  const base = useDashboardBase();
  return <div className={`flex h-full flex-col bg-nav-surface text-nav-foreground ${collapsed ? 'px-3 py-4' : 'px-4 py-5'}`}>
    <div className={`flex h-12 items-center ${collapsed ? 'justify-center' : 'justify-between'}`}><Link href={base} onClick={onNavigate} aria-label="Fricly" className="motion-press flex min-h-11 items-center focus-visible:outline-nav-focus">{collapsed ? <span className="grid h-10 w-10 place-items-center rounded-xl bg-nav-foreground text-xl font-black text-fricly-lime" aria-hidden="true">f.</span> : <Image src="/brand/logos/fricly-mono-prune-480.png" alt="Fricly" width={480} height={190} priority className="nav-logo h-9 w-auto" />}</Link>{!collapsed && onCollapsedChange && <button type="button" aria-label="Réduire la navigation" data-tooltip="Réduire" onClick={() => onCollapsedChange(true)} className="nav-tooltip motion-press grid min-h-11 min-w-11 place-items-center rounded-xl text-nav-muted hover:bg-nav-hover hover:text-nav-foreground focus-visible:outline-nav-focus"><ChevronLeft aria-hidden="true" size={18} /></button>}</div>
    <div className="mt-3">{collapsed && onCollapsedChange && <button type="button" aria-label="Déployer la navigation" data-tooltip="Déployer" onClick={() => onCollapsedChange(false)} className="nav-tooltip motion-press grid min-h-11 w-full place-items-center rounded-xl text-nav-muted hover:bg-nav-hover focus-visible:outline-nav-focus"><ChevronRight aria-hidden="true" size={18} /></button>}<div className={collapsed ? 'mt-2' : ''}><HouseholdSelector collapsed={collapsed} /></div></div>
    <nav aria-label="Navigation principale" className={`mt-5 flex-1 overflow-y-auto ${collapsed ? 'space-y-3' : 'space-y-4'}`}>{DASHBOARD_GROUPS.map((group, index) => <div key={group.label} className={collapsed && index > 0 ? 'border-t border-nav-border pt-3' : ''}>{!collapsed && <p className="mb-1.5 px-3 text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-nav-muted">{group.label}</p>}<NavLinks items={group.items} pathname={pathname} collapsed={collapsed} onNavigate={onNavigate} /></div>)}</nav>
    <div className="mt-4 border-t border-nav-border pt-4"><AccountMenu userName={userName} collapsed={collapsed} onLogout={onLogout} onNavigate={onNavigate} appearance={appearance} onAppearanceChange={onAppearanceChange} /></div>
  </div>;
}