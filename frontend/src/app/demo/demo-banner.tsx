'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { useApi } from '@/contexts/dashboard-context';
import { loginHref } from '@/lib/auth-entry';
import { alertClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui/chrome';

type Resettable = { resetDemo?: () => Promise<void> };

/**
 * Persistent demo banner with the confirmed reset. `onReset` runs after the server confirmed the
 * reset so the caller can drop what the screens fetched; a failure leaves everything as it was.
 */
export function DemoBanner({ onReset }: { onReset: () => void }) {
  const api = useApi() as unknown as Resettable;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (open) cancel.current?.focus();
  }, [open]);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setFailed(false);
    trigger.current?.focus();
  };

  const run = async () => {
    if (!api.resetDemo) return;
    setBusy(true);
    setFailed(false);
    try {
      await api.resetDemo();
    } catch {
      setFailed(true);
      setBusy(false);
      return;
    }
    setBusy(false);
    setOpen(false);
    setDone(true);
    trigger.current?.focus();
    onReset();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const first = cancel.current;
    const last = confirm.current;
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  return (
    <section aria-label="Mode démo" className="border-y-2 border-dashed border-fricly-ink bg-fricly-apricot px-4 py-3 text-sm lg:rounded-2xl lg:border-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-bold">Démo · Données fictives</p>
        <div className="flex flex-wrap items-center gap-2">
          <button ref={trigger} type="button" onClick={() => { setDone(false); setOpen(true); }} className={secondaryButtonClass}>Réinitialiser la démo</button>
          <Link href={loginHref} className="flex min-h-11 items-center rounded-full bg-fricly-ink px-4 font-semibold text-fricly-canvas">Se connecter</Link>
        </div>
      </div>
      <p role="status" aria-label="Réinitialisation" className={done ? 'mt-2 font-semibold' : 'sr-only'}>{done ? 'Démo réinitialisée : les données fictives d’origine sont de retour.' : ''}</p>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <div className="absolute inset-0 bg-fricly-ink/40" aria-hidden="true" onClick={close} />
          <div role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId} onKeyDown={onKeyDown} className="relative w-full max-w-md space-y-4 rounded-3xl bg-white p-6 text-fricly-ink shadow-xl">
            <h2 id={titleId} className="text-xl font-black">Réinitialiser la démo</h2>
            <p id={descId}>Les modifications de cet espace seront perdues : budgets, opérations importées, invitations. Les données fictives d’origine reviennent. Votre durée de démo ne change pas.</p>
            {failed && <p role="alert" className={alertClass}>La réinitialisation n’a pas abouti. Vos données n’ont pas changé.</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button ref={cancel} type="button" onClick={close} disabled={busy} className={secondaryButtonClass}>Annuler</button>
              <button ref={confirm} type="button" onClick={run} disabled={busy} aria-busy={busy} className={primaryButtonClass}>{failed ? 'Réessayer' : 'Réinitialiser'}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
