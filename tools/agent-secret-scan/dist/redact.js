// `redact`: replaces secret values with [REDACTED:kind] in permission rules (Claude Code and Cursor
// settings), Codex .rules files and transcript / history JSONL files. Writes a .bak copy first,
// keeps JSON and JSONL valid, and never touches MCP configs (that would break the server).
import { createReadStream, createWriteStream, copyFileSync, existsSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync, chmodSync, openSync, readSync, closeSync, truncateSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { fileDigest } from './recovery.js';
const RULE_FILE = /(^|[\\/])(settings(\.local)?\.json|cli-config\.json|cli\.json)$/;
/** Which files `redact` will change, and how. */
export function redactMode(src) {
    if (src.compressed || /\.bak(\.\d+)?$/.test(src.path))
        return null;
    if (src.format === 'jsonl')
        return 'jsonl';
    if (src.format === 'rules')
        return 'codex-rules';
    if (src.format === 'json' && RULE_FILE.test(src.path) && (src.agent === 'claude' || src.agent === 'cursor'))
        return 'rules';
    return null;
}
/** Only permission rules are redacted in settings files; env values and other keys stay (changing them breaks setups). */
export function isRedactableFinding(f, mode) {
    if (!mode || f.scope === 'git-history')
        return false;
    if (mode === 'rules')
        return !!f.field && /^(permissions\.(allow|ask|deny)|allowedTools)\[\d+\]/.test(f.field);
    return true;
}
export const placeholder = (kind) => `[REDACTED:${kind}]`;
function containsSecretForm(s, value) {
    if (!value)
        return false;
    if (s.includes(value))
        return true;
    const escaped = JSON.stringify(value).slice(1, -1);
    if (escaped && s.includes(escaped))
        return true;
    // This is only an unresolved-value check for malformed JSONL. Valid JSON is
    // parsed below, so its escape spelling is normalized by JSON.parse first.
    const unicodeDecoded = s.replace(/\\u([0-9a-fA-F]{4})/g, (_match, hex) => String.fromCharCode(parseInt(hex, 16)));
    return unicodeDecoded.includes(value);
}
function containsAnySecretForm(s, secrets) {
    return secrets.some(([value]) => containsSecretForm(s, value));
}
function replaceIn(s, secrets) {
    let n = 0;
    for (const [value, kind] of secrets) {
        for (const form of new Set([value, JSON.stringify(value).slice(1, -1)])) {
            if (!form || !s.includes(form))
                continue;
            const parts = s.split(form);
            n += parts.length - 1;
            s = parts.join(placeholder(kind));
        }
    }
    return [s, n];
}
function replaceDeep(v, secrets, counter) {
    if (typeof v === 'string') {
        // Match the scanner's JSON-document strings while preserving their string
        // type and unchanged bytes when no nested value needs replacement.
        if (/^\s*[{[]/.test(v) && v.length < 2_000_000) {
            let nested;
            try {
                nested = JSON.parse(v);
            }
            catch { /* ordinary string, handled below */ }
            if (nested && typeof nested === 'object') {
                const before = counter.n;
                const replaced = replaceDeep(nested, secrets, counter);
                return counter.n > before ? JSON.stringify(replaced) : v;
            }
        }
        const [s, n] = replaceIn(v, secrets);
        counter.n += n;
        return s;
    }
    if (Array.isArray(v))
        return v.map(x => replaceDeep(x, secrets, counter));
    if (v && typeof v === 'object') {
        const out = Object.create(null);
        for (const [k, x] of Object.entries(v))
            out[k] = replaceDeep(x, secrets, counter);
        return out;
    }
    return v;
}
function backupPath(file) {
    let p = `${file}.bak`;
    for (let i = 1; existsSync(p); i++)
        p = `${file}.bak.${i}`;
    return p;
}
// On Windows another process (antivirus, indexer, editor) can briefly hold the target open, which
// makes the rename fail with EPERM/EACCES/EBUSY. Retry those with a short bounded backoff
// (10 tries, about 2 s in total); anything else, or the last failure, is thrown to the caller.
const RENAME_RETRY_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);
const RENAME_TRIES = 10;
const RENAME_DELAY_MS = [50, 100, 150, 200, 250, 300, 300, 300, 300];
function sleepSync(ms) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}
function writeAtomic(file, tmp, o) {
    const rename = o.rename ?? renameSync, sleep = o.sleep ?? sleepSync;
    try {
        chmodSync(tmp, statSync(file).mode & 0o777);
    }
    catch { /* best effort */ }
    try {
        for (let i = 1;; i++) {
            try {
                rename(tmp, file);
                return;
            }
            catch (e) {
                const code = e?.code;
                if (i >= RENAME_TRIES || !code || !RENAME_RETRY_CODES.has(code))
                    throw e;
                sleep(RENAME_DELAY_MS[i - 1]);
            }
        }
    }
    catch (e) {
        // never leave the half-written temp file behind; the original is untouched
        try {
            unlinkSync(tmp);
        }
        catch { /* already gone */ }
        throw e;
    }
}
export async function redactFile(file, mode, secrets, o) {
    const change = { file, mode, replacements: 0, lines: [], written: false };
    if (o.expectedHash && fileDigest(file) !== o.expectedHash) {
        change.error = true;
        change.skipped = 'File changed since preview; nothing written';
        return change;
    }
    // longest first, so a value that contains another is replaced whole
    secrets = [...secrets].sort((a, b) => b[0].length - a[0].length);
    if (mode === 'jsonl' && !o.force) {
        const age = (o.now ?? Date.now()) - statSync(file).mtimeMs;
        if (age < 120_000) {
            change.skipped = 'changed in the last 2 minutes (a session may still be writing it); close the session or use --force';
            return change;
        }
    }
    const tmp = `${file}.agent-secret-scan.tmp`;
    if (mode === 'jsonl') {
        const out = o.dryRun ? null : createWriteStream(tmp, { encoding: 'utf8' });
        let n = 0;
        const rl = createInterface({ input: createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
        for await (const line of rl) {
            n++;
            let next = line;
            if (o.historyProject) {
                let record;
                try {
                    record = JSON.parse(line);
                }
                catch {
                    record = undefined;
                }
                if (typeof record?.project !== 'string' || resolve(record.project) !== resolve(o.historyProject)) {
                    if (out && !out.write(line + '\n'))
                        await new Promise(r => out.once('drain', () => r()));
                    continue;
                }
            }
            try {
                // Parse every valid JSONL record. The raw spelling may use a short or
                // full Unicode escape for a detected value, while the parsed value is
                // still the same string that must be redacted.
                const counter = { n: 0 };
                next = JSON.stringify(replaceDeep(JSON.parse(line), secrets, counter));
                JSON.parse(next);
                if (counter.n) {
                    change.replacements += counter.n;
                    change.lines.push(n);
                }
                else
                    next = line;
            }
            catch {
                // Not JSON: replace only literal or ordinary JSON-escaped forms. Never
                // blindly rewrite Unicode escape sequences in malformed input.
                const safe = secrets.filter(([v]) => JSON.stringify(v).slice(1, -1) === v);
                const [s, c] = replaceIn(line, safe);
                if (c) {
                    next = s;
                    change.replacements += c;
                    change.lines.push(n);
                }
            }
            if (containsAnySecretForm(next, secrets)) {
                (change.unredactedLines ??= []).push(n);
                change.error = true;
            }
            if (out && !out.write(next + '\n'))
                await new Promise(r => out.once('drain', () => r()));
        }
        if (out)
            await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
        // keep the file's own ending: the readline loop always adds "\n"
        if (out) {
            const size = statSync(file).size, last = Buffer.alloc(1), fd = openSync(file, 'r');
            try {
                if (size)
                    readSync(fd, last, 0, 1, size - 1);
            }
            finally {
                closeSync(fd);
            }
            if (size && last[0] !== 10)
                truncateSync(tmp, Math.max(0, statSync(tmp).size - 1));
        }
        if (o.dryRun || !change.replacements) {
            if (out)
                unlinkSync(tmp);
            return change;
        }
    }
    else {
        const text = readFileSync(file, 'utf8');
        let next = text;
        if (mode === 'rules') {
            const obj = JSON.parse(text);
            const counter = { n: 0 };
            for (const holder of [obj?.permissions, obj]) {
                if (!holder || typeof holder !== 'object')
                    continue;
                for (const key of holder === obj ? ['allowedTools'] : ['allow', 'ask', 'deny']) {
                    if (!Array.isArray(holder[key]))
                        continue;
                    holder[key] = holder[key].map((r, i) => {
                        if (typeof r !== 'string')
                            return r;
                        const [s, c] = replaceIn(r, secrets);
                        if (c) {
                            counter.n += c;
                            change.lines.push(i + 1);
                        }
                        return s;
                    });
                }
            }
            change.replacements = counter.n;
            const indent = /\n(\t| +)"/.exec(text)?.[1] ?? '  ';
            next = JSON.stringify(obj, null, indent) + (text.endsWith('\n') ? '\n' : '');
            JSON.parse(next);
        }
        else {
            const lines = text.split('\n');
            lines.forEach((l, i) => {
                const [s, c] = replaceIn(l, secrets);
                if (c) {
                    lines[i] = s;
                    change.replacements += c;
                    change.lines.push(i + 1);
                }
            });
            next = lines.join('\n');
        }
        if (o.dryRun || !change.replacements)
            return change;
        writeFileSync(tmp, next, 'utf8');
    }
    try {
        if (o.expectedHash && fileDigest(file) !== o.expectedHash)
            throw new Error('File changed since preview');
        if (o.backup) {
            const path = o.backupFile ?? backupPath(file);
            copyFileSync(file, path);
            change.backup = path;
        }
        if (o.expectedHash && fileDigest(file) !== o.expectedHash)
            throw new Error('File changed during backup');
        writeAtomic(file, tmp, o);
    }
    catch (e) {
        try {
            unlinkSync(tmp);
        }
        catch { /* already removed */ }
        if (!change.backup)
            throw e;
        change.error = true;
        change.skipped = 'Write failed; original left unchanged. Use the recovery copy below if one was created.';
        return change;
    }
    change.written = true;
    return change;
}
export function describeMode(mode) {
    return mode === 'rules' ? 'permission rules' : mode === 'jsonl' ? 'transcript lines' : 'Codex rules';
}
