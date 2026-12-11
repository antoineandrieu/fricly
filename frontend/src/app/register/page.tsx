import Link from 'next/link';
import { primaryButtonClass } from '@/components/ui/chrome';

export default function RegisterPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-fricly-canvas px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-fricly-ink/10 bg-white p-8 shadow-sm">
        <Link href="/" aria-label="Fricly, accueil">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logos/fricly-clair-480.png" alt="" height={32} className="h-8 w-auto" />
        </Link>
        <h1 className="mt-6 text-2xl font-black tracking-tight">
          Les inscriptions ne sont pas encore ouvertes. En attendant, vous pouvez essayer Fricly sans compte.
        </h1>
        <Link href="/demo" className={`${primaryButtonClass} mt-8 w-full`}>
          Essayer la démo sans compte
        </Link>
        <p className="mt-6 text-center text-sm text-fricly-ink/80">
          Déjà un compte ?{' '}
          <Link href="/login" className="font-semibold text-fricly-ink underline underline-offset-4">
            Se connecter
          </Link>
        </p>
      </div>
    </div>
  );
}
