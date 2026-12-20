// Decodes a JWT access token WITHOUT verifying its signature, to explain why a server rejects it.
// Never returns or prints the token itself.
import { createHash } from 'node:crypto';
function b64urlJson(part) {
    try {
        const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
        const v = JSON.parse(json);
        return v && typeof v === 'object' && !Array.isArray(v) ? v : undefined;
    }
    catch {
        return undefined;
    }
}
export function decodeJwt(token) {
    const parts = token.split('.');
    if (parts.length !== 3 && parts.length !== 5)
        return undefined;
    if (parts.length === 5)
        return undefined; // JWE: encrypted, claims not readable
    const header = b64urlJson(parts[0]);
    const claims = b64urlJson(parts[1]);
    if (!header || !claims)
        return undefined;
    return { header, claims };
}
/** A short, non-reversible label for a secret: its length and the start of its SHA-256. */
export function fingerprint(secret) {
    return `${secret.length} chars, sha256:${createHash('sha256').update(secret).digest('hex').slice(0, 12)}`;
}
export function audiences(claims) {
    const aud = claims.aud;
    if (typeof aud === 'string')
        return [aud];
    if (Array.isArray(aud))
        return aud.filter((a) => typeof a === 'string');
    return [];
}
export function tokenScopes(claims) {
    const s = claims.scope ?? claims.scp;
    if (typeof s === 'string')
        return s.split(/\s+/).filter(Boolean);
    if (Array.isArray(s))
        return s.filter((x) => typeof x === 'string');
    return undefined;
}
export function formatDuration(seconds) {
    const s = Math.abs(Math.round(seconds));
    if (s < 90)
        return `${s}s`;
    if (s < 90 * 60)
        return `${Math.round(s / 60)} min`;
    if (s < 48 * 3600)
        return `${(s / 3600).toFixed(s < 10 * 3600 ? 1 : 0)} h`;
    return `${Math.round(s / 86400)} days`;
}
