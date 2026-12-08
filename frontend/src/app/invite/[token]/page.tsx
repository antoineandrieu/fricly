'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useHousehold } from '@/contexts/household-context';
import { alertClass, primaryButtonClass } from '@/components/ui/chrome';

function messageFor(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  if (message === 'Invitation email does not match') {
    return "Cette invitation a été envoyée à une autre adresse e-mail. Connectez-vous avec le compte invité.";
  }
  if (message === 'Invitation is invalid') {
    return 'Cette invitation est expirée, déjà utilisée ou révoquée. Demandez-en une nouvelle à un administrateur.';
  }
  return "Impossible d'accepter l'invitation. Réessayez plus tard.";
}

export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const { user, loading } = useAuth();
  const { refreshHouseholds } = useHousehold();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(`/invite/${token}`)}`);
      return;
    }
    if (started.current) return;
    started.current = true;
    api.acceptInvite(token)
      .then(async (member) => {
        await refreshHouseholds(member.householdId);
        router.push('/dashboard/family');
      })
      .catch((err) => setError(messageFor(err)));
  }, [loading, user, token, router, refreshHouseholds]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-fricly-canvas p-4 text-fricly-ink">
        <div className="max-w-md space-y-3">
          <p role="alert" className={alertClass}>{error}</p>
          <button type="button" onClick={() => window.location.reload()} className={primaryButtonClass}>Réessayer</button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-fricly-canvas p-4">
      <p role="status" className="text-sm text-fricly-ink/70">Chargement : invitation</p>
    </div>
  );
}
