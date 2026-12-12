/**
 * 🔒 THE TOP ROW IS `GUESTS 34 | PLAN`; ⚙ HOLDS SETTINGS ONLY; MARCH IS A "SHOW AS" (owner 12 Dec 2026, "Approve F",
 * then "Can you place Guests icon and Plan icon"; drawing PR #9007, `build-sessions/guests-headline-one-card-2026-12-12/`,
 * frames F 1–3; specs DECISION_LOG ba3bb32).
 *
 *   · Row 1 is ONE switch of two equal halves, who and where: Guests wears lucide `Users` and its count; the Plan wears the
 *     blueprint floor plan (`components/blueprint-icon.tsx`). The word is "Plan"; the address stays `gview=seats`.
 *   · ⚙ stands alone at the right and holds settings only — never a view. March left it: no `OpenMarchContext`, no
 *     "Plan the day" row, and its sheet line is the one without March.
 *   · List · Map · March are one "Show as" choice, at the top of Show & sort; while March is shown, "Shown as March ✕"
 *     takes you back to the List.
 *
 * Supersedes tests 1 and 3 of `the-top-row-is-guests-and-seats.test.ts` (Guests · Seats; March in ⚙), which keeps the
 * parts F did not change. Sabotage (each seen red, then restored): the Plan half without `BlueprintIcon` → 1 · ⚙ shown
 * on the Plan → 2 · a "Plan the day" row back in ⚙ → 3 · March dropped from `GUESTS_SHOW_AS` → 4 · the chip's ✕ going
 * nowhere → 5.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { GUESTS_SHOW_AS, GUESTS_TOPS, GUESTS_TOP_LABEL, guestsViewHref, topOfView } from '@/lib/guests-views';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
const SCREEN = read('_components/guests-screen.tsx');
const PANEL = read('_components/guests-filter-panel.tsx');
const SHEET = read('_components/guests-filter-sheet.tsx');
const CONTEXT = read('_components/guest-actions-context.tsx');
const SETUP = read('../_components/guest-setup/guest-setup-rows.tsx');
const MENU = stripComments(readFileSync(join(WEB, 'lib', 'menu-settings.ts'), 'utf8'));
const ICON = readFileSync(join(WEB, 'components', 'blueprint-icon.tsx'), 'utf8');

test('1 · the switch is Guests | Plan: Users + count, the blueprint + "Plan", and the Plan is still gview=seats', () => {
  assert.deepEqual([...GUESTS_TOPS], ['guests', 'plan']);
  assert.deepEqual(GUESTS_TOP_LABEL, { guests: 'Guests', plan: 'Plan' });
  assert.equal(topOfView('seats'), 'plan');
  for (const v of ['list', 'map', 'march'] as const) assert.equal(topOfView(v), 'guests', `${v} is not under Guests`);
  assert.equal(guestsViewHref('e1', 'seats'), '/dashboard/e1/guests?gview=seats', 'the Plan changed its address');

  const at = SCREEN.indexOf('const placeOptions: PillOption<GuestsTop>[] = [');
  assert.ok(at > 0, 'the place options were not found');
  const opts = SCREEN.slice(at, SCREEN.indexOf('];', at));
  assert.match(opts, /\{ key: 'guests', label: guestsWord,/, 'the Guests half lost its icon and count');
  assert.match(opts, /guestsViews\.includes\('seats'\)[\s\S]*key: 'plan' as const[\s\S]*<BlueprintIcon [^>]*\/>\s*\{GUESTS_TOP_LABEL\.plan\}/, 'the Plan half is not the blueprint + "Plan"');
  assert.doesNotMatch(opts, /'march'|'seats' as const/, 'March or the old Seats word is back on the row');
  const word = SCREEN.slice(SCREEN.indexOf('const guestsWord = ('), at);
  assert.match(word, /<Users [^>]*\/>\s*\{GUESTS_TOP_LABEL\.guests\}/, 'Guests does not wear lucide Users');
  assert.match(word, /\{measured \? \(\s*<b className="tabular-nums" data-guests-top-count="">\s*\{formatCount\(stats\.total\)\}/, 'the count is not the headline’s own, or shows before it is read');
  // Two EQUAL halves that fill the row (not a hugging pill beside an empty space).
  assert.match(SCREEN, /<PillSelector\s+label="Guests or the plan"\s+value=\{placeValue\}\s+options=\{placeOptions\}\s+data="guests-places"/);
  assert.doesNotMatch(SCREEN.slice(SCREEN.indexOf('label="Guests or the plan"'), SCREEN.indexOf('label="Guests or the plan"') + 300), /grow=\{false\}/, 'the halves stopped growing');
  assert.match(SCREEN, /if \(k === 'plan'\) chooseSeat\(seatMode === 'list' \? '2d' : seatMode\);/, 'the Plan half does not open the plan');
  assert.match(SCREEN, /const placeValue: GuestsTop = onPlan \? topOfView\(gview\) : 'guests';/, 'People (seating in the list) is not under Guests');
  // The icon is the drawing's own blueprint, on lucide's grid.
  for (const d of ['<rect x="3" y="3" width="18" height="18" rx="2" />', '<path d="M3 12h7v9" />', '<path d="M14 3v5" />', '<path d="M14 12h7" />'])
    assert.ok(ICON.includes(d), `the blueprint lost ${d}`);
  assert.match(ICON, /viewBox="0 0 24 24"[\s\S]*stroke="currentColor"/, 'the blueprint is off lucide’s grid or colour');
});

test('2 · ⚙ stands alone and holds settings only: no view inside it, and it steps aside on the Plan (the plan’s own ⚙)', () => {
  assert.match(SCREEN, /\{setup && !editingSeats && !onPlan \? \(\s*<MenuSettingsButton menu="guests" open=\{settingsOpen\} onOpenChange=\{openSettings\} tour="guests-setup">/);
  assert.doesNotMatch(SCREEN, /<MenuSettingsButton menu="guests"[^>]*line=/, 'the ⚙ line switches on the march again');
  const rowAt = SCREEN.indexOf('data-first-row="" data-guests-top-row=""');
  const row = SCREEN.slice(rowAt, SCREEN.indexOf('</MenuSettingsButton>', rowAt));
  assert.doesNotMatch(row, /<ActionButton[^>]*data-testid="guests-select"|filterSheet/, '☑ Select or Show & sort is back in row 1 (F moved them to the thumb row)');
  assert.match(SCREEN, /left=\{selectRound \? \[\{ node: selectRound \}\] : \[\]\}\s*right=\{\[\{ node: filterSheet \}\]\}/, '☑ and Show & sort are not at the thumb');
});

test('3 · March left ⚙: no OpenMarch context, no "Plan the day" row, one Guests ⚙ line', () => {
  for (const [name, src] of [['guests-screen.tsx', SCREEN], ['guest-actions-context.tsx', CONTEXT], ['guest-setup-rows.tsx', SETUP]] as const) {
    assert.doesNotMatch(src, /OpenMarchContext|useOpenMarch|openMarch\b/, `${name} still opens the March from ⚙`);
  }
  assert.doesNotMatch(SETUP, /MarchRow|PLAN_THE_DAY|Plan the day|marchHere/, 'the "Plan the day" row is back in ⚙');
  // (#9006, 11 Dec: the lock card leads the sheet; with March gone, the last group is the RSVP questions.)
  assert.match(SETUP, /<LockCard [^>]*\/>[\s\S]*<Cluster name=\{GUESTS_SETTINGS_CLUSTERS\[2\]\} className="order-4">/, 'the lock card no longer leads ⚙');
  assert.doesNotMatch(SETUP, /className="order-5"/, 'a group stands after the RSVP questions again (March’s old seat)');
  assert.match(MENU, /guests: \{\s*door: 'first-row-gear',\s*sheet: 'Guests settings',\s*line: 'Guest list, replies\.',/, 'the Guests ⚙ line names March again');
  assert.doesNotMatch(MENU, /GUESTS_SHEET_NO_MARCH|March, how guests get in/, 'a second Guests ⚙ line is back');
});

test('4 · "Show as: List · Map · March" is the first row of Show & sort, March only where the event prints one', () => {
  assert.deepEqual([...GUESTS_SHOW_AS], ['list', 'map', 'march']);
  assert.match(PANEL, /export const FILTER_SHEET_TOPICS = \['Who you see', 'How it is laid out'\] as const;/);
  assert.match(SCREEN, /const showAs: GuestsShowAs\[\] = GUESTS_SHOW_AS\.filter\(\(v\) => guestsViews\.includes\(v\)\);/, 'March is offered where the event has none');
  assert.match(
    SCREEN,
    /look=\{showAs\.length > 1 \? \{ value: gview === 'map' \|\| gview === 'march' \? gview : 'list', options: showAs, onPick: \(v\) => pickView\(v\) \} : null\}/,
    'the sheet’s Show as does not carry March or the look in use',
  );
  assert.match(SHEET, /look\?: \{ value: GuestsShowAs; options: readonly GuestsShowAs\[\]; onPick: \(next: GuestsShowAs\) => void \} \| null;/);
  const lookAt = PANEL.indexOf('<FormRow data="filter-look" name="Show as"');
  assert.ok(lookAt > 0, 'the sheet does not draw "Show as"');
  assert.ok(lookAt < PANEL.indexOf('<ShowSortTopic name={FILTER_SHEET_TOPICS[0]}'), '"Show as" is not at the top of the sheet');
  assert.match(PANEL, /<ShowSortTopic name=\{FILTER_SHEET_TOPICS\[0\]\} first=\{!look\} \/>/);
  assert.match(PANEL, /list: \{ Icon: ListIcon, word: 'List' \},\s*map: \{ Icon: Network, word: 'Map' \},\s*march: \{ Icon: Footprints, word: 'March' \},/);
  assert.match(PANEL, /if \(k !== look\.value\) look\.onPick\(k\);\s*onClose\(\);/, 'picking a look leaves the sheet over it');
  // The Map’s own round names the same choice — its way back.
  assert.match(SCREEN, /extras: \[\.\.\.guestModes\.map\(\(o\) => \(\{ key: `look:\$\{o\.key\}`, label: o\.label, group: 'Show as' \}\)\), \.\.\.addWays\]/);
});

test('5 · while March (or the Map) is shown, "Shown as … ✕" takes you back to the List', () => {
  assert.match(SCREEN, /\{measured && gview !== 'seats' \? \(/, 'the headline is not over the March');
  const at = SCREEN.indexOf('data-guests-shown-as="march"');
  assert.ok(at > 0, 'there is no "Shown as March" chip');
  const chip = SCREEN.slice(SCREEN.lastIndexOf("{gview === 'march' ? (", at), SCREEN.indexOf('{summary}', at));
  assert.match(chip, /onClick=\{\(\) => pickView\('list'\)\}/, 'the chip’s ✕ does not go back to the List');
  assert.match(chip, /Shown as \{GUESTS_VIEW_LABEL\.march\}\s*<X /, 'the chip does not read "Shown as March ✕"');
  assert.match(chip, /<span className="sr-only">, back to the list<\/span>/, 'the chip does not say where ✕ goes');
  // 🗺 …and its twin on the Map (controller, 12 Dec): every look that is not the List says its way back. The Map folds the
  // summary away, so its chip stands in the pinned block, right under row 1 — never inside the folding summary.
  const mapAt = SCREEN.indexOf('data-guests-shown-as="map"');
  assert.ok(mapAt > 0, 'there is no "Shown as Map" chip');
  const mapChip = SCREEN.slice(SCREEN.lastIndexOf("{gview === 'map' ? (", mapAt), SCREEN.indexOf('</p>', mapAt));
  assert.match(mapChip, /onClick=\{\(\) => pickView\('list'\)\}/, 'the Map chip’s ✕ does not go back to the List');
  assert.match(mapChip, /Shown as \{GUESTS_VIEW_LABEL\.map\}\s*<X /, 'the Map chip does not read "Shown as Map ✕"');
  assert.match(mapChip, /<span className="sr-only">, back to the list<\/span>/);
  assert.ok(mapAt > SCREEN.indexOf('data-first-row=""') && mapAt < SCREEN.indexOf('<GuestListStatus'), 'the Map chip is not under row 1 in the pinned block');
});
