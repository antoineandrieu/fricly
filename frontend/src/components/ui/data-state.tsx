'use client';

import type { ReactNode } from 'react';
import { primaryButtonClass } from '@/components/ui/chrome';

export type DataStatus = 'loading' | 'error' | 'unavailable' | 'empty' | 'ready';

interface Props {
  status: DataStatus;
  label: string;
  loadingText?: string;
  onRetry?: () => void;
  emptyText?: string;
  children: ReactNode;
}

export function DataState({ status, label, loadingText, onRetry, emptyText = 'Rien pour le moment.', children }: Props) {
  if (status === 'ready') return <>{children}</>;
  if (status === 'loading') {
    return <p role="status" className="animate-pulse text-sm text-fricly-ink/70">{loadingText ?? `Chargement : ${label}`}</p>;
  }
  if (status === 'error') {
    return (
      <div role="alert" className="space-y-2 text-sm text-fricly-ink">
        <p>{label} : chargement impossible.</p>
        {onRetry && <button type="button" onClick={onRetry} className={primaryButtonClass}>Réessayer</button>}
      </div>
    );
  }
  return <p className="text-sm text-fricly-ink/70">{status === 'unavailable' ? 'Pas disponible pour le moment.' : emptyText}</p>;
}
