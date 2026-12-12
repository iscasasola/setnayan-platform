/**
 * search-match.test.ts — which field found a record (owner 2026-12-11, "FIND AND HELP ANYONE", rulings 1–4),
 * and that the search wires every new field through the shared sanitiser and the match decision.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';
import { decideMatched, phoneIlikePattern, phoneMatches, textMatches, looksLikePhoneQuery } from './search-match';

const DATA_TS = join(dirname(fileURLToPath(import.meta.url)), 'data.ts');

test('a name split over two words matches in any order; a field without the words does not', () => {
  assert.ok(textMatches('santos maria', 'Maria Santos'));
  assert.ok(textMatches('MAR', 'Maria Santos'));
  assert.ok(!textMatches('zzyx', 'Maria Santos'));
  assert.ok(!textMatches('ma', null));
});

test('a mobile number matches however it was written; a name never reads as a phone', () => {
  assert.ok(phoneMatches('09171234567', '+63 917 123 4567'));
  assert.ok(phoneMatches('+63 917-123-4567', '09171234567'));
  assert.ok(!phoneMatches('maria', '09171234567'));
  assert.ok(!looksLikePhoneQuery('2026'), 'four digits is not a phone number');
  assert.equal(phoneIlikePattern('maria'), null);
  assert.equal(phoneIlikePattern('0917 123 4567'), '%9%1%7%1%2%3%4%5%6%7%');
});

test('the WORD for the field, name first; nothing guessed when nothing matched', () => {
  const user = (q: string) =>
    decideMatched(q, [
      { field: 'name', value: 'Maria Santos' },
      { field: 'username', value: 'mariasantos-3' },
      { field: 'email', value: 'maria.s@example.com' },
      { field: 'mobile number', value: '+63 917 123 4567', phone: true },
    ]);
  assert.equal(user('maria'), 'name');
  assert.equal(user('mariasantos-3'), 'username');
  assert.equal(user('maria.s@ex'), 'email');
  assert.equal(user('0917 123 4567'), 'mobile number');
  assert.equal(user('zzyx'), undefined);
});

test('the search reads the four new fields and decides the word for every kind', () => {
  const src = stripComments(readFileSync(DATA_TS, 'utf8'));
  const fn = src.slice(src.indexOf('async function ugatSearchInner'), src.indexOf('export const ugatSearch'));
  assert.ok(fn.length > 1000);
  // Ruling 4: mobile, username, shop contact email, a host's email for an event.
  assert.match(fn, /select\('user_id, public_id, display_name, email, phone, slug'\)/);
  assert.match(fn, /slug\.ilike\.\$\{like\}/, 'username (users.slug) is not searched');
  assert.match(fn, /phone\.ilike\.\$\{phonePattern\}/, 'a person mobile is not searched');
  assert.match(fn, /contact_email\.ilike\.\$\{like\}/, 'a shop contact email is not searched');
  assert.match(fn, /readHostEvents\(/, 'a host email does not find the event');
  assert.match(src, /\.eq\('member_type', 'couple'\)/, 'host events are not limited to the couple');
  assert.match(fn, /failed \|\| hostEvents\.failed/, 'a failed host read is not a failed Events group');
  // Every kind names its field.
  assert.ok((fn.match(/decideMatched\(q,/g) ?? []).length >= 4, 'a kind does not decide its Matched word');
  // The shared sanitiser is the one used.
  assert.match(fn, /const like = `%\$\{sanitizeIlikeTerm\(q\)\}%`/);
});

test('a hit carries the word, and no contact value in its title or line', () => {
  const src = stripComments(readFileSync(DATA_TS, 'utf8'));
  const userFn = src.slice(src.indexOf('function userHit('), src.indexOf('function orderHit('));
  assert.doesNotMatch(userFn, /title:[^\n]*u\.email/, 'a person title can be their email');
  assert.doesNotMatch(userFn, /sub:[^\n]*u\.(email|phone)/, 'a person line can be their email or mobile');
  const vendorFn = src.slice(src.indexOf('function vendorHit('), src.indexOf('function eventHit('));
  assert.doesNotMatch(vendorFn, /contact_email/, 'a shop row reads its contact email');
  assert.match(src, /matched\?: MatchField;/, 'UgatSearchHit lost its matched word');
  assert.match(src, /hits: \[\{ \.\.\.hit, matched: 'ID' \}\]/, 'an exact ID hit does not say "Matched ID"');
});
