'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatMonth } from '@/lib/format';

function shift(period: string, delta: number): string {
  const [year, month] = period.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

interface Props {
  value: string;
  max: string;
  onChange: (period: string) => void;
}

export function PeriodPicker({ value, max, onChange }: Props) {
  const button = 'grid min-h-11 min-w-11 place-items-center rounded-full hover:bg-fricly-lilac disabled:opacity-40 disabled:hover:bg-transparent';
  return (
    <div className="inline-flex items-center gap-1">
      <button type="button" aria-label="Mois précédent" className={button} onClick={() => onChange(shift(value, -1))}><ChevronLeft aria-hidden="true" size={18} /></button>
      <span className="min-w-36 text-center text-sm font-semibold capitalize" aria-live="polite">{formatMonth(value)}</span>
      <button type="button" aria-label="Mois suivant" className={button} disabled={value >= max} onClick={() => onChange(shift(value, 1))}><ChevronRight aria-hidden="true" size={18} /></button>
    </div>
  );
}
