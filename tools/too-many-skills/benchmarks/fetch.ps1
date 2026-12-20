#requires -Version 7
# Re-fetch the public-40 SKILL.md files pinned in public-40/sources.json and verify sha256.
# Downloads are untrusted text: they are written to disk and hashed, never executed.
param([string]$Out = (Join-Path $PSScriptRoot 'public-40/fetched'))
$ErrorActionPreference = 'Stop'
$src = Get-Content -Raw -Encoding utf8 (Join-Path $PSScriptRoot 'public-40/sources.json') | ConvertFrom-Json
$n = 0; $ok = 0
foreach ($s in $src.skills) {
    if ($s.id -notmatch '^[a-z0-9][a-z0-9-]*$') { Write-Output "BAD-ID $($s.id)"; continue }
    $dir = Join-Path $Out $s.id
    New-Item -ItemType Directory -Force $dir | Out-Null
    $file = Join-Path $dir 'SKILL.md'
    $status = 'FETCH-FAIL'
    try {
        Invoke-WebRequest -Uri $s.raw_url -OutFile $file -TimeoutSec 60 -UserAgent 'too-many-skills-fetch' | Out-Null
        $n++
        $h = (Get-FileHash -Algorithm SHA256 $file).Hash.ToLower()
        if ($h -eq $s.sha256) { $ok++; $status = 'sha-ok' } else { $status = 'SHA-MISMATCH' }
    } catch { $status = "FETCH-FAIL $($_.Exception.Message)" }
    Write-Output ("{0,-48} {1}" -f $s.id, $status)
}
Write-Output "FETCHED $n/$($src.skills.Count) sha-ok $ok"
