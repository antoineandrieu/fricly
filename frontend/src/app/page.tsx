import type { Metadata } from 'next';
import Link from 'next/link';
import { Landmark, PieChart, Server, Users } from 'lucide-react';
import { AuthRedirect } from '@/components/auth-redirect';
import { WalletMascot } from '@/components/ui/wallet-mascot';
import { loginHref } from '@/lib/auth-entry';
import { formatMoney } from '@/lib/format';

export const metadata: Metadata = {
  title: 'Fricly — Les finances de la famille, sans prise de tête',
  description:
    'Comptes, budgets et dépenses du mois dans une vue claire, pour toute la maison. Open source et auto-hébergé.',
};

const features = [
  {
    icon: Users,
    chip: 'bg-fricly-lilac',
    title: 'Un foyer, plusieurs regards',
    text: 'Partagez des comptes avec votre famille. Chacun a un rôle : propriétaire, lecture seule, ou compte d’enfant suivi par un tuteur.',
  },
  {
    icon: PieChart,
    chip: 'bg-fricly-lime',
    title: 'Budgets lisibles',
    text: 'Un budget par catégorie, un état écrit en toutes lettres : dans le budget, proche de la limite, dépassé.',
  },
  {
    icon: Landmark,
    chip: 'bg-fricly-apricot',
    title: 'Vos banques, à votre façon',
    text: 'Importez un CSV en quelques secondes, ou branchez votre propre accès Open Banking, derrière une couche indépendante du fournisseur.',
  },
  {
    icon: Server,
    chip: 'bg-white',
    title: 'Open source et auto-hébergé',
    text: 'Vos données restent chez vous. Le code est public : vous pouvez le lire, le modifier et l’héberger.',
  },
];

const steps = [
  {
    title: 'Rassemblez vos comptes',
    text: 'Un fichier CSV, ou votre propre accès bancaire. Rien n’est envoyé à un fournisseur que vous n’avez pas choisi.',
  },
  {
    title: 'Ouvrez le foyer',
    text: 'Invitez les personnes concernées et donnez à chacune le droit qui lui correspond.',
  },
  {
    title: 'Suivez le mois',
    text: 'Solde, revenus, dépenses et budgets du mois, dans la même vue.',
  },
];

const facts = ['Open source', 'Auto-hébergé', 'Démo sans compte', 'Interface en français'];

const previewBudgets = [
  { name: 'Courses', spent: 485, limit: 600, label: 'Dans le budget', width: '81%' },
  { name: 'Transport', spent: 120, limit: 250, label: 'Dans le budget', width: '48%' },
];

const cta = 'flex min-h-12 items-center justify-center rounded-full px-6 text-base font-bold';
const primaryCta = `${cta} bg-fricly-lime text-fricly-ink shadow-[inset_0_0_0_2px_#231B2C] hover:brightness-95`;
const secondaryCta = `${cta} border border-fricly-ink/30 hover:bg-fricly-lilac`;

