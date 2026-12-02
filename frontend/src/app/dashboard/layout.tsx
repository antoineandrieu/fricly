'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { Menu, X, LogOut } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { HouseholdProvider } from '@/contexts/household-context';
import { HouseholdGate, HouseholdSelector } from '@/components/household-selector';

const navItems = [
  { href: '/dashboard', label: 'Vue d’ensemble' },
  { href: '/dashboard/transactions', label: 'Transactions' },
  { href: '/dashboard/budgets', label: 'Budgets' },
  { href: '/dashboard/accounts', label: 'Comptes' },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => { if (!loading && !user) router.push('/login'); }, [user, loading, router]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  if (loading) return <div className="min-h-screen bg-fricly-canvas p-6 text-fricly-ink">Chargement…</div>;
  if (!user) return null;

  const navigation = (mobile = false) => <nav aria-label={mobile ? 'Navigation mobile' : 'Navigation principale'} className={mobile ? 'grid gap-2' : 'flex items-center gap-1'}>{navItems.map((item) => <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className={`rounded-full px-4 py-2 text-sm font-semibold ${pathname === item.href ? 'bg-fricly-lime text-fricly-ink' : 'text-fricly-ink/70 hover:bg-fricly-lilac'}`}>{item.label}</Link>)}</nav>;

  return <HouseholdProvider><div className="min-h-screen bg-fricly-canvas text-fricly-ink">
    <header className="sticky top-0 z-30 border-b border-fricly-ink/10 bg-fricly-canvas/95"><div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6"><Link href="/dashboard" className="text-2xl font-black tracking-tight">Fricly</Link><div className="hidden items-center gap-5 md:flex">{navigation()}<HouseholdSelector /></div><button type="button" aria-label="Ouvrir le menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-fricly-lilac md:hidden"><Menu aria-hidden="true" /></button></div></header>
    {menuOpen && <div role="dialog" aria-modal="true" aria-label="Navigation mobile" className="fixed inset-x-0 top-0 z-50 border-b border-fricly-ink/10 bg-fricly-canvas p-4 shadow-lg md:hidden"><div className="mb-5 flex items-center justify-between"><span className="text-2xl font-black">Fricly</span><button type="button" aria-label="Fermer le menu" onClick={() => setMenuOpen(false)} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-fricly-lilac"><X aria-hidden="true" /></button></div>{navigation(true)}<div className="mt-5 border-t border-fricly-ink/10 pt-4"><HouseholdSelector /></div></div>}
    <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-10"><HouseholdGate>{children}</HouseholdGate></main>
    <footer className="mx-auto flex max-w-7xl justify-end px-4 pb-6 sm:px-6"><button onClick={() => { logout(); router.push('/login'); }} className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm text-fricly-ink/70 hover:bg-fricly-lilac"><LogOut aria-hidden="true" size={16} />Se déconnecter</button></footer>
  </div></HouseholdProvider>;
}
