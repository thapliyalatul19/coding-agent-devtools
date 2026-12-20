// Builds a throwaway home folder and project with agent settings, MCP configs, transcripts and
// session logs that hold FAKE secrets, for the demo and the tests. Secret-shaped strings are built
// at run time from pieces so this repository never contains anything that looks like a live key.
import { mkdirSync, mkdtempSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function folderName(cwd) {
  return cwd.replace(/[^A-Za-z0-9]/g, '-');
}

// deterministic "random" characters so the demo output is stable
function chars(seed, n, alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789') {
  let x = seed >>> 0;
  let s = '';
  for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; s += alphabet[(x >>> 8) % alphabet.length]; }
  return s;
}

export function fakeSecrets() {
  return {
    githubToken: ['gh', 'p_'].join('') + chars(1, 36),
    openaiKey: ['sk', '-pr', 'oj-'].join('') + chars(2, 40),
    anthropicKey: ['sk', '-ant-', 'api03-'].join('') + chars(3, 40),
    awsKeyId: ['AK', 'IA'].join('') + chars(4, 16, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'),
    slackToken: ['xo', 'xb-'].join('') + chars(5, 12, '0123456789') + '-' + chars(6, 24),
    linearKey: 'lin_api_' + chars(7, 40),
    mysqlPassword: 'Tr' + chars(8, 10) + '!9',
    pgPassword: 'pg' + chars(9, 12),
    curlPassword: 'Cu' + chars(10, 10),
    deployPassword: 'De' + chars(11, 10),
    redisPassword: 'Re' + chars(12, 12),
    sshPassword: 'Ss' + chars(13, 10),
    bearer: chars(14, 40),
    dbUrlPassword: 'Db' + chars(15, 14),
  };
}

function corpusChars(seed, length, alphabet) {
  let x = seed >>> 0;
  let value = '';
  for (let i = 0; i < length; i++) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    value += alphabet[(x >>> 8) % alphabet.length];
  }
  return value;
}

