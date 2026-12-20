import { createHash, randomUUID } from 'node:crypto';
import { basename, join, resolve } from 'node:path';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, realpathSync, openSync, readSync, closeSync, unlinkSync, renameSync } from 'node:fs';
import { compactCall } from './suggest.js';
import { parseFile, projectFolderName, transcriptFiles } from './transcript.js';
import { VERSION } from './version.js';
const SCHEMA = 2;
const prefix = 'prd-aggregate-';
const hash = (s) => createHash('sha256').update(s).digest('hex');
function digest(file, limit) {
    const fd = openSync(file, 'r');
    const h = createHash('sha256');
    const buf = Buffer.allocUnsafe(65536);
    try {
        for (let offset = 0; offset < limit;) {
            const n = readSync(fd, buf, 0, Math.min(buf.length, limit - offset), offset);
            if (!n)
                break;
            h.update(buf.subarray(0, n));
            offset += n;
        }
        return h.digest('hex');
    }
    finally {
        closeSync(fd);
    }
}
function endsWithNewline(file, size) {
    if (!size)
        return true;
    const fd = openSync(file, 'r');
    const b = Buffer.alloc(1);
    try {
        return readSync(fd, b, 0, 1, size - 1) === 1 && b[0] === 10;
    }
    finally {
        closeSync(fd);
    }
}
function empty() { return { files: 0, lines: 0, badLines: 0, calls: [], projectDirs: [], unknownEntries: 0, duplicates: 0, unreadableFiles: 0 }; }
/** Explicit opt-in storage. Cached contributions contain no raw tool inputs or examples. */
export function scanCached(opts, engine) {
    const result = Object.assign(empty(), { cache: { hits: 0, appended: 0, rebuilt: 0 } });
    const root = join(opts.claudeDir, 'projects');
    const cutoff = (opts.now ?? Date.now()) - opts.days * 86400000;
    // Date bucket bounds cache reuse; timestamps are still filtered at readout below.
    const options = hash(JSON.stringify({ schema: SCHEMA, version: VERSION, mode: engine.mode, rules: engine.settings.rules, dirs: engine.settings.additionalDirectories, deny: engine.settings.denyInsteadOfPrompting, cwd: opts.cwd, days: opts.days }));
    mkdirSync(opts.cacheDir, { recursive: true });
    const seen = new Map();
    opts.progress?.(0, 0);
    let projects;
    try {
        projects = readdirSync(root, { withFileTypes: true });
    }
    catch {
        return result;
    }
    for (const project of projects) {
        if (!project.isDirectory() || project.isSymbolicLink() || (!opts.allProjects && project.name !== projectFolderName(opts.cwd)))
            continue;
        const projectDir = join(root, project.name);
        result.projectDirs.push(projectDir);
        for (const file of transcriptFiles(projectDir)) {
            const before = statSync(file);
            if (before.mtimeMs < cutoff)
                continue;
            const canonical = realpathSync.native(file);
            const cacheFile = join(opts.cacheDir, prefix + hash(canonical) + '.json');
            let old;
            try {
                const parsed = JSON.parse(readFileSync(cacheFile, 'utf8'));
                if (parsed.schema === SCHEMA && parsed.version === VERSION && parsed.options === options && parsed.path === canonical && Array.isArray(parsed.result?.calls))
                    old = parsed;
            }
            catch { /* corrupt cache is rebuilt from source */ }
            let data;
            let mode;
            const sameIdentity = old && old.inode === before.ino && old.birth === before.birthtimeMs;
            if (sameIdentity && old.size === before.size && old.mtime === before.mtimeMs) {
                data = old.result;
                mode = old.mode;
                result.cache.hits++;
            }
            else {
                const append = sameIdentity && old.newline && old.size < before.size && old.digest === digest(file, old.size);
                data = append ? old.result : empty();
                // Read all historical entries for mode continuity, filter dates only when merging.
                const state = parseFile(file, basename(file, '.jsonl'), 0, data, append ? old.size : 0, append ? old.mode : undefined);
                mode = state.mode;
                data.calls = data.calls.map(call => compactCall(engine, call));
                const after = statSync(file);
                // A concurrently changing file must not be committed as a coherent cache snapshot.
                if (after.size === before.size && after.mtimeMs === before.mtimeMs) {
                    const cache = { schema: SCHEMA, version: VERSION, options, path: canonical, size: after.size, mtime: after.mtimeMs, birth: after.birthtimeMs, inode: after.ino,
                        digest: digest(file, after.size), newline: endsWithNewline(file, after.size), mode, result: data };
                    const temporary = cacheFile + '.' + randomUUID() + '.tmp';
                    try {
                        writeFileSync(temporary, JSON.stringify(cache), { flag: 'wx', mode: 0o600 });
                        renameSync(temporary, cacheFile);
                    }
                    finally {
                        try {
                            unlinkSync(temporary);
                        }
                        catch { /* renamed or already removed */ }
                    }
                }
                if (append)
                    result.cache.appended++;
                else
                    result.cache.rebuilt++;
            }
            result.files++;
            result.lines += data.lines;
            result.badLines += data.badLines;
            result.unknownEntries += data.unknownEntries ?? 0;
            result.duplicates += data.duplicates ?? 0;
            result.unreadableFiles += data.unreadableFiles ?? 0;
            for (const call of data.calls) {
                if (call.timestamp && Date.parse(call.timestamp) < cutoff)
                    continue;
                const prior = seen.get(call.id);
                if (prior) {
                    result.duplicates++;
                    if (call.refusalKind) {
                        prior.refusalKind = call.refusalKind;
                        prior.denied ||= call.denied;
                        prior.rejected ||= call.rejected;
                    }
                }
                else {
                    seen.set(call.id, call);
                    result.calls.push(call);
                }
            }
            opts.progress?.(result.files, result.lines);
        }
    }
    return result;
}
export function clearCache(dir) {
    const root = resolve(dir);
    let removed = 0;
    let entries;
    try {
        entries = readdirSync(root, { withFileTypes: true });
    }
    catch {
        return 0;
    }
    for (const entry of entries) {
        if (!entry.isFile() || !new RegExp('^' + prefix + '[a-f0-9]{64}\\.json$').test(entry.name))
            continue;
        const path = join(root, entry.name);
        let payload;
        try {
            payload = JSON.parse(readFileSync(path, 'utf8'));
        }
        catch {
            continue;
        }
        if (![1, SCHEMA].includes(payload.schema) || !payload.result || typeof payload.path !== 'string')
            continue;
        unlinkSync(path);
        removed++;
    }
    return removed;
}
