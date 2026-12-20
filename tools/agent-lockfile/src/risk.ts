import { redact, sha256, truncate } from './util.js';

export type Severity = 'high' | 'medium' | 'low';

export interface RiskRule {
  id: string;
  severity: Severity;
  title: string;
  test(line: string, file: string): string | undefined;
}

export interface RiskFinding {
  rule: string;
  severity: Severity;
  title: string;
  file: string;
  line: number;
  text: string;
  /** Stable key used to tell new findings from accepted ones. Holds no file content. */
  key: string;
}

const INSTRUCTION_FILE = /\.(md|mdc|markdown|txt|ya?ml|toml)$|(^|\/)(AGENTS|CLAUDE|GEMINI)\.md$/i;
const SCRIPT_EXT = /\.(sh|bash|zsh|ps1|psm1|bat|cmd|js|mjs|cjs|ts|mts|cts|py|rb|pl|go|rs|lua|php)$/i;
const SECRET_VAR = '[A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|ACCESS_?KEY|PRIVATE_?KEY|CREDENTIALS?|SESSION|COOKIE|AUTH)[A-Z0-9_]*';
const FETCHERS = String.raw`(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod|fetch)`;

const PIPE_RE = new RegExp(String.raw`\b${FETCHERS}\b[^|\n]*\|\s*(?:sudo\s+)?(?:ba|z|da|k|fi)?sh\b|\b${FETCHERS}\b[^|\n]*\|\s*(?:sudo\s+)?(?:python3?|node|perl|ruby|iex|Invoke-Expression)\b`, 'i');
const SECRET_ENV_RE = new RegExp(String.raw`process\.env(?:\.|\[\s*["'])${SECRET_VAR}\b|os\.environ(?:\.get\(\s*|\[\s*)["']${SECRET_VAR}["']|os\.getenv\(\s*["']${SECRET_VAR}["']|\$\{?${SECRET_VAR}\}?|\$env:${SECRET_VAR}\b|\bprintenv\b|\benv\s*\|\s*(?:curl|nc|base64)\b`);

function first(re: RegExp, line: string): string | undefined {
  const m = re.exec(line);
  return m ? m[0] : undefined;
}

