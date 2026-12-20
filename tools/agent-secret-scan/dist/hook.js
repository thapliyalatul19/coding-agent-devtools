// `hook`: Claude Code hook handler. Reads the hook event JSON on stdin and prints a JSON decision.
// Fields follow https://code.claude.com/docs/en/hooks (checked Dec 2026):
//  - PreToolUse: hookSpecificOutput.permissionDecision "ask" + permissionDecisionReason (shown to the
//    user in the permission prompt) + additionalContext (for Claude).
//  - UserPromptSubmit: systemMessage (shown to the user) + additionalContext; or, with
//    --block-prompts, decision "block" + reason + suppressOriginalPrompt.
//  - SessionStart: systemMessage only (plain stdout would be added to Claude's context).
// Any error: exit 0 with no output, so the hook never gets in the way.
import { join } from 'node:path';
import { detect, KINDS, mask } from './detect.js';
import { Scanner } from './scan.js';
const serious = (hits) => hits.filter(h => h.confidence !== 'low');
const NOUN = {
    'password-in-command': 'password', 'password-env': 'password', 'curl-credentials': 'password', 'url-password': 'password in a URL',
    'connection-string': 'database password', 'secret-assignment': 'secret', 'bearer-token': 'bearer token', 'api-key-header': 'API key',
    'private-key': 'private key', jwt: 'JSON Web Token',
};
const a = (w) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
export const noun = (kind) => NOUN[kind] ?? KINDS[kind]?.title ?? 'secret';
function describe(hits) {
    const more = hits.length > 1 ? ` and ${hits.length - 1} more` : '';
    return `${a(noun(hits[0].kind))} (${mask(hits[0].value)})${more}`;
}
function envHint(command, hits) {
    if (/\b(mysql|mariadb)/.test(command))
        return 'put it in the MYSQL_PWD env var or ~/.my.cnf';
    if (/\b(psql|pg_dump|pg_restore)\b/.test(command) || hits.some(h => /PGPASSWORD/.test(command.slice(Math.max(0, h.start - 12), h.start))))
        return 'put it in ~/.pgpass or the PGPASSWORD env var set outside Claude Code';
    if (/\bcurl\b/.test(command))
        return 'use a ~/.netrc file (curl -n) or an env var such as "$API_TOKEN"';
    if (/\bsshpass\b/.test(command))
        return 'use an SSH key, or sshpass -e with the SSHPASS env var';
    return 'set it as an env var outside Claude Code and refer to it as "$NAME" in the command';
}
export function preToolUse(input) {
    const tool = input?.tool_name;
    if (tool !== 'Bash' && tool !== 'PowerShell')
        return null;
    const command = input?.tool_input?.command;
    if (typeof command !== 'string')
        return null;
    const hits = serious(detect(command));
    if (!hits.length)
        return null;
    return {
        hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'ask',
            permissionDecisionReason: `agent-secret-scan: this command has ${describe(hits)} typed into it. If you allow it, choose "Yes", not "Yes, and don't ask again": that option saves the whole command, secret included, in plain text in .claude/settings.local.json. Safer: ${envHint(command, hits)}.`,
            additionalContext: `agent-secret-scan: the command contains ${a('inline ' + noun(hits[0].kind))}. Prefer commands that read secrets from environment variables or config files instead of typing them inline, and do not repeat the secret in output, files or commit messages.`,
        },
    };
}
export function userPromptSubmit(input, o) {
    const prompt = input?.prompt;
    if (typeof prompt !== 'string')
        return null;
    const hits = serious(detect(prompt));
    if (!hits.length)
        return null;
    const what = describe(hits);
    if (o.blockPrompts && hits.some(h => h.confidence === 'high')) {
        return {
            decision: 'block',
            reason: `agent-secret-scan blocked this prompt: it contains ${what}. Claude did not receive it. Set the secret as an env var and refer to it by name. The prompt can still be in your local prompt history and transcript; rotate the secret if this machine is shared.`,
            hookSpecificOutput: { hookEventName: 'UserPromptSubmit', suppressOriginalPrompt: true },
        };
    }
    return {
        systemMessage: `agent-secret-scan: your prompt contains ${what}. It will be saved in plain text in this session's transcript and your prompt history. Rotate it if it matters, and run "npx agent-secret-scan@0.1.0 redact --dry-run" to clean local files (plugin: /agent-secret-scan:secret-scan).`,
        hookSpecificOutput: {
            hookEventName: 'UserPromptSubmit',
            additionalContext: `agent-secret-scan: the user's prompt contains what looks like ${a(noun(hits[0].kind))}. Do not repeat it, write it to files, or paste it into commands; use an environment variable reference instead.`,
        },
    };
}
export async function sessionStart(input) {
    const cwd = typeof input?.cwd === 'string' ? input.cwd : process.cwd();
    const scanner = new Scanner();
    const files = [
        { path: join(cwd, '.claude', 'settings.local.json'), agent: 'claude', label: '.claude/settings.local.json', format: 'json', scope: 'project' },
        { path: join(cwd, '.claude', 'settings.json'), agent: 'claude', label: '.claude/settings.json', format: 'json', scope: 'project' },
        { path: join(cwd, '.mcp.json'), agent: 'mcp', label: '.mcp.json', format: 'json', scope: 'project' },
    ];
    for (const f of files) {
        try {
            await scanner.scanSource(f);
        }
        catch { /* missing */ }
    }
    scanner.stats.skipped = [];
    const found = scanner.findings.filter(f => f.confidence !== 'low');
    if (!found.length)
        return null;
    const parts = [];
    for (const f of files) {
        const here = found.filter(x => x.file === f.path);
        if (!here.length)
            continue;
        const where = [...new Set(here.map(x => x.location))].slice(0, 3).join(', ');
        parts.push(`${f.label} has ${here.length} secret${here.length === 1 ? '' : 's'} (${where})${here.some(x => x.gitTracked) ? ' and is tracked by git' : ''}`);
    }
    return { systemMessage: `agent-secret-scan: ${parts.join('; ')}. Run "npx agent-secret-scan@0.1.0" for details and "npx agent-secret-scan@0.1.0 redact --dry-run" to clean rules (plugin: /agent-secret-scan:secret-scan).` };
}
export async function runHook(stdin, o) {
    let input;
    try {
        input = JSON.parse(stdin);
    }
    catch {
        return '';
    }
    let out = null;
    switch (input?.hook_event_name) {
        case 'PreToolUse':
            out = preToolUse(input);
            break;
        case 'UserPromptSubmit':
            out = userPromptSubmit(input, o);
            break;
        case 'SessionStart':
            out = await sessionStart(input);
            break;
        default: out = null;
    }
    return out ? JSON.stringify(out) : '';
}
