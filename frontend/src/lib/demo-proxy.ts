/**
 * Pure rules for the same-origin demo proxy (src/app/api/demo/[...path]/route.ts). They mirror the
 * backend gateway allowlist so a request the backend would refuse never leaves the frontend either.
 */
const SEGMENT = /^[A-Za-z0-9._~ @-]{1,128}$/;
const READ_WRITE = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const RULES: Array<[RegExp, string[]]> = [
  [/^demo\/(session|reset|import-example)$/, ['POST']],
  [/^demo\/me$/, ['GET']],
  [/^households$/, ['GET']],
  [/^households\/[^/]+(\/(members|invites|guardians))?$/, ['GET']],
  [/^households\/[^/]+\/invites$/, ['POST']],
  [/^households\/[^/]+\/invites\/[^/]+$/, ['DELETE']],
  [/^categories(\/[^/]+)*$/, ['GET']],
  [/^(connections|accounts|transactions|budgets|savings|tags|forecast|insights|recurring|scenarios|assets)(\/[^/]+)*$/, READ_WRITE],
];
const DENIED = [/^transactions\/import(\/|$)/];

/** Decodes each segment once and rejects anything that could change the path (dots, slashes, NUL, backslash). */
function normalize(rawPath: string): string | null {
  if (!rawPath || rawPath.length > 512) return null;
  const decoded: string[] = [];
  for (const raw of rawPath.split('/')) {
    let seg: string;
    try { seg = decodeURIComponent(raw); } catch { return null; }
    if (!seg || seg === '.' || seg === '..' || !SEGMENT.test(seg)) return null;
    decoded.push(seg);
  }
  return decoded.join('/');
}

export function isDemoRequestAllowed(method: string, rawPath: string): boolean {
  const path = normalize(rawPath);
  if (!path) return false;
  if (DENIED.some((re) => re.test(path))) return false;
  return RULES.some(([re, methods]) => re.test(path) && methods.includes(method.toUpperCase()));
}

/** Rebuilds the upstream path from decoded segments, re-encoding each one. */
export function upstreamPath(segments: string[]): string {
  return segments.map((s) => encodeURIComponent(s)).join('/');
}
