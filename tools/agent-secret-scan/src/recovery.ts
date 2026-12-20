import { chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';

export class CleanupRefusal extends Error {}

export const digest = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
export const fileDigest = (path: string) => digest(readFileSync(path));
export interface RecoveryEntry { file: string; backup: string; before: string; after: string; written: boolean; restored?: boolean; deleted?: boolean }
export interface RecoveryRun { schema: 1; directory: string; entries: RecoveryEntry[] }
const rootFor = (home: string) => join(home, '.agent-secret-scan', 'recovery');
const inside = (root: string, path: string) => { const rel = relative(root, path); return !rel || (!rel.startsWith('..') && !isAbsolute(rel)); };

export function privateDirectory(path: string): void {
  if (process.platform === 'win32') {
    // No secret is placed here until the operating system's ACL has been set and read back.
    const script = `$ErrorActionPreference='Stop'; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User; $directory=New-Object System.IO.DirectoryInfo($env:ASS_RECOVERY_DIR); $acl=New-Object System.Security.AccessControl.DirectorySecurity; if($directory.GetAccessControl().GetOwner([System.Security.Principal.SecurityIdentifier]).Value -ne $sid.Value){$acl.SetOwner($sid)}; $acl.SetAccessRuleProtection($true,$false); $rule=New-Object System.Security.AccessControl.FileSystemAccessRule($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow'); $acl.AddAccessRule($rule); $directory.SetAccessControl($acl); $rules=$directory.GetAccessControl().GetAccessRules($true,$true,[System.Security.Principal.SecurityIdentifier]); if($rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $sid.Value -or $rules[0].AccessControlType -ne 'Allow'){throw 'Private recovery ACL verification failed'}`;
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, ASS_RECOVERY_DIR: path }, windowsHide: true, stdio: 'pipe' });
  } else {
    chmodSync(path, 0o700);
    if ((statSync(path).mode & 0o777) !== 0o700) throw new CleanupRefusal('Private recovery permissions could not be verified; check directory ownership and access before retrying.');
  }
}

export function startRecovery(home: string, cwd: string): RecoveryRun {
  const root = rootFor(resolve(home));
  if (inside(realpathSync(cwd), resolve(root))) throw new CleanupRefusal('Recovery folder must be outside the project; choose a separate --home');
  mkdirSync(root, { recursive: true, mode: 0o700 });
  if (inside(realpathSync(cwd), realpathSync(root))) throw new CleanupRefusal('Recovery folder resolves inside the project; choose a separate --home outside the project.');
  const directory = mkdtempSync(join(root, 'run-'));
  privateDirectory(directory);
  const run: RecoveryRun = { schema: 1, directory, entries: [] };
  persistRecovery(run);
  return run;
}

export function persistRecovery(run: RecoveryRun): void {
  const manifest = join(run.directory, 'manifest.json');
  writeFileSync(manifest + '.tmp', JSON.stringify(run, null, 2) + '\n', { mode: 0o600 });
  renameSync(manifest + '.tmp', manifest);
}

export function readRecovery(directory: string): RecoveryRun {
  const root = resolve(directory);
  if (!existsSync(root)) throw new CleanupRefusal(`No recovery run at ${root}; use the Recovery run path printed by apply.`);
  if (lstatSync(root).isSymbolicLink()) throw new CleanupRefusal('Recovery run must not be a symbolic link; select its real directory.');
  let run: RecoveryRun;
  try { run = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')) as RecoveryRun; }
  catch { throw new CleanupRefusal(`Cannot read recovery manifest in ${root}; select an intact run directory printed by apply.`); }
  if (!run || run.schema !== 1 || typeof run.directory !== 'string' || resolve(run.directory) !== root || !Array.isArray(run.entries)) throw new CleanupRefusal('Invalid recovery manifest; select an intact run directory printed by apply.');
  for (const e of run.entries) {
    if (!e || typeof e.backup !== 'string' || typeof e.file !== 'string' || dirname(resolve(e.backup)) !== root || !/^\d+\.bak$/.test(basename(e.backup)) || !isAbsolute(e.file) || !/^[a-f0-9]{64}$/.test(e.before) || !/^[a-f0-9]{64}$/.test(e.after)) throw new CleanupRefusal('Invalid recovery entry; select an intact run directory printed by apply.');
  }
  return run;
}

export function recoveryCopies(home: string, sources: string[]): string[] {
  const root = rootFor(home), selected = new Set(sources.map(p => resolve(p))), copies: string[] = [];
  if (!existsSync(root)) return copies;
  for (const name of readdirSync(root)) {
    if (!name.startsWith('run-')) continue;
    try {
      for (const e of readRecovery(join(root, name)).entries) if (!e.deleted && selected.has(resolve(e.file)) && existsSync(e.backup)) copies.push(e.backup);
    } catch { /* Invalid manifests are not authority for filesystem actions. */ }
  }
  return copies;
}

export function recover(directory: string, id: number, action: string, yes: boolean): string {
  const run = readRecovery(directory), e = run.entries[id];
  if (!e) throw new CleanupRefusal(`No backup with ID ${id} in ${directory}; list recover --run <directory> and choose a listed ID.`);
  if (action === 'keep') return `Kept for now: ${e.backup}`;
  if (!['restore', 'delete'].includes(action)) throw new CleanupRefusal('Unknown recovery action; choose keep, restore or delete.');
  if (e.deleted || !existsSync(e.backup) || lstatSync(e.backup).isSymbolicLink() || fileDigest(e.backup) !== e.before) throw new CleanupRefusal(`Backup changed or is unavailable: ${e.backup}; not ${action === 'delete' ? 'deleted' : 'restored'}. Inspect the copy and choose an intact recovery run.`);
  if (!yes) return `Preview only: ${action} ${e.backup}${action === 'restore' ? ' -> ' + e.file : ''}. Confirm with --yes; Cancel changes nothing.`;
  if (action === 'delete') {
    unlinkSync(e.backup);
    e.deleted = true;
  } else {
    if (!existsSync(e.file) || lstatSync(e.file).isSymbolicLink() || fileDigest(e.file) !== e.after) throw new CleanupRefusal(`${e.file} has later edits; restore cancelled without overwriting them. Keep those edits or save them elsewhere before choosing a recovery copy.`);
    const tmp = e.file + '.agent-secret-scan.restore.tmp';
    if (existsSync(tmp)) throw new CleanupRefusal(`Restore temporary path already exists: ${tmp}; nothing changed. Inspect that file before retrying restore.`);
    try {
      copyFileSync(e.backup, tmp);
      if (fileDigest(e.file) !== e.after || fileDigest(tmp) !== e.before) throw new CleanupRefusal('Files changed during restore; nothing replaced. Keep the current files and review the recovery run again.');
      renameSync(tmp, e.file);
    } finally { if (existsSync(tmp)) unlinkSync(tmp); }
    e.restored = true; e.after = e.before;
  }
  persistRecovery(run);
  return `${action === 'delete' ? 'Deleted verified copy' : 'Restored original'}: ${action === 'delete' ? e.backup : e.file}`;
}
