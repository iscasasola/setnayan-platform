import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { landedPart, nextWithPart } from './next-with-part';
import { safeNext } from './safe-next';
import { stripComments } from './strip-comments';

test('a link to a part of a page keeps its part through sign-in', () => {
  const to = nextWithPart('/vendor-dashboard/profile', '#docs');
  assert.equal(to, '/vendor-dashboard/profile#docs');
  assert.equal(safeNext(to), to, 'the server drops it again');
  assert.equal(nextWithPart('/a?b=1', '#in-app'), '/a?b=1#in-app');
});

test('nothing else is carried', () => {
  for (const hash of ['', '#', '#access_token=abc', '#error=x&error_code=y', '#//evil.example', '#1', '#a b']) {
    assert.equal(nextWithPart('/vendor-dashboard/profile', hash), '/vendor-dashboard/profile', hash);
  }
  assert.equal(nextWithPart('/', '#docs'), '/', 'a sign-in that named nowhere keeps its own landing');
  assert.equal(nextWithPart('/x#pay', '#docs'), '/x#pay');
});

test('it is written back only on the page the sign-in was going to', () => {
  const at = (pathname: string, search = '', hash = '') => ({ pathname, search, hash });
  assert.equal(landedPart('/vendor-dashboard/profile#docs', at('/vendor-dashboard/profile')), '/vendor-dashboard/profile#docs');
  assert.equal(landedPart('/a?b=1#pay', at('/a', '?b=1')), '/a?b=1#pay');
  assert.equal(landedPart('/vendor-dashboard/profile#docs', at('/login')), null);
  assert.equal(landedPart('/vendor-dashboard/profile#docs', at('/login/code')), null);
  assert.equal(landedPart('/vendor-dashboard/profile#docs', at('/vendor-dashboard/profile', '', '#pay')), null);
  assert.equal(landedPart('/vendor-dashboard/profile', at('/vendor-dashboard/profile')), null);
});

test('the sign-in page hands it to the card', () => {
  const modal = stripComments(readFileSync('app/login/_components/sign-in-card-modal.tsx', 'utf8'));
  assert.match(modal, /setNext\(nextWithPart\(card\.next, window\.location\.hash\)\)/);
  assert.match(modal, /const to = landedPart\(next, window\.location\);[\s\S]*replaceState\(null, '', to\);\s*window\.dispatchEvent\(new HashChangeEvent\('hashchange'\)\)/);
  assert.match(modal, /<SignInCard \{\.\.\.card\} next=\{next\}/);
});
