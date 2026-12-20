import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { privateDirectory } from '../dist/recovery.js';

const win = process.platform === 'win32';
const src = readFileSync(fileURLToPath(new URL('../src/recovery.ts', import.meta.url)), 'utf8');

test('privateDirectory sets the owner only when the current owner differs from the user', () => {
  const owners = src.match(/SetOwner\(/g) || [];
  assert.equal(owners.length, 1, 'exactly one SetOwner call');
  assert.match(src, /if\(\$directory\.GetAccessControl\(\)\.GetOwner\(\[System\.Security\.Principal\.SecurityIdentifier\]\)\.Value -ne \$sid\.Value\)\{\s*\$acl\.SetOwner\(\$sid\);?\s*\}/);
  assert.ok(src.indexOf('$directory=New-Object') < src.indexOf('$acl=New-Object'), 'directory object created before the ACL');
});

test('privateDirectory leaves one FullControl ACE for the user, inheritance off', { skip: !win }, t => {
  const dir = mkdtempSync(join(tmpdir(), 'ass-private-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  privateDirectory(dir);
  const ps = `$s=[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value; $a=(New-Object System.IO.DirectoryInfo($env:D)).GetAccessControl(); $r=$a.GetAccessRules($true,$true,[System.Security.Principal.SecurityIdentifier]); $o=$a.GetOwner([System.Security.Principal.SecurityIdentifier]).Value; "$($r.Count)|$($r[0].IdentityReference.Value -eq $s)|$($r[0].FileSystemRights)|$($a.AreAccessRulesProtected)|$($o -eq $s)"`;
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { env: { ...process.env, D: dir }, encoding: 'utf8' }).trim();
  assert.equal(out, '1|True|FullControl|True|True');
});