/** Labeled fake assignment lines for measuring the generic secret-assignment rule. */
export function assignmentCorpus() {
  const nonSecrets = [
    ['keyboard binding: ctrl', 'CTRL_KEY=ctrl'],
    ['keyboard binding: alt', 'ALT_KEY=alt'],
    ['PascalCase code identifier', 'APP_KEY=ReactNativeAsyncStorageKey'],
    ['package-like dotted words', 'SERVICE_TOKEN=firebase.android.storage'],
    ['Android permission identifier', 'ANDROID_TOKEN=android.permission.ACCESS_FINE_LOCATION'],
    ['content hash, not a credential', `CONTENT_HASH_KEY=${corpusChars(901, 64, '0123456789abcdef')}`],
    ['Windows file path', 'API_KEY=C:\\Users\\demo\\app\\config.json'],
    ['URL without credentials', 'API_KEY_URL=https://api.example.dev/resource'],
    ['placeholder: xxx', 'PUBLIC_TOKEN=xxx'],
    ['placeholder: changeme', 'DEPLOY_KEY=changeme'],
    ['placeholder: angle-bracket hint', 'SERVICE_API_KEY=<your-key>'],
    ['reference: braced variable', 'SERVICE_API_KEY=${API_KEY}'],
    ['reference: shell variable', 'SERVICE_API_KEY=$TOKEN'],
    ['reference: process environment', 'SERVICE_API_KEY=process.env.API_KEY'],
    ['boolean: true', 'PASSWORD=true'],
    ['boolean: false', 'PASSWORD=false'],
    ['dictionary-like lowercase phrase', 'API_KEY=applesandoranges'],
    ['code identifier: camelCase', 'CACHE_KEY=createdAt'],
    ['code identifier: camelCase field', 'MAP_KEY=customerId'],
    ['hostname', 'API_KEY=api.example.dev'],
    ['relative file path', 'API_KEY=./config/key.json'],
    ['placeholder: replace-me', 'PASSWORD=replace-me'],
    ['placeholder phrase', 'PASSWORD=not-a-real-password'],
    ['short password word', 'PASSWORD=admin'],
    ['PascalCase identifier with context', 'APP_KEY=AsyncStorageKeyForReact'],
    ['letters only', 'API_TOKEN=abcdefghijklmnopqrstuvwxyz'],
    ['ordinary words only', 'PASSWORD=theseareseveralordinarywords'],
    ['keyboard shortcut', 'KEY_BINDING=ctrl+shift+p'],
    ['React key prop', 'const tab = <Tab key="ReactNativeAsyncStorageKey" />'],
    ['JSON schema key field', 'const schema = {"key":"firebaseToken"}'],
  ];
  const base64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const alphanumeric = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const hex = '0123456789abcdef';
  const secrets = [
    ...Array.from({ length: 10 }, (_, i) => [`random base64 ${i + 1}`, `SERVICE_API_KEY=${corpusChars(100 + i, 32, base64)}`]),
    ...Array.from({ length: 10 }, (_, i) => [`random hex ${i + 1}`, `SERVICE_TOKEN=${corpusChars(200 + i, 32, hex)}`]),
    ...Array.from({ length: 5 }, (_, i) => [`mixed-class password ${i + 1}`, `DB_PASSWORD=${corpusChars(300 + i, 24, 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%')}`]),
    ['GitHub provider token shape', `GITHUB_TOKEN=${['gh', 'p_'].join('')}${corpusChars(401, 36, alphanumeric)}`],
    ['Anthropic provider key shape', `ANTHROPIC_API_KEY=${['sk', '-ant', '-api03-'].join('')}${corpusChars(402, 32, alphanumeric)}`],
    ['Stripe provider key shape', `STRIPE_KEY=${['sk', '_live_'].join('')}${corpusChars(403, 32, alphanumeric)}`],
    ['Slack provider token shape', `SLACK_BOT_TOKEN=${['xo', 'xb-'].join('')}${corpusChars(404, 12, '0123456789')}-${corpusChars(405, 24, alphanumeric)}`],
    ['Google provider key shape', `GOOGLE_API_KEY=${['AI', 'za'].join('')}${corpusChars(406, 35, alphanumeric)}`],
  ];
  return [
    ...nonSecrets.map(([label, line]) => ({ label, line, secret: false })),
    ...secrets.map(([label, line]) => ({ label, line, secret: true })),
  ];
}

const J = v => JSON.stringify(v, null, 2) + '\n';

/** Minimal git index (version 2) listing `paths`, so "tracked by git" can be tested without running git. */
export function gitIndex(paths) {
  const entries = [];
  for (const p of [...paths].sort()) {
    const name = Buffer.from(p, 'utf8');
    const fixed = Buffer.alloc(62);
    fixed.writeUInt32BE(0o100644, 24);
    fixed.writeUInt16BE(Math.min(name.length, 0xfff), 60);
    const len = Math.ceil((62 + name.length + 1) / 8) * 8;
    const entry = Buffer.alloc(len);
    fixed.copy(entry, 0);
    name.copy(entry, 62);
    entries.push(entry);
  }
  const header = Buffer.alloc(12);
  header.write('DIRC', 0, 'latin1');
  header.writeUInt32BE(2, 4);
  header.writeUInt32BE(paths.length, 8);
  return Buffer.concat([header, ...entries, Buffer.alloc(20)]);
}

