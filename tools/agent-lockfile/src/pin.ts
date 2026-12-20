import { isObject, redact, sha256, stableStringify } from './util.js';

export interface Launch {
  type?: string;
  command?: string;
  args: string[];
  url?: string;
  cwd?: string;
  env: Record<string, unknown>;
  headers: Record<string, unknown>;
}

export type PinStatus = 'pinned' | 'tag' | 'unpinned' | 'remote' | 'local' | 'disabled';

export interface PinInfo {
  status: PinStatus;
  runner?: 'npm' | 'pypi' | 'docker' | 'git';
  package?: string;
  /** The version or tag as written ('' when none). */
  version?: string;
  reason: string;
}

/** Reads a server entry from any client (Claude Code, Cursor, Codex) into one shape. */
export function readLaunch(entry: unknown): Launch {
  const e = isObject(entry) ? entry : {};
  const args = Array.isArray(e.args) ? e.args.map(a => String(a)) : [];
  const env: Record<string, unknown> = isObject(e.env) ? e.env : {};
  // Codex: env_vars lists names forwarded from the parent environment.
  if (Array.isArray(e.env_vars)) for (const k of e.env_vars) env[String(k)] = '(forwarded)';
  const headers: Record<string, unknown> = {
    ...(isObject(e.headers) ? e.headers : {}),
    ...(isObject(e.http_headers) ? e.http_headers : {}),
    ...(isObject(e.env_http_headers) ? e.env_http_headers : {}),
  };
  if (typeof e.bearer_token_env_var === 'string') headers['Authorization'] = `(from ${e.bearer_token_env_var})`;
  return {
    type: typeof e.type === 'string' ? e.type : typeof e.transport === 'string' ? e.transport : undefined,
    command: typeof e.command === 'string' ? e.command : undefined,
    args,
    url: typeof e.url === 'string' ? e.url : typeof e.serverUrl === 'string' ? e.serverUrl : undefined,
    cwd: typeof e.cwd === 'string' ? e.cwd : undefined,
    env,
    headers,
  };
}

/** The launch config as it is hashed: env and header VALUES are never included, only their names. */
export function normalizedLaunch(l: Launch): Record<string, unknown> {
  return {
    type: l.type || (l.url ? 'http' : 'stdio'),
    command: l.command,
    args: l.args,
    url: l.url,
    cwd: l.cwd,
    envKeys: Object.keys(l.env).sort(),
    headerKeys: Object.keys(l.headers).sort(),
  };
}

export function launchHash(l: Launch): string {
  return sha256(stableStringify(normalizedLaunch(l)));
}

const SECRET_FLAG = /^--?(?:api[-_]?key|token|access[-_]?token|auth|password|passwd|secret|client[-_]?secret|key)$/i;

/** Args with secret-looking values masked, for display and for the lockfile. */
export function redactArgs(args: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (SECRET_FLAG.test(a) && i + 1 < args.length) { out.push(a, '***'); i++; continue; }
    const eq = /^(--?[A-Za-z][\w-]*)=(.+)$/.exec(a);
    if (eq && SECRET_FLAG.test(eq[1])) { out.push(`${eq[1]}=***`); continue; }
    out.push(redact(a));
  }
  return out;
}

export function displayLaunch(l: Launch): string {
  if (l.url && !l.command) return redact(l.url);
  return [l.command ?? '', ...redactArgs(l.args)].filter(Boolean).join(' ');
}

const EXACT_SEMVER = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const GIT_SHA = /^[0-9a-f]{40}$/i;

function base(cmd: string): string {
  return cmd.split(/[\\/]/).pop()!.replace(/\.(cmd|exe|bat|ps1)$/i, '').toLowerCase();
}

/** Splits an npm package spec into name and version ("@scope/a@1.2.3" -> ["@scope/a", "1.2.3"]). */
export function splitNpmSpec(spec: string): { name: string; version: string } {
  const at = spec.startsWith('@') ? spec.indexOf('@', 1) : spec.indexOf('@');
  if (at <= 0) return { name: spec, version: '' };
  return { name: spec.slice(0, at), version: spec.slice(at + 1) };
}

