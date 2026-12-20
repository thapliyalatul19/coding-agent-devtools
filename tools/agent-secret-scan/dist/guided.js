import { execFileSync } from 'node:child_process';
import { lstatSync, realpathSync, readFileSync, existsSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { runScan } from './main.js';
import { isRedactableFinding, redactFile, redactMode } from './redact.js';
import { CleanupRefusal, digest, fileDigest, persistRecovery, readRecovery, recover, startRecovery } from './recovery.js';
/** Root aliases (including system ancestors) are allowed; links below a selected root are not. */
function selectedPathGuard(cwd, home, env) {
    const comparable = (path) => process.platform === 'win32' ? path.toLowerCase() : path;
    const within = (root, file) => {
        const rel = relative(root, file);
        return !isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + sep);
    };
    const cache = new Map();
    const boundary = (path) => {
        path = resolve(path);
        if (!cache.has(path))
            cache.set(path, { path, real: realpathSync(path) });
        return cache.get(path);
    };
    // Prefer the project boundary so a broader home/config root cannot hide a project link escape.
    const roots = [boundary(cwd)];
    for (const path of [env.CLAUDE_CONFIG_DIR, env.CODEX_HOME, home]) {
        if (path && existsSync(path))
            roots.push(boundary(path));
    }
    return file => {
        file = resolve(file);
        // An explicitly selected external log/include is anchored at its own containing directory.
        const root = roots.find(root => within(root.path, file) || within(root.real, file)) ?? boundary(dirname(file));
        const rel = relative(within(root.path, file) ? root.path : root.real, file);
        let selected = root.real;
        for (const part of rel.split(sep).filter(Boolean)) {
            selected = join(selected, part);
            if (lstatSync(selected).isSymbolicLink())
                throw new CleanupRefusal('A selected path traverses a symbolic link; use its real path or exclude it and preview again');
        }
        if (comparable(realpathSync(file)) !== comparable(selected))
            throw new CleanupRefusal('A selected path changed its resolved location; run preview again using its real path');
    };
}
export async function guided(o, io, env) {
    try {
        if (o.cmd === 'recover') {
            if (!o.runDirectory)
                throw new CleanupRefusal('recover needs --run <directory>');
            if (!o.recoveryAction) {
                const run = readRecovery(o.runDirectory);
                io.out(run.entries.map((e, id) => `${id}: ${e.file}\n  backup: ${e.backup}${e.deleted ? ' (deleted)' : ''}`).join('\n') + '\nChoices: Keep for now, Restore original, Delete this backup.\n');
            }
            else
                io.out(recover(o.runDirectory, o.backupId ?? -1, o.recoveryAction, !!o.yes) + '\n');
            return 0;
        }
        const guardPath = selectedPathGuard(o.cwd, o.home, env);
        const scope = o.cleanupScope ?? 'project-files';
        let onlyFiles;
        let stagedContents;
        const lineEndingOnly = [];
        if (scope === 'log') {
            if (!o.logFile)
                throw new CleanupRefusal('Log scope needs --log <file>');
            onlyFiles = [resolve(o.cwd, o.logFile)];
        }
        else if (scope === 'staged') {
            const names = execFileSync('git', ['-C', o.cwd, 'diff', '--cached', '--name-only', '--diff-filter=ACM', '-z'], { encoding: 'utf8', windowsHide: true }).split('\0').filter(Boolean);
            onlyFiles = names.map(n => resolve(o.cwd, n));
            stagedContents = new Map();
            for (const name of names) {
                const staged = execFileSync('git', ['-C', o.cwd, 'show', ':' + name], { windowsHide: true });
                const file = resolve(o.cwd, name), working = readFileSync(file);
                const normalized = (bytes) => bytes.toString('latin1').replace(/\r\n/g, '\n');
                if (!staged.equals(working)) {
                    if (normalized(staged) !== normalized(working))
                        throw new CleanupRefusal(`${file}: staged copy differs from your working copy; stage the intended content again, then run preview. Nothing changed.`);
                    lineEndingOnly.push(file);
                }
                stagedContents.set(file, staged);
            }
        }
        else if (scope !== 'project-files')
            throw new CleanupRefusal('Choose staged, log or project-files scope');
        const scanOpts = { ...o, cmd: 'scan', noHome: true, projectOnly: true, onlyFiles, include: onlyFiles ?? o.include, gitHistory: false };
        const res = await runScan(scanOpts, env, undefined, stagedContents);
        for (const file of lineEndingOnly)
            io.err(`${file}: line endings only; scanning the staged index blob.\n`);
        if (!o.backup)
            io.err("Warning: --no-backup means no recovery copy will be created. Keep your own copy before applying.\n");
        const excluded = new Set((o.exclude ?? []).map(p => resolve(o.cwd, p)));
        const targets = [];
        const skipped = [], manual = new Set();
        for (const source of res.sources) {
            if (excluded.has(source.path)) {
                skipped.push(source.path);
                continue;
            }
            guardPath(source.path);
            const mode = redactMode(source);
            const findings = res.findings.filter(f => f.file === source.path && (o.all || f.confidence !== 'low'));
            const secrets = new Map();
            for (const f of findings) {
                if (isRedactableFinding(f, mode))
                    secrets.set(f.value, f.kind);
                else
                    manual.add(source.path);
            }
            const hash = fileDigest(source.path);
            const preview = mode && secrets.size ? await redactFile(source.path, mode, [...secrets], { dryRun: true, backup: false, force: o.force }) : undefined;
            targets.push({ source, mode, secrets, hash, preview });
        }
        const entries = targets.map(t => ({ file: t.source.path, hash: t.hash, edits: t.preview?.replacements ?? 0, skipped: t.preview?.skipped }));
        const fingerprint = digest(JSON.stringify({ scope, cwd: o.cwd, days: o.days, force: o.force, all: o.all, backup: o.backup, index: stagedContents && [...stagedContents].map(([file, bytes]) => [file, digest(bytes)]), paths: res.sources.map(s => s.path).sort(), excluded: [...excluded].sort(), entries }));
        const plan = { scope, fingerprint, files: entries, skipped, needsManualEdit: [...manual] };
        if (o.cmd === 'preview') {
            if (o.json)
                io.out(JSON.stringify(plan, null, 2) + '\n');
            else {
                io.out(`Cleanup preview (${scope}; no files changed):\n`);
                for (const entry of entries)
                    io.out(`  ${entry.file}: ${entry.edits} edits${entry.skipped ? ' — skipped: ' + entry.skipped : ''}\n`);
                for (const path of skipped)
                    io.out(`  excluded: ${path}\n`);
                for (const path of manual)
                    io.out(`  needs manual edit: ${path}\n`);
                io.out(`Approval fingerprint: ${fingerprint}\nExclude a file with --exclude <path> and preview again. Apply requires the same arguments, --expected <fingerprint> and --yes.\n`);
            }
            return 0;
        }
        if (!o.yes) {
            io.err('Cancelled: preview first and confirm apply with --yes. Nothing changed.\n');
            return 2;
        }
        if (!o.expected || o.expected !== fingerprint) {
            io.err('Preview is missing or stale: a selected file, path set or option changed. Run a fresh preview and approve it. Nothing changed.\n');
            return 2;
        }
        io.err('Exact approved paths and edit counts before writing:\n');
        for (const e of entries)
            if (e.edits && !e.skipped)
                io.err(`  ${e.file}: ${e.edits} edits\n`);
        let recovery;
        const fixed = [], unresolved = [];
        for (const t of targets) {
            if (!t.preview?.replacements || !t.mode || t.preview.skipped) {
                if (t.preview?.skipped)
                    skipped.push(t.source.path);
                continue;
            }
            if (fileDigest(t.source.path) !== t.hash) {
                io.err(`${t.source.path} was edited after the preview; run preview again. This file was not changed.\n`);
                unresolved.push(t.source.path);
                continue;
            }
            if (o.backup && !recovery)
                recovery = startRecovery(o.home, o.cwd);
            const backupFile = recovery ? join(recovery.directory, `${recovery.entries.length}.bak`) : undefined;
            if (backupFile)
                io.err(`Recovery destination for ${t.source.path}: ${backupFile}\n`);
            const result = await redactFile(t.source.path, t.mode, [...t.secrets], { dryRun: false, backup: o.backup, force: o.force, backupFile, expectedHash: t.hash });
            if (result.backup && recovery) {
                recovery.entries.push({ file: t.source.path, backup: result.backup, before: t.hash, after: result.written ? fileDigest(t.source.path) : t.hash, written: result.written });
                io.err(`Recovery for ${t.source.path}: ${result.backup}\n`);
                persistRecovery(recovery);
            }
            (result.written && !result.error ? fixed : unresolved).push(t.source.path);
        }
        const followup = await runScan(scanOpts, env);
        for (const f of followup.findings)
            if (!excluded.has(f.file) && !manual.has(f.file) && (o.all || f.confidence !== 'low') && !unresolved.includes(f.file))
                unresolved.push(f.file);
        const result = { fixed, skipped, unresolved, needsManualEdit: [...manual], recovery: recovery?.directory ?? null };
        if (o.json)
            io.out(JSON.stringify(result, null, 2) + '\n');
        else {
            const excludedFiles = skipped.filter(path => excluded.has(path));
            const skippedFiles = skipped.filter(path => !excluded.has(path));
            for (const [label, files] of [['Fixed', fixed], ['Skipped', skippedFiles], ['Unresolved', unresolved], ['Needs manual edit', [...manual]]]) {
                io.out(`${label}: ${files.length}\n${files.map(path => '  ' + path + '\n').join('')}`);
            }
            if (excludedFiles.length)
                io.out(`Excluded: ${excludedFiles.length}\n${excludedFiles.map(path => '  ' + path + '\n').join('')}`);
            if (recovery)
                io.out(`Recovery run: ${recovery.directory}\nChoices: Keep for now, Restore original, Delete this backup (recover --run <directory>).\n`);
            if (scope === 'staged' && fixed.length)
                io.out('The staged index was not changed. Review and stage the edited files before committing.\n');
            if (o.exposed || res.findings.some(f => f.gitTracked || f.scope === 'git-history'))
                io.out('Already sent it or pushed it? Change the password or revoke and replace the key. Local cleanup does not revoke it.\n');
        }
        return unresolved.length ? 1 : 0;
    }
    catch (error) {
        const reason = error instanceof CleanupRefusal ? error.message : 'Cannot read or write the selected files or Git index; check file access and recovery permissions, then run preview again.';
        io.err(reason + '\nNo further files will be changed.\n');
        return 2;
    }
}
