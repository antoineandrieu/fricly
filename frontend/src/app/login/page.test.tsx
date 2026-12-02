import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from './page';

const { auth, router } = vi.hoisted(() => ({
  auth: { login: vi.fn() },
  router: { push: vi.fn() },
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

async function submit(next: string | null) {
  window.history.replaceState({}, '', next === null ? '/login' : `/login?next=${encodeURIComponent(next)}`);
  render(<LoginPage />);
  fireEvent.change(screen.getByPlaceholderText('vous@exemple.fr'), { target: { value: 'a@b.fr' } });
  fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'pw' } });
  fireEvent.click(screen.getByRole('button', { name: /se connecter/i }));
  await waitFor(() => expect(router.push).toHaveBeenCalled());
}

describe('LoginPage next param', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.login.mockResolvedValue(undefined);
  });

  it('returns to a safe relative next path', async () => {
    await submit('/invite/tok');
    expect(router.push).toHaveBeenCalledWith('/invite/tok');
  });

  it.each(['https://evil.test', '//evil.test'])('ignores external next %s', async (next) => {
    await submit(next);
    expect(router.push).toHaveBeenCalledWith('/dashboard');
  });

  it('defaults to the dashboard', async () => {
    await submit(null);
    expect(router.push).toHaveBeenCalledWith('/dashboard');
  });
});
