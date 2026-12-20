import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detect, isPlaceholder, mask, maskedSnippet, entropy, secretAssignmentConfidence } from '../dist/detect.js';
import { assignmentCorpus, fakeSecrets } from '../scripts/fixture.mjs';

// secret-shaped values are assembled here at run time, never written whole in the repo
const S = fakeSecrets();
const R = 'Q7vR2mXk9LpT4wZs8NbYc3Hd6Fj1Ga5E';
const kinds = text => detect(text).map(h => `${h.kind}:${h.confidence}`);
const one = text => { const h = detect(text); assert.equal(h.length, 1, `expected one hit in ${text}, got ${JSON.stringify(h.map(x => x.kind))}`); return h[0]; };

test('known key formats', () => {
  assert.equal(one(`token ${S.githubToken}`).kind, 'github-token');
  assert.equal(one(`key=${S.openaiKey}`).kind, 'openai-key');
  assert.equal(one(`x ${S.anthropicKey} y`).kind, 'anthropic-key');
  assert.equal(one(`id ${S.awsKeyId}`).kind, 'aws-access-key');
  assert.equal(one(`bot ${S.slackToken}`).kind, 'slack-token');
  assert.equal(one(`${'gl'}pat-${R}`).kind, 'gitlab-token');
  assert.equal(one(`${'np'}m_${R}abcd`).kind, 'npm-token');
  assert.equal(one(`${'sk'}_live_${R}`).kind, 'stripe-key');
  assert.equal(one(`${'AI'}za${R}abc`).kind, 'google-api-key');
  assert.equal(one(`${'github'}_pat_${R}_${R}`).kind, 'github-token');
});

test('AWS secret key next to its name, with = or a space', () => {
  assert.equal(one(`aws_secret_access_key = ${R}abcdefgh`).kind, 'aws-secret-key');
  assert.equal(one(`aws configure set aws_secret_access_key ${R}abcdefgh`).kind, 'aws-secret-key');
});

test('private key blocks need a real body', () => {
  const body = Array.from({ length: 4 }, () => R + R).join('\n');
  const pem = `-----BEGIN ${'OPENSSH'} PRIVATE KEY-----\n${body}\n-----END ${"OPENSSH"} PRIVATE KEY-----`;
  assert.equal(one(pem).kind, 'private-key');
  assert.deepEqual(detect('-----BEGIN ' + 'PRIVATE KEY-----\n...\n-----END ' + 'PRIVATE KEY-----'), []);
});

test('JWTs and bearer headers', () => {
  assert.equal(one(`eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.${R}`).kind, 'jwt');
  const h = one(`curl -H "Authorization: Bearer ${R}" https://api.example.dev`);
  assert.equal(h.kind, 'bearer-token');
  assert.equal(h.value, R);
  assert.equal(one(`curl -H 'X-API-Key: ${R}' https://api.example.dev`).kind, 'api-key-header');
});

test('passwords typed inside commands (what generic scanners miss)', () => {
  assert.equal(one(`mysql -u root -p${S.mysqlPassword} shop`).value, S.mysqlPassword);
  assert.equal(one(`mysqldump -h db -uadmin -p'${S.mysqlPassword}' shop`).value, S.mysqlPassword);
  assert.equal(one(`tool --password=${S.deployPassword} run`).kind, 'password-in-command');
  assert.equal(one(`tool --password "${S.deployPassword}"`).value, S.deployPassword);
  assert.equal(one(`PGPASSWORD=${S.pgPassword} psql -h db`).kind, 'password-env');
  assert.equal(one(`sshpass -p ${S.sshPassword} ssh me@host`).value, S.sshPassword);
  assert.equal(one(`redis-cli -a ${S.redisPassword} -h cache`).kind, 'password-in-command');
  assert.equal(one(`sqlcmd -S db -U sa -P ${S.redisPassword}`).kind, 'password-in-command');
});

test('curl -u reports only the password part', () => {
  const h = one(`curl -u deploy:${S.curlPassword} https://ci.example.dev`);
  assert.equal(h.kind, 'curl-credentials');
  assert.equal(h.value, S.curlPassword);
  assert.deepEqual(detect('curl -u deploy https://ci.example.dev'), []);
});

test('export and assignment of *_TOKEN / *_KEY / *_SECRET / *PASSWORD', () => {
  assert.deepEqual(kinds(`export DEPLOY_TOKEN=${R}`), ['secret-assignment:medium']);
  assert.deepEqual(kinds(`DB_PASSWORD="${S.pgPassword}" npm start`), ['secret-assignment:medium']);
  assert.deepEqual(kinds(`$env:SERVICE_SECRET = "${R}"`), ['secret-assignment:medium']);
  // a known format wins over the generic assignment rule
  assert.deepEqual(kinds(`export GITHUB_TOKEN=${S.githubToken}`), ['github-token:high']);
});

