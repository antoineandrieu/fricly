'use client';

import Link from 'next/link';
import Image from 'next/image';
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
      {items.map(({ path, label, asset }) => {
        const href = `${base}${path}`;
        const active = pathname === href;
        return (
          <li key={href}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={`motion-press group relative flex min-h-11 items-center gap-3 rounded-2xl px-3 text-sm font-semibold transition-colors focus-visible:outline-fricly-lime ${active ? 'bg-fricly-lilac text-fricly-ink' : 'text-fricly-canvas/85 hover:bg-white/10 hover:text-fricly-canvas'}`}
            >
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl transition-colors ${active ? 'bg-white/70' : 'bg-white/10 group-hover:bg-white/15'}`} aria-hidden="true">
                <Image
                  src={asset.kind === 'category' ? `/brand/categories/${asset.name}.svg` : `/brand/projects/${asset.name}.svg`}
                  alt=""
                  width={28}
                  height={28}
                  className="h-6 w-6 object-contain"
                />
              </span>
              <span className="min-w-0 flex-1">{label}</span>
              {active && <span className="motion-pop h-2.5 w-2.5 shrink-0 rounded-full bg-fricly-lime" aria-hidden="true" />}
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
    <div className="flex h-full flex-col gap-5 bg-fricly-ink p-4 text-fricly-canvas">
      <Link href={base} onClick={onNavigate} className="flex items-center gap-3 px-1">
        <Image src="/brand/logos/fricly-mono-creme-480.png" alt="Fricly" width={480} height={190} className="h-9 w-auto" />
      </Link>

      <div className="rounded-2xl bg-fricly-lilac p-3"><HouseholdSelector /></div>

      <nav aria-label="Navigation principale" className="flex-1 space-y-4 overflow-y-auto">
        {DASHBOARD_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="mb-1 px-3 text-xs font-bold uppercase tracking-[0.16em] text-fricly-canvas/55">{group.label}</p>
            <NavLinks items={group.items} pathname={pathname} onNavigate={onNavigate} />
          </div>
        ))}
      </nav>

      <div className="flex items-center gap-3 rounded-2xl border border-white/15 p-3">
        <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-fricly-lilac font-black text-fricly-ink">{initial}</span>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{userName}</p>
        {onLogout ? (
          <button type="button" aria-label="Se déconnecter" title="Se déconnecter" onClick={onLogout} className="grid min-h-11 min-w-11 place-items-center rounded-full text-fricly-canvas/80 hover:bg-white/10 focus-visible:outline-fricly-lime">
            <LogOut aria-hidden="true" size={18} />
          </button>
        ) : (
          <Link href="/" aria-label="Quitter la démo" title="Quitter la démo" onClick={onNavigate} className="grid min-h-11 min-w-11 place-items-center rounded-full text-fricly-canvas/80 hover:bg-white/10 focus-visible:outline-fricly-lime">
            <LogOut aria-hidden="true" size={18} />
          </Link>
        )}
      </div>
    </div>
  );
}
