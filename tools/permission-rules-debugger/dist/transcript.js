import { readdirSync, statSync, existsSync, openSync, readSync, closeSync } from 'node:fs';
import { join, basename } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
/** Claude Code's folder name for a project path. */
export function projectFolderName(cwd) {
    return cwd.replace(/[^A-Za-z0-9]/g, '-');
}
const REJECT_RE = /doesn't want to proceed with this tool use|tool use was rejected|user rejected|The user denied/i;
const DENY_RE = /Permission to use \S+ (?:with command .* )?has been denied|denied by your permission settings|matches a deny rule|blocked by permission/i;
export function scanTranscripts(opts) {
    const root = join(opts.claudeDir, 'projects');
    const res = { files: 0, lines: 0, badLines: 0, calls: [], projectDirs: [], unknownEntries: 0, duplicates: 0, unreadableFiles: 0, progress: opts.progress };
    opts.progress?.(0, 0);
    if (!existsSync(root))
        return res;
    const cutoff = (opts.now ?? Date.now()) - opts.days * 86400_000;
    const want = projectFolderName(opts.cwd);
    let dirs;
    try {
        dirs = readdirSync(root);
    }
    catch {
        return res;
    }
    for (const d of dirs) {
        if (!opts.allProjects && d !== want)
            continue;
        const dir = join(root, d);
        try {
            if (!statSync(dir).isDirectory())
                continue;
        }
        catch {
            continue;
        }
        res.projectDirs.push(dir);
        for (const f of transcriptFiles(dir)) {
            try {
                if (statSync(f).mtimeMs < cutoff)
                    continue;
            }
            catch {
                continue;
            }
            res.files++;
            parseFile(f, basename(f, '.jsonl'), cutoff, res);
            opts.progress?.(res.files, res.lines);
        }
    }
    return res;
}
/** Only project/session/subagents depth; never follow links into another tree. */
export function* transcriptFiles(root, depth = 0) {
    let entries;
    try {
        entries = readdirSync(root, { withFileTypes: true });
    }
    catch {
        return;
    }
    for (const entry of entries) {
        if (entry.isSymbolicLink())
            continue;
        const path = join(root, entry.name);
        if (entry.isFile() && entry.name.endsWith('.jsonl'))
            yield path;
        else if (entry.isDirectory() && depth < 2)
            yield* transcriptFiles(path, depth + 1);
    }
}
const indexes = new WeakMap();
const knownTypes = new Set(['user', 'assistant', 'system', 'summary', 'progress', 'queue-operation', 'file-history-snapshot', 'last-prompt', 'custom-title']);
const modes = new Set(['default', 'acceptEdits', 'plan', 'dontAsk', 'auto', 'bypassPermissions']);
/** Bounded-memory line iterator; no whole transcript read or split. */
export function* jsonLines(file, offset = 0) {
    const fd = openSync(file, 'r');
    const decoder = new StringDecoder('utf8');
    const buffer = Buffer.allocUnsafe(64 * 1024);
    let pending = '';
    let position = offset;
    try {
        for (;;) {
            const n = readSync(fd, buffer, 0, buffer.length, position);
            if (!n)
                break;
            position += n;
            pending += decoder.write(buffer.subarray(0, n));
            let start = 0;
            let end;
            while ((end = pending.indexOf('\n', start)) >= 0) {
                yield pending.slice(start, end);
                start = end + 1;
            }
            pending = pending.slice(start);
        }
        pending += decoder.end();
        if (pending.trim())
            yield pending;
    }
    finally {
        closeSync(fd);
    }
}
export function parseFile(file, session, cutoff, res, offset = 0, initialMode) {
    let byId = indexes.get(res);
    if (!byId) {
        byId = new Map(res.calls.map(c => [c.id, c]));
        indexes.set(res, byId);
    }
    let mode = initialMode;
    try {
        for (const line of jsonLines(file, offset)) {
            if (!line.trim())
                continue;
            res.lines++;
            let obj;
            try {
                obj = JSON.parse(line);
            }
            catch {
                res.badLines++;
                continue;
            }
            if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
                res.unknownEntries = (res.unknownEntries ?? 0) + 1;
                continue;
            }
            if (!knownTypes.has(obj.type))
                res.unknownEntries = (res.unknownEntries ?? 0) + 1;
            const recordedMode = obj.permissionMode ?? obj.permission_mode;
            if (modes.has(recordedMode))
                mode = recordedMode;
            const content = obj?.message?.content;
            if (!Array.isArray(content))
                continue;
            if (obj.timestamp && Date.parse(obj.timestamp) < cutoff)
                continue;
            for (const b of content) {
                if (!b || typeof b !== 'object')
                    continue;
                if (b.type === 'tool_use' && typeof b.name === 'string') {
                    const id = typeof b.id === 'string' && b.id ? b.id : `${session}:${res.lines}`;
                    if (byId.has(id)) {
                        res.duplicates = (res.duplicates ?? 0) + 1;
                        continue;
                    }
                    const call = { id, name: b.name, input: b.input ?? {}, timestamp: obj.timestamp, cwd: obj.cwd, session, rejected: false, denied: false, mode };
                    byId.set(call.id, call);
                    res.calls.push(call);
                }
                else if (b.type === 'tool_result') {
                    const call = byId.get(String(b.tool_use_id ?? ''));
                    if (!call)
                        continue;
                    const t = resultText(b.content) + ' ' + (typeof obj.toolUseResult === 'string' ? obj.toolUseResult : '');
                    if (DENY_RE.test(t)) {
                        call.denied = true;
                        call.refusalKind = /denied by your permission settings|matches a deny rule/i.test(t) ? 'explicit deny' : call.mode === 'dontAsk' ? 'unattended refusal' : 'unknown refusal';
                    }
                    else if (b.is_error && REJECT_RE.test(t)) {
                        call.rejected = true;
                        call.refusalKind = 'user rejection';
                    }
                    else if (b.is_error && /hook.*(?:denied|blocked)|(?:denied|blocked).*hook/i.test(t)) {
                        call.denied = true;
                        call.refusalKind = 'hook decision';
                    }
                    else if (b.is_error)
                        call.refusalKind = 'execution failure';
                }
            }
            if (res.lines % 5000 === 0)
                res.progress?.(res.files, res.lines);
        }
    }
    catch {
        res.unreadableFiles = (res.unreadableFiles ?? 0) + 1;
    }
    return { mode };
}
function resultText(c) {
    if (typeof c === 'string')
        return c.slice(0, 2000);
    if (Array.isArray(c))
        return c.map(x => (typeof x?.text === 'string' ? x.text : '')).join(' ').slice(0, 2000);
    return '';
}
