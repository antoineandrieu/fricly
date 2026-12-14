'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Home, Settings } from 'lucide-react';
import { useHousehold } from '@/contexts/household-context';
import { useDashboardBase } from '@/contexts/dashboard-context';
import { primaryButtonClass } from '@/components/ui/chrome';

export function HouseholdSelector({ collapsed = false }: { collapsed?: boolean }) {
  const { households, activeHouseholdId, setActiveHouseholdId } = useHousehold();
  const base = useDashboardBase();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const active = households.find((household) => household.id === activeHouseholdId);

  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  if (households.length === 0) return null;

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Changer de famille"
        aria-haspopup="menu"
        aria-expanded={open}
        data-tooltip={collapsed ? active?.name : undefined}
        onClick={() => setOpen((value) => !value)}
        className={`nav-tooltip motion-press flex min-h-12 w-full items-center rounded-xl text-left text-nav-foreground hover:bg-nav-hover focus-visible:outline-nav-focus ${collapsed ? 'justify-center px-2' : 'gap-3 px-3'}`}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-nav-selected text-nav-selected-foreground"><Home aria-hidden="true" size={18} /></span>
        {!collapsed && <><span className="min-w-0 flex-1"><span className="block text-[0.68rem] font-semibold text-nav-muted">Famille active</span><span className="block truncate text-sm font-semibold">{active?.name}</span></span><ChevronDown aria-hidden="true" size={16} /></>}
      </button>
      {open && (
        <div role="menu" aria-label="Familles" className={`absolute z-50 min-w-56 rounded-xl border border-nav-border bg-nav-surface p-1.5 text-nav-foreground shadow-lg ${collapsed ? 'bottom-0 left-[calc(100%+0.75rem)]' : 'left-0 top-[calc(100%+0.5rem)] w-full'}`}>
          {households.map((household) => (
            <button key={household.id} type="button" role="menuitemradio" aria-checked={household.id === activeHouseholdId} onClick={() => { setActiveHouseholdId(household.id); setOpen(false); }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-nav-hover focus-visible:outline-nav-focus">
              <span className="flex-1 truncate">{household.name}</span>{household.id === activeHouseholdId && <Check aria-hidden="true" size={16} />}
            </button>
          ))}
          <div className="my-1 border-t border-nav-border" />
          <Link role="menuitem" href={`${base}/family`} className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-nav-hover focus-visible:outline-nav-focus"><Settings aria-hidden="true" size={16} />Gérer les familles</Link>
        </div>
      )}
    </div>
  );
}

export function HouseholdGate({ children }: { children: React.ReactNode }) {
  const { activeHouseholdId, loading, error, refreshHouseholds } = useHousehold();
  if (loading) return <p role="status" className="text-sm text-fricly-ink/70">Chargement : familles</p>;
  if (error && !activeHouseholdId) {
    return <div role="alert" className="space-y-2 text-sm text-fricly-ink"><p>Impossible de charger vos familles : {error}</p><button type="button" onClick={() => refreshHouseholds()} className={primaryButtonClass}>Réessayer</button></div>;
  }
  if (!activeHouseholdId) return <p className="text-sm text-fricly-ink/70">Aucune famille disponible.</p>;
  return <div key={activeHouseholdId}>{children}</div>;
}