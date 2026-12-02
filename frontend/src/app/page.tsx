import Link from 'next/link';
import { Landmark, PieChart, Server, Users } from 'lucide-react';
import { AuthRedirect } from '@/components/auth-redirect';
import { WalletMascot } from '@/components/ui/wallet-mascot';
import { loginHref } from '@/lib/auth-entry';

const features = [
  { icon: Users, title: 'Un foyer, plusieurs regards', text: 'Partagez des comptes avec votre famille, chacun avec ses droits : propriétaire, lecture seule, comptes d’enfants suivis par un tuteur.' },
  { icon: PieChart, title: 'Budgets lisibles', text: 'Un budget par catégorie, un état écrit en toutes lettres : dans le budget, proche de la limite, dépassé.' },
  { icon: Landmark, title: 'Vos banques, à votre façon', text: 'Importez un CSV en quelques secondes ou branchez votre propre accès Open Banking, derrière une couche indépendante du fournisseur.' },
  { icon: Server, title: 'Open source et auto-hébergé', text: 'Vos données restent chez vous. Le code est public, vous pouvez le lire, le modifier et l’héberger.' },
];

const cta = 'flex min-h-12 items-center justify-center rounded-full px-6 text-base font-bold';

export default function Home() {
  return (
    <div className="min-h-screen bg-fricly-canvas text-fricly-ink">
      <AuthRedirect />
      <header className="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-2xl bg-fricly-lime text-xl font-black shadow-[inset_0_0_0_1.5px_#231B2C]">F</span>
          <span className="text-2xl font-black tracking-tight">Fricly</span>
        </Link>
        <Link href={loginHref} className="flex min-h-11 items-center rounded-full border border-fricly-ink/30 px-4 text-sm font-semibold hover:bg-fricly-lilac">Se connecter</Link>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div>
            <h1 className="text-4xl font-black leading-tight tracking-tight sm:text-6xl">Les finances de la famille, sans prise de tête.</h1>
            <p className="mt-5 max-w-xl text-lg text-fricly-ink/80">Fricly regroupe vos comptes, vos budgets et vos dépenses du mois dans une vue claire, que toute la maison peut consulter.</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/demo" className={`${cta} bg-fricly-lime shadow-[inset_0_0_0_2px_#231B2C] hover:brightness-95`}>Essayer la démo</Link>
              <Link href={loginHref} className={`${cta} border border-fricly-ink/30 hover:bg-fricly-lilac`}>Se connecter</Link>
            </div>
            <p className="mt-3 text-sm text-fricly-ink/70">La démo utilise des données fictives. Aucun compte requis.</p>
          </div>
          <div aria-hidden="true" className="relative min-h-72 overflow-hidden rounded-3xl border border-fricly-ink/10 bg-fricly-lime p-6">
            <p className="text-sm font-semibold">Solde total</p>
            <p className="mt-2 text-4xl font-black tabular-nums tracking-tight sm:text-5xl">8 420,00 €</p>
            <WalletMascot className="absolute bottom-4 right-4 h-40 w-48" />
          </div>
        </section>

        <section aria-labelledby="features-title" className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
          <h2 id="features-title" className="text-2xl font-black tracking-tight sm:text-3xl">Ce que Fricly fait déjà</h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {features.map(({ icon: Icon, title, text }, index) => (
              <li key={title} className={`rounded-3xl border border-fricly-ink/10 p-6 ${index % 3 === 0 ? 'bg-fricly-lilac' : 'bg-white'}`}>
                <Icon aria-hidden="true" size={24} />
                <h3 className="mt-3 text-lg font-bold">{title}</h3>
                <p className="mt-1 text-fricly-ink/80">{text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-fricly-ink/10">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-fricly-ink/70 sm:px-6">Fricly, finances personnelles et familiales, open source.</p>
      </footer>
    </div>
  );
}
