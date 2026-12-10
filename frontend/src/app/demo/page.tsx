import Link from 'next/link';
import { DashboardView } from '@/components/dashboard-view';
import { BrandWordmark } from '@/components/ui/brand';

export const metadata = { title: 'Démo - Fricly', description: 'Explorez Fricly avec des données fictives, sans compte.' };

export default function DemoPage() {
  return (
    <div className="min-h-screen bg-fricly-canvas text-fricly-ink">
      <header className="border-b border-fricly-ink/10">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex min-h-11 items-center">
            <BrandWordmark className="h-9 w-auto" />
          </Link>
          <Link href="/" className="flex min-h-11 items-center rounded-full border border-fricly-ink/30 px-4 text-sm font-semibold hover:bg-fricly-lilac">Retour à l’accueil</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
        <DashboardView demoOnly />
      </main>
    </div>
  );
}
