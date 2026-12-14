'use client';

import { ReactNode, useEffect, useRef, useState } from 'react';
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
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMenuOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? []);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      menuButtonRef.current?.focus();
    };
  }, [menuOpen]);

  return (
    <HouseholdProvider>
      <div className="min-h-screen bg-fricly-canvas text-fricly-ink">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 bg-fricly-ink lg:block">
          <SidebarContent pathname={pathname} userName={userName} onLogout={onLogout} />
        </aside>

        <header className="sticky top-[env(safe-area-inset-top)] z-30 flex min-h-16 items-center justify-between border-b border-fricly-ink/10 bg-fricly-canvas/95 px-4 lg:hidden">
          <Link href={base} className="text-2xl font-black tracking-tight">Fricly</Link>
          <button ref={menuButtonRef} type="button" aria-label="Ouvrir le menu" aria-expanded={menuOpen} aria-controls="mobile-navigation" onClick={() => setMenuOpen(true)} className="grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-fricly-lilac"><Menu aria-hidden="true" /></button>
        </header>

        {menuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div className="absolute inset-0 bg-fricly-ink/40" onClick={() => setMenuOpen(false)} aria-hidden="true" />
            <div ref={dialogRef} id="mobile-navigation" role="dialog" aria-modal="true" aria-label="Navigation mobile" className="motion-from-left absolute inset-y-0 left-0 w-[min(20rem,calc(100vw-3rem))] overflow-y-auto bg-fricly-ink pt-[env(safe-area-inset-top)] shadow-xl">
              <button type="button" aria-label="Fermer le menu" autoFocus onClick={() => setMenuOpen(false)} className="absolute right-2 top-2 z-10 grid min-h-11 min-w-11 place-items-center rounded-full text-fricly-canvas hover:bg-white/10 focus-visible:outline-fricly-lime"><X aria-hidden="true" /></button>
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
