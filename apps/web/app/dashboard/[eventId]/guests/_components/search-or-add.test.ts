/**
 * search-or-add.test.ts — SEARCH IS THE ADD on Guests. Owner 2026-10-24, verbatim: *"it is search or add for both
 * guests and suppliers"*; then 2026-10-25, verbatim: *"Yes, remove the + on the guest list. Typing in the search adds;
 * put From People, Import and Scan in the search results and the menu."* Measured on the RENDER (the real
 * `GuestsScreen`, `render-guests-screen.ts`) where a render can say it, else on the code with comments stripped:
 *
 *   1. the thumb row draws NO round ＋ (list and map) — the field is the add;
 *   2. a search with hits STARTS with "Add “…” as a guest" and the other ways in (From your people · Add with details ·
 *      Import a file · Paste many names), before the first hit — and that box is the first result the pin shows;
 *   3. a search with no hit draws NO box of words (owner 10 Dec 2026: *"too many words"*, drawing
 *      `guests-add-box-2026-12-10`): the word bar rides on the box — one preview line, ONE Add that reads the same words,
 *      the word chips — and the other ways are the box's "Guest ▾"; the honest "0 of N shown" says nobody matched;
 *   4. the ≡ menu holds the same ways (one list, `ADD_WAYS`, opened by the imported openers), so an empty field has them;
 *   5. Enter with no match still adds (`addTyped`), and the typed Add row runs the SAME `addTyped`;
 *   6. nothing the search draws leaves the page; the phone's last copy (read-only) offers no add and no ways.
 *
 * "Scan" is in the owner's sentence but no scan-a-list way ships — not invented (DECISION_LOG 2026-10-25).
 * The Suppliers half is `vendors/search-or-add.test.ts`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { guestRow as baseRow, renderGuestsScreen } from './render-guests-screen';
import type { GuestRow } from '@/lib/guests';
import { searchAddLabel, SEARCH_ADD_LABEL_MAX } from '@/components/search-add-row';

const guestRow = (over: Partial<GuestRow> = {}): GuestRow => baseRow({ custom_tags: [], ...over });

const LEAVES = /href="(\/explore|\/v\/|\/dashboard\/search)/;
const count = (html: string, s: string) => html.split(s).length - 1;
const HERE = dirname(fileURLToPath(import.meta.url));
const SCREEN = stripComments(readFileSync(join(HERE, 'guests-screen.tsx'), 'utf8'));
const SHEET = stripComments(readFileSync(join(HERE, 'add-guest-sheet.tsx'), 'utf8'));
const WAYS = ['From your people', 'Import a file'];

/* 3 Nov (owner, "so fix their locations"): the List's ＋ is back as ＋ Add ▾ — a MENU of the ways in (Type a name · From
   your people · Import a file), never the bare round that opened the add sheet. This guard still holds that the field is
   the add and that no bare ＋ round (`thumb-add`) returns. */
