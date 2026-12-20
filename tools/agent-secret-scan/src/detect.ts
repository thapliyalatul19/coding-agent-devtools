// Secret detectors. Pure functions: text in, hits out. No I/O.
//
// Two families:
//  - known key formats (AWS, GitHub, Stripe, OpenAI, Anthropic ...), which have fixed prefixes;
//  - secrets typed inside shell commands (mysql -p..., --password=..., PGPASSWORD=..., curl -u
//    user:pw, export X_TOKEN=...), which generic scanners tend to miss because they have no prefix.
// Every hit passes a placeholder filter ($VAR, ${..}, <..>, xxx, changeme, example values) and,
// for the generic families, an entropy check, to keep false positives low.

export type Confidence = 'high' | 'medium' | 'low';

export interface Hit {
  kind: string;
  confidence: Confidence;
  /** the secret itself (never printed; use mask()) */
  value: string;
  /** offsets of the value inside the scanned text */
  start: number;
  end: number;
}

export interface KindInfo { title: string; help: string }

export const KINDS: Record<string, KindInfo> = {
  'aws-access-key': { title: 'AWS access key ID', help: 'Deactivate the key in AWS IAM and create a new one.' },
  'aws-secret-key': { title: 'AWS secret access key', help: 'Deactivate the key pair in AWS IAM and create a new one.' },
  'github-token': { title: 'GitHub token', help: 'Revoke it at github.com/settings/tokens (or the app settings) and create a new one.' },
  'gitlab-token': { title: 'GitLab token', help: 'Revoke it in GitLab (User settings > Access tokens).' },
  'npm-token': { title: 'npm token', help: 'Revoke it with `npm token revoke` or on npmjs.com.' },
  'slack-token': { title: 'Slack token', help: 'Revoke it in the Slack app settings.' },
  'slack-webhook': { title: 'Slack webhook URL', help: 'Delete the webhook in Slack and create a new one.' },
  'stripe-key': { title: 'Stripe live key', help: 'Roll the key in the Stripe dashboard.' },
  'stripe-test-key': { title: 'Stripe test key', help: 'Test keys cannot move money, but roll it if the repo is public.' },
  'openai-key': { title: 'OpenAI API key', help: 'Revoke it at platform.openai.com and create a new one.' },
  'anthropic-key': { title: 'Anthropic API key', help: 'Revoke it in the Claude Console (API keys) and create a new one.' },
  'google-api-key': { title: 'Google API key', help: 'Delete or restrict the key in Google Cloud console > Credentials.' },
  'private-key': { title: 'Private key block', help: 'Treat the key as compromised: replace it wherever it is trusted.' },
  'jwt': { title: 'JSON Web Token', help: 'If it has not expired, revoke the session or rotate the signing key.' },
  'bearer-token': { title: 'Bearer / Authorization header', help: 'Revoke the token with the service that issued it.' },
  'api-key-header': { title: 'API key in a header', help: 'Revoke the key with the service that issued it.' },
  'url-password': { title: 'Password in a URL (user:password@)', help: 'Change the password; pass credentials through an env var or a netrc file.' },
  'connection-string': { title: 'Database connection string with password', help: 'Change the database password; read the URL from an env var instead.' },
  'password-in-command': { title: 'Password typed inside a command', help: 'Change the password; pass it through an env var or a prompt instead of the command line.' },
  'password-env': { title: 'Password env var set inline', help: 'Change the password; set the variable in your shell profile or a secrets manager, not in the command.' },
  'curl-credentials': { title: 'curl -u user:password', help: 'Change the password; use a netrc file (curl -n) or an env var.' },
  'secret-assignment': { title: 'Secret in a *_KEY/*_TOKEN/*PASSWORD variable', help: 'Rotate it with the service that issued it; keep it in an env var or secrets manager.' },
};

// ---------- helpers ----------

export function entropy(s: string): number {
  if (!s) return 0;
  const counts = new Map<string, number>();
  for (const ch of s) counts.set(ch, (counts.get(ch) || 0) + 1);
  let h = 0;
  const n = [...s].length;
  for (const c of counts.values()) { const p = c / n; h -= p * Math.log2(p); }
  return h;
}

const PLACEHOLDER_WORDS = new Set([
  'password', 'passwd', 'pass', 'pwd', 'secret', 'secrets', 'changeme', 'change_me', 'change-me', 'example', 'test', 'testing',
  'token', 'apikey', 'api_key', 'api-key', 'key', 'yourpassword', 'your_password', 'mypassword', 'my_password', 'mysecret',
  'placeholder', 'redacted', 'dummy', 'sample', 'foo', 'bar', 'foobar', 'baz', 'null', 'none', 'nil', 'undefined', 'true',
  'false', 'value', 'string', 'required', 'todo', 'fixme', 'hunter2', 'letmein', 'xxx', 'notasecret', 'not-a-secret',
  'username', 'user', 'secret_key', 'secretkey', 'access_token', 'accesstoken', 'stdin', 'prompt', 'env', 'environment',
]);

