'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { safeNext } from '@/lib/safe-next';
import { useAuth } from '@/hooks/useAuth';
import { fieldClass, primaryButtonClass } from '@/components/ui/chrome';
import { readableAuthError } from '@/lib/auth-error';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { register } = useAuth();
  const router = useRouter();
  const [loginHref, setLoginHref] = useState('/login');
  useEffect(() => {
    const next = new URLSearchParams(window.location.search).get('next');
    if (next) setLoginHref(`/login?next=${encodeURIComponent(safeNext(next))}`);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register(email, password, name);
      router.push(safeNext(new URLSearchParams(window.location.search).get('next')));
    } catch (err: any) {
      setError(readableAuthError(err, 'Fricly ne répond pas. Réessayez dans un moment.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-fricly-canvas px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-fricly-ink/10 bg-white p-8 shadow-sm">
        <div className="mb-8">
          <Link href="/" aria-label="Fricly, accueil">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logos/fricly-clair-480.png" alt="" height={32} className="h-8 w-auto" />
          </Link>
          <h1 className="mt-2 text-3xl font-black tracking-tight">Créez votre compte</h1>
          <p className="mt-2 text-fricly-ink/70">Pour suivre l’argent de la maison.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div role="alert" className="rounded-2xl bg-fricly-apricot/50 p-3 text-sm text-fricly-ink">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="register-name" className="block text-sm font-medium text-fricly-ink mb-2">
              Nom
            </label>
            <input
              id="register-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
              placeholder="Camille Martin"
              autoComplete="name"
              required
            />
          </div>

          <div>
            <label htmlFor="register-email" className="block text-sm font-medium text-fricly-ink mb-2">
              E-mail
            </label>
            <input
              id="register-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={fieldClass}
              placeholder="vous@exemple.fr"
              autoComplete="email"
              required
            />
          </div>

          <div>
            <label htmlFor="register-password" className="block text-sm font-medium text-fricly-ink mb-2">
              Mot de passe
            </label>
            <input
              id="register-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={fieldClass}
              placeholder="••••••••"
              autoComplete="new-password"
              required
              minLength={6}
            />
            <p className="mt-2 text-sm text-fricly-ink/70">6 caractères minimum.</p>
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              className="mt-1 min-h-11 text-sm font-semibold underline underline-offset-4"
            >
              {showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className={`${primaryButtonClass} w-full`}
          >
            {loading ? 'Création…' : 'Créer mon compte'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-fricly-ink/80">
          Déjà un compte ?{' '}
          <Link href={loginHref} className="font-semibold text-fricly-ink underline underline-offset-4">
            Se connecter
          </Link>
        </p>
        <p className="mt-3 text-center text-sm">
          <Link href="/demo" className="inline-flex min-h-11 items-center font-semibold text-fricly-ink underline underline-offset-4">
            Essayer la démo sans compte
          </Link>
        </p>
      </div>
    </div>
  );
}