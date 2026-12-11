import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const notice = 'Les inscriptions ne sont pas encore ouvertes. En attendant, vous pouvez essayer Fricly sans compte.';

test('static /signup/ shows pause notice, demo CTA, no form', () => {
  const html = read('signup/index.html');
  assert.ok(html.includes(notice));
  assert.match(html, /<a[^>]*href="\/demo\/"[^>]*>/);
  assert.doesNotMatch(html, /<form/);
  assert.doesNotMatch(html, /vague/i);
});

test('landing has no misleading signup CTAs', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /Créer un compte/);
  assert.doesNotMatch(html, /href="\/signup\/"/);
});
