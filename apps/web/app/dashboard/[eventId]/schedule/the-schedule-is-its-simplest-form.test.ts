/**
 * 🧭 THE SCHEDULE IN ITS SIMPLEST FORM (owner 3 Dec 2026: *"schedule needs to be fixed in desktop and functionality. can
 * you make it in its simplest form that follows all our plans?"* · *"adding a chapter does not allow me to pick a time
 * as well"*; approved drawing `prototypes/schedule_simplest_2026-12-03/`, its fault list on the Notes tab).
 *
 * Each guard tests the claim, not a proxy:
 *   1 · the filter applies to the chapters with no time (and the day's list narrows them like any other);
 *   2 · no chapter renders outside the list — the no-time group is INSIDE `<DayList>`, before "+ Add a chapter";
 *   3 · Add a chapter has a start, an end and a venue — and the create door carries the end and the venue;
 *   4 · the two counts agree — the dropdown's Event Day number IS the row's "N chapters";
 *   5 · a desktop never shows an empty middle while chapters exist — the next chapter opens by itself;
 *   6 · the one dropdown: views, then Show; no second chapter dropdown, no "+ New chapter", one clear (the chip's ✕);
 *   7 · a desktop time is typed and seen — the time box is not hidden on a fine pointer;
 *   8 · "Needs a chapter" is one press with Undo through the Booked assign (`saveWhere`), never a fork;
 *   9 · Release ▸ opens Release; the people column reads names in full; no "Venue TBA" placeholder on the page.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { dayList, nextChapterId } from '@/lib/day-list';

const HERE = 'app/dashboard/[eventId]/schedule';
const code = (rel: string) => stripComments(readFileSync(join(process.cwd(), HERE, rel), 'utf8'));
const lib = (rel: string) => stripComments(readFileSync(join(process.cwd(), rel), 'utf8'));

const T = (h: number, m = 0) => `2026-12-18T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`;
const chapter = (id: string, start: string, end: string | null, extra: Partial<{ time_tba: boolean }> = {}) => ({
  block_id: id,
  label: id,
  block_type: 'custom',
  start_at: start,
  end_at: end,
  location: null,
  ...extra,
});

test('1 · the filter applies to the chapters with no time', () => {
  const rail = code('_components/day-rail.tsx');
  assert.match(
    rail,
    /const tbaChapters = useMemo\([\s\S]{0,260}m\.time_tba && chapterStage\(m, ch\.eventDay\) === 'day' && \(!ch\.dayFilter \|\| m\.block_id === ch\.dayFilter\)/,
    'a chapter with no time ignores the day filter',
  );
});

test('2 · no chapter renders outside the list', () => {
  const rail = code('_components/day-rail.tsx');
  // The old second list after the day is gone: every no-time chapter goes through DayList's `unset` group.
  assert.doesNotMatch(rail, /<ul data-chapters-tba/, 'a second list of chapters is drawn after the day');
  assert.match(rail, /unset=\{dateKey === rails\[rails\.length - 1\]\?\.dateKey \? unsetRows : \[\]\}/, 'the no-time chapters are not handed to the list');
  const list = code('_components/day-list.tsx');
  const group = list.indexOf('data-chapters-tba');
  const add = list.indexOf('data-day-add-row');
  const close = list.indexOf('</ol>');
  assert.ok(group > 0 && add > group && close > add, 'the "Time not set" group is not inside the list, before + Add a chapter');
  assert.doesNotMatch(list, /PHASE_TINT|style=\{\{ background: tint \}\}/, 'a row still wears the tinted spine');
});

test('3 · Add a chapter has a start, an end and a venue — and they are saved', () => {
  const sheets = code('_components/chapter-sheets.tsx');
  const start = sheets.indexOf('export function NewChapterSheet');
  const body = sheets.slice(start, sheets.indexOf('const TYPE_A_NAME', start));
  assert.match(body, /<TimeRow\s+name="Starts"/, 'no start');
  assert.match(body, /<TimeRow\s+name="Ends"/, 'no end');
  assert.match(body, /<ChosenRow\s+name="Venue"/, 'no venue');
  assert.match(body, /label=\{state === 'saving' \? 'Adding…' : 'Add chapter'\}/);
  assert.doesNotMatch(body, /Leave it blank while the time is not known/, 'guidance copy is back');
  assert.match(sheets, /\.\.\.\(!tba && extra\?\.endLocal \? \{ end_at: extra\.endLocal \} : \{\}\)/, 'the end is never sent');
  assert.match(sheets, /\.\.\.\(extra\?\.location \? \{ location: extra\.location \} : \{\}\)/, 'the venue is never sent');
  const host = code('_components/chapters-host.tsx');
  assert.match(host, /doors\.create\(blockId, label, startLocal, tba, \{ endLocal, location: venue \|\| null \}\)/);
});

test('4 · the two counts agree', () => {
  const line = code('_components/schedule-one-line.tsx');
  assert.match(line, /const countOf = \(v: \{ key: ScheduleLineView; count: number \}\) => \(chapters && v\.key === 'event-day' \? dayChapters\.length : v\.count\);/);
  assert.match(line, /trail: countOf\(v\) > 0 \? \{ text: formatCount\(countOf\(v\)\)/, 'the dropdown does not use the one count');
  assert.match(line, /const chapterCount = viewChapters\.length;/);
  // On Event Day both read the same list of chapters on the day.
  assert.match(line, /const dayChapters = chapters \? chapters\.chapters\.filter\(\(c\) => chapterStage\(c, chapters\.eventDay\) === 'day'\) : \[\];/);
});

test('5 · a desktop never shows an empty middle while chapters exist', () => {
  const host = code('_components/chapters-host.tsx');
  // (Follow-ups: on Planning Stage a step takes the middle first — `schedule-follow-ups.test.ts` guard 4.)
  assert.match(host, /const shownId = pickedId \?\? filterOn \?\? \(stepShownId \? null : nextChapterId\(inView, wallNow\)\);/, 'the middle waits for a tap');
  assert.doesNotMatch(host, /Open a chapter to see it here/, 'the empty middle is back');
  // The rule itself: any chapter → an id; the running one on the day; the next one ahead; the first if all are past.
  const cs = [chapter('a', T(14, 30), T(15, 30)), chapter('b', T(17), T(19)), chapter('c', T(19), T(23)), chapter('p', T(0), null, { time_tba: true })];
  assert.equal(nextChapterId(cs, null), 'a');
  assert.equal(nextChapterId(cs, T(17, 30)), 'b');
  assert.equal(nextChapterId(cs, T(16)), 'b');
  assert.equal(nextChapterId(cs, T(23, 30)), 'a');
  assert.equal(nextChapterId([chapter('p', T(0), null, { time_tba: true })], null), 'p');
  assert.equal(nextChapterId([], null), null);
  const line = code('_components/schedule-one-line.tsx');
  assert.match(line, /data-schedule-chapter-pane=""/);
  assert.match(line, /\{chapterPane \? \(/, 'the middle is drawn with nothing in it');
});

test('6 · one dropdown: the views, then Show; one clear', () => {
  const line = code('_components/schedule-one-line.tsx');
  assert.doesNotMatch(line, /data-schedule-chapter-door/, 'a second chapter dropdown is back');
  assert.doesNotMatch(line, /chapter:new|\+ New chapter/, '+ New chapter is in the day’s dropdown');
  assert.match(line, /\{ key: SHOW_ALL, label: 'Every chapter', group: 'Show' \}/);
  assert.match(line, /aria-label="Show every chapter"/, 'the chip has no ✕');
  assert.equal((line.match(/setDayFilter\(null\)/g) ?? []).length, 2, 'the filter is cleared in more than the chip and its own Show row');
  assert.match(line, /dim=\{settled\}/, 'the open dropdown does not dim the page');
  const pick = lib('app/dashboard/[eventId]/website/editor/_components/pick-menu.tsx');
  assert.match(pick, /open && dim && !asSheet \? <PickScrim/, 'dim draws no backdrop');
  assert.match(lib('app/dashboard/[eventId]/website/editor/_components/pick-menu-scrim.tsx'), /<OverlayBackdrop onClose=\{onClose\} className="z-\[94\]"/, 'the dim is not the one scrim');
});

test('7 · a desktop time is typed and seen', () => {
  const time = lib('app/_components/form-row-time.tsx');
  assert.match(time, /\[@media\(pointer:fine\)\]:opacity-100/, 'the time box stays unseen on a desktop');
  assert.match(time, /\[@media\(pointer:fine\)\]:hidden/, 'the words and the box both show on a desktop');
  assert.match(time, /if \(e\.key === 'Enter'\)/, 'Enter does not keep the time');
});

test('8 · Needs a chapter is one press with Undo, through the Booked assign', () => {
  const host = code('_components/chapters-host.tsx');
  assert.match(host, /import \{ saveWhere \} from '\.\.\/\.\.\/vendors\/_components\/booked-where';/);
  assert.doesNotMatch(host, /rpc\('set_supplier_where'/, 'the assign is forked');
  assert.match(host, /label: 'Undo',[\s\S]{0,160}withVendor\(a\.chapterId, a\.vendorId, false\)/, 'no Undo');
  const people = code('_components/schedule-people.tsx');
  assert.match(people, /label=\{`Add to \$\{s\.chapterLabel\}`\}/);
});

test('9 · Release opens Release; names in full; no "Venue TBA" on the page', () => {
  const people = code('_components/schedule-people.tsx');
  assert.match(people, /onClick=\{\(\) => onRelease\?\.\(\)\} data-people-release=""/);
  assert.doesNotMatch(people, /openSettings/, 'Release still opens Schedule settings');
  assert.doesNotMatch(people, /\btruncate\b/, 'a name is cut');
  const host = code('_components/chapters-host.tsx');
  assert.match(host, /<ReleaseRow eventId=\{eventId\} release=\{input\.release\} \/>/);
  for (const f of ['_components/chapters-host.tsx', '_components/day-list.tsx', '_components/schedule-one-line.tsx']) {
    assert.doesNotMatch(code(f), /chapterWhere\(|VENUE_TBA|Venue TBA/, `${f} prints a placeholder venue`);
  }
  // The list rows say nothing about a venue they do not have.
  const rows = dayList({ chapters: [chapter('a', T(14), T(15))], moments: [], names: new Map(), vendorsOf: () => [] });
  assert.equal(rows[0]?.kind === 'chapter' && rows[0].chapter.location, null);
});

test('10 · the page uses the whole body and the row is full width', () => {
  const page = code('page.tsx');
  assert.doesNotMatch(page, /xl:max-w-\[100rem\]/, 'the page is an island again');
  assert.match(page, /oneLine \? ' lg:max-w-none' : ''/);
  const line = code('_components/schedule-one-line.tsx');
  const row = line.indexOf('data-schedule-line=""');
  const grid = line.indexOf('data-schedule-panes=""');
  assert.ok(row > 0 && grid > row, 'the pinned row sits inside a column');
  assert.match(line, /sticky top-\[var\(--gs-top,0px\)\]/, 'the row pins behind the app bar');
  const host = code('_components/chapters-host.tsx');
  assert.doesNotMatch(host, /data-schedule-day-pane/, 'the host still puts the row in the first column');
});

test('11 · a row of the settings runs its own press before the settings close', () => {
  // Closing in the capture phase took the row off the page before its press ran: "Running late" opened nothing.
  const host = code('_components/chapters-host.tsx');
  assert.doesNotMatch(host, /onClickCapture/, 'a sheet closes before its row has run');
  assert.equal(host.match(/onClick=\{\(e\) => \{\s*if \(\(e\.target as HTMLElement\)\.closest\('\[data-settings-closes\]'\)\)/g)?.length, 2);
});