export default function Home() {
  return (
    <div className="min-h-screen bg-fricly-canvas text-fricly-ink">
      <AuthRedirect />
      <header className="sticky top-0 z-10 border-b border-fricly-ink/10 bg-fricly-canvas/90 backdrop-blur">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-3">
              <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-2xl bg-fricly-lime text-xl font-black shadow-[inset_0_0_0_1.5px_#231B2C]">F</span>
              <span className="text-2xl font-black tracking-tight">Fricly</span>
            </Link>
            <nav aria-label="Page" className="hidden items-center gap-1 sm:flex">
              <a href="#fonctionnalites" className="flex min-h-11 items-center rounded-full px-3 text-sm font-semibold hover:bg-fricly-lilac">Fonctionnalités</a>
              <a href="#fonctionnement" className="flex min-h-11 items-center rounded-full px-3 text-sm font-semibold hover:bg-fricly-lilac">Fonctionnement</a>
            </nav>
          </div>
          <Link href={loginHref} className="flex min-h-11 items-center rounded-full border border-fricly-ink/30 px-4 text-sm font-semibold hover:bg-fricly-lilac">Se connecter</Link>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:py-20">
          <div className="min-w-0">
            <p className="text-sm font-bold uppercase tracking-[0.14em] text-fricly-ink/70">Finances personnelles et familiales</p>
            <h1 className="mt-3 text-balance text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">Les finances de la famille, sans prise de tête.</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-fricly-ink/80">Comptes, budgets et dépenses du mois dans une seule vue, lisible par toute la maison.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/demo" className={primaryCta}>Essayer la démo</Link>
              <Link href={loginHref} className={secondaryCta}>Se connecter</Link>
            </div>
            <p className="mt-3 text-sm text-fricly-ink/70">La démo utilise des données fictives. Aucun compte requis.</p>
          </div>

          <div aria-hidden="true" className="min-w-0 rounded-[2rem] border border-fricly-ink/10 bg-white p-3 shadow-[0_28px_70px_-36px_rgba(35,27,44,0.55)] sm:p-4">
            <div className="overflow-hidden rounded-3xl bg-fricly-lime p-5">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-semibold">Solde total</p>
                <WalletMascot className="h-14 w-16 shrink-0 sm:h-20 sm:w-24" />
              </div>
              <p className="mt-1 text-3xl font-black tabular-nums tracking-tight sm:text-4xl">{formatMoney(8420, 'EUR')}</p>
              <p className="mt-1 text-sm">Décembre 2026</p>
            </div>
            <div className="mt-3 grid min-w-0 grid-cols-2 gap-3">
              <div className="min-w-0 rounded-2xl border border-fricly-ink/10 p-3 sm:p-4">
                <p className="text-sm font-semibold">Revenus</p>
                <p className="mt-1 text-lg font-black tabular-nums tracking-tight sm:text-xl">{formatMoney(4850, 'EUR')}</p>
              </div>
              <div className="min-w-0 rounded-2xl border border-fricly-ink/10 p-3 sm:p-4">
                <p className="text-sm font-semibold">Dépenses</p>
                <p className="mt-1 text-lg font-black tabular-nums tracking-tight sm:text-xl">{formatMoney(3275, 'EUR')}</p>
              </div>
            </div>
            <div className="mt-3 rounded-2xl bg-fricly-lilac p-4">
              <p className="text-sm font-bold">Budgets</p>
              <ul className="mt-3 space-y-3">
                {previewBudgets.map((budget) => (
                  <li key={budget.name}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <p className="font-semibold">{budget.name}</p>
                      <p className="tabular-nums">{formatMoney(budget.spent, 'EUR')} / {formatMoney(budget.limit, 'EUR')}</p>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white">
                      <div className="h-full rounded-full bg-fricly-ink" style={{ width: budget.width }} />
                    </div>
                    <p className="mt-1 text-xs font-semibold">{budget.label}</p>
                  </li>
                ))}
              </ul>
            </div>
            <p className="px-1 pt-3 text-xs font-semibold text-fricly-ink/70">Aperçu · données fictives</p>
          </div>
        </section>

        <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-x-8 gap-y-2 border-y border-fricly-ink/10 px-4 py-5 sm:px-6">
          {facts.map((fact) => (
            <li key={fact} className="text-sm font-semibold">{fact}</li>
          ))}
        </ul>

        <section id="fonctionnalites" aria-labelledby="features-title" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20">
          <h2 id="features-title" className="text-balance text-2xl font-black tracking-tight sm:text-3xl">Ce que Fricly fait déjà</h2>
          <p className="mt-3 max-w-2xl text-fricly-ink/80">Le suivi du mois, le partage du foyer, et l’import de vos opérations. Rien de plus, rien de caché.</p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {features.map(({ icon: Icon, chip, title, text }) => (
              <li key={title} className="rounded-3xl border border-fricly-ink/10 bg-white p-6">
                <span className={`grid h-11 w-11 place-items-center rounded-2xl shadow-[inset_0_0_0_1.5px_#231B2C] ${chip}`}>
                  <Icon aria-hidden="true" size={20} />
                </span>
                <h3 className="mt-4 text-lg font-bold">{title}</h3>
                <p className="mt-1 leading-relaxed text-fricly-ink/80">{text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section id="fonctionnement" aria-labelledby="steps-title" className="border-t border-fricly-ink/10">
          <div className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 sm:py-20">
            <h2 id="steps-title" className="text-balance text-2xl font-black tracking-tight sm:text-3xl">Trois étapes, puis le mois est lisible</h2>
            <ol className="mt-8 grid gap-4 md:grid-cols-3">
              {steps.map((step, index) => (
                <li key={step.title} className="rounded-3xl border border-fricly-ink/10 bg-white p-6">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-fricly-lime text-sm font-black shadow-[inset_0_0_0_1.5px_#231B2C]">{index + 1}</span>
                  <h3 className="mt-4 text-lg font-bold">{step.title}</h3>
                  <p className="mt-1 leading-relaxed text-fricly-ink/80">{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section aria-labelledby="closing-title" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="rounded-[2rem] bg-fricly-ink px-6 py-10 text-fricly-canvas sm:px-10 sm:py-12">
            <h2 id="closing-title" className="max-w-xl text-balance text-3xl font-black tracking-tight sm:text-4xl">Voyez la maison en chiffres.</h2>
            <p className="mt-3 max-w-xl text-fricly-canvas/80">La démo reprend la vue d’ensemble, avec des montants fictifs. Aucune donnée bancaire n’est demandée.</p>
            <div className="mt-8">
              <Link href="/demo" className={`${primaryCta} w-full sm:w-fit`}>Essayer la démo</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-fricly-ink/10">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="font-black tracking-tight">Fricly</p>
            <p className="mt-1 text-sm text-fricly-ink/70">Finances personnelles et familiales, open source.</p>
          </div>
          <nav aria-label="Pied de page" className="flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">
            <Link href="/demo" className="underline-offset-4 hover:underline">Démo</Link>
            <a href="https://github.com/antoineandrieu/fricly" className="underline-offset-4 hover:underline">Code source</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
