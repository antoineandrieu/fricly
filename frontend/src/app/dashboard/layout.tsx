'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { HouseholdProvider } from '@/contexts/household-context';
import { HouseholdGate } from '@/components/household-selector';
import { SidebarContent } from '@/components/dashboard-sidebar';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (loading || user) return;
    const next = `${pathname}${window.location.search}`;
    router.push(`/login?next=${encodeURIComponent(next)}`);
  }, [user, loading, router, pathname]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);

  if (loading) return <div className="min-h-screen bg-fricly-canvas p-6 text-fricly-ink">Chargement…</div>;
  if (!user) return null;

  const handleLogout = () => { logout(); router.push('/login'); };

  return (
    <HouseholdProvider>
      <div className="min-h-screen bg-fricly-canvas text-fricly-ink">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-fricly-ink/10 bg-white lg:block">
          <SidebarContent pathname={pathname} userName={user.name} onLogout={handleLogout} />
        </aside>

        <header className="sticky top-[env(safe-area-inset-top)] z-30 flex min-h-16 items-center justify-between border-b border-fricly-ink/10 bg-fricly-canvas/95 px-4 lg:hidden">
          <Link href="/dashboard" className="text-2xl font-black tracking-tight">Fricly</Link>
          <button type="button" aria-label="Ouvrir le menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-fricly-lilac"><Menu aria-hidden="true" /></button>
        </header>

        {menuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-fricly-ink/40" onClick={() => setMenuOpen(false)} aria-hidden="true" />
            <div role="dialog" aria-modal="true" aria-label="Navigation mobile" className="absolute inset-y-0 left-0 w-[min(20rem,calc(100vw-3rem))] overflow-y-auto bg-white pt-[env(safe-area-inset-top)] shadow-xl">
              <button type="button" aria-label="Fermer le menu" autoFocus onClick={() => setMenuOpen(false)} className="absolute right-2 top-2 z-10 grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-fricly-lilac"><X aria-hidden="true" /></button>
              <SidebarContent pathname={pathname} userName={user.name} onNavigate={() => setMenuOpen(false)} onLogout={handleLogout} />
            </div>
          </div>
        )}

        <main className="px-4 py-6 sm:px-6 lg:pl-80 lg:pr-10 lg:py-10">
          <div className="mx-auto w-full max-w-6xl"><HouseholdGate>{children}</HouseholdGate></div>
        </main>
      </div>
    </HouseholdProvider>
  );
}