test('no bare round ＋ on the thumb row — list or map; the field is the add', async () => {
  for (const gview of ['list', 'map'] as const) {
    const html = await renderGuestsScreen({ guests: [guestRow({ first_name: 'Ben', last_name: 'Cruz' })], gview });
    assert.ok(html.includes('data-one-thumb-row') || html.includes('data-thumb'), `${gview}: the thumb row is not drawn — re-aim this guard`);
    assert.equal(count(html, 'data-testid="thumb-add"'), 0, `${gview}: the round ＋ is back`);
    assert.equal(count(html, 'data-tour="guests-plus"'), 0, `${gview}: the ＋ tour anchor is back`);
  }
  assert.ok(!/addRound|action=\{copy \? null :/.test(SCREEN), 'the screen hands the thumb row a main verb again');
});

test('a search with hits STARTS with the Add and the other ways, then the hits', async () => {
  const html = await renderGuestsScreen({
    guests: [guestRow({ first_name: 'Maria', last_name: 'Santos' }), guestRow({ first_name: 'Ben', last_name: 'Cruz' })],
    initialQuery: 'Maria',
  });
  assert.ok(html.includes('Santos'), 'the hit is drawn in place');
  assert.equal(count(html, 'data-search-add=""'), 1, 'exactly one Add row while searching');
  assert.ok(html.includes('aria-label="Add “Maria” as a guest"'), 'the row names what it adds');
  assert.ok(!html.includes('data-no-match'), 'a search with hits has no empty block');
  const box = html.indexOf('data-typed-add=""');
  assert.ok(box > -1, 'the typed add box is not drawn');
  // First: the Add, then every way in, all before the first hit.
  const firstHit = html.indexOf('Santos');
  assert.ok(html.indexOf('data-search-add') > box && html.indexOf('data-search-add') < firstHit, 'the Add row is not the first result');
  for (const w of WAYS) {
    const at = html.indexOf(`>${w}<`, box);
    assert.ok(at > box && at < firstHit, `"${w}" is not in the typed results, above the hits`);
  }
  // The pin (lib/search-pin.ts) shows the FIRST [data-search-result] — it must be this box, not a hit under it.
  assert.ok(html.indexOf('data-search-result=""') >= box && html.indexOf('data-search-result=""') < firstHit, 'the pin would skip the Add');
  assert.doesNotMatch(html, LEAVES);
});

test('a search with no hit: no box of words — the word bar on the box, one Add in the same words (owner 10 Dec 2026)', async () => {
  const html = await renderGuestsScreen({ guests: [guestRow({ first_name: 'Ben', last_name: 'Cruz' })], initialQuery: 'Zzyzx Ruiz' });
  // The word bar rides on the box, with the one Add, named as the row's Add is.
  assert.equal(count(html, 'data-add-word-bar=""'), 1, 'the word bar is not drawn on the box');
  assert.equal(count(html, 'aria-label="Add “Zzyzx Ruiz” as a guest"'), 1, 'one add, the same words as the row');
  assert.equal(count(html, 'data-search-add=""'), 0, 'a second add beside the word bar');
  assert.ok(html.includes('data-word-chips=""'), 'the word chips are not drawn');
  // The other ways are the box's "Guest ▾", not rows under an empty block.
  assert.ok(html.includes('data-guests-add-kind'), 'the box adds with no “Guest ▾”');
  assert.equal(count(html, 'data-typed-ways=""'), 0, 'the ways are drawn again as rows under the no-match block');
  // ❌ No box of words: none of the removed lines, and the no-match block holds nothing but People rows (none here).
  for (const gone of ['Nobody matches', 'Add them below', 'If that’s a name', 'All four stay as picked', 'Add another way', 'Drag the box']) {
    assert.ok(!html.includes(gone), `“${gone}” is back on the no-match screen`);
  }
  const block = /data-no-match=""[^>]*>([\s\S]*?)<\/div>/.exec(html)?.[1] ?? '';
  assert.equal(block.replace(/<[^>]+>/g, '').trim(), '', 'the no-match block says something again — the word bar is the add');
  // The word count of the add state (one line, owner's "too many words"): the bar's words without its chips.
  const start = html.indexOf('data-add-word-bar=""');
  const bar = html.slice(html.indexOf('>', start) + 1, html.lastIndexOf('<', html.indexOf('data-word-chips=""')));
  const words = bar.replace(/<[^>]+>/g, ' ').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  assert.ok(words.length > 0 && words.length <= 12, `the add state says ${words.length} words — no more than one short line: ${words.join(' ')}`);
  // The pin's target with no result is the People rows' block in the list (empty here: nothing to pin).
  assert.match(SCREEN, /<div className=\{styles\.nomatch\} data-no-match="" data-search-none="">\s*<PeopleHits hits=\{peopleHits\} onAdd=\{addPerson\} \/>/);
  assert.doesNotMatch(html, LEAVES);
});

test('the read-only copy offers no add', async () => {
  const html = await renderGuestsScreen({
    guests: [guestRow({ first_name: 'Maria', last_name: 'Santos' })],
    initialQuery: 'Maria',
    copy: { freshness: 'failed', savedAt: Date.now() },
  });
  assert.equal(count(html, 'data-search-add=""'), 0);
  assert.equal(count(html, 'data-typed-ways=""'), 0, 'the read-only copy offers ways to add');
  assert.match(SCREEN, /const addWays: PickOption\[\] = writesOff\s*\? \[\]/, 'the read-only copy’s ≡ offers ways to add');
});

test('a view-only helper (owner 2026-09-28 · 2026-10-26) is offered no add — the same seam as the copy', async () => {
  const html = await renderGuestsScreen({
    guests: [guestRow({ first_name: 'Maria', last_name: 'Santos' })],
    initialQuery: 'Maria',
    viewOnly: true,
  });
  assert.equal(count(html, 'data-search-add=""'), 0, 'a view-only helper is offered “Add … as a guest”');
  assert.equal(count(html, 'data-typed-ways=""'), 0, 'a view-only helper is offered ways to add');
  assert.match(SCREEN, /const writesOff = copy !== null \|\| viewOnly;/, 'view-only no longer joins the copy’s “nothing that writes”');
  // …and the same list for a host still offers them (the seam is the prop, not a blanket hide).
  const host = await renderGuestsScreen({ guests: [guestRow({ first_name: 'Maria', last_name: 'Santos' })], initialQuery: 'Maria' });
  assert.ok(count(host, 'data-typed-ways=""') + count(host, 'data-search-add=""') > 0, 'the host lost the add');
});

test('the same ways — ONE list, the imported openers — at the List’s empty field AND in the Map’s ≡', () => {
  for (const w of WAYS) assert.ok(SHEET.includes(`label: '${w}'`), `ADD_WAYS lost "${w}"`);
  assert.match(SCREEN, /ADD_WAYS\.map\(\(w\) =>/, 'the ways are not read from the one list');
  // 3 Nov (owner, "so fix their locations" — the filter only filters): the List's ways left the ≡ for ＋ Add ▾ beside the
  // field, where hosts type new guests: Type a name · From your people · Import a file.
  const map = SCREEN.slice(SCREEN.indexOf('const arrangeMenu: ThumbMenu'), SCREEN.indexOf('const [picks, setPicks]'));
  // 18–19 Nov 2026 (owner: "so we also do no need an add button because. our text box is search / add feature"): the
  // List's ＋ Add ▾ is gone. Type a name = the field (🔍 → ＋, `field.onAdd`); the other ways stand above the EMPTY field
  // while it has the cursor (`data-empty-ways`, the same `TypedWays` → `AddDoors`) and in the typed results.
  // 🎚 20 Nov (Guests redesign § 8): nothing ever after Show & sort. Since 1 Dec 2026 (simpler event dashboard, G2) the
  // look round left the List's row for Show & sort's "Look", so Show & sort is the row's one round. 🪑 Seat plan 2a (item 5):
  // Show & sort moved up to the ONE tool row; it stays here, alone after the field, only inside the plan's People step.
  // 📐 F (owner 12 Dec 2026, "Approve F"; drawing PR #9007 frame 1): row 1 is only Guests | Plan · ⚙, so ☑ Select and
  // Show & sort came back to the thumb — ☑ before the field, Show & sort after it, and still nothing after Show & sort.
  assert.match(SCREEN, /name="guests"\s+field=\{field\}\s+(?:\/\*[\s\S]*?\*\/\s+)?left=\{selectRound \? \[\{ node: selectRound \}\] : \[\]\}\s+right=\{\[\{ node: filterSheet \}\]\}\s*\/>/, 'the List’s thumb row seats something after Show & sort');
  assert.match(SCREEN, /onAdd: writesOff \|\| gview !== 'list' \? undefined : addTypedOrSheet,/, 'the field is not the add');
  assert.match(SCREEN, /\{fieldOn && !waysAway && !q && gview === 'list' && !selectMode && !writesOff \? \(\s*<div className=\{styles\.emptyWays\} data-empty-ways="" onPointerDown=\{holdFocus\} onMouseDown=\{holdFocus\}>\s*<TypedWays eventId=\{eventId\}/, 'the empty field does not offer the other ways');
  assert.match(SCREEN, /<AddDoors eventId=\{eventId\} rows \/>/, 'the ways are not the shipped doors');
  // (1 Dec 2026, G2: after the Map's "Look" group, its way back to the List.)
  assert.match(map, /extras: \[\.\.\.guestModes\.map\([^\n]*\), \.\.\.addWays\],/, 'Arrange ≡ does not list the ways to add');
  assert.match(map, /onExtra: \(k\) => \(k\.startsWith\('look:'\) \? pickView\(k\.slice\(5\) as GuestsView\) : void pickedAddWay\(k\)\),/, 'Arrange ≡ does not open a picked way');
  assert.match(SCREEN, /openAddWay\(k\.slice\(4\) as AddWayKey, eventId,/, 'a picked way is not opened by the shared opener');
  // The opener imports each sheet's own opener — never an event name typed by hand (capture-bar.tsx says why).
  const opener = SHEET.slice(SHEET.indexOf('export function openAddWay('));
  assert.match(opener, /openAddFromPeople\(\)/);
  assert.match(opener, /\/guests\/import`/);
  // 🔍 Owner 2026-10-27: "We do not need this on guests since our search bar provides the same feature" — the two ways are gone.
  assert.doesNotMatch(opener, /openQuickAdd\(\)|\/guests\/quick`/, 'Add with details / Paste many names came back');
  assert.ok(!SHEET.includes("label: 'Add with details'") && !SHEET.includes("label: 'Paste many names'"), 'a removed way is back in ADD_WAYS');
  assert.ok(!/setnayan:/.test(opener.slice(0, opener.indexOf('\n}'))), 'the opener re-dispatches an event name by hand');
});

test('Enter with no match still adds, and the typed Add row runs the same addTyped', () => {
  assert.match(SCREEN, /if \(typedLineIsAFilter\(v, facts, filterLabels\)\) return;\s*addTyped\(v\);/, 'Enter no longer adds');
  assert.match(SCREEN, /const addTypedOrSheet = \(v: string\) => \{\s*if \(addTyped\(v\) === NEEDS_BOTH_NAMES\) openAddGuest\(v\);/);
  assert.match(SCREEN, /<SearchAddRow query=\{q\} as="a guest" onAdd=\{addTypedOrSheet\}[^>]*\/>/, 'the typed Add row does not add the way Enter does');
  assert.match(SCREEN, /<AddWordChips[\s\S]{0,900}onAdd=\{addTypedOrSheet\}/, 'the word bar’s Add does not add the way Enter does');
  // One Add at a time (owner 10 Dec 2026, the word bar): when the box adds WITH hits (a tap on 🔍 turns it to ＋), the bar
  // carries the Add, so the list's typed Add steps aside — never two Adds on screen. Server render cannot press the
  // icon, so this reads the gate.
  assert.match(SCREEN, /\{q && !noMatch && !writesOff && addMode === 'search' \? \(\s*<div className=\{styles\.typedAdd\} data-typed-add=""/, 'the list’s typed Add shows while the bar adds too');
  assert.match(SCREEN, /onMode: setAddMode/, 'the screen does not hear the box’s mode');
  // Every word shows (controller review of #8968, 10 Dec 2026): the preview line wraps, never ends in "…".
  const card = readFileSync(join(HERE, 'search-add-card.tsx'), 'utf8');
  const preview = card.match(/<p [^>]*data-add-preview=""[^>]*>/)?.[0] ?? '';
  assert.ok(preview, 'the preview line moved — re-aim this guard');
  assert.doesNotMatch(preview, /\btruncate\b|line-clamp|text-ellipsis|whitespace-nowrap/, 'the preview line cuts its words');
  assert.match(preview, /\bbreak-words\b/, 'the preview line does not wrap');
  // The empty field's ways card: only while the box has the cursor, gone on blur and on the host's own scroll.
  assert.match(SCREEN, /\{fieldOn && !waysAway && !q && gview === 'list' && !selectMode && !writesOff \? \(\s*<div className=\{styles\.emptyWays\} data-empty-ways=""/, 'the ways card shows at rest or while scrolling');
  assert.match(SCREEN, /onBlur: \(\) => setFieldOn\(false\)/, 'the ways card stays after blur');
  assert.match(SCREEN, /window\.addEventListener\('wheel', away, \{ passive: true \}\);\s*window\.addEventListener\('touchmove', away, \{ passive: true \}\);/, 'a scroll does not put the ways card away');
  assert.doesNotMatch(SCREEN, /addEventListener\('scroll', away/, 'the pin’s own scroll would put the ways card away');
});

test('the Add label fits a phone — a long name is clipped inside its quotes, the "as …" end stays', () => {
  assert.equal(searchAddLabel('Maria', 'a guest'), 'Add “Maria” as a guest');
  const long = searchAddLabel('Seda Vertis North Grand Ballroom and Gardens', 'your own supplier');
  assert.ok(long.length <= SEARCH_ADD_LABEL_MAX, long);
  assert.match(long, /…” as your own supplier$/);
});
