/**
 * THE UNREAD BADGE REACHES THE CARDS — and says nothing when the read failed.
 *
 * `bench-unread.test.ts` proves the arithmetic dedupes and refuses. This file
 * proves it is WIRED, because those are two different claims:
 *
 *   🔑 A LOG LINE NEVER CHANGED A PIXEL. `rollupUnread` can dedupe perfectly and,
 *   if no head renders it, the couple sees nothing — or worse, a hand-rolled
 *   `vendors.length` count beside it that does not dedupe at all.
 *
 * ⚠ SOURCE GUARD, so it answers this class's known failure modes explicitly:
 *   • reads CODE, not prose, through the repo's canonical `stripComments`
 *     (`lint-one-comment-stripper.mjs` keeps there being exactly one) — the
 *     component's comments quote the patterns these assertions forbid, and an
 *     earlier guard of mine convicted its own fix that way, twice;
 *   • COUNTS the mounts instead of matching one, because a file-level match
 *     cannot say WHICH of five card call sites lost its badge;
 *   • pins the badge to the component it belongs to, not to a line number.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => stripComments(readFileSync(resolve(WEB, rel), 'utf8'));
// Owner 3 Dec: retire the old bench. Its supplier card, category/folder heads and stylesheet went with it; the count now
// reaches My list's rows (test 2), and Find's grid — strangers, no conversation — carries none.
const FIND = read('app/dashboard/[eventId]/vendors/_components/find-grid.tsx');
const PAGE = read('app/dashboard/[eventId]/vendors/page.tsx');
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

test('the page READS the unread counts and hands them down', () => {
  assert.match(
    PAGE,
    /readUnreadChatCountsByThread\(supabase, user\.id\)/,
    'the couple RLS client and this user — notifications are user-scoped',
  );
  assert.match(
    PAGE,
    /benchUnreadFrom\(unreadRead\)/,
    'error + complete must be folded into one measured flag, not read raw at a call site',
  );
  assert.match(
    PAGE,
    // 3 Dec 2026 (drawing S7): the couple's list is My list — the counts go to its rows.
    /<MyList\b[\s\S]*?unread=\{\{ pairs: \[\.\.\.benchUnread\.countByThread\], measured: benchUnread\.measured \}\}/,
    'pairs, not a Map — this file rebuilds Sets/Maps across the boundary by convention',
  );
});

test('My list’s rows carry the count through the bench’s own read and words — never a raw map read, never a 0', () => {
  const LIST = read('app/dashboard/[eventId]/vendors/_components/my-list.tsx');
  assert.match(LIST, /<ListUnread n=\{cardUnread\(benchUnread, r\.threadId\)\} \/>/, 'a My list row lost its unread count');
  assert.match(LIST, /measured: unread\?\.measured === true/, 'absent prop must not be truthy-measured');
  assert.match(LIST, /const label = unreadBadgeLabel\(n\);\s*if \(label == null\) return null;/, 'no string → no badge');
  assert.match(LIST, /aria-label=\{unreadBadgeAria\(n\) \?\? undefined\}/, 'the count is not announced');
  assert.doesNotMatch(LIST, /countByThread\.get\(/, 'the dedupe lives in bench-unread.ts');
});

test('🪤 the badge is on the list row and NOT on the Find card', () => {
  /* A Find card is a marketplace result the couple may never have spoken to: no thread, no unread. Asserted in BOTH
     directions, because a bare count would be satisfied by putting the badge on the wrong one. */
  const LIST = read('app/dashboard/[eventId]/vendors/_components/my-list.tsx');
  assert.equal(count(LIST, /<ListUnread n=\{cardUnread\(benchUnread, r\.threadId\)\} \/>/g), 1, 'exactly one row type carries it');
  assert.ok(FIND.length > 2000, 'Find read empty — this faces nothing');
  assert.doesNotMatch(FIND, /Unread|unreadBadge/, 'a marketplace result has no conversation — badging it needs a new read, not a wider type');
});

test('🪤 the list counts through the SHARED dedupe — no hand-rolled count beside it', () => {
  const LIST = read('app/dashboard/[eventId]/vendors/_components/my-list.tsx');
  assert.equal(count(LIST, /unreadBadgeLabel\(/g), 1, 'the row badge words itself through the shared helper');
  assert.equal(count(LIST, /unreadBadgeAria\(/g), 1, 'every badge is announced');
  assert.doesNotMatch(LIST, /\.length\}\s*unread|unread[^\n]*\.rows\.length/, 'a head is counting rows instead of asking the shared read');
});
