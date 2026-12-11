'use client';

import Link from 'next/link';
import { LogOut } from 'lucide-react';
import { useDashboardBase } from '@/contexts/dashboard-context';
import { DASHBOARD_GROUPS, type DashboardRoute } from '@/lib/dashboard-routes';
import { HouseholdSelector } from '@/components/household-selector';

interface Props {
  pathname: string;
  userName: string;
  onNavigate?: () => void;
  /** Signed-in app only. The demo has no session to end: it offers a way out instead. */
  onLogout?: () => void;
}

function NavLinks({ items, pathname, onNavigate }: { items: DashboardRoute[]; pathname: string; onNavigate?: () => void }) {
  const base = useDashboardBase();
  return (
    <ul className="space-y-1">
      {items.map(({ path, label, icon: Icon }) => {
        const href = `${base}${path}`;
        const active = pathname === href;
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold transition-colors ${active ? 'bg-fricly-lime text-fricly-ink shadow-[inset_0_0_0_1.5px_#231B2C]' : 'text-fricly-ink/80 hover:bg-fricly-lilac'}`}
            >
              <Icon aria-hidden="true" size={20} strokeWidth={active ? 2.5 : 2} />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function SidebarContent({ pathname, userName, onNavigate, onLogout }: Props) {
  const base = useDashboardBase();
  const initial = userName.trim().charAt(0).toUpperCase() || '?';
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link href={base} onClick={onNavigate} className="flex items-center gap-3 px-1">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logos/fricly-clair-480.png" alt="Fricly" height={36} className="h-9 w-auto" />
      </Link>

      <div className="rounded-2xl bg-fricly-lilac p-3"><HouseholdSelector /></div>

      <nav aria-label="Navigation principale" className="flex-1 space-y-4 overflow-y-auto">
        {DASHBOARD_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1 px-3 text-xs font-bold uppercase tracking-wider text-fricly-ink/70">{group.label}</p>
            <NavLinks items={group.items} pathname={pathname} onNavigate={onNavigate} />
          </div>
        ))}
      </nav>

      <div className="flex items-center gap-3 rounded-2xl border border-fricly-ink/10 p-3">
        <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-fricly-lilac font-black">{initial}</span>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{userName}</p>
        {onLogout ? (
          <button type="button" aria-label="Se déconnecter" title="Se déconnecter" onClick={onLogout} className="grid min-h-11 min-w-11 place-items-center rounded-full text-fricly-ink/80 hover:bg-fricly-lilac">
            <LogOut aria-hidden="true" size={18} />
          </button>
        ) : (
          <Link href="/" aria-label="Quitter la démo" title="Quitter la démo" onClick={onNavigate} className="grid min-h-11 min-w-11 place-items-center rounded-full text-fricly-ink/80 hover:bg-fricly-lilac">
            <LogOut aria-hidden="true" size={18} />
          </Link>
        )}
      </div>
    </div>
  );
}
