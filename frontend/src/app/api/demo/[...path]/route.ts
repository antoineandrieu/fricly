import { isDemoRequestAllowed, upstreamPath } from '@/lib/demo-proxy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BODY_BYTES = 256 * 1024;
const COOKIE = 'fricly_demo';

function plain(status: number, message: string) {
  return new Response(JSON.stringify({ message }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

/** Only the demo cookie crosses; production auth, household and client-address headers never do. */
function demoCookie(request: Request): string | null {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE && rest.length) return `${COOKIE}=${rest.join('=')}`;
  }
  return null;
}

async function forward(request: Request, { params }: { params: { path: string[] } }) {
  const base = (process.env.DEMO_BACKEND_URL || '').replace(/\/+$/, '');
  if (!base) return plain(503, 'La démo est fermée.');

  const segments = params.path ?? [];
  const encoded = upstreamPath(segments);
  if (!isDemoRequestAllowed(request.method, encoded)) return plain(404, 'Introuvable.');

  const search = new URL(request.url).search;
  if (search.length > 2048) return plain(414, 'Requête trop longue.');

  const headers = new Headers();
  const cookie = demoCookie(request);
  if (cookie) headers.set('cookie', cookie);
  headers.set('accept', 'application/json');

  let body: ArrayBuffer | undefined;
  if (request.method !== 'GET') {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) return plain(413, 'Requête trop volumineuse.');
    body = await request.arrayBuffer();
    if (body.byteLength > MAX_BODY_BYTES) return plain(413, 'Requête trop volumineuse.');
    if (body.byteLength) headers.set('content-type', 'application/json');
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${base}/${encoded}${search}`, {
      method: request.method,
      headers,
      body: body && body.byteLength ? body : undefined,
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return plain(502, 'La démo est momentanément indisponible.');
  }

  const out = new Headers({ 'cache-control': 'no-store' });
  const type = upstream.headers.get('content-type');
  if (type) out.set('content-type', type);
  const setCookie = upstream.headers.get('set-cookie');
  if (setCookie?.startsWith(`${COOKIE}=`)) out.set('set-cookie', setCookie);
  const payload = upstream.status === 204 ? null : await upstream.arrayBuffer();
  return new Response(payload, { status: upstream.status, headers: out });
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
