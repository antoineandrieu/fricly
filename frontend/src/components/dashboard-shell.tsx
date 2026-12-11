'use client';

import { ReactNode, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import { HouseholdProvider } from '@/contexts/household-context';
import { HouseholdGate } from '@/components/household-selector';
import { SidebarContent } from '@/components/dashboard-sidebar';
import { useDashboardBase } from '@/contexts/dashboard-context';

/** The dashboard chrome shared by /dashboard (signed in) and /demo (anonymous, isolated transport). */
export function DashboardShell({ userName, onLogout, banner, notice, children }: {
  userName: string;
  onLogout?: () => void;
  /** Persistent strip above every screen (the demo banner). */
  banner?: ReactNode;
  notice?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const base = useDashboardBase();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);

  return (
    <HouseholdProvider>
      <div className="min-h-screen bg-fricly-canvas text-fricly-ink">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-fricly-ink/10 bg-white lg:block">
          <SidebarContent pathname={pathname} userName={userName} onLogout={onLogout} />
        </aside>

        <header className="sticky top-[env(safe-area-inset-top)] z-30 flex min-h-16 items-center justify-between border-b border-fricly-ink/10 bg-fricly-canvas/95 px-4 lg:hidden">
          <Link href={base} className="text-2xl font-black tracking-tight">Fricly</Link>
          <button type="button" aria-label="Ouvrir le menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-fricly-lilac"><Menu aria-hidden="true" /></button>
        </header>

        {menuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-fricly-ink/40" onClick={() => setMenuOpen(false)} aria-hidden="true" />
            <div role="dialog" aria-modal="true" aria-label="Navigation mobile" className="absolute inset-y-0 left-0 w-[min(20rem,calc(100vw-3rem))] overflow-y-auto bg-white pt-[env(safe-area-inset-top)] shadow-xl">
              <button type="button" aria-label="Fermer le menu" autoFocus onClick={() => setMenuOpen(false)} className="absolute right-2 top-2 z-10 grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-fricly-lilac"><X aria-hidden="true" /></button>
              <SidebarContent pathname={pathname} userName={userName} onNavigate={() => setMenuOpen(false)} onLogout={onLogout} />
            </div>
          </div>
        )}

        <main className="px-4 py-6 sm:px-6 lg:pl-80 lg:pr-10 lg:py-10">
          <div className="mx-auto w-full max-w-6xl">
            {banner && <div className="sticky top-16 z-20 -mx-4 mb-4 sm:-mx-6 lg:top-0 lg:mx-0">{banner}</div>}
            {notice}
            <HouseholdGate>{children}</HouseholdGate>
          </div>
        </main>
      </div>
    </HouseholdProvider>
  );
}
