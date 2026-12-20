// Labels come from commands and prompts. Secret-looking values are replaced before anything is stored or shown.

const SECRET_NAME = '[A-Za-z_][A-Za-z0-9_]*(?:KEY|TOKEN|SECRET|PASS(?:WORD)?|PWD|AUTH|CREDENTIALS?|COOKIE)[A-Za-z0-9_]*';

export function redact(s: string): string {
  return s
    .replace(new RegExp(`\\b(${SECRET_NAME})(\\s*[=:]\\s*)("[^"]*"|'[^']*'|\\S+)`, 'gi'), '$1$2[redacted]')
    .replace(/(--?(?:password|passwd|pass|token|secret|api[-_]?key|auth|key)(?:=|\s+))("[^"]*"|'[^']*'|\S+)/gi, '$1[redacted]')
    .replace(/\b(Bearer|Basic|token)\s+[A-Za-z0-9._~+/=-]{8,}/gi, '$1 [redacted]')
    .replace(/(:\/\/[^/\s:@]+:)[^/\s@]+@/g, '$1[redacted]@')
    .replace(/(?=[A-Za-z0-9_+=-]*\d)(?=[A-Za-z0-9_+=-]*[A-Za-z])[A-Za-z0-9_+=-]{32,}/g, '[redacted]');
}

/** One line, redacted, at most `max` characters. */
export function shortLabel(s: string, max = 80): string {
  const one = redact(String(s ?? '')).replace(/\s+/g, ' ').trim();
  return one.length > max ? one.slice(0, max - 1) + '…' : one;
}