/** True for values that are clearly not a real secret: variables, templates, masks, documented examples. */
export function isPlaceholder(v: string): boolean {
  const s = v.trim().replace(/^['"]|['"]$/g, '');
  if (s.length < 4) return true;
  const low = s.toLowerCase();
  if (PLACEHOLDER_WORDS.has(low)) return true;
  if (/^[$%]/.test(s) || /\$\{|\$\(|\{\{|%[A-Za-z_]+%|\$env:/i.test(s)) return true; // $VAR, ${VAR}, $(cmd), {{tmpl}}, %VAR%
  if (/^<.*>$/.test(s) || /^\[.*\]$/.test(s) || /^\{.*\}$/.test(s)) return true;     // <password>, [REDACTED], {token}
  if (/\[REDACTED/i.test(s)) return true;
  if (/^(.)\1+$/.test(s)) return true;                                              // xxxx, ****, 0000
  if (/x{4,}|X{4,}|\*{3,}|\.{3}|…|_{4,}|#{4,}/.test(s)) return true;
  if (/example|placeholder|changeme|change_me|replace[_-]?me|your[_-]?(api[_-]?)?(key|token|secret|password|pass)|dummy|redacted|insert[_-]?|fake[_-]?(key|token|secret|password)/i.test(s)) return true;
  if (/^(sk|pk|rk)_(test|live)_?$/i.test(s)) return true;
  return false;
}

/** Plain identifiers, paths and URLs without credentials are not secrets. */
function looksLikeNonSecretValue(v: string): boolean {
  if (/^(\/|~\/|\.\.?\/|[A-Za-z]:[\\/])/.test(v)) return true;       // POSIX and Windows paths
  if (/^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)+$/i.test(v)) return true; // dotted identifiers, hostnames
  if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\/[^@\s]*$/i.test(v)) return true;  // URLs without credentials
  if (/^\d+$/.test(v)) return true;                                     // numbers
  if (/^[a-z]+(?:[-_][a-z]+)*$/.test(v) && v.length < 24) return true;  // lowercase words like my-token-name
  if (/^[A-Z][A-Z0-9_]*$/.test(v) && /_/.test(v)) return true;          // ANOTHER_ENV_NAME
  if (/^[A-Za-z]+$/.test(v)) return true;                               // words and code identifiers
  if (/^(?:[A-Z][a-z]{2,}|[a-z]{3,})(?:[A-Z][a-z]{2,}){2,}\d*$/.test(v)) return true; // multiword identifiers with an optional numeric suffix
  if (/[()[\]{};]/.test(v)) return true;                                // code, not a literal
  return false;
}

function characterClassCount(v: string): number {
  return [/[a-z]/.test(v), /[A-Z]/.test(v), /\d/.test(v), /[^A-Za-z0-9]/.test(v)].filter(Boolean).length;
}

function unquote(v: string): { value: string; offset: number } {
  if (v.length >= 2 && ((v[0] === '"' && v.endsWith('"')) || (v[0] === "'" && v.endsWith("'")))) return { value: v.slice(1, -1), offset: 1 };
  return { value: v, offset: 0 };
}

const LOCAL_HOSTS = /@(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|host\.docker\.internal|db|postgres|mysql|redis|mongo)(?=[:/?]|$)/i;

// ---------- detector table ----------

interface Detector {
  kind: string;
  re: RegExp; // must be global; the secret is capture group `group` (default 1)
  group?: number;
  confidence: Confidence;
  minEntropy?: number;
  minLength?: number;
  check?: (value: string, match: RegExpExecArray, text: string) => Confidence | null | undefined;
  kindOf?: (match: RegExpExecArray) => string;
}

const Q = `("[^"\\n]*"|'[^'\\n]*'|[^\\s'"\`;&|)<>]+)`; // a shell word: quoted or bare

const DETECTORS: Detector[] = [
  // --- known formats ---
  { kind: 'private-key', re: /(-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----|$))/g, confidence: 'high',
    check: v => (v.replace(/-----[A-Z0-9 ]+-----|\\n|\s/g, '').length >= 64 ? 'high' : null) },
  { kind: 'aws-access-key', re: /\b((?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16})\b/g, confidence: 'high' },
  { kind: 'aws-secret-key', re: /aws_?secret_?access_?key["']?(?:\s*[:=]\s*|\s+)["']?([A-Za-z0-9/+]{40})(?![A-Za-z0-9/+])/gi, confidence: 'high', minEntropy: 3.5 },
  { kind: 'github-token', re: /\b(gh[pousr]_[A-Za-z0-9]{36,255})\b/g, confidence: 'high' },
  { kind: 'github-token', re: /\b(github_pat_[A-Za-z0-9_]{50,255})\b/g, confidence: 'high' },
  { kind: 'gitlab-token', re: /\b(gl(?:pat|dt|ptt|rt|oas|cbt|soat|ffct|imt|agent)-[A-Za-z0-9_-]{20,})/g, confidence: 'high' },
  { kind: 'npm-token', re: /\b(npm_[A-Za-z0-9]{36})\b/g, confidence: 'high' },
  { kind: 'slack-token', re: /\b(xox[baprs]-[A-Za-z0-9-]{10,})/g, confidence: 'high' },
  { kind: 'slack-webhook', re: /(https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]{16,})/g, confidence: 'high' },
  { kind: 'stripe-key', re: /\b((?:sk|rk)_live_[A-Za-z0-9]{16,})\b/g, confidence: 'high' },
  { kind: 'stripe-test-key', re: /\b((?:sk|rk)_test_[A-Za-z0-9]{16,})\b/g, confidence: 'low' },
  { kind: 'anthropic-key', re: /\b(sk-ant-(?:api|admin)\d{2}-[A-Za-z0-9_-]{20,})/g, confidence: 'high' },
  { kind: 'anthropic-key', re: /\b(sk-ant-[A-Za-z0-9_-]{20,})/g, confidence: 'high', minEntropy: 3.5 },
  { kind: 'openai-key', re: /\b(sk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{20,})/g, confidence: 'high' },
  { kind: 'openai-key', re: /\b(sk-(?!ant-|proj-|svcacct-|admin-)[A-Za-z0-9]{32,})\b/g, confidence: 'medium', minEntropy: 4,
    check: v => (/\d/.test(v) && /[A-Z]/.test(v) && /[a-z]/.test(v) ? 'medium' : null) },
  { kind: 'google-api-key', re: /\b(AIza[0-9A-Za-z_-]{35})(?![0-9A-Za-z_-])/g, confidence: 'high' },
  { kind: 'jwt', re: /\b(eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{16,})/g, confidence: 'medium' },

  // --- headers ---
  { kind: 'bearer-token', re: /\bauthorization["']?\s*[:=]\s*["']?(?:Bearer|Token|token|Basic|Bot)\s+([A-Za-z0-9._~+/=-]{12,})/gi, confidence: 'high', minEntropy: 3 },
  { kind: 'bearer-token', re: /\bBearer\s+([A-Za-z0-9._~+/-]{20,}=*)/g, confidence: 'medium', minEntropy: 3.2 },
  { kind: 'api-key-header', re: /\b(?:x-api-key|api-key|x-auth-token|private-token|x-access-token|apikey)["']?\s*:\s*["']?([A-Za-z0-9._~+/=-]{16,})/gi, confidence: 'medium', minEntropy: 3.2 },

  // --- credentials in URLs and connection strings ---
  { kind: 'url-password', re: /\b([a-z][a-z0-9+.-]{1,20}):\/\/([^\s:/@"'<>`]{1,128}):([^\s@/"'<>`]{1,256})@([^\s"'<>`]+)/gi, group: 3, confidence: 'high',
    check: (v, m) => {
      if (isPlaceholder(v)) return null;
      if (v === m[2]) return 'low';
      return LOCAL_HOSTS.test('@' + m[4]) ? 'low' : 'high';
    },
    kindOf: m => (/^(postgres(ql)?|mysql|mariadb|mongodb(\+srv)?|redis|rediss|amqps?|mssql|sqlserver|jdbc:\w+|clickhouse|cockroachdb|snowflake)$/i.test(m[1]) ? 'connection-string' : 'url-password') },
  { kind: 'connection-string', re: /(?:Server|Data Source|Host|Address)\s*=[^;"'\n]+;[^"'\n]*?\b(?:Password|Pwd)\s*=\s*([^;"'\n]+)/gi, confidence: 'high' },

  // --- secrets typed inside commands ---
  { kind: 'password-in-command', re: /\b(?:mysql|mysqldump|mysqladmin|mysqlimport|mysqlsh|mariadb|mariadb-dump|mariadb-admin)\b[^\n|;&]*?\s-p(?!\s)("[^"\n]+"|'[^'\n]+'|[^\s'"`;&|)<>]+)/g, confidence: 'high', minLength: 3 },
  { kind: 'password-in-command', re: new RegExp(`(?:^|[\\s"'(])--(?:password|passwd|pass|db-password|admin-password|http-password|ftp-password|proxy-password|client-secret|api-key|apikey|token|auth-token|access-token|secret)(?:=|\\s+)${Q}`, 'gi'), confidence: 'high',
    check: (v, m) => {
      const flag = m[0].toLowerCase();
      if (/--(?:token|api-?key|auth-token|access-token|secret|client-secret)/.test(flag)) return entropy(v) >= 3 && v.length >= 12 ? 'high' : null;
      if (/--pass(?:=|\s)/.test(flag)) return v.length >= 6 && !/^\d+$/.test(v) ? 'medium' : null;
      return 'high';
    } },
  { kind: 'password-in-command', re: /\bsshpass\b(?:\s+-[a-oq-zA-Z]\S*)*\s+-p\s*("[^"\n]+"|'[^'\n]+'|[^\s'"`;&|)<>]+)/g, confidence: 'high' },
  { kind: 'password-in-command', re: new RegExp(`\\bredis-cli\\b[^\\n|;&]*?\\s-a\\s+${Q}`, 'g'), confidence: 'high', minLength: 4 },
  { kind: 'password-in-command', re: new RegExp(`\\b(?:sqlcmd|bcp)\\b[^\\n|;&]*?\\s-P\\s*${Q}`, 'g'), confidence: 'high', minLength: 4 },
  { kind: 'password-in-command', re: new RegExp(`\\b(?:mongo|mongosh|mongodump|mongorestore|mongoexport|mongoimport)\\b[^\\n|;&]*?\\s-p\\s+${Q}`, 'g'), confidence: 'high', minLength: 4 },
  { kind: 'password-env', re: /\b(?:PGPASSWORD|MYSQL_PWD|SSHPASS|REDISCLI_AUTH|PGPASS|MSSQL_SA_PASSWORD|SA_PASSWORD)=("[^"\n]*"|'[^'\n]*'|[^\s'"`;&|)<>]+)/g, confidence: 'high' },
  { kind: 'curl-credentials', re: /\b(?:curl|wget|http|https|xh)\b[^\n|;&]*?\s(?:-u|--user)(?:=|\s*)["']?([^\s:'"]+):([^\s'"`;&|)<>]+)/g, group: 2, confidence: 'high' },
  // export X_TOKEN=..., X_SECRET="...", $env:API_KEY = "..."; also KEY = "literal" in code and TOML
  { kind: 'secret-assignment', re: /(?:^|[\s;&|(`'"{,])(?:export\s+|set\s+|setx\s+|\$env:)?"?([A-Za-z_][A-Za-z0-9_]*?(?:API_?KEY|ACCESS_?KEY|SECRET_?KEY|_KEY|SECRET|TOKEN|PASSWORD|PASSWD|PASSPHRASE|_PWD|_PASS|CREDENTIALS?|AUTH))"?(?:=|\s*[=:]\s*(?=["']))("[^"\n]*"|'[^'\n]*'|[^\s'"`;&|)<>,}]+)/gi, group: 2, confidence: 'medium',
    check: (v, m) => secretAssignmentConfidence(m[1], v) },
];

/** For KEY=value and JSON {"KEY": "value"}: is the value a plausible secret for that name? */
export function secretAssignmentConfidence(name: string, value: string): Confidence | null {
  const v = unquote(value).value;
  if (isPlaceholder(v) || looksLikeNonSecretValue(v)) return null;
  const n = name.toUpperCase();
  const isPassword = /PASSWORD|PASSWD|PASSPHRASE|_PWD|_PASS$/.test(n);
  if (/(^|_)(PUBLIC|PUB|PUBLISHABLE)(_|$)|_KEY_(ID|NAME|PATH|FILE)|_(PATH|FILE|URL|URI|NAME|ID|TYPE|LENGTH|EXPIRY|EXPIRES|COUNT|ENV)$/.test(n)) return null;
  if (/^(SORT|PRIMARY|FOREIGN|PARTITION|CACHE|HOT|SHORTCUT|MAP|LOOKUP|GROUP|DEDUP|IDEMPOTENCY|ROUTING)_KEY$/.test(n)) return null;
  if (/(^|_)(HASH|DIGEST|CHECKSUM|FINGERPRINT|ETAG)(_|$)/.test(n)) return null;
  if (isPassword) return v.length >= 12 && characterClassCount(v) >= 3 && entropy(v) >= 2.6 ? 'medium' : null;
  if (v.length < 20 || characterClassCount(v) < 2) return null;
  // Hex has a smaller alphabet than base64; apply its own floor.
  if (entropy(v) < (/^[a-f0-9]+$/i.test(v) ? 3.2 : 3.4)) return null;
  return 'medium';
}

/** Header values found under JSON keys like "Authorization" or "X-API-Key". */
export function headerValueConfidence(name: string, value: string): Confidence | null {
  const n = name.toLowerCase();
  if (n === 'authorization' || n === 'proxy-authorization') {
    const m = /^(?:Bearer|Token|Basic|Bot)\s+(\S{12,})$/i.exec(value.trim());
    const tok = m ? m[1] : value.trim();
    if (isPlaceholder(tok) || tok.length < 12 || entropy(tok) < 3) return null;
    return 'high';
  }
  if (/^(x-api-key|api-key|apikey|x-auth-token|private-token|x-access-token)$/.test(n)) {
    const v = value.trim();
    if (isPlaceholder(v) || v.length < 16 || entropy(v) < 3.2) return null;
    return 'medium';
  }
  return null;
}

const RANK: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };
export const confidenceRank = (c: Confidence) => RANK[c];

/** Find secrets in one string. Overlapping hits keep the most specific / confident one. */
export function detect(text: string): Hit[] {
  if (!text || text.length < 8) return [];
  const hits: Hit[] = [];
  DETECTORS.forEach((d, order) => {
    d.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = d.re.exec(text))) {
      if (m[0].length === 0) { d.re.lastIndex++; continue; }
      const g = d.group ?? 1;
      const raw = m[g];
      if (raw === undefined) continue;
      const rawStart = m.index + m[0].lastIndexOf(raw);
      const { value, offset } = unquote(raw);
      if (!value) continue;
      let confidence: Confidence | null | undefined = d.confidence;
      if (d.kind !== 'private-key' && d.kind !== 'url-password' && isPlaceholder(value)) continue;
      if (d.minLength && value.length < d.minLength) continue;
      if (d.minEntropy && entropy(value) < d.minEntropy) continue;
      if (d.check) confidence = d.check(value, m, text);
      if (!confidence) continue;
      (hits as (Hit & { order: number })[]).push({ kind: d.kindOf ? d.kindOf(m) : d.kind, confidence, value, start: rawStart + offset, end: rawStart + offset + value.length, order });
    }
  });
  return resolveOverlaps(hits as (Hit & { order: number })[]);
}

function resolveOverlaps(hits: (Hit & { order: number })[]): Hit[] {
  // prefer higher confidence, then earlier (more specific) detector, then longer
  hits.sort((a, b) => RANK[b.confidence] - RANK[a.confidence] || a.order - b.order || (b.end - b.start) - (a.end - a.start));
  const kept: (Hit & { order: number })[] = [];
  for (const h of hits) {
    if (kept.some(k => h.start < k.end && k.start < h.end)) continue;
    kept.push(h);
  }
  return kept.sort((a, b) => a.start - b.start).map(({ order: _o, ...h }) => h);
}

/** First few characters and the length: enough to recognise a secret, not enough to use it. */
export function mask(value: string): string {
  const v = value.replace(/\s+/g, ' ');
  if (/^-----BEGIN/.test(v)) return `${v.slice(0, v.indexOf('-----', 5) + 5)}… (${value.length} chars)`;
  const show = Math.min(4, Math.floor(v.length / 4));
  return `${v.slice(0, show)}…(${value.length} chars)`;
}

/** The text with every hit replaced by its mask, cut to `max` characters around the first hit. */
export function maskedSnippet(text: string, hits: Hit[], focus?: Hit, max = 100): string {
  if (!hits.length) return text.slice(0, max);
  let out = '';
  let last = 0;
  let firstPos = -1;
  const target = focus ?? hits[0];
  for (const h of hits) {
    out += text.slice(last, h.start);
    if (h === target || (h.start === target.start && h.end === target.end)) firstPos = out.length;
    out += `«${mask(h.value)}»`;
    last = h.end;
  }
  out += text.slice(last);
  if (firstPos < 0) firstPos = 0;
  firstPos -= (out.slice(0, firstPos).match(/\s{2,}/g) || []).reduce((n, w) => n + w.length - 1, 0);
  out = out.replace(/\s+/g, ' ');
  if (out.length <= max) return out;
  const from = Math.max(0, Math.min(firstPos - 30, out.length - max));
  return (from > 0 ? '…' : '') + out.slice(from, from + max - 1) + (from + max - 1 < out.length ? '…' : '');
}
