// Human, JSON and summary output. Never prints a secret value: only masks.
import { relative, sep } from 'node:path';
import { KINDS, confidenceRank } from './detect.js';
import { VERSION } from './version.js';
export function paint(on) {
    const w = (c) => (s) => (on ? `\x1b[${c}m${s}\x1b[0m` : s);
    return { red: w('31'), yellow: w('33'), green: w('32'), cyan: w('36'), dim: w('2'), bold: w('1'), magenta: w('35') };
}
export function displayPath(file, cwd, home) {
    const rel = relative(cwd, file);
    if (rel && !rel.startsWith('..') && !rel.startsWith(sep) && !/^[A-Za-z]:/.test(rel))
        return rel.split(sep).join('/');
    if (home && (file === home || file.startsWith(home + sep)))
        return '~' + file.slice(home.length).split(sep).join('/');
    return file;
}
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export function summarize(all, includeLow) {
    const shown = includeLow ? all : all.filter(f => f.confidence !== 'low');
    const values = new Set(shown.map(f => f.value));
    const places = new Set(shown.map(f => f.file));
    const trackedFiles = new Set(shown.filter(f => f.gitTracked).map(f => f.file));
    const inHistory = new Set(shown.filter(f => f.scope === 'git-history').map(f => f.value)).size;
    const byConfidence = { high: 0, medium: 0, low: 0 };
    for (const f of all)
        byConfidence[f.confidence]++;
    const hiddenLow = includeLow ? 0 : all.length - shown.length;
    let line = shown.length
        ? `Found ${plural(values.size, 'secret')} in ${plural(places.size, 'place')}`
        : 'No secrets found';
    const extras = [];
    if (trackedFiles.size)
        extras.push(`${trackedFiles.size} ${trackedFiles.size === 1 ? 'file is' : 'files are'} tracked by git`);
    if (inHistory)
        extras.push(`${inHistory} in git history`);
    if (extras.length)
        line += ` (${extras.join(', ')})`;
    return { secrets: values.size, places: places.size, findings: shown.length, tracked: trackedFiles.size, inHistory, byConfidence, hiddenLow, line };
}
const CONF_LABEL = { high: 'HIGH', medium: 'MED ', low: 'LOW ' };
export function renderHuman(r, p) {
    const out = [];
    const s = summarize(r.findings, r.includeLow);
    const shown = r.includeLow ? r.findings : r.findings.filter(f => f.confidence !== 'low');
    out.push(p.bold(shown.length ? p.red(s.line) : r.skippedBackups?.length
        ? p.yellow(`No findings in scanned files; ${r.skippedBackups.length} skipped recovery copies may still hold secrets.`)
        : p.green(s.line)));
    const agents = r.agentsSeen.length ? ` (${r.agentsSeen.join(', ')})` : '';
    out.push(p.dim(`Scanned ${plural(r.stats.files, 'file')}${agents}, ${r.stats.lines.toLocaleString('en-US')} transcript lines.`));
    if (!r.includeLow)
        out.push(p.dim(`${plural(s.hiddenLow, 'low-confidence match', 'low-confidence matches')} held back; add --all to see ${s.hiddenLow === 1 ? 'it' : 'them'}.`));
    if (r.historyNote)
        out.push(p.dim(r.historyNote));
    out.push('');
    const groups = new Map();
    for (const f of shown) {
        const key = `${f.scope}\u0000${f.file}`;
        if (!groups.has(key))
            groups.set(key, []);
        groups.get(key).push(f);
    }
    const groupRank = (list) => Math.max(...list.map(f => confidenceRank(f.confidence)));
    const orderedGroups = [...groups.entries()].sort(([aKey, a], [bKey, b]) => groupRank(b) - groupRank(a) || (Math.min(...a.map(f => f.line ?? 0)) - Math.min(...b.map(f => f.line ?? 0))) || aKey.localeCompare(bKey));
    let g = 0;
    for (const [, list] of orderedGroups) {
        if (g++ >= r.maxFiles) {
            out.push(p.dim(`… and ${groups.size - r.maxFiles} more places. Use --all or --json to see everything.`));
            out.push('');
            break;
        }
        const f0 = list[0];
        const where = displayPath(f0.file, r.cwd, r.home);
        const flags = [];
        if (f0.gitTracked)
            flags.push(p.red(p.bold('tracked by git')));
        if (f0.scope === 'git-history')
            flags.push(p.red('in git history'));
        out.push(`${p.bold(where)}  ${p.dim(f0.source)}${flags.length ? '  ' + flags.join('  ') : ''}`);
        const sorted = [...list].sort((a, b) => confidenceRank(b.confidence) - confidenceRank(a.confidence) || (a.line ?? 0) - (b.line ?? 0));
        for (const f of sorted.slice(0, r.perFile)) {
            const c = f.confidence === 'high' ? p.red(CONF_LABEL.high) : f.confidence === 'medium' ? p.yellow(CONF_LABEL.medium) : p.dim(CONF_LABEL.low);
            const loc = [f.location];
            if (f.sessionId && f.scope === 'user' && /transcript|session/i.test(f.source))
                loc.push(`session ${f.sessionId.slice(0, 8)}`);
            if (f.occurrences > 1)
                loc.push(`seen ${f.occurrences}x`);
            out.push(`  ${c}  ${KINDS[f.kind]?.title ?? f.kind}  ${p.dim(loc.join(', '))}`);
            out.push(`        ${p.cyan(f.snippet)}`);
        }
        if (sorted.length > r.perFile)
            out.push(p.dim(`        … ${sorted.length - r.perFile} more here (--all)`));
        out.push('');
    }
    if (shown.length) {
        out.push(p.bold('What to do'));
        let n = 1;
        out.push(`  ${n++}. Rotate every secret above: revoke it and make a new one. Deleting it does not un-leak it.`);
        const tracked = [...new Set(shown.filter(f => f.gitTracked).map(f => displayPath(f.file, r.cwd, r.home)))];
        if (tracked.length)
            out.push(`  ${n++}. Stop tracking: git rm --cached ${tracked.join(' ')}, then add ${tracked.length === 1 ? 'it' : 'them'} to .gitignore.\n     Older commits keep it: check them with --git-history.`);
        if (shown.some(f => f.scope === 'git-history'))
            out.push(`  ${n++}. Git history keeps secrets until you rewrite it (git filter-repo); rotating them is what protects you.`);
        const backups = [...new Set(shown.filter(f => /^Backup left by redact/.test(f.source)).map(f => displayPath(f.file, r.cwd, r.home)))];
        if (backups.length)
            out.push(`  ${n++}. Delete the .bak ${backups.length === 1 ? 'copy' : 'copies'} that redact left once you have checked the result (${backups.length} file${backups.length === 1 ? '' : 's'}).`);
        if (shown.some(f => f.scope !== 'git-history' && !/MCP|config|^Backup/i.test(f.source)))
            out.push(`  ${n++}. Clean local rules and transcripts: npx agent-secret-scan@0.1.0 redact --dry-run, then without --dry-run (plugin: /agent-secret-scan:secret-scan).`);
        if (shown.some(f => /MCP|config/i.test(f.source)))
            out.push(`  ${n++}. MCP configs: reference an env var instead of the token, e.g. "GITHUB_TOKEN": "\${GITHUB_TOKEN}".`);
        out.push(`  ${n++}. Next time, use env vars, and don't pick "Yes, and don't ask again" for a command with a\n     password in it: Claude Code saves that exact command in .claude/settings.local.json.`);
        out.push('');
    }
    for (const note of r.notes)
        out.push(p.dim(note));
    if (r.stats.skipped.length)
        out.push(p.dim(`Skipped ${plural(r.stats.skipped.length, 'file')}: ${r.stats.skipped.slice(0, 3).map(s => `${displayPath(s.file, r.cwd, r.home)} (${s.reason})`).join('; ')}${r.stats.skipped.length > 3 ? '; …' : ''}`));
    return out.join('\n').replace(/\n+$/, '') + '\n';
}
export function toJson(r) {
    const s = summarize(r.findings, r.includeLow);
    const shown = r.includeLow ? r.findings : r.findings.filter(f => f.confidence !== 'low');
    return {
        tool: 'agent-secret-scan',
        version: VERSION,
        summary: { line: s.line, secrets: s.secrets, places: s.places, findings: s.findings, trackedFiles: s.tracked, inGitHistory: s.inHistory, byConfidence: s.byConfidence, hiddenLowConfidence: s.hiddenLow },
        scanned: { files: r.stats.files, transcriptLines: r.stats.lines, bytes: r.stats.bytes, skipped: r.stats.skipped.map(x => ({ file: displayPath(x.file, r.cwd, r.home), reason: x.reason })) },
        notes: r.notes,
        skippedBackups: r.skippedBackups ?? [],
        findings: shown.map(({ value: _v, ...f }) => ({ ...f, title: KINDS[f.kind]?.title ?? f.kind, file: displayPath(f.file, r.cwd, r.home), path: f.file })),
    };
}
