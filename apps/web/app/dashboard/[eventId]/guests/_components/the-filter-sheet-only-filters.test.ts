/**
 * 🧾 THE FILTER ONLY FILTERS (owner, 3 Nov 2026: approved `docs/prototypes/guests_filter_popup_2026-11-03.html`, then
 * "so fix their locations" — remove "Do more" from the popup and move each action where it belongs).
 *
 *   1. The List's ≡ is the "Show & sort" sheet (`guests-filter-sheet.tsx`) — a `GuestPopup` from the bottom, mounted only
 *      while open: two topics (Who you see · How it is laid out), Show ▾ · +1s ▾ · Group by ▾ · Sort ▾ each ONE dropdown
 *      (`ChosenRow`), "· N applied" in the title, Clear all + "Show N guests" at the foot.
 *      8 Dec 2026 (owner, "this pop up is not simplified?"): the topics are told apart by a 24 px gap, not letter-spaced
 *      capitals (3 groups or fewer), and a row with its ⓘ draws no grey line under its name — the frame's in-sheet mode.
 *      The rules for every pop-up: app/_components/a-row-in-a-pop-up-explains-once.test.ts
 *   2. It holds NO action: no Select, no Excel, no way to add.
 *   3. Every option the old ≡ held is still offered (Show's five + Asking to join, +1s' two, Group by's five, Sort's three).
 *   4. The four actions live in their new homes: ＋ Add ▾ (Type a name · From your people · Import a file), ☑ Select on the
 *      top row, ⚙ › Download as Excel.
 *   5. "N applied" counts exactly the choices that differ from the plain list.
 *
 * Run: cd apps/web && npx tsx --test 'app/dashboard/*\/guests/_components/the-filter-sheet-only-filters.test.ts'
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { GUESTS_SHOW, GUESTS_SORTS, NO_GUESTS_FILTER, guestsFilterApplied, guestsFilterOptions } from '@/lib/guests-filter';
import { PLUS_ONE_FILTERS, ROSTER_VIEWS } from '@/lib/guest-roster-view';

const read = (f: string) => stripComments(readFileSync(join(__dirname, f), 'utf8'));
const ROUND = read('guests-filter-sheet.tsx');
const PANEL = read('guests-filter-panel.tsx');
// The sheet's frame (handle · title · Clear all | Show N) was extracted 2026-11-08 so the supplier's Clients list draws
// the SAME sheet (B1 step 4) — the Guests sheet re-mounts on it, byte-identical; its frame is still this sheet's.
const FRAME = stripComments(readFileSync(join(__dirname, '../../../../_components/show-sort-sheet.tsx'), 'utf8'));
const SHEET = ROUND + PANEL + FRAME;
const SCREEN = read('guests-screen.tsx');
const ROWS = stripComments(readFileSync(join(__dirname, '../../_components/guest-setup/guest-setup-rows.tsx'), 'utf8'));

test('1 · the sheet: a GuestPopup mounted only while open, two topics, four dropdowns, the count, Clear all, Show N (its panel loaded on first tap)', () => {
  assert.match(ROUND, /\{open \? <GuestsFilterPanel /, 'the sheet is not mounted only while open');
  assert.match(ROUND, /dynamic\(\(\) => import\('\.\/guests-filter-panel'\)/, 'the open sheet ships with the List again (the Maker draws the List — first-load budget)');
  assert.match(PANEL, /return \(\s*<ShowSortSheet\b/, 'the sheet is not the shared Show & sort frame');
  assert.match(FRAME, /return \(\s*<GuestPopup/, 'the sheet is not the shared pop-up');
  assert.match(SHEET, /absolute inset-x-0 bottom-0/, 'the sheet does not rise from the bottom (thumb reach)');
  assert.match(SHEET, /export const FILTER_SHEET_TOPICS = \['Who you see', 'How it is laid out'\] as const;/);
  // 🪟 8 Dec 2026: the topics stay (their names are read to a screen reader), but at ≤ 3 groups they are drawn as a 24 px
  // gap — the frame decides — and the rows are in the frame's in-sheet mode (one explanation per row).
  const GROUPS = stripComments(readFileSync(join(__dirname, '../../../../_components/sheet-groups.tsx'), 'utf8'));
  const headsFrom = Number(GROUPS.match(/export const SHEET_HEADS_FROM = (\d+);/)?.[1]);
  assert.match(FRAME, /export const SHOW_SORT_HEADS_FROM = SHEET_HEADS_FROM;/, 'Show & sort counts its groups by a rule of its own');
  const topics = (PANEL.match(/<ShowSortTopic /g) ?? []).length;
  assert.ok(topics > 0 && topics < headsFrom, 'the sheet grew to 4+ groups — its topics would show as headings; check the drawing');
  assert.match(FRAME, /<FormRowsInSheet\.Provider value>/, 'the Show & sort rows are not in the in-sheet mode');
  // 📐 F (12 Dec 2026): "Show as" leads the sheet when there is a choice, so the first topic is first only without it.
  assert.match(PANEL, /<ShowSortTopic name=\{FILTER_SHEET_TOPICS\[0\]\} first=\{!look\} \/>[\s\S]*<ShowSortTopic name=\{FILTER_SHEET_TOPICS\[1\]\} \/>/, 'a topic left the sheet');
  for (const name of ['Show', '+1s', 'Group by', 'Sort']) {
    assert.match(SHEET, new RegExp(`<ChosenRow[\\s\\S]{0,80}name="${name.replace('+', '\\+')}"[\\s\\S]{0,60}line=\\{`), `${name} is not ONE dropdown with its one line`);
  }
  // Four fixed dropdowns (Show, +1s, Group by, Sort) + the Look row (List · Map — 1 Dec 2026, simpler event dashboard G2),
  // each with its ⓘ. 🪑 Seat plan 2a (item 6): "Invited to" and the per-head services left for the Guests headline.
  assert.equal((SHEET.match(/about=\{\{ words: /g) ?? []).length, 5, 'a dropdown lost its ⓘ');
  // 📐 F (owner 12 Dec 2026, "Approve F"): the Look row became "Show as: List · Map · March", the sheet's first row.
  assert.match(SHEET, /<FormRow data="filter-look" name="Show as" line=\{LOOK_LINE\} about=\{\{ words: LOOK_ABOUT \}\}/, 'the Show as row (List · Map · March) left Show & sort');
  assert.ok(SHEET.indexOf('data="filter-look"') < SHEET.indexOf('<ShowSortTopic name={FILTER_SHEET_TOPICS[0]}'), 'Show as is not the sheet’s first row');
  assert.match(SHEET, /Show &amp; sort/);
  assert.match(SHEET, /· \{applied\} applied/, 'the title does not say how many choices are applied');
  assert.match(SHEET, /label="Clear all" disabled=\{applied === 0\} onClick=\{onClearAll\}/, 'Clear all is missing (or live with nothing applied)');
  assert.match(PANEL, /showLabel=\{`Show \$\{formatCount\(shown\)\} \$\{shown === 1 \? 'guest' : 'guests'\}`\}/, '"Show N guests" is missing');
  assert.match(FRAME, /label=\{showLabel\} onClick=\{onClose\}/, 'the frame does not draw the "Show N" it is given');
  // 🎚 1 Dec 2026 (simpler event dashboard, G2): the look round moved INTO the sheet ("Look"), so the sheet is the row's round.
  // 🔘 11 Dec 2026 (seat plan 2a, item 5): the sheet is the TOP row's round on the List; the thumb seats it only inside the
  // seat plan's People step (whose top row is the plan's own).
  // 📐 F (owner 12 Dec 2026, "Approve F"; drawing PR #9007 frame 1): row 1 is only Guests | Plan · ⚙, so the sheet is the
  // List's thumb round again — on the List and in the People step alike (from 1024 that thumb row stands in row 1).
  assert.match(SCREEN, /name="guests"\s+field=\{field\}[\s\S]{0,600}?right=\{\[\{ node: filterSheet \}\]\}/, 'the List’s thumb row does not seat the sheet');
  const rowAt = SCREEN.indexOf('data-first-row="" data-guests-top-row=""');
  assert.doesNotMatch(SCREEN.slice(rowAt, SCREEN.indexOf('</MenuSettingsButton>', rowAt)), /filterSheet/, 'the sheet is seated twice (row 1 and the thumb)');
});

test('2 · it only filters — no action inside', () => {
  assert.doesNotMatch(SHEET, /Select…|Save as Excel|Download|From your people|Import a file|ADD_WAYS|openAddWay|setSelectMode/, 'an action is back inside the filter');
  assert.doesNotMatch(SHEET, /Do more/, 'the "Do more" topic is back');
});

test('3 · every option the old ≡ held is still offered', () => {
  const list = guestsFilterOptions('list', NO_GUESTS_FILTER, { hasSides: true, seats: true });
  assert.deepEqual(list.filter((o) => o.group === 'Show').map((o) => o.label), GUESTS_SHOW.map((s) => s.label));
  // 🪑 Seat plan 2a: "No seat yet" is offered only once the event has tables — with none it would always be everyone.
  const noTables = guestsFilterOptions('list', NO_GUESTS_FILTER, { hasSides: true });
  assert.deepEqual(noTables.filter((o) => o.group === 'Show').map((o) => o.label), GUESTS_SHOW.filter((s) => s.key !== 'noseat').map((s) => s.label));
  assert.deepEqual(list.filter((o) => o.group === 'Group by').map((o) => o.label), ROSTER_VIEWS.map((v) => v.label));
  assert.deepEqual(list.filter((o) => o.group === 'Sort').map((o) => o.label), GUESTS_SORTS.map((s) => s.label));
  assert.match(SHEET, /of\('Show'\)\.map\(withCount\)\.concat\(asking \? \[\{ key: 'asking', label: asking\.label \}\] : \[\]\)/, '“Asking to join” left Show');
  assert.match(SHEET, /PLUS_ONE_FILTERS\.map\(/, 'the +1s choices are not the shipped ones');
  assert.equal(PLUS_ONE_FILTERS.length, 2);
  // A new Group by still clears the +1 narrowing: the sheet hands its picks to the screen's `pickFilter`.
  assert.match(SCREEN, /<GuestsFilterSheet\s+filter=\{filter\}\s+onFilter=\{pickFilter\}/, 'the sheet bypasses pickFilter (a new Group by would keep +1s)');
  assert.match(SCREEN, /const pickFilter = [\s\S]{0,200}setPlusFilter\(null\);/);
});

test('4 · each action in its new home', () => {
  // 18–19 Nov 2026 (owner: "our text box is search / add feature"): ＋ Add ▾ left the row. Type a name → the field itself
  // (`field.onAdd`); From your people · Import a file → the rows above the EMPTY field and in the typed results.
  assert.match(SCREEN, /onAdd: writesOff \|\| gview !== 'list' \? undefined : addTypedOrSheet,/, 'the field is not the add');
  assert.match(SCREEN, /data-empty-ways=""[^>]*>\s*<TypedWays eventId=\{eventId\}/, 'the empty field lost From your people · Import a file');
  assert.doesNotMatch(SCREEN, /action=\{addMenu\}/, '＋ Add ▾ is back beside the field that adds');
  // 🔘 11 Dec 2026 (item 5): ☑ Select is the top row's grey round, and it FILLS while selecting (a second press leaves).
  assert.match(SCREEN, /iconOnly\s+filled=\{selectMode\}\s+icon=\{SquareCheck\}\s+label="Select"[\s\S]{0,200}onClick=\{\(\) => \(selectMode \? leaveSelect\(\) : setSelectMode\(true\)\)\}\s+data-testid="guests-select"/, '☑ Select is not on the top row');
  assert.match(ROWS, /<DownloadExcelRow \/>/, 'Guests ⚙ has no Download as Excel');
});

test('5 · "N applied" counts exactly what differs from the plain list', () => {
  const plain = NO_GUESTS_FILTER;
  assert.equal(guestsFilterApplied(plain), 0);
  assert.equal(guestsFilterApplied({ ...plain, group: 'role' }), 0, 'Role picked back is the plain list');
  assert.equal(guestsFilterApplied({ ...plain, show: 'attending' }), 1);
  assert.equal(guestsFilterApplied(plain, { plus: false, asking: true }), 1, 'Asking to join is a Show');
  assert.equal(guestsFilterApplied({ show: 'none', group: 'side', sort: 'name' }, { plus: true, asking: false }), 4);
});
