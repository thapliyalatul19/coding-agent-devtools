// Masks secret-looking values before anything is printed.

const PATTERNS: RegExp[] = [
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}\b/g,
  /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}\b/g,
  /\bglpat-[A-Za-z0-9_-]{16,}\b/g,
  /\bnpm_[A-Za-z0-9]{30,}\b/g,
];

function mask(v: string): string {
  return v.length <= 8 ? '****' : `${v.slice(0, 4)}****`;
}

export function redact(s: string): string {
  let out = s.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '-----BEGIN PRIVATE KEY----- **** (redacted)');
  for (const re of PATTERNS) out = out.replace(re, m => mask(m));
  out = out.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/g, (_m, k) => `${k} ****`);
  out = out.replace(/\b([A-Za-z0-9_]*(?:SECRET|TOKEN|PASSWORD|PASSWD|API_?KEY|PRIVATE_KEY|ACCESS_KEY)[A-Za-z0-9_]*)\s*([=:])\s*("[^"]*"|'[^']*'|[^\s"',;]+)/gi,
    (_m, k, sep, v) => `${k}${sep}${/^["']/.test(v) ? v[0] + '****' + v[0] : '****'}`);
  return out;
}

/** First part of a stream, on one line, redacted. */
export function snippet(s: string, max = 200): string {
  const one = redact(s).replace(/\s+/g, ' ').trim();
  return one.length > max ? one.slice(0, max - 3) + '...' : one;
}

/** Masks secret-looking values in every string of a parsed JSON value. */
export function redactDeep(v: unknown): unknown {
  if (typeof v === 'string') return redact(v);
  if (Array.isArray(v)) return v.map(redactDeep);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactDeep(x)]));
  return v;
}
