import type { ReactNode } from 'react';

export function PageHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-fricly-ink/70">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageLoading({ label }: { label: string }) {
  return <p role="status" className="py-16 text-sm text-fricly-ink/70">Chargement : {label}</p>;
}

export const primaryButtonClass =
  'motion-press inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-fricly-lime px-5 text-sm font-semibold text-fricly-ink shadow-[inset_0_0_0_1.5px_#231B2C] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50';

export const secondaryButtonClass =
  'motion-press inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-fricly-ink/30 bg-white px-5 text-sm font-semibold text-fricly-ink hover:bg-fricly-lilac disabled:cursor-not-allowed disabled:opacity-50';

export const fieldClass =
  'min-h-11 w-full rounded-2xl border border-fricly-ink/20 bg-white px-4 text-fricly-ink outline-none focus:ring-2 focus:ring-fricly-ink';

export const alertClass = 'rounded-2xl bg-fricly-apricot/50 px-4 py-3 text-sm font-semibold text-fricly-ink';
