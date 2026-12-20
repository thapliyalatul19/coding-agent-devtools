// SARIF 2.1.0 for GitHub code scanning. Messages carry masks only; fingerprints are built from the
// location and kind, never from the secret, so nothing derived from a secret leaves the machine.
import { createHash } from 'node:crypto';
import { relative, sep } from 'node:path';
import { KINDS, type Confidence } from './detect.js';
import type { Finding } from './scan.js';
import { VERSION } from './version.js';

const LEVEL: Record<Confidence, 'error' | 'warning' | 'note'> = { high: 'error', medium: 'warning', low: 'note' };
const SEVERITY: Record<Confidence, string> = { high: '9.0', medium: '7.0', low: '3.0' };

export function toSarif(findings: Finding[], root: string) {
  const kinds = [...new Set(findings.map(f => f.kind))].sort();
  const rules = kinds.map(k => ({
    id: k,
    name: k.replace(/(^|-)(\w)/g, (_m, _d, c: string) => c.toUpperCase()),
    shortDescription: { text: KINDS[k]?.title ?? k },
    fullDescription: { text: `${KINDS[k]?.title ?? k} found in an AI coding agent's settings, MCP config or transcript.` },
    help: { text: KINDS[k]?.help ?? 'Rotate the secret.', markdown: `${KINDS[k]?.help ?? 'Rotate the secret.'}\n\nAgent settings files such as \`.claude/settings.local.json\` keep the exact commands you approved, including passwords typed inside them.` },
    properties: { tags: ['security', 'secret', 'ai-agent'], 'security-severity': SEVERITY[findings.find(f => f.kind === k)?.confidence ?? 'medium'] },
  }));
  const results = findings.map(f => {
    const uri = relOrAbs(f.file, root);
    const fp = createHash('sha256').update(`${f.kind}\u0000${uri}\u0000${f.location}`).digest('hex').slice(0, 32);
    return {
      ruleId: f.kind,
      ruleIndex: kinds.indexOf(f.kind),
      level: LEVEL[f.confidence],
      message: { text: `${KINDS[f.kind]?.title ?? f.kind} (${f.masked}) in ${f.location}${f.commit ? ` of commit ${f.commit.slice(0, 7)}` : ''}${f.gitTracked ? '. This file is tracked by git' : ''}. ${KINDS[f.kind]?.help ?? ''}`.trim() },
      locations: [{ physicalLocation: { artifactLocation: { uri }, ...(f.line ? { region: { startLine: f.line } } : {}) } }],
      partialFingerprints: { 'agentSecretScan/v1': fp },
      properties: { confidence: f.confidence, ...(f.commit ? { commit: f.commit } : {}) },
    };
  });
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{ tool: { driver: { name: 'agent-secret-scan', version: VERSION, semanticVersion: VERSION, informationUri: 'https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-secret-scan', rules } }, results }],
  };
}

function relOrAbs(file: string, root: string): string {
  const r = relative(root, file);
  if (r && !r.startsWith('..') && !/^[A-Za-z]:/.test(r)) return r.split(sep).join('/');
  return 'file://' + file.split(sep).join('/').replace(/^([A-Za-z]):/, '/$1:');
}
