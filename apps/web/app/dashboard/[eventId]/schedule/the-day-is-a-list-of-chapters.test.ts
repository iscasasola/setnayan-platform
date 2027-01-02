/**
 * the-day-is-a-list-of-chapters.test.ts — 📋 event chapters slice 8, THE EVENT DAY LOOK (owner-approved brief
 * SCHEDULE_SLICES_8_10_BRIEF_2026-11-05; prototype `prototypes/schedule_redesign_2026-11-04.html`).
 *
 *   1 · a chapter is a row sized by its content: start large, end small, its length; the gap between two chapters reads
 *       "1h 30m · free · travel to <venue>"; a supplier who has not picked is a dashed face; "Happening now" on the
 *       running chapter and its running moment;
 *   2 · where chapters are drawn the rail draws THE LIST, not the hour grid — and the list has no 👁 and no monospace;
 *   3 · the one row is pinned and tightens on scroll; "N chapters" is a door that narrows the day, reads as a chip
 *       with ✕, and a line under the date says what you see and how to clear it;
 *   4 · View as shows its state: a tinted chip with ✕ once a view is on;
 *   5 · the row's one action is "N need you ›" — the same requests sheet;
 *   6 · who sees a chapter is inside its ⓘ.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { dayList, facesWords, lengthWords, type ListChapter, type ListMoment } from '@/lib/day-list';

const DIR = dirname(fileURLToPath(import.meta.url));
const code = (f: string) => stripComments(readFileSync(join(DIR, f), 'utf8'));
const at = (hhmm: string) => `2026-12-18T${hhmm}:00.000Z`;

const CH: ListChapter[] = [
  { block_id: 'prep', label: 'Prep', block_type: 'pre_ceremony', start_at: at('09:00'), end_at: at('13:30'), location: 'Seda Vertis North' },
  { block_id: 'cer', label: 'Ceremony', block_type: 'ceremony', start_at: at('14:30'), end_at: at('15:30'), location: 'San Vicente Parish' },
  { block_id: 'rec', label: 'Reception', block_type: 'reception', start_at: at('18:00'), end_at: at('23:00'), location: 'San Vicente Parish' },
];
const MO: ListMoment[] = [
  { block_id: 'm1', parent_block_id: 'rec', label: 'Grand entrance', start_at: at('18:00'), end_at: at('18:30'), responsible_vendor_ids: ['v-dj'] },
  { block_id: 'm2', parent_block_id: 'rec', label: 'Dinner', start_at: at('18:30'), end_at: at('19:30'), responsible_vendor_ids: [] },
];
const names = new Map([['v-dj', 'DJ Migs'], ['v-flor', 'Petal & Co'], ['v-photo', 'Lumen Films']]);

test('1 · rows sized by content, the line between them, dashed faces and "Happening now"', () => {
  const rows = dayList({
    chapters: CH,
    moments: MO,
    names,
    vendorsOf: (id) => (id === 'cer' ? ['v-photo'] : id === 'rec' ? ['v-dj'] : []),
    pickingOf: (id) => (id === 'cer' ? ['v-flor'] : []),
    nowIso: at('18:40'),
  });
  const kinds = rows.map((r) => (r.kind === 'gap' ? `gap:${r.length}:${r.words}` : r.id));
  assert.deepEqual(kinds, ['prep', 'gap:1h:free · travel to San Vicente Parish', 'cer', 'gap:2h 30m:free', 'rec']);
  const prep = rows[0]!;
  assert.ok(prep.kind === 'chapter');
  if (prep.kind !== 'chapter') return;
  assert.equal(prep.start, '9 AM');
  assert.equal(prep.end, 'to 1:30 PM');
  assert.equal(prep.length, '4h 30m');
  const cer = rows.find((r) => r.id === 'cer');
  assert.ok(cer?.kind === 'chapter' && cer.faces.some((f) => f.picking && f.initials === 'PC'), 'a supplier who has not picked is not a dashed face');
  assert.equal(cer?.kind === 'chapter' && cer.facesWords, '1 supplier · 1 picking');
  const rec = rows.find((r) => r.id === 'rec');
  assert.ok(rec?.kind === 'chapter' && rec.now, 'the running chapter is not "now"');
  assert.equal(rec?.kind === 'chapter' && rec.nowWords, 'Happening now · 6:40 PM');
  assert.ok(rec?.kind === 'chapter' && rec.moments.find((m) => m.id === 'm2')?.now, 'the running moment is not marked');
  assert.ok(rows.filter((r) => r.kind === 'chapter' && r.now).length === 1, 'more than one chapter is "now"');
  assert.equal(facesWords([]), 'No supplier yet');
  assert.equal(lengthWords(90), '1h 30m');
});

test('1b · once a part was started, the row names that part, not the one the clock is at', () => {
  const list = (started: Parameters<typeof dayList>[0]['started'], nowIso: string | null = at('18:40')) =>
    dayList({ chapters: CH, moments: MO, names, vendorsOf: () => [], nowIso, started });
  const on = (rows: ReturnType<typeof dayList>) => rows.filter((r) => r.now).map((r) => r.id);
  const moments = (rows: ReturnType<typeof dayList>) => rows.flatMap((r) => (r.kind === 'chapter' ? r.moments.filter((m) => m.now).map((m) => m.id) : []));
  assert.deepEqual([on(list(null)), moments(list(null))], [['rec'], ['m2']]);
  // The ceremony started late and still runs.
  const late = list({ part: { block_id: 'cer', parent_block_id: null } });
  assert.deepEqual([on(late), moments(late)], [['cer'], []]);
  // A moment that runs marks its chapter's row and itself.
  const inside = list({ part: { block_id: 'm1', parent_block_id: 'rec' } });
  assert.deepEqual([on(inside), moments(inside)], [['rec'], ['m1']]);
  // Between two parts, or after the last: no row is on, whatever the clock says.
  assert.deepEqual(on(list({ part: null })), []);
  // Not the day: nothing is on.
  assert.deepEqual(on(list({ part: { block_id: 'cer', parent_block_id: null } }, null)), []);
  assert.match(code('_components/day-rail.tsx'), /const run = isEventDay \? deriveRunOfShow\(/);
});

test('1d · after the day a chapter nobody was on says nothing, and no supplier "needs a chapter"', async () => {
  const React = (await import('react')).default;
  (globalThis as { React?: unknown }).React = React;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { DayList } = await import('./_components/day-list');
  const rows = dayList({ chapters: CH, moments: MO, names, vendorsOf: (id) => (id === CH[0]!.block_id ? ['v1'] : []) });
  const unset = [{ id: 'u', label: 'After party', location: null, suppliers: 0, moments: 0 }];
  const draw = (over: boolean) => renderToStaticMarkup(React.createElement(DayList, { rows, unset, canEdit: true, onOpen: () => {}, onDelete: () => {}, over }));
  assert.match(draw(false), /No supplier yet/, 'premise: before and on the day it says so');
  assert.doesNotMatch(draw(true), /No supplier yet/);
  assert.match(draw(true), /1 supplier/, 'who was there stays as the record');
  assert.match(code('page.tsx'), /over: clock\.nowMs >= clock\.closesMs/);
  assert.match(code('_components/chapters-host.tsx'), /liveChapters\.length === 0 \|\| over\) return \[\]/);
  assert.match(code('_components/chapters-host.tsx'), /input\.measured && !over \? \(input\.picking/);
});

test('1c · who may not read the suppliers is not told a chapter has none', async () => {
  const React = (await import('react')).default;
  (globalThis as { React?: unknown }).React = React;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { DayList } = await import('./_components/day-list');
  const rows = dayList({ chapters: CH, moments: MO, names, vendorsOf: () => [] });
  const unset = [{ id: 'u', label: 'After party', location: null, suppliers: 0, moments: 0 }];
  const draw = (suppliersUnread: boolean) =>
    renderToStaticMarkup(React.createElement(DayList, { rows, unset, canEdit: false, onOpen: () => {}, onDelete: () => {}, suppliersUnread }));
  assert.match(draw(false), /No supplier yet/, 'premise: a day whose suppliers were read says so');
  assert.doesNotMatch(draw(true), /supplier/i);
  assert.match(code('page.tsx'), /suppliersUnread: suppliersUnread \|\| isDelegateWithoutArea\(viewer, 'vendors'\)/);
  assert.match(code('_components/chapters-host.tsx'), /\{suppliersUnread \? null : ` · \$\{formatCount\(suppliers\.length\)\} supplier/);
});

test('2 · with chapters the rail draws the list — no hour grid, no 👁, no monospace', () => {
  const rail = code('_components/day-rail.tsx');
  assert.match(rail, /if \(ch\) \{[\s\S]{0,3400}<DayList\s+rows=\{list\}/, 'the chapters day is still the hour grid');
  const list = code('_components/day-list.tsx');
  assert.doesNotMatch(list, /\bEye\b|EyeOff|font-mono/, 'the list shows an eye or a monospace time');
  assert.match(list, /tabular-nums/);
  assert.match(list, /<SwipeToDelete/, 'a chapter row does not swipe to remove');
});

test('3 · the pinned row, its tighter face, the chapter door and the line under the date', () => {
  const line = code('_components/schedule-one-line.tsx');
  assert.match(line, /sticky top-\[var\(--gs-top,0px\)\] z-20/, 'the row is not pinned (under the app bar)');
  assert.match(line, /setTight\(window\.scrollY > 24\)/, 'the row does not tighten on scroll');
  // 🧭 Simplest Schedule (3 Dec 2026): ONE dropdown — the views, then Show; picking a chapter narrows the day to it.
  assert.match(line, /if \(chapters && key === SHOW_ALL\) return chapters\.setDayFilter\(null\);/);
  assert.match(line, /return chapters\.setDayFilter\(key\.slice\(SHOW_ONE\.length\)\);/, 'Show narrows nothing');
  assert.match(line, /aria-label="Show every chapter"/, 'a narrowed day has no ✕');
  assert.match(line, /Seeing the day as <b[^>]*>\{lensOn\}<\/b>/, 'a view on is not said under the date');
  assert.match(line, /Showing <b[^>]*>\{narrowed\.label\}<\/b> only\s*<\/>/, 'a narrowed day is not said under the date (and says only that)');
  const rail = code('_components/day-rail.tsx');
  assert.match(rail, /const shown = ch\.dayFilter \? rows\.filter\(\(m\) => m\.block_id === ch\.dayFilter\) : rows;/, 'the door narrows nothing');
});

test('4 · View as shows its state as a chip with ✕', () => {
  const v = code('_components/schedule-view-as.tsx');
  assert.match(v, /const chip = round && lens\.kind !== 'everyone';/);
  assert.match(v, /data-view-as-clear=""/);
  assert.match(v, /onClick=\{\(\) => onLens\(\{ kind: 'everyone' \}\)\}/);
});

test('5 · the row’s one action opens what needs you', () => {
  const rail = code('_components/day-rail.tsx');
  assert.match(rail, /data-schedule-need-you=\{requests\.length \+ ch\.needsChapter\.length\}/);
  assert.match(rail, /onClick=\{\(\) => \(ch\.needsChapter\.length > 0 \? ch\.openNeeds\(\) : setSheet\(\{ kind: 'requests' \}\)\)\}\s*data-schedule-need-you/, 'need-you opens something else');
});

test('6 · who sees a chapter is in its ⓘ', () => {
  const host = code('_components/chapters-host.tsx');
  assert.match(host, /'Who sees it: guests — it is on the invitation/);
  assert.match(host, /'Who sees it: you, your coordinator and its suppliers/);
});
