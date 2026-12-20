import { spawnSync } from 'node:child_process';

// Populate only from retained live conformance evidence for this implementation.
// This list is for the full 151-case live matrix, which has not run yet.
export const LIVE_TESTED_VERSIONS: readonly string[] = [];

// Versions on which the ten reference cases ran live in the interactive Claude Code screen
// (listing-evidence/REAL-RUN.md: 9 of 9 scored cases matched on each). Not a matrix result.
export const REFERENCE_CASE_VERSIONS: readonly string[] = ['2.1.295', '2.1.353'];

export function compatibility(installed: string | undefined, tested: readonly string[] = LIVE_TESTED_VERSIONS,
  reference: readonly string[] = REFERENCE_CASE_VERSIONS) {
  const version = installed?.match(/\b\d+\.\d+\.\d+\b/)?.[0];
  const covered = !!version && tested.includes(version);
  const matrix = tested.length ? `the 151-case matrix ran live on ${tested.join(', ')}` : 'the 151-case matrix has not run live on any version';
  const refLine = reference.length ? `10 reference cases ran live on ${reference.join(' and ')}` : 'no reference cases ran live';
  const head = !version ? 'Claude Code version unknown'
    : reference.includes(version) ? `Claude Code ${version}: 10 reference cases ran live on this version (9 of 9 scored matched)`
    : `Claude Code ${version} is untested by this implementation (${refLine})`;
  return { installed: version ?? 'unknown', testedVersions: [...tested], referenceVersions: [...reference], covered,
    warning: covered ? undefined : `${head}; ${matrix}. Treat replay outcomes as predictions.` };
}

export function installedCompatibility() {
  const result = spawnSync('claude', ['--version'], { encoding: 'utf8', timeout: 1500, maxBuffer: 8192, windowsHide: true });
  return compatibility(result.status === 0 ? result.stdout : undefined);
}
