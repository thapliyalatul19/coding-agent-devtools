import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseIgnore, Ignorer, matchRules } from '../dist/gitignore.js';

const ig = (text, extra) => {
  const i = new Ignorer();
  i.addGit(parseIgnore(text));
  if (extra) i.addExtra(parseIgnore(extra));
  return i;
};

test('comments and blank lines are skipped', () => {
  const rules = parseIgnore('# a comment\n\n   \n*.tmp\n');
  assert.equal(rules.length, 1);
  assert.equal(ig('# x.txt\n').ignores('# x.txt'), false);
});

test('a name without a slash matches at any depth', () => {
  const i = ig('secret.txt\n');
  assert.equal(i.ignores('secret.txt'), true);
  assert.equal(i.ignores('a/b/secret.txt'), true);
  assert.equal(i.ignores('a/b/secret.txt.bak'), false);
});

test('a leading or middle slash anchors the pattern to the ignore file folder', () => {
  const i = ig('/build\ndocs/gen\n');
  assert.equal(i.ignores('build', true), true);
  assert.equal(i.ignores('src/build', true), false);
  assert.equal(i.ignores('docs/gen/x.md'), true);
  assert.equal(i.ignores('src/docs/gen/x.md'), false);
});

test('a trailing slash matches folders only', () => {
  const i = ig('out/\n');
  assert.equal(i.ignores('out', true), true);
  assert.equal(i.ignores('out', false), false);
  assert.equal(i.ignores('out/a.js'), true);
});

test('negation re-includes a file, last rule wins', () => {
  const i = ig('*.log\n!keep.log\n');
  assert.equal(i.ignores('debug.log'), true);
  assert.equal(i.ignores('keep.log'), false);
  assert.equal(ig('!keep.log\n*.log\n').ignores('keep.log'), true);
});

test('a file inside an ignored folder cannot be re-included (as in git)', () => {
  const i = ig('logs/\n!logs/keep.txt\n');
  assert.equal(i.ignores('logs/keep.txt'), true);
});

test('** matches any number of folders', () => {
  const i = ig('**/cache\na/**/z.txt\nvendor/**\n');
  assert.equal(i.ignores('cache', true), true);
  assert.equal(i.ignores('x/y/cache', true), true);
  assert.equal(i.ignores('a/z.txt'), true);
  assert.equal(i.ignores('a/b/c/z.txt'), true);
  assert.equal(i.ignores('vendor/lib/x.js'), true);
  assert.equal(i.ignores('vendor', true), false);
});

test('* does not cross folders; ? and [..] classes work', () => {
  const i = ig('src/*.gen.ts\nfile?.txt\nlog[0-9].txt\nnot[!a].md\n');
  assert.equal(i.ignores('src/a.gen.ts'), true);
  assert.equal(i.ignores('src/sub/a.gen.ts'), false);
  assert.equal(i.ignores('file1.txt'), true);
  assert.equal(i.ignores('file12.txt'), false);
  assert.equal(i.ignores('log7.txt'), true);
  assert.equal(i.ignores('logx.txt'), false);
  assert.equal(i.ignores('notb.md'), true);
  assert.equal(i.ignores('nota.md'), false);
});

test('escaped # and ! are literal, escaped trailing space is kept', () => {
  const i = ig('\\#notes\n\\!important\nspace\\ \n');
  assert.equal(i.ignores('#notes'), true);
  assert.equal(i.ignores('!important'), true);
  assert.equal(i.ignores('space '), true);
  assert.equal(i.ignores('space'), false);
});

test('rules from a nested .gitignore only apply below its folder', () => {
  const i = new Ignorer();
  i.addGit(parseIgnore('*.tmp\n'));
  i.addGit(parseIgnore('*.md\n!keep.tmp\n', 'pkg'));
  assert.equal(i.ignores('README.md'), false);
  assert.equal(i.ignores('pkg/README.md'), true);
  assert.equal(i.ignores('pkg/keep.tmp'), false);
  assert.equal(i.ignores('other/keep.tmp'), true);
  assert.equal(matchRules(i.gitRules, 'x.js', false), undefined);
});

test('.codex-undo-ignore rules win over .gitignore', () => {
  const i = ig('.env\n', '!.env\nbig-data/\n');
  assert.equal(i.ignores('.env'), false);
  assert.equal(i.ignores('big-data/x.csv'), true);
});