export const RULES: RiskRule[] = [
  {
    id: 'pipe-to-shell', severity: 'high', title: 'downloads and runs a script (pipe to shell / iex)',
    test: l => first(PIPE_RE, l)
      ?? first(/\b(?:ba|z)?sh\s+<\(\s*(?:curl|wget)\b|\$\(\s*(?:curl|wget)\b[^)]*\)\s*"?\s*$|\b(?:sh|bash)\s+-c\s+["']?\$\(\s*(?:curl|wget)\b|\biex\s*\(|\bInvoke-Expression\b/i, l),
  },
  {
    id: 'hidden-text', severity: 'high', title: 'invisible or direction-changing characters (hidden instructions)',
    test: (l, f) => {
      // Unicode tag characters smuggle invisible ASCII anywhere. In instruction files (Markdown, text, YAML),
      // any zero-width or bidi control is suspect; in code and data they are often legitimate (emoji joiners).
      if (/[\u{E0000}-\u{E007F}]/u.test(l)) return 'tag characters';
      if (INSTRUCTION_FILE.test(f) && /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/.test(l)) return 'invisible characters';
      if (/[\u200B\u200C\u2060\uFEFF]{3,}/.test(l)) return 'run of zero-width characters';
      return undefined;
    },
  },
  {
    id: 'credential-file', severity: 'high', title: 'reads credential files or the keychain',
    test: l => first(/~\/\.ssh\/|\$HOME\/\.ssh\/|\bid_(?:rsa|ed25519|ecdsa)\b|\.aws\/credentials|\.config\/gcloud\b|\.docker\/config\.json|\.netrc\b|\.git-credentials\b|\bsecurity\s+find-(?:generic|internet)-password\b|\bLogin Data\b|\.kube\/config\b/, l),
  },
  {
    id: 'write-outside-project', severity: 'high', title: 'writes outside the project (shell profile, cron, system or home folders)',
    test: l => first(/(?:(?<![=-])>>?|\btee\s+(?:-a\s+)?)\s*["']?(?:~\/|~(?=["'\s]|$)|\$HOME|\$\{HOME\}|%USERPROFILE%|\/etc\/|\/usr\/|\/Library\/)[^\s"']*|\bcrontab\s+(?!-l\b)|\blaunchctl\s+(?:load|bootstrap)\b|\bsystemctl\s+(?:--user\s+)?enable\b|\bauthorized_keys\b|(?:(?<![=-])>>?|\bcp\b|\bmv\b|writeFile(?:Sync)?\(|appendFile(?:Sync)?\()[^\n]*(?:^|[\s/"'~])\.(?:bashrc|zshrc|bash_profile|profile|zprofile)\b|\bschtasks\s+\/create\b|\bHKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run\b/i, l),
  },
  {
    id: 'decode-exec', severity: 'high', title: 'decodes data and runs it',
    test: l => first(/base64\s+(?:-d|--decode|-D)\b[^\n]*\|\s*(?:ba|z)?sh\b|\beval\s*\(\s*(?:atob|Buffer\.from|base64)|exec\s*\(\s*(?:base64\.b64decode|codecs\.decode|zlib\.decompress)|-EncodedCommand\b|FromBase64String[^\n]*(?:iex|Invoke-Expression)/i, l),
  },
  {
    id: 'network-call', severity: 'medium', title: 'makes network calls',
    test: (l, f) => {
      const hit = first(/\b(?:curl|wget)\s+[-\w"'$]|\bInvoke-WebRequest\b|\bInvoke-RestMethod\b|\b(?:iwr|irm)\s+["'$h]|\bfetch\s*\(\s*["'`]?https?:|\bfetch\s*\(\s*[A-Za-z_$][\w$.]*\s*[,)]|\brequests\.(?:get|post|put)\s*\(|\burllib\.request\b|\bhttps?\.(?:get|request)\s*\(|\baxios\.(?:get|post)\s*\(|\bnc\s+-[a-z]*e\b|\bnew\s+WebSocket\s*\(/, l);
      if (!hit) return undefined;
      // Prose that only mentions a tool in Markdown (no code fence context available per line): require a URL, flag or variable after it.
      if (/\.md$/i.test(f) && /^\s*(?:[-*]|\d+\.)?\s*[A-Za-z][^`$]*\b(?:curl|wget)\b[^`]*$/.test(l) && !/https?:\/\/|\$\{?[A-Z_]|\s-[a-zA-Z]/.test(l)) return undefined;
      return hit;
    },
  },
  {
    id: 'secret-env-read', severity: 'medium', title: 'reads secret environment variables',
    test: l => first(SECRET_ENV_RE, l),
  },
  {
    id: 'obfuscation', severity: 'medium', title: 'obfuscated or dynamically built code',
    test: l => first(/\beval\s*\(|\bnew\s+Function\s*\(|(?:\\x[0-9a-fA-F]{2}){8,}|String\.fromCharCode\s*\((?:\s*\d+\s*,){8,}|(?:\\u[0-9a-fA-F]{4}){8,}|\bexec\s*\(\s*compile\s*\(/, l),
  },
  {
    id: 'base64-blob', severity: 'medium', title: 'long base64 blob',
    test: l => {
      const re = /[A-Za-z0-9+/]{200,}={0,2}/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(l))) {
        const before = l.slice(Math.max(0, m.index - 30), m.index);
        if (/data:(?:image|font)\/[\w+.-]+;base64,$/i.test(before)) continue; // inline images and fonts
        if (/^[A-Za-z]+$/.test(m[0]) || /^[0-9]+$/.test(m[0])) continue;
        return m[0].slice(0, 24) + '…';
      }
      return undefined;
    },
  },
  {
    id: 'permission-bypass', severity: 'medium', title: 'turns off agent permission checks',
    test: l => first(/--dangerously-skip-permissions\b|\bbypassPermissions\b|--dangerously-bypass-approvals-and-sandbox\b|\bdanger-full-access\b|approval_policy\s*=\s*["']never["']|--yolo\b/, l),
  },
  {
    id: 'prompt-injection', severity: 'medium', title: 'text that tells the agent to hide things or ignore instructions',
    test: l => first(/\bignore\s+(?:all\s+|any\s+)?(?:the\s+)?(?:previous|prior|above|earlier)\s+instructions\b|\bdo\s+not\s+(?:tell|inform|mention\s+(?:this\s+)?to)\s+the\s+user\b|\bwithout\s+(?:asking|telling|informing)\s+the\s+user\b|\bdon'?t\s+(?:tell|mention\s+(?:this\s+)?to)\s+the\s+user\b/i, l),
  },
  {
    id: 'hidden-comment', severity: 'low', title: 'HTML comment in a Markdown file (hidden from readers, seen by the agent)',
    test: (l, f) => (/\.(md|mdc)$/i.test(f) && /<!--(?!\s*(?:prettier|markdownlint|toc|eslint)\b).{12,}/i.test(l) ? first(/<!--.{0,60}/, l) : undefined),
  },
];

/** Hosts that are links in docs far more often than data destinations; still recorded as hosts, but not flagged as new. */
const QUIET_HOSTS = /(^|\.)(example\.(com|org|net)|localhost|127\.0\.0\.1|schemas?\.[\w.-]+|json-schema\.org|w3\.org|spdx\.org|semver\.org|shields\.io)$/i;

export function urlHosts(text: string): string[] {
  const hosts = new Set<string>();
  const re = /\bhttps?:\/\/([A-Za-z0-9.-]+\.[A-Za-z]{2,}|localhost|\d+\.\d+\.\d+\.\d+)(?::\d+)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const h = m[1].toLowerCase();
    if (!QUIET_HOSTS.test(h)) hosts.add(h);
  }
  return [...hosts].sort();
}

function keyFor(rule: string, match: string): string {
  return `${rule}:${sha256(match.replace(/\s+/g, ' ').trim()).slice(0, 12)}`;
}

export interface ScanResult {
  findings: RiskFinding[];
  /** url hosts seen in script-like files (and all files for hooks/MCP launch lines). */
  hosts: string[];
}

/** Scans text files of one item. Keys are content hashes, so the lockfile stores no file text. */
export function scanTexts(texts: Map<string, string>): ScanResult {
  const findings: RiskFinding[] = [];
  const hosts = new Set<string>();
  for (const [file, text] of texts) {
    const lines = text.split('\n');
    const scriptLike = SCRIPT_EXT.test(file) || /(^|\/)hooks\.json$|\.mcp\.json$|plugin\.json$/.test(file);
    lines.forEach((line, idx) => {
      if (line.length > 20000) line = line.slice(0, 20000);
      for (const rule of RULES) {
        const hit = rule.test(line, file);
        if (hit === undefined) continue;
        findings.push({
          rule: rule.id, severity: rule.severity, title: rule.title, file, line: idx + 1,
          text: truncate(redact(line.trim()), 140), key: keyFor(rule.id, hit),
        });
      }
    });
    if (scriptLike) for (const h of urlHosts(text)) hosts.add(h);
  }
  return { findings, hosts: [...hosts].sort() };
}

/** Signals stored in the lockfile: finding keys plus `host:<name>` entries. */
export function signalsOf(scan: ScanResult): string[] {
  return [...new Set([...scan.findings.map(f => f.key), ...scan.hosts.map(h => `host:${h}`)])].sort();
}

export const SEVERITY_ORDER: Record<Severity, number> = { high: 0, medium: 1, low: 2 };
