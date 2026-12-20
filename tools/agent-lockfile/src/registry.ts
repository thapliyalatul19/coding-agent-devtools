import { PinInfo } from './pin.js';
import { isObject } from './util.js';

export interface FetchLike {
  (url: string, init?: { headers?: Record<string, string>; signal?: AbortSignal }): Promise<{ ok: boolean; status: number; json(): Promise<any> }>;
}

export interface AgeResult {
  package: string;
  version?: string;
  /** ISO publish time of the version. */
  published?: string;
  note?: string;
  error?: string;
}

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

async function getJson(fetcher: FetchLike, url: string, timeoutMs: number): Promise<any> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetcher(url, { headers: { accept: 'application/json', 'user-agent': 'agent-lockfile' }, signal: ac.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function npmDocUrl(registry: string, name: string): string {
  const enc = name.startsWith('@') ? '@' + encodeURIComponent(name.slice(1)) : encodeURIComponent(name);
  return registry.replace(/\/+$/, '') + '/' + enc;
}

/** Publish time of the npm version a launch resolves to. Exact versions are looked up as written; tags via dist-tags; ranges and no version as "latest". */
export async function npmPublishTime(pin: PinInfo, opts: { fetch: FetchLike; registry: string; timeoutMs?: number }): Promise<AgeResult> {
  const name = pin.package ?? '';
  try {
    const doc = await getJson(opts.fetch, npmDocUrl(opts.registry, name), opts.timeoutMs ?? 10000);
    const tags = isObject(doc?.['dist-tags']) ? doc['dist-tags'] : {};
    let version = pin.version ?? '';
    let note: string | undefined;
    if (!EXACT.test(version)) {
      const tag = version && /^[A-Za-z][\w.-]*$/.test(version) ? version : 'latest';
      if (version && tag === 'latest' && version !== 'latest') note = `range "${version}" checked as the latest version`;
      version = String(tags[tag] ?? '');
      if (!version) return { package: name, error: `no dist-tag "${tag}"` };
    }
    const published = isObject(doc?.time) ? doc.time[version] : undefined;
    if (typeof published !== 'string') return { package: name, version, error: 'registry gave no publish time for this version' };
    return { package: name, version, published, note };
  } catch (e: any) {
    return { package: name, error: e?.name === 'AbortError' ? 'timed out' : String(e?.message ?? e) };
  }
}

/** Upload time of the PyPI release a launch resolves to (the earliest file of that release). */
export async function pypiPublishTime(pin: PinInfo, opts: { fetch: FetchLike; pypi: string; timeoutMs?: number }): Promise<AgeResult> {
  const name = pin.package ?? '';
  const exact = pin.status === 'pinned' && pin.version && !/[<>=~!*]/.test(pin.version) ? pin.version : '';
  const base = opts.pypi.replace(/\/+$/, '');
  try {
    const doc = await getJson(opts.fetch, exact ? `${base}/pypi/${encodeURIComponent(name)}/${encodeURIComponent(exact)}/json` : `${base}/pypi/${encodeURIComponent(name)}/json`, opts.timeoutMs ?? 10000);
    const version = exact || String(doc?.info?.version ?? '');
    const urls: any[] = Array.isArray(doc?.urls) ? doc.urls : [];
    const times = urls.map(u => u?.upload_time_iso_8601 ?? u?.upload_time).filter((t: any) => typeof t === 'string').sort();
    if (!times.length) return { package: name, version, error: 'PyPI gave no upload time for this version' };
    return { package: name, version, published: times[0], note: exact ? undefined : 'no version pinned: checked the latest release' };
  } catch (e: any) {
    return { package: name, error: e?.name === 'AbortError' ? 'timed out' : String(e?.message ?? e) };
  }
}

export async function lookupAge(pin: PinInfo, opts: { fetch: FetchLike; registry: string; pypi: string }): Promise<AgeResult | undefined> {
  if (pin.runner === 'npm' && pin.package) return npmPublishTime(pin, opts);
  if (pin.runner === 'pypi' && pin.package) return pypiPublishTime(pin, opts);
  return undefined;
}