export function npmPin(spec: string): PinInfo {
  if (/^(?:file:|\.{0,2}\/|[A-Za-z]:\\|~\/)/.test(spec) || /\.tgz$/.test(spec) && !/^https?:/.test(spec)) {
    return { status: 'local', runner: 'npm', package: spec, version: '', reason: 'local package path' };
  }
  const git = /^(?:github:|gitlab:|bitbucket:|git\+[a-z]+:\/\/|git:\/\/|[\w.-]+\/[\w.-]+(?:#|$))/i.test(spec) && !spec.startsWith('@');
  if (git) {
    const ref = spec.includes('#') ? spec.slice(spec.indexOf('#') + 1) : '';
    return GIT_SHA.test(ref)
      ? { status: 'pinned', runner: 'git', package: spec.split('#')[0], version: ref, reason: 'git commit sha' }
      : { status: 'unpinned', runner: 'git', package: spec.split('#')[0], version: ref, reason: ref ? `git ref "${ref}" can move; pin a 40-character commit sha` : 'git source with no commit sha' };
  }
  if (/^https?:\/\//.test(spec)) return { status: 'unpinned', runner: 'npm', package: spec, version: '', reason: 'package from a URL (content can change)' };
  const { name, version } = splitNpmSpec(spec.replace(/^npm:/, ''));
  if (!version) return { status: 'unpinned', runner: 'npm', package: name, version: '', reason: 'no version: runs whatever is newest' };
  if (EXACT_SEMVER.test(version)) return { status: 'pinned', runner: 'npm', package: name, version: version.replace(/^v/, ''), reason: 'exact version' };
  if (/^[A-Za-z][\w.-]*$/.test(version)) return { status: 'unpinned', runner: 'npm', package: name, version, reason: `dist-tag "${version}" moves with each release` };
  return { status: 'unpinned', runner: 'npm', package: name, version, reason: `version range "${version}"` };
}

export function pypiPin(spec: string): PinInfo {
  if (/^git\+/.test(spec)) {
    const ref = /@([0-9a-f]{40})(?:#|$)/i.exec(spec)?.[1];
    return ref
      ? { status: 'pinned', runner: 'git', package: spec, version: ref, reason: 'git commit sha' }
      : { status: 'unpinned', runner: 'git', package: spec, version: '', reason: 'git source with no commit sha' };
  }
  if (/^(?:\.{0,2}\/|[A-Za-z]:\\|~\/|file:)/.test(spec)) return { status: 'local', runner: 'pypi', package: spec, version: '', reason: 'local path' };
  const m = /^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?\s*(?:(==|===|@)\s*([^\s,;]+)|((?:>=|<=|~=|!=|>|<)[^\s;]*))?$/.exec(spec);
  if (!m) return { status: 'unpinned', runner: 'pypi', package: spec, version: '', reason: 'could not read the package spec' };
  const [, name, op, ver, range] = m;
  if (op && ver && ver !== 'latest' && !/[*]/.test(ver)) return { status: 'pinned', runner: 'pypi', package: name, version: ver, reason: 'exact version' };
  if (ver === 'latest') return { status: 'unpinned', runner: 'pypi', package: name, version: 'latest', reason: '"@latest" runs whatever is newest' };
  if (range) return { status: 'unpinned', runner: 'pypi', package: name, version: range, reason: `version range "${range}"` };
  return { status: 'unpinned', runner: 'pypi', package: name, version: '', reason: 'no version: runs whatever is newest (use name==x.y.z)' };
}

export function dockerPin(image: string): PinInfo {
  const at = image.indexOf('@sha256:');
  if (at > 0) return { status: 'pinned', runner: 'docker', package: image.slice(0, at), version: image.slice(at + 1, at + 20) + '…', reason: 'image digest' };
  const slash = image.lastIndexOf('/');
  const colon = image.lastIndexOf(':');
  const tag = colon > slash ? image.slice(colon + 1) : '';
  const name = colon > slash ? image.slice(0, colon) : image;
  if (!tag || tag === 'latest') return { status: 'unpinned', runner: 'docker', package: name, version: tag, reason: tag ? 'tag "latest" moves' : 'no tag (means :latest)' };
  return { status: 'tag', runner: 'docker', package: name, version: tag, reason: `tag "${tag}" (tags can be re-pushed; a @sha256 digest cannot)` };
}

const NPX_VALUE_FLAGS = new Set(['-p', '--package', '-c', '--call', '--registry', '--cache', '--userconfig', '-w', '--workspace']);
const UVX_VALUE_FLAGS = new Set(['--from', '--with', '-w', '--with-requirements', '--python', '-p', '--index', '--index-url', '-i', '--extra-index-url', '--default-index', '--find-links', '-f', '--constraint', '-c', '--override', '--directory', '--project', '--config-file', '--cache-dir', '--env-file']);
const DOCKER_VALUE_FLAGS = new Set(['-e', '--env', '--env-file', '-v', '--volume', '--mount', '--name', '--network', '--net', '-p', '--publish', '--entrypoint', '-w', '--workdir', '-u', '--user', '--platform', '--pull', '-l', '--label', '-m', '--memory', '--cpus', '--add-host', '-h', '--hostname', '--cap-add', '--cap-drop', '--device', '--runtime', '--restart', '--log-driver', '--log-opt', '--security-opt', '--tmpfs', '--ulimit', '--gpus', '--ipc', '--pid', '--dns', '--shm-size', '--stop-signal', '--group-add', '--expose', '--link', '--cidfile', '--label-file', '--userns', '--uts', '--volumes-from']);

function positionals(args: string[], valueFlags: Set<string>): { pos: string[]; flags: Map<string, string[]> } {
  const pos: string[] = [];
  const flags = new Map<string, string[]>();
  const add = (k: string, v: string) => flags.set(k, [...(flags.get(k) ?? []), v]);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') { pos.push(...args.slice(i + 1)); break; }
    if (pos.length === 0 && a.startsWith('-')) {
      const eq = a.indexOf('=');
      if (eq > 0) { add(a.slice(0, eq), a.slice(eq + 1)); continue; }
      if (valueFlags.has(a)) { add(a, args[i + 1] ?? ''); i++; continue; }
      add(a, '');
      continue;
    }
    pos.push(a);
    if (pos.length === 1) { pos.push(...args.slice(i + 1)); break; }
  }
  return { pos, flags };
}

/** Works out what an MCP server launch runs and whether its version is pinned. */
export function analyzeLaunch(l: Launch): PinInfo {
  if (!l.command) {
    if (l.url) return { status: 'remote', reason: 'remote server: the version is whatever the host runs' };
    return { status: 'local', reason: 'no command' };
  }
  let cmd = base(l.command);
  let args = l.args;
  if ((cmd === 'cmd' || cmd === 'cmd.exe') && /^\/c$/i.test(args[0] ?? '') && args[1]) { cmd = base(args[1]); args = args.slice(2); }
  if ((cmd === 'sh' || cmd === 'bash') && args[0] === '-c' && args[1]) {
    const words = args[1].trim().split(/\s+/);
    return analyzeLaunch({ ...l, command: words[0], args: words.slice(1) });
  }
  if (cmd === 'npx' || cmd === 'bunx' || cmd === 'pnpx') {
    const { pos, flags } = positionals(args, NPX_VALUE_FLAGS);
    const pkg = flags.get('-p')?.[0] ?? flags.get('--package')?.[0] ?? pos[0];
    return pkg ? npmPin(pkg) : { status: 'unpinned', runner: 'npm', reason: 'npx with no package' };
  }
  if ((cmd === 'pnpm' || cmd === 'yarn') && args[0] === 'dlx') return analyzeLaunch({ ...l, command: 'npx', args: args.slice(1) });
  if (cmd === 'npm' && (args[0] === 'exec' || args[0] === 'x')) return analyzeLaunch({ ...l, command: 'npx', args: args.slice(1) });
  if (cmd === 'deno' && args[0] === 'run') {
    const spec = args.slice(1).find(a => /^(npm|jsr):/.test(a));
    if (spec) return { ...npmPin(spec.replace(/^(npm|jsr):/, '')), runner: spec.startsWith('npm:') ? 'npm' : undefined };
    return { status: 'local', reason: 'deno script' };
  }
  if (cmd === 'uvx' || (cmd === 'uv' && args[0] === 'tool' && args[1] === 'run') || (cmd === 'pipx' && args[0] === 'run')) {
    const rest = cmd === 'uvx' ? args : args.slice(cmd === 'uv' ? 2 : 1);
    const { pos, flags } = positionals(rest, UVX_VALUE_FLAGS);
    const from = flags.get('--from')?.[0] ?? flags.get('--spec')?.[0];
    const spec = from ?? pos[0];
    return spec ? pypiPin(spec) : { status: 'unpinned', runner: 'pypi', reason: 'no package' };
  }
  if ((cmd === 'docker' || cmd === 'podman') && args[0] === 'run') {
    const { pos, flags } = positionals(args.slice(1), DOCKER_VALUE_FLAGS);
    const pull = flags.get('--pull')?.[0];
    const image = pos[0];
    if (!image) return { status: 'unpinned', runner: 'docker', reason: 'no image' };
    const p = dockerPin(image);
    if (pull === 'always' && p.status !== 'pinned') return { ...p, status: 'unpinned', reason: p.reason + ', and --pull always fetches it again' };
    return p;
  }
  return { status: 'local', reason: 'runs a local program; its version is not tracked (files it names are hashed)' };
}

/** Paths among the args that may be local files (absolute, ~ or relative with a slash or a script extension). */
export function fileArgs(l: Launch): string[] {
  const out: string[] = [];
  for (const a of [l.command ?? '', ...l.args]) {
    if (!a || a.startsWith('-') || /^[a-z][a-z0-9+.-]*:\/\//i.test(a)) continue;
    if (/^(?:\/|~\/|[A-Za-z]:[\\/]|\.{1,2}[\\/])/.test(a) || /\.(m?js|cjs|ts|py|sh|rb|jar)$/i.test(a)) out.push(a);
  }
  return out;
}
