/**
 * 🔒 TODAY v2'S READS ARE HONEST (the review hold on #7994, 19 Nov) — the wiring half of `lib/supplier-today-v2.test.ts`
 * R1–R4, in the style of `vendor-dashboard/reads-are-honest.test.ts`: a part that could not be READ may not be drawn as
 * an absence. The pure rules are tested there; this file holds the places a refused read could be flattened on its way
 * to them.
 *
 *   1 · unreadable fee bills reach the builder as `billsUnread` — never only as an empty list;
 *   2 · a refused Done-today read stays `null` all the way to a note on the list;
 *   3 · Done today counts every answer that leaves the list (payment declined · inquiry · meeting · cancel);
 *   4 · a refused cards read is `coversUnread`, and no Today v2 read at all is unread too;
 *   5 · there is ONE count (the group headings left with v3 part 1) and each fee bill is one task in it.
 * 🛡 SABOTAGE (each seen RED, then restored — 2026-11-19): `billsUnread:` dropped from the page (red: 1) ·
 *   `doneUnread={doneCount === null}` → `false` (red: 2) · the `delete_answered_at` count removed (red: 3) ·
 *   `coversUnread: Boolean(services.error)` → `false` (red: 4) · `+ billCount` → `+ (billCount > 0 ? 1 : 0)` (red: 5).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const HERE = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
const PAGE = read('../page.tsx');
const BUILD = read('today-v2-assemble.tsx');
const SCREEN = read('today-v2.tsx');
const SERVER = read('../../../lib/supplier-today-v2.server.ts');

// Five tabs (owner 1 Dec 2026): `doneCount` became an inline `doneTodayTotal(..., 0)` call in the assembler.
test('1 · unreadable fee bills block "done": the page says so to the builder, and the list says so to the supplier', () => {
  assert.match(PAGE, /billsUnread: feeBillsRead === FEE_BILLS_UNREADABLE,/, 'the page flattens unreadable fee bills into an empty list');
  assert.match(BUILD, /todayProgress\(left, doneTodayTotal\(r\?\.done \?\? null, 0\), \{ billsUnread: i\.billsUnread \}\)/, 'the unread state never reaches allDone');
  assert.match(BUILD, /billsUnread=\{i\.billsUnread\}/);
  assert.match(SCREEN, /\{billsUnread \? <TodayNoteRow label=\{BILLS_UNREAD_LINE\}/, 'the list does not say the fees could not be loaded');
});

test('2 · a refused Done-today read is a note on the list, not a silent zero', () => {
  assert.match(SERVER, /if \(bad\) \{[\s\S]{0,220}return null;/, 'a refused Done-today count is not returned as null');
  // Five tabs (owner 1 Dec 2026): the unread state is read straight off the v2 read (`r.done === null`), not a local count.
  assert.match(BUILD, /doneUnread=\{r === null \|\| r\.done === null\}/, 'the unread state is not handed to the list');
  assert.match(SCREEN, /\{doneUnread \? <TodayNoteRow label=\{DONE_UNREAD_LINE\}/, 'the list does not say the count could not be loaded');
  // Five tabs (owner 1 Dec 2026): the "Done today" pips left Today (done rows are grey rows in the one list), so no pips are drawn.
  assert.doesNotMatch(SCREEN, /pips\?\.total/, 'the Done-today pips are back on Today');
});

test('3 · Done today counts every answer that leaves the list', () => {
  for (const col of ['deposit_acknowledged_at', 'deposit_declined_at', 'service_marked_complete_at', 'lock_agreed_at', 'lock_declined_at', 'delete_answered_at', 'accepted_at', 'declined_at', 'vendor_reply_at', 'answered_at'])
    assert.match(SERVER, new RegExp(`\\.gte\\('${col}', since\\)`), `an answer stamped by ${col} is not counted — M would shrink instead of done growing`);
  assert.match(SERVER, /\.from\('event_appointments'\)[\s\S]{0,260}\.neq\('status', 'proposed'\)\.gte\('updated_at', since\)/, 'an answered meeting time is not counted');
  // One refused count refuses the whole answer: `all` must hold every read made.
  const reads = SERVER.match(/const \[([^\]]+)\] = await Promise\.all\(\[\s*admin\.from\('vendor_reviews'\)/)?.[1]?.split(',').map((x) => x.trim()) ?? [];
  assert.ok(reads.length >= 11, `anti-vacuity: only ${reads.length} Done-today reads found`);
  const all = SERVER.match(/const all = \[([^\]]+)\];/)?.[1]?.split(',').map((x) => x.trim()) ?? [];
  assert.deepEqual(all, reads, 'a Done-today read is left out of the refusal check — its error would count as 0');
});

test('4 · a refused cards read is unread — and so is a missing Today v2 read', () => {
  assert.match(SERVER, /coversUnread: Boolean\(services\.error\),/, 'a refused cards read is not marked unread');
  assert.match(SERVER, /readCards\(supabase, admin, vendorProfileId\)\.catch\(\(\) => \(\{ noCover: null, coversUnread: true, trendingCard: null \}\)\)/, 'a thrown cards read reads as "no card without a cover"');
  // Five tabs (owner 1 Dec 2026): the card-photos gap is a health row now; the page names it "your card photos" unless the read is whole.
  assert.match(PAGE, /v2r && !v2r\.coversUnread \? \[\] : \['your card photos'\]/, 'a refused or missing cards read is treated as every card having a cover');
});

// RE-AIMED ON PURPOSE (owner 19 Nov, on live Today: "remove the photo of that header" · "it was suppose to look like focus"; Today v3 part 1): the "Opens a screen · N" heading is gone with the
// two groups, so there is ONE count left — the mast's and the pinned heading's, both `left`. The rule this holds is
// unchanged: every fee bill is one task, and no second count can disagree with it.
test('5 · there is one count, and every fee bill is one task in it', () => {
  // Re-aimed 19 Nov (#8032 fix): the count is the ONE list (`todayOneList`), and every fee bill is an entry in it —
  // lib/supplier-today-v2.test.ts V6 holds that each bill is its own entry.
  assert.match(BUILD, /const list = todayOneList\(\{ split, bills: i\.view\.bills,/, 'a fee bill is not a task in the one list');
  assert.match(BUILD, /const left = i\.deskIncomplete \|\| i\.eventsUnread \? null : list\.length \+ open\.length;/); // Five tabs (owner 1 Dec 2026): open health/setup rows count too.
  assert.match(BUILD, /view: \{ \.\.\.i\.view, needsCount: left \}/, 'the pinned heading counts something other than the mast does');
  assert.doesNotMatch(SCREEN, /Opens a screen ·|Quick ·/, 'a second count is back beside the one');
  assert.doesNotMatch(SCREEN, /hasBills/, 'the one-for-all bill count is back');
});
