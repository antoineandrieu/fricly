'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

/** Sends a signed-in visitor straight to the dashboard; renders nothing. */
export function AuthRedirect() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && user) router.push('/dashboard'); }, [user, loading, router]);
  return null;
}
