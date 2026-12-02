'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { safeNext } from '@/lib/safe-next';
import { useAuth } from '@/hooks/useAuth';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      setError(err.message || 'Inscription impossible');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-fricly-canvas">
      <div className="w-full max-w-md p-8 bg-white rounded-xl shadow-lg">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-fricly-ink">Fricly</h1>
          <p className="text-fricly-ink/70 mt-2">Créez votre compte</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="p-3 bg-red-50 text-red-600 text-sm rounded-md">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-fricly-ink mb-2">
              Nom
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-2 border border-fricly-ink/30 rounded-md focus:ring-2 focus:ring-fricly-ink focus:border-transparent"
              placeholder="Camille Martin"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-fricly-ink mb-2">
              E-mail
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-2 border border-fricly-ink/30 rounded-md focus:ring-2 focus:ring-fricly-ink focus:border-transparent"
              placeholder="vous@exemple.fr"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-fricly-ink mb-2">
              Mot de passe
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2 border border-fricly-ink/30 rounded-md focus:ring-2 focus:ring-fricly-ink focus:border-transparent"
              placeholder="••••••••"
              required
              minLength={6}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 bg-fricly-ink text-white font-medium rounded-md hover:bg-fricly-ink/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Création…' : 'Créer mon compte'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-fricly-ink/80">
          Already have an account?{' '}
          <Link href={loginHref} className="text-fricly-ink hover:text-primary-700 font-medium">
            Se connecter
          </Link>
        </p>
      </div>
    </div>
  );
}