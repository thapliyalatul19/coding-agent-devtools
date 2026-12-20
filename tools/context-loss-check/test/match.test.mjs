import test from 'node:test';
import assert from 'node:assert/strict';
import { contentWords, stem, indexSummary, keywordStatus, overlap } from '../dist/match.js';

test('contentWords lowercases, strips punctuation, drops stopwords and short words, keeps numbers', () => {
  assert.deepEqual(contentWords("Never use the API's v2 endpoint, please!"), ['api', 'v2', 'endpoint']);
  assert.deepEqual(contentWords('capped at 5 attempts'), ['capped', '5', 'attempts']);
  // test/tests share a stem and count once
  assert.deepEqual(contentWords('test the tests'), ['test']);
});

test('stem is light', () => {
  assert.equal(stem('retries'), 'retry');
  assert.equal(stem('handled'), 'handl');
  assert.equal(stem('handle'), 'handle');
  assert.equal(stem('fixes'), 'fix');
  assert.equal(stem('2024'), '2024');
});

test('keywordStatus thresholds: kept >= 60%, partly 30-60%, dropped below', () => {
  const idx = indexSummary('We use pnpm for installs and the payments module talks to Stripe through a retry wrapper.');
  assert.equal(keywordStatus('Use pnpm for installs in the payments module', idx).status, 'kept');
  assert.equal(keywordStatus('payments retries must log the stripe request id and the customer email', idx).status, 'partly kept');
  assert.equal(keywordStatus('Never commit directly to main branch', idx).status, 'not mentioned');
  assert.equal(keywordStatus('ok', idx), null); // fewer than 2 content words
});

test('short texts need every word to count as kept', () => {
  const idx = indexSummary('Fixed the failing test.');
  const r = keywordStatus('fix the code, not the test', idx);
  assert.equal(r.status, 'partly kept');
  assert.equal(overlap('fix the code, not the test', idx).missing.join(), 'code');
});