test('credentials in URLs and connection strings', () => {
  assert.deepEqual(kinds(`psql postgres://app:${S.dbUrlPassword}@db.prod.internal:5432/app`), ['connection-string:high']);
  assert.deepEqual(kinds(`git clone https://bot:${S.dbUrlPassword}@git.example.dev/r.git`), ['url-password:high']);
  assert.deepEqual(kinds('postgres://postgres:postgres@localhost:5432/dev'), ['connection-string:low']);
  assert.deepEqual(kinds(`Server=db.internal;Database=shop;User Id=sa;Password=${S.pgPassword};`), ['connection-string:high']);
});

test('multiword identifiers with digits remain excluded without suppressing mixed credentials', () => {
  assert.deepEqual(detect('APP_KEY=ReactNativeAsyncStorageKey123'), []);
  const value = ['aB7', 'mQ9', 'dT2', 'xN5', 'jR8', 'pV3', 'cH6', 'sL4'].join('');
  assert.deepEqual(kinds(`SERVICE_TOKEN=${value}`), ['secret-assignment:medium']);
});

test('placeholders, variables and examples are not secrets', () => {
  for (const s of [
    'mysql -u root -p shop', 'tool --password $DB_PASS', 'tool --password ${DB_PASS}', 'tool --password <password>',
    'tool --password=changeme', 'PGPASSWORD=$PGPASSWORD psql', 'export API_KEY=$API_KEY', 'export API_KEY="${API_KEY}"',
    ['AK', 'IA', 'IOSFODNN7EXAMPLE'].join(''), 'docker login --password-stdin', 'export GITHUB_TOKEN=xxxxxxxxxxxxxxxxxxxx',
    'postgres://user:password@localhost/db', 'Bash(mysql -u root -p[REDACTED:password-in-command] shop)',
    'const SORT_KEY = "createdAt"', 'export SSH_KEY=~/.ssh/id_ed25519', 'git commit -m "rotate token"',
    'npm publish --otp=123456', 'export TOKEN_URL=https://auth.example.dev/token',
  ]) assert.deepEqual(detect(s), [], s);
});

test('isPlaceholder and entropy', () => {
  for (const p of ['$X', '${X}', '<token>', 'changeme', 'xxxx', '****', 'your_api_key', 'sk_test_', '[REDACTED:jwt]', '%TOKEN%', '{{ secrets.X }}']) assert.equal(isPlaceholder(p), true, p);
  for (const p of [S.mysqlPassword, R, 'Summer2026!x']) assert.equal(isPlaceholder(p), false, p);
  assert.ok(entropy(R) > 4);
  assert.equal(entropy('aaaa'), 0);
});

test('secretAssignmentConfidence filters non-secret names and values', () => {
  assert.equal(secretAssignmentConfidence('LINEAR_API_KEY', R), 'medium');
  assert.equal(secretAssignmentConfidence('PUBLIC_KEY', R), null);
  assert.equal(secretAssignmentConfidence('API_KEY_PATH', R), null);
  assert.equal(secretAssignmentConfidence('DB_PASSWORD', 'short'), null);
  assert.equal(secretAssignmentConfidence('GITHUB_TOKEN', 'my-token-name'), null);
});

test('60-line labeled assignment corpus meets precision and recall targets', t => {
  const corpus = assignmentCorpus();
  const secrets = corpus.filter(item => item.secret);
  const nonSecrets = corpus.filter(item => !item.secret);
  const detected = item => detect(item.line).some(hit => hit.confidence === 'high' || hit.confidence === 'medium');
  const truePositives = secrets.filter(detected).length;
  const falsePositives = nonSecrets.filter(detected).length;
  const precision = truePositives / (truePositives + falsePositives);
  const recall = truePositives / secrets.length;
  assert.equal(corpus.length, 60);
  assert.equal(secrets.length, 30);
  assert.equal(nonSecrets.length, 30);
  assert.ok(falsePositives <= 2, `${falsePositives}/30 non-secrets flagged: ${nonSecrets.filter(detected).map(item => item.label).join(', ')}`);
  assert.ok(truePositives >= 27, `${truePositives}/30 secrets found: ${secrets.filter(item => !detected(item)).map(item => item.label).join(', ')}`);
  t.diagnostic(`corpus precision ${(precision * 100).toFixed(1)}% (${truePositives}/${truePositives + falsePositives}); recall ${(recall * 100).toFixed(1)}% (${truePositives}/${secrets.length})`);
});

test('mask never shows more than a quarter of the value, and at most 4 characters', () => {
  assert.equal(mask(R), 'Q7vR…(32 chars)');
  assert.equal(mask('Ab3!xY'), 'A…(6 chars)');
  assert.equal(mask('abc'), '…(3 chars)');
  const snip = maskedSnippet(`mysql -u root -p${S.mysqlPassword} shop`, detect(`mysql -u root -p${S.mysqlPassword} shop`));
  assert.ok(!snip.includes(S.mysqlPassword));
  assert.match(snip, /-p«Tr9…\(14 chars\)» shop/);
});
