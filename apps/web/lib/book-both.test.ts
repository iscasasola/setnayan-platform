/**
 * S10 · "BOOK BOTH?" AT LOCK — drawing `prototypes/suppliers_simplest_2026-12-02/` (3 Dec 2026): "It replaces Build's
 * Replace / Add both. It shows only when the category already has a booking. Not now changes nothing."
 *
 * Sabotage (3 Dec 2026, each red once, then restored): the question asked with no booked name (1 red); the read
 * counting any status as booked (3 red); the supplier's side handed the read (4 red); Not now made a submit (5 red);
 * the card mounting a bare lock form again (6 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bookBothAskOf, BOOK_BOTH_WORDS } from './book-both';
import { stripComments } from './strip-comments';

const WEB = join(import.meta.dirname, '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

test('1 · asked ONLY when a booking is proved — nothing booked, or a failed read, asks nothing', () => {
  assert.equal(bookBothAskOf(null, 'Habi Photo Co.'), null);
  assert.equal(bookBothAskOf(undefined, 'Habi Photo Co.'), null);
  assert.equal(bookBothAskOf({ categoryLabel: 'Photo & Video', bookedNames: [], dateLabel: 'Jun 12' }, 'Habi'), null);
  assert.equal(bookBothAskOf({ categoryLabel: 'Photo & Video', bookedNames: ['  '], dateLabel: 'Jun 12' }, 'Habi'), null);
});

test('2 · the drawing’s words', () => {
  assert.deepEqual(bookBothAskOf({ categoryLabel: 'Photo & Video', bookedNames: ['Alon Films'], dateLabel: 'Jun 12' }, 'Habi Photo Co.'), {
    title: 'Photo & Video already has a booking',
    line: 'Alon Films is booked for Jun 12. Book Habi Photo Co. too?',
    confirm: BOOK_BOTH_WORDS.bookBoth,
  });
  // No committed day → no day named; two already booked → no count to keep true.
  assert.deepEqual(bookBothAskOf({ categoryLabel: 'Florist', bookedNames: ['Bloom', 'Sampaguita'], dateLabel: null }, null), {
    title: 'Florist already has a booking',
    line: 'Bloom and Sampaguita are booked. Book this supplier too?',
    confirm: BOOK_BOTH_WORDS.bookToo,
  });
});

test('3 · the read: booked is the ONE definition, the category is the row My list draws, a failure asks nothing', () => {
  const src = read('lib/thread-lock-handshake.server.ts');
  const fn = src.slice(src.indexOf('async function readCategoryBooked'));
  assert.match(fn, /\.in\('status', \[\.\.\.BOOKED_EVENT_VENDOR_STATUSES\]\)/);
  assert.match(fn, /\.neq\('vendor_id', row\.vendor_id as string\)/, 'the supplier in this chat counted as already booked');
  assert.match(fn, /\.is\('archived_at', null\)/);
  assert.match(fn, /homeTileForRow\(o\) === tile/, 'the category is not the row My list draws them under');
  assert.match(fn, /if \(others\.error\) \{[\s\S]{0,120}return null;/, 'a failed read must ask nothing');
});

test('4 · only the couple’s page reads it — never the supplier’s side', () => {
  assert.match(read('app/dashboard/[eventId]/messages/[threadId]/page.tsx'), /fetchThreadLockHandshake\(supabase, \{[\s\S]{0,300}withCategoryBooked: true,/);
  const src = read('lib/thread-lock-handshake.server.ts');
  assert.match(src, /args\.withCategoryBooked && row\.vendor_id \? await readCategoryBooked/);
  // Every OTHER caller leaves it off.
  const callers = execSync(`grep -rl "fetchThreadLockHandshake(" app lib --include=*.ts --include=*.tsx`, { cwd: WEB, encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && !f.endsWith('.test.ts') && f !== 'lib/thread-lock-handshake.server.ts');
  assert.ok(callers.length >= 2, `found ${callers.length} callers — did the scan break?`);
  for (const f of callers) {
    if (f === 'app/dashboard/[eventId]/messages/[threadId]/page.tsx') continue;
    assert.doesNotMatch(read(f), /withCategoryBooked/, `${f} reads the couple’s other bookings`);
  }
});

test('5 · Not now only closes; Book both posts the same lock form; the question is the house sheet', () => {
  const src = read('app/_components/lock-deal-button.tsx');
  assert.match(src, /<ActionButton tone="neutral" quiet label=\{BOOK_BOTH_WORDS\.notNow\} icon=\{X\} onClick=\{\(\) => setAsking\(false\)\} \/>/);
  assert.match(src, /<ActionButton tone="brand" main type="submit" icon=\{Lock\} label=\{ask\.confirm\} \/>/);
  assert.equal((src.match(/<NotThroughForm action=\{lockDeal\}>/g) ?? []).length, 2, 'the plain Lock and Book both — one action');
  assert.match(src, /<ScheduleSheet\b/);
  assert.doesNotMatch(src, /aria-modal|<Sheet\b/);
  assert.match(src, /if \(!ask\) \{[\s\S]{0,200}<NotThroughForm action=\{lockDeal\}>/, 'with nothing to ask, Lock must lock as it shipped');
});

test('6 · the chat card mounts the one Lock, with the question built from the read', () => {
  const card = read('app/_components/chat-amendment-card.tsx');
  assert.doesNotMatch(card, /action=\{lockDeal\}/, 'a second, bare lock form');
  assert.match(card, /<LockDealButton[\s\S]{0,300}ask=\{bookBothAskOf\(lockHandshake\?\.categoryBooked, counterpartyLabel\)\}/);
  assert.match(card, /label=\{`Book this deal — \$\{formatPhp\(readiness\.totalPhp\)\}`\}/);
});