export function buildFixture(root = mkdtempSync(join(tmpdir(), 'agent-secret-scan-'))) {
  const s = fakeSecrets();
  const home = join(root, 'home');
  const cwd = join(home, 'code', 'shop-api');
  const now = Date.now();
  for (const d of [join(home, '.claude'), join(cwd, '.claude'), join(cwd, '.git'), join(home, '.codex', 'rules'), join(home, '.cursor')]) mkdirSync(d, { recursive: true });

  // --- project: the file "Yes, and don't ask again" writes to ---
  writeFileSync(join(cwd, '.claude', 'settings.local.json'), J({
    permissions: {
      allow: [
        'Bash(npm test:*)',
        `Bash(mysql -u root -p${s.mysqlPassword} shop -e "select count(*) from orders")`,
        'Bash(git status)',
        `Bash(curl -u deploy:${s.curlPassword} https://ci.internal.example/api/jobs)`,
        `Bash(export GITHUB_TOKEN=${s.githubToken} && gh pr list)`,
        'Bash(mysql -u root -p shop)',
        'Bash(PGPASSWORD=$PGPASSWORD psql -h localhost)',
      ],
      deny: ['Bash(rm -rf *)'],
    },
  }));
  writeFileSync(join(cwd, '.claude', 'settings.json'), J({ permissions: { allow: ['Bash(npm run lint)'] }, env: { NODE_ENV: 'development', API_BASE_URL: 'https://api.example.com' } }));
  writeFileSync(join(cwd, '.mcp.json'), J({
    mcpServers: {
      linear: { command: 'npx', args: ['-y', 'linear-mcp'], env: { LINEAR_API_KEY: s.linearKey } },
      github: { command: 'npx', args: ['-y', 'github-mcp'], env: { GITHUB_TOKEN: '${GITHUB_TOKEN}' } },
      db: { command: 'npx', args: ['-y', 'postgres-mcp', 'postgres://postgres:postgres@localhost:5432/shop'] },
    },
  }));
  // a git repository whose index lists settings.local.json (as if someone committed it)
  writeFileSync(join(cwd, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  writeFileSync(join(cwd, '.git', 'index'), gitIndex(['.claude/settings.local.json', '.claude/settings.json', 'package.json']));

  // --- Claude Code user files ---
  writeFileSync(join(home, '.claude', 'settings.json'), J({ permissions: { allow: ['Bash(git diff *)'] } }));
  writeFileSync(join(home, '.claude.json'), J({
    numStartups: 12,
    oauthAccount: { emailAddress: 'someone@example.com' },
    mcpServers: { sentry: { type: 'http', url: 'https://mcp.sentry.example/mcp', headers: { Authorization: `Bearer ${s.bearer}` } } },
    projects: { [cwd]: { allowedTools: [], mcpServers: {} } },
  }));
  writeFileSync(join(home, '.claude', 'history.jsonl'), [
    { display: 'add pagination to the orders endpoint', pastedContents: {}, timestamp: now - 7200_000, project: cwd },
    { display: `use this key for the test: ${s.anthropicKey}`, pastedContents: {}, timestamp: now - 3600_000, project: cwd },
  ].map(l => JSON.stringify(l)).join('\n') + '\n');
  const hOld = (now - 3600_000) / 1000;
  utimesSync(join(home, '.claude', 'history.jsonl'), hOld, hOld);

  const session = '7f3c9a2e-1b4d-4c8e-9a51-2d0f6e8b4c11';
  const tdir = join(home, '.claude', 'projects', folderName(cwd));
  mkdirSync(tdir, { recursive: true });
  const base = { sessionId: session, cwd, version: '2.1.300' };
  const ts = i => new Date(now - 3600_000 + i * 30_000).toISOString();
  const lines = [
    { ...base, type: 'user', uuid: 'u1', timestamp: ts(0), message: { role: 'user', content: `use this key for the test: ${s.anthropicKey}` } },
    { ...base, type: 'assistant', uuid: 'a1', timestamp: ts(1), message: { role: 'assistant', content: [{ type: 'text', text: 'Checking the database.' }, { type: 'tool_use', id: 'toolu_01', name: 'Bash', input: { command: `PGPASSWORD=${s.pgPassword} psql -h db.prod.internal -U app -c "select 1"` } }] } },
    { ...base, type: 'user', uuid: 'r1', timestamp: ts(2), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_01', content: ' ?column? \n----------\n        1\n' }] } },
    { ...base, type: 'assistant', uuid: 'a2', timestamp: ts(3), message: { role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_02', name: 'Read', input: { file_path: join(cwd, '.env') } }] } },
    { ...base, type: 'user', uuid: 'r2', timestamp: ts(4), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_02', content: `NODE_ENV=development\nAWS_ACCESS_KEY_ID=${s.awsKeyId}\nSLACK_BOT_TOKEN=${s.slackToken}\nDATABASE_URL=postgres://app:${s.dbUrlPassword}@db.prod.internal:5432/shop\nSTRIPE_KEY=$STRIPE_KEY\n` }] } },
    { ...base, type: 'assistant', uuid: 'a3', timestamp: ts(5), message: { role: 'assistant', content: [{ type: 'text', text: 'Use --password <your-password> or set PGPASSWORD=changeme in examples.' }] } },
    { ...base, type: 'user', uuid: 'u2', timestamp: ts(6), message: { role: 'user', content: `again with PGPASSWORD=${s.pgPassword}` } },
  ];
  const transcript = join(tdir, `${session}.jsonl`);
  writeFileSync(transcript, lines.map(l => JSON.stringify(l)).join('\n') + '\n{not json\n');
  const old = (now - 3 * 3600_000) / 1000;
  utimesSync(transcript, old, old);

  // a transcript from another project, 40 days old
  const otherDir = join(home, '.claude', 'projects', folderName(join(home, 'code', 'old-blog')));
  mkdirSync(otherDir, { recursive: true });
  const otherFile = join(otherDir, '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d.jsonl');
  writeFileSync(otherFile, JSON.stringify({ type: 'user', sessionId: '0b1c2d3e-4f50-4a6b-8c7d-9e0f1a2b3c4d', message: { role: 'user', content: `deploy with sshpass -p ${s.sshPassword} ssh deploy@blog.example` } }) + '\n');
  const forty = (now - 40 * 86_400_000) / 1000;
  utimesSync(otherFile, forty, forty);

  // --- Codex ---
  writeFileSync(join(home, '.codex', 'config.toml'), [
    'model = "gpt-5-codex"',
    '',
    '[mcp_servers.linear]',
    'command = "npx"',
    'args = ["-y", "linear-mcp"]',
    `env = { "LINEAR_API_KEY" = "${s.linearKey}" }`,
    '',
    '[mcp_servers.github]',
    'url = "https://api.githubcopilot.example/mcp/"',
    'bearer_token_env_var = "GITHUB_TOKEN"',
    '',
  ].join('\n'));
  writeFileSync(join(home, '.codex', 'rules', 'default.rules'), [
    'prefix_rule(pattern=["npm", "test"], decision="allow")',
    `prefix_rule(pattern=["redis-cli", "-a", "${s.redisPassword}", "-h", "cache.internal"], decision="allow")`,
    '',
  ].join('\n'));
  const cdir = join(home, '.codex', 'sessions', '2026', '12', '17');
  mkdirSync(cdir, { recursive: true });
  const cid = '019b2c3d-4e5f-7a6b-8c9d-0e1f2a3b4c5d';
  const rollout = [
    { timestamp: ts(0), type: 'session_meta', payload: { id: cid, cwd, originator: 'codex_cli_rs' } },
    { timestamp: ts(1), type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'run the migration on staging' }] } },
    { timestamp: ts(2), type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: JSON.stringify({ command: ['bash', '-lc', `mysql -h staging -u admin -p${s.mysqlPassword} shop < migrate.sql`] }), call_id: 'call_1' } },
    { timestamp: ts(3), type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: JSON.stringify({ command: ['sshpass', '-p', s.sshPassword, 'ssh', 'deploy@staging'] }), call_id: 'call_2' } },
  ];
  writeFileSync(join(cdir, `rollout-2026-12-17T10-00-00-${cid}.jsonl`), rollout.map(l => JSON.stringify(l)).join('\n') + '\n');
  const rold = (now - 2 * 3600_000) / 1000;
  utimesSync(join(cdir, `rollout-2026-12-17T10-00-00-${cid}.jsonl`), rold, rold);

  // --- Cursor ---
  writeFileSync(join(home, '.cursor', 'mcp.json'), J({ mcpServers: { slack: { command: 'npx', args: ['-y', 'slack-mcp'], env: { SLACK_BOT_TOKEN: s.slackToken, SLACK_TEAM_ID: 'T0123456' } } } }));

  return { root, home, cwd, secrets: s, session, transcript, codexSession: cid };
}
