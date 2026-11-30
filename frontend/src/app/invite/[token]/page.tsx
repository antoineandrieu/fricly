'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useHousehold } from '@/contexts/household-context';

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
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <p role="alert" className="max-w-md rounded-lg bg-red-50 p-4 text-red-700">{error}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
    </div>
  );
}
