'use client';

import type { ReactNode } from 'react';

export type DataStatus = 'loading' | 'error' | 'unavailable' | 'empty' | 'ready';

interface Props {
  status: DataStatus;
  label: string;
  onRetry?: () => void;
  children: ReactNode;
}

export function DataState({ status, label, onRetry, children }: Props) {
  if (status === 'ready') return <>{children}</>;
  if (status === 'loading') {
    return <p role="status" className="animate-pulse text-sm text-fricly-ink/70">Chargement : {label}</p>;
  }
  if (status === 'error') {
    return (
      <div role="alert" className="space-y-2 text-sm text-fricly-ink">
        <p>{label} : chargement impossible.</p>
        {onRetry && <button type="button" onClick={onRetry} className="min-h-11 rounded-full bg-fricly-ink px-4 font-semibold text-fricly-canvas">Réessayer</button>}
      </div>
    );
  }
  return <p className="text-sm text-fricly-ink/70">{status === 'unavailable' ? 'Donnée indisponible' : 'Rien à afficher pour le moment'}</p>;
}
