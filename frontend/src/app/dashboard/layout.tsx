'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { DashboardShell } from '@/components/dashboard-shell';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (loading || user) return;
    const next = `${pathname}${window.location.search}`;
    router.push(`/login?next=${encodeURIComponent(next)}`);
  }, [user, loading, router, pathname]);

  if (loading) return <div className="min-h-screen bg-fricly-canvas p-6 text-fricly-ink">Chargement…</div>;
  if (!user) return null;

  const handleLogout = () => { logout(); router.push('/login'); };

  return <DashboardShell userName={user.name} onLogout={handleLogout}>{children}</DashboardShell>;
}
