import { VERSION } from './util.js';
const RULE_TEXT = {
    new: 'Agent extension not in the lockfile',
    changed: 'Agent extension changed since it was locked',
    removed: 'Locked agent extension is missing',
    unpinned: 'MCP server launched without an exact version',
    'docker-tag': 'Docker image pinned by tag, not digest',
    remote: 'Remote MCP server not allowed by policy',
    'bundled-unpinned': 'Plugin bundles an unpinned MCP server',
    'auto-update': 'Marketplace auto-updates',
    'unpinned-marketplace': 'Marketplace declared without a commit sha',
    'too-new': 'Younger than the minimum age policy',
    'age-unknown': 'Publish time could not be checked',
    'age-not-checked': 'Publish time not checked (offline)',
    missing: 'Installed plugin folder is missing',
};
/** SARIF 2.1.0 for GitHub code scanning. Locations point at the lockfile entry's path when it is in the project. */
export function toSarif(findings, lockfileRel) {
    const used = [...new Set(findings.map(f => f.code))].sort();
    return {
        $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
        version: '2.1.0',
        runs: [{
                tool: {
                    driver: {
                        name: 'agent-lockfile',
                        version: VERSION,
                        informationUri: 'https://github.com/thapliyalatul19/coding-agent-devtools/tree/main/tools/agent-lockfile',
                        rules: used.map(id => ({ id, shortDescription: { text: RULE_TEXT[id] ?? id } })),
                    },
                },
                results: findings.map(f => {
                    const uri = f.path && !f.path.startsWith('~') && !f.path.startsWith('/') && !f.path.startsWith('(') ? f.path : lockfileRel;
                    return {
                        ruleId: f.code,
                        level: f.level === 'error' ? 'error' : f.level === 'warn' ? 'warning' : 'note',
                        message: { text: `${f.id}: ${f.message}` },
                        locations: [{ physicalLocation: { artifactLocation: { uri } } }],
                    };
                }),
            }],
    };
}
