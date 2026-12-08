'use client';

import Link from 'next/link';
import { ArrowLeftRight, CalendarDays, GitCompare, Landmark, LayoutDashboard, LogOut, PieChart, PiggyBank, Repeat, Users, Wallet, type LucideIcon } from 'lucide-react';
import { HouseholdSelector } from '@/components/household-selector';

interface NavItem { href: string; label: string; icon: LucideIcon }

const groups: { label: string; items: NavItem[] }[] = [
  {
    label: 'Quotidien',
    items: [
      { href: '/dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard },
      { href: '/dashboard/transactions', label: 'Opérations', icon: ArrowLeftRight },
    ],
  },
  {
    label: 'Le mois',
    items: [
      { href: '/dashboard/budgets', label: 'Budgets', icon: PieChart },
      { href: '/dashboard/recurring', label: 'Dépenses régulières', icon: Repeat },
      { href: '/dashboard/forecast', label: 'Prévision', icon: CalendarDays },
      { href: '/dashboard/scenarios', label: 'Scénario', icon: GitCompare },
    ],
  },
  {
    label: 'Avoirs',
    items: [
      { href: '/dashboard/savings', label: 'Épargne', icon: PiggyBank },
      { href: '/dashboard/patrimoine', label: 'Patrimoine', icon: Landmark },
      { href: '/dashboard/accounts', label: 'Comptes', icon: Wallet },
    ],
  },
  {
    label: 'Foyer',
    items: [{ href: '/dashboard/family', label: 'Famille', icon: Users }],
  },
];

interface Props {
  pathname: string;
  userName: string;
  onNavigate?: () => void;
  onLogout: () => void;
}

function NavLinks({ items, pathname, onNavigate }: { items: NavItem[]; pathname: string; onNavigate?: () => void }) {
  return (
    <ul className="space-y-1">
      {items.map(({ href, label, icon: Icon }) => {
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
  const initial = userName.trim().charAt(0).toUpperCase() || '?';
  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link href="/dashboard" onClick={onNavigate} className="flex items-center gap-3 px-1">
        <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-2xl bg-fricly-lime text-xl font-black shadow-[inset_0_0_0_1.5px_#231B2C]">F</span>
        <span className="text-2xl font-black tracking-tight">Fricly</span>
      </Link>

      <div className="rounded-2xl bg-fricly-lilac p-3"><HouseholdSelector /></div>

      <nav aria-label="Navigation principale" className="flex-1 space-y-4 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1 px-3 text-xs font-bold uppercase tracking-wider text-fricly-ink/70">{group.label}</p>
            <NavLinks items={group.items} pathname={pathname} onNavigate={onNavigate} />
          </div>
        ))}
      </nav>

      <div className="flex items-center gap-3 rounded-2xl border border-fricly-ink/10 p-3">
        <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-fricly-lilac font-black">{initial}</span>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{userName}</p>
        <button type="button" aria-label="Se déconnecter" title="Se déconnecter" onClick={onLogout} className="grid min-h-11 min-w-11 place-items-center rounded-full text-fricly-ink/80 hover:bg-fricly-lilac">
          <LogOut aria-hidden="true" size={18} />
        </button>
      </div>
    </div>
  );
}
