/**
 * Real sign-in stays closed until NEXT_PUBLIC_LOGIN_ENABLED=true is set at build time.
 * Until then every "Se connecter" entry point leads to the public demo.
 */
export const loginHref: '/login' | '/demo' = process.env.NEXT_PUBLIC_LOGIN_ENABLED === 'true' ? '/login' : '/demo';
