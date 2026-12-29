/**
 * a-search-that-adds-shows-add.test.ts — SEARCH OR ADD: THE MAGNIFYING GLASS BECOMES ＋, ONLY WHERE A SEARCH CAN ADD.
 *
 * Owner, 18–19 Nov 2026, verbatim: *"so we also do no need an add button because. our text box is search / add
 * feature"* · *"if there is no search and needs to be added the magnifying glass icon changes to add"* · *"if ever they
 * search but they want to add. they tap that search icon to become add icon"* · *"perfect search and add bar is good.
 * tap the magnifying glass to convert it to add."* · *"not all search bar converts to add. just only those that needs
 * conversion"* · colour: *"if we are adding the text goes red as well / search is black / Private is blue"* ·
 * the morph: *"search to add OK"* · 10 Dec 2026, the resting look: *"On the guests when we are searching or adding a
 * guest. It should not just show search icon, but a combination of search and add. This was already planned before and
 * there is an icon already for that"*.
 *
 *   1 · no match → ＋ (`data-mode=add`); a match → 🔍; an empty box → 🔍 (rendered through the real ThumbRow);
 *   2 · a tap on 🔍 while there are matches → ＋; as ＋ the tap adds; on an empty box it is still tap-and-type;
 *   3 · the field keeps the cursor after an icon tap (the press is refused its default, pointer and mouse);
 *   4 · a row WITHOUT `onAdd` never shows ＋ — the plain magnifier, no mode; the shared SearchBox the same;
 *   5 · no list that adopted Search-or-add still seats a separate ＋ Add beside it, unless it is listed as KEPT;
 *   6 · every way the removed buttons opened is still reachable — each `ADD_WAYS` entry, Clients' sheet, "Add your own";
 *   7 · add = red (`--color-mulberry`) icon AND typed words; search = ink; no other red, and never the private blue;
 *   8 · the morph: one svg, ring · bar1 · bar2 · bar3, ① Quick ② Move on Settle, back the exact reverse, by
 *       transitions on `data-mode` (no keyframes), reduced motion = at once;
 *   9 · as ＋, Enter adds what was typed;
 *  10 · AT REST a search that adds shows search AND add — the glass, its handle and a small ＋ inside the glass, drawn
 *       from the same strokes the morph grows into the ＋ (owner 10 Dec); a search without `onAdd` keeps the plain glass;
 *  11 · THE BOX HAS NO DRAG (owner 10 Dec 2026, ruling R1: "remove both" — drag right → Add and drag left → Search, the
 *       20 Nov Guests redesign pick 1, March's "drag right adds a walk" with it, controller C5) and no line teaches one;
 *  12 · THE MORPH IS HELD AS SHIPPED (owner 10 Dec 2026, ruling R2: keep the 🔍＋ → ＋ animation exactly) — the
 *       file `search-add.module.css` is pinned by its hash;
 *  13 · MARCH STILL ADDS A WALK BY ENTER AND BY ＋ (controller, 10 Dec 2026): its field hands `addTypedWalk` as `onAdd`,
 *       the row's Enter and the icon's press reach any field's `onAdd`, and the walk is the tray's own move.
 *  14 · THE WORD BAR RIDES ON THE ROW ONLY WHILE IT ADDS (owner 10 Dec 2026, "Yes, build both"): `ThumbField.above` is
 *       drawn only in add mode, marked `data-thumb-above`, which the search pin counts as a floor (results pin above
 *       it); Guests hands it the word bar, never to a viewer who may not write or in select mode.
 *  15 · ONE TERRACOTTA FILL (owner 10 Dec 2026, house standard: *"too many similar colored buttons. hard to
 *       differentiate."*): while the row adds, its typed words are ink and the "Guest ▾ / Walk ▾" pick is ink on the
 *       6 % wash — the bar's "＋ Add" is the one fill; the morph file stays as shipped (12).
 *
 * Sabotage — RUN 2026-11-19, eleven ways, each red then restored: `if (!matches) return 'add'` → `'search'` (1) ·
 * `return words ? held : false` → `return held` (2 — clearing no longer lets go) · → `return words` (2 — a no-match
 * holds) · `return asked ? 'add' : 'search'` → always `'search'` (2) ·
 * `onPointerDown={holdFocus}` removed from the icon (3) · `{adds ? (` → `{true ? (` in thumb-row.tsx (4) · an `action=`
 * seat put back on the Guests List row (5) · `<TypedWays …>` dropped from Guests' empty-field box (6) · the add colour
 * changed to `--color-danger` (7) · the typed words' red `color` removed (7 — this one stayed GREEN on the first run:
 * `/color: …/` was matching inside `caret-color:`; every colour assert now refuses a leading `-`) · bar1's `rotate`
 * delay dropped (8) · `adds?.onAdd(` removed from the Enter handler (9).
 * Sabotage — RUN 2026-12-10, the word bar build (11–13), each red then restored: `onPointerDown` put back on the box in
 * thumb-row.tsx (11) · "Drag the box right to add a walk" put back in details-march.tsx (11) · one space added to
 * search-add.module.css (12) · `onAdd: addTypedWalk` → `onAdd: undefined` in March (13) · `adds?.onAdd(` removed from the
 * Enter handler (13) · `else add.onAdd(typed)` removed from the press (13) · `planMove(` dropped from `addWalkOf` (13).
 * Sabotage — RUN 2026-12-10, the resting 🔍＋ (10), each red then restored: the `mg-bar3` line removed from the svg ·
 * `.bar2, .bar3` given `opacity: 0` at rest · the small ＋ centred on 12 (off the glass) · its dash grown to 10 (out of
 * the glass) · the handle kept in ＋ (`opacity: 1` in add) · bar2 turned upright like bar3.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import * as React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type * as RowMod from '@/components/thumb-row';
import type * as AddMod from '@/components/search-add';
import { stripComments } from './strip-comments';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  Mod._extensions['.css'] = (m: { exports: unknown }) => {
    m.exports = new Proxy({}, { get: (_t, k) => (k === '__esModule' ? false : String(k)) });
  };
}
const { ThumbRow } = require('@/components/thumb-row') as typeof RowMod;
const { searchAddMode, searchAddPress, searchAddHeld, pressOnTouchEnd } = require('@/components/search-add') as typeof AddMod;
const { holdFocus } = require('@/components/clear-field') as { holdFocus: (e: { preventDefault: () => void }) => void };

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const CSS = read('components/search-add.module.css');
const PART = read('components/search-add.tsx');
const ROW = read('components/thumb-row.tsx');
const BOX = read('app/_components/search-box.tsx');
const GUESTS = read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx');
const GUEST_SHEET = read('app/dashboard/[eventId]/guests/_components/add-guest-sheet.tsx');
const GUEST_DOORS = read('app/dashboard/[eventId]/guests/_components/capture-bar.tsx');
const FIND = read('app/dashboard/[eventId]/vendors/_components/find-thumb-row.tsx');
const CLIENTS_PAGE = read('app/vendor-dashboard/customers/page.tsx');
const CLIENTS_SEARCH = read('app/vendor-dashboard/customers/_components/clients-search.tsx');
const CLIENTS_ADD = read('app/vendor-dashboard/customers/_components/outside-client-add.tsx');

const row = (field: Record<string, unknown>) => renderToStaticMarkup(createElement(ThumbRow, { name: 't', field: { placeholder: 'Search guests', ...field } as never }));
const modeOf = (html: string) => /data-search-add-icon=""[^>]*data-mode="(\w+)"/.exec(html)?.[1] ?? null;
/** The body of the CSS rule whose selector is exactly `sel`. */
function rule(sel: string): string {
  const at = CSS.indexOf(`${sel} {`);
  assert.ok(at >= 0, `search-add.module.css has no rule “${sel}”`);
  return CSS.slice(CSS.indexOf('{', at) + 1, CSS.indexOf('}', at));
}
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(n) && !/\.test\.tsx?$/.test(n)) out.push(p);
  }
  return out;
}

/** The lists that adopted Search-or-add. */
const ADOPTED: readonly { file: string; rowStart: string; rowEnd: string }[] = [
  { file: 'app/dashboard/[eventId]/guests/_components/guests-screen.tsx', rowStart: '<ThumbRow\n        name="guests"', rowEnd: '\n      />' },
  { file: 'app/dashboard/[eventId]/vendors/_components/find-thumb-row.tsx', rowStart: '<ThumbRow\n        name="suppliers-find"', rowEnd: '\n      />' },
  { file: 'app/vendor-dashboard/customers/_components/clients-search.tsx', rowStart: '', rowEnd: '' },
];
/** Rows that keep a ＋ beside a search, on purpose — each with its reason. */
const KEPT: Readonly<Record<string, string>> = {
  'guests-map': 'the Map row did NOT adopt Search-or-add (its field only finds a seat on the map; `onAdd` is handed to the List alone) — its ＋ Add guest opens the shipped add sheet',
};

test('1 · no match → ＋; a match → 🔍; an empty box → 🔍', () => {
  assert.equal(searchAddMode({ words: true, matches: false, asked: false }), 'add', 'nothing matches and it still searches');
  assert.equal(searchAddMode({ words: true, matches: true, asked: false }), 'search', 'something matches and it already adds');
  assert.equal(searchAddMode({ words: false, matches: false, asked: false }), 'search', 'an empty box adds');
  assert.equal(searchAddMode({ words: false, matches: false, asked: true }), 'search', 'a cleared box stays ＋');
  const add = () => {};
  assert.equal(modeOf(row({ onAdd: add, query: 'Anabel', matches: false })), 'add');
  assert.equal(modeOf(row({ onAdd: add, query: 'Ana', matches: true })), 'search');
  assert.equal(modeOf(row({ onAdd: add, query: '', matches: false })), 'search');
  assert.ok(row({ onAdd: add, query: 'Anabel', matches: false }).includes('data-search-mode="add"'));
});

test('2 · a tap on 🔍 while there are matches → ＋; as ＋ the tap adds; empty, it is still tap and type', () => {
  assert.equal(searchAddPress('Ana', 'search'), 'ask', 'a tap on 🔍 over words does not ask for the add');
  assert.equal(searchAddMode({ words: true, matches: true, asked: true }), 'add', 'asked for, with matches, it still searches');
  assert.equal(searchAddPress('Ana', 'add'), 'add', 'a tap on ＋ does not add');
  assert.equal(searchAddPress('   ', 'search'), 'focus', 'a tap on an empty search does not put the cursor in it');
  assert.match(PART, /if \(act === 'focus'\) input\.focus\(\{ preventScroll: true \}\);\s*else if \(act === 'ask'\) setHeld\(true\);\s*else add\.onAdd\(typed\);/);
  // The hold rule (owner 19 Nov, as changed): ＋ holds ONLY when they tapped 🔍; a ＋ that came by itself is not held.
  assert.equal(searchAddHeld(false, { words: true }), false, 'a ＋ that came by itself (nothing matched) is held — it must go back to 🔍 when the words match again');
  assert.equal(searchAddHeld(true, { words: true }), true, 'a ＋ they tapped for does not hold while the box has words');
  assert.equal(searchAddHeld(true, { words: false }), false, 'clearing the box does not return it to 🔍');
  // By itself: no match → ＋, the words match again → 🔍. Tapped: ＋ over matches, and it stays.
  const auto = searchAddHeld(false, { words: true });
  assert.equal(searchAddMode({ words: true, matches: false, asked: auto }), 'add');
  assert.equal(searchAddMode({ words: true, matches: true, asked: auto }), 'search', 'after a no-match, words that match again leave it ＋');
  assert.equal(searchAddMode({ words: true, matches: true, asked: searchAddHeld(true, { words: true }) }), 'add', 'a tapped ＋ went back to 🔍 while the words match');
  assert.match(PART, /useEffect\(\(\) => \{\s*setHeld\(\(h\) => searchAddHeld\(h, \{ words \}\)\);\s*\}, \[words\]\);/, 'the hook does not let go of ＋ when the box is cleared');
  assert.doesNotMatch(PART, /setHeld\((?!\(h\) => searchAddHeld|true\))/, 'something other than the tap holds ＋');
  // A tapped ＋ over matches is asking for the add — Enter is then the add outright.
  assert.match(PART, /return \{ mode, asked: mode === 'add' && matches, press \};/, 'as ＋ over matches, Enter is not the add outright');
  assert.match(ROW, /<SearchAddIcon mode=\{searchAdd\.mode\} onPress=\{\(\) => searchAdd\.press\(ownInput\.current\)\}/);
});

test('3 · the field keeps the cursor after an icon tap', () => {
  const icon = /<button\s+type="button"\s+data-search-add-icon=""[\s\S]*?>/.exec(PART)?.[0] ?? '';
  assert.ok(icon, 'the icon is not a button');
  assert.match(icon, /onPointerDown=\{holdFocus\}/, 'a touch on the icon takes the cursor');
  assert.match(icon, /onMouseDown=\{holdFocus\}/, 'a click on the icon takes the cursor');
  // A finger's press is its touchend (a refused pointerdown may take the click with it) — once, never a click after it.
  assert.match(icon, /onTouchEnd=\{pressOnTouchEnd\(onPress\)\}/, 'a finger on the icon waits for a click that may never come');
  assert.match(icon, /onClick=\{onPress\}/, 'a mouse or the keyboard cannot press the icon');
  const rect = { getBoundingClientRect: () => ({ left: 10, right: 54, top: 10, bottom: 54 }) };
  const touch = (x: number, y: number, cancelable = true) => {
    const seen = { pressed: 0, refused: 0 };
    pressOnTouchEnd(() => void seen.pressed++)({ cancelable, preventDefault: () => void seen.refused++, currentTarget: rect, changedTouches: { length: 1, 0: { clientX: x, clientY: y } } });
    return seen;
  };
  assert.deepEqual(touch(30, 30), { pressed: 1, refused: 1 }, 'a tap on the icon is not ONE press with its click refused');
  assert.deepEqual(touch(30, 30, false), { pressed: 0, refused: 0 }, 'a scroll that began on the icon presses it');
  assert.deepEqual(touch(80, 30), { pressed: 0, refused: 0 }, 'a finger that left the icon presses it');
  let refused = 0;
  holdFocus({ preventDefault: () => void refused++ });
  assert.equal(refused, 1, 'holdFocus does not refuse the press its default (the focus would move)');
  assert.match(GUESTS, /data-empty-ways="" onPointerDown=\{holdFocus\} onMouseDown=\{holdFocus\}/);
  assert.match(CLIENTS_SEARCH, /className=\{styles\.addRow\} onPointerDown=\{holdFocus\} onMouseDown=\{holdFocus\}/);
  assert.match(FIND, /data-find-add-own=""\s+onMouseDown=\{holdFocus\}/);
});

test('4 · a search WITHOUT onAdd never shows ＋ — the plain magnifier, no mode', () => {
  for (const f of [{}, { query: 'Zzyzx', matches: false }, { query: 'Zzyzx', matches: false, onAdd: undefined }]) {
    const html = row(f);
    assert.ok(!html.includes('data-search-add-icon'), 'a search with nothing to add wears the 🔍 → ＋ icon');
    assert.ok(!html.includes('data-mode='), 'a search with nothing to add has a mode');
    assert.ok(!html.includes('data-search-mode'), 'a search with nothing to add has a mode on its seat');
    assert.match(html, /<svg[^>]*class="[^"]*glyph/, 'anti-vacuity: the plain magnifier is not drawn');
  }
  assert.ok(!row({ kind: 'date', onAdd: () => {}, query: 'x', matches: false }).includes('data-search-add-icon'));
  assert.match(BOX, /\{add \? \(\s*<SearchAddIcon\b[\s\S]{0,260}\) : \(\s*<Search aria-hidden/);
  assert.match(BOX, /useSearchAdd\(add \? \{[^}]*\} : null\)/);
  // Without `onAdd` the mode is 'search', always (the drag that could override it is gone, owner 10 Dec 2026).
  assert.match(PART, /const mode: SearchAddMode = add \? searchAddMode\(\{ words, matches, asked: held \}\) : 'search';/);
  // Only the three lists hand it over. (⚠ this scan's pattern is untested — tune it on the first run.)
  const hosts = walk(join(WEB, 'app')).concat(walk(join(WEB, 'components')))
    .filter((f) => {
      const s = stripComments(readFileSync(f, 'utf8'));
      return (/<ThumbRow\b/.test(s) && /\bonAdd: (writesOff|addTyped)/.test(s)) || /<SearchBox\b[\s\S]{0,400}\badd=\{(?:mayAdd \? )?\{/.test(s);
    })
    .map((f) => f.slice(WEB.length + 1))
    .sort();
  assert.deepEqual(hosts, ADOPTED.map((a) => a.file).sort(), 'the lists whose search adds changed — list the new one in ADOPTED, with its add ways');
});

test('5 · no adopted list still seats a separate ＋ Add beside the search — unless it is listed as kept', () => {
  const g = GUESTS.slice(GUESTS.indexOf(ADOPTED[0]!.rowStart));
  const guestsRow = g.slice(0, g.indexOf(ADOPTED[0]!.rowEnd));
  assert.ok(guestsRow.includes('field={field}'), 'the Guests List row moved — re-aim this guard');
  assert.doesNotMatch(guestsRow, /\baction=/, 'Guests › List seats a ＋ Add beside the field that adds');
  assert.doesNotMatch(GUESTS, /const addMenu\b|data-thumb-add-menu/, 'the ＋ Add ▾ menu is back on Guests');
  assert.match(GUESTS, /onAdd: writesOff \|\| gview !== 'list' \? undefined : addTypedOrSheet,\s*query: q,\s*matches: !noMatch,/, 'Guests’ field does not add');
  const f = FIND.slice(FIND.indexOf(ADOPTED[1]!.rowStart));
  const findRow = f.slice(0, f.indexOf(ADOPTED[1]!.rowEnd));
  assert.ok(findRow.includes('onAdd: addTyped,'), 'the Find row does not add');
  assert.doesNotMatch(findRow, /\baction=/, 'Suppliers › Find seats a ＋ beside the field that adds');
  const at = CLIENTS_PAGE.indexOf('<ThumbRow\n            name="customers"');
  const clientsRow = CLIENTS_PAGE.slice(at, CLIENTS_PAGE.indexOf('\n          />', at));
  assert.ok(at > -1 && clientsRow.includes('<ClientsSearch'), 'the Clients row moved — re-aim this guard');
  assert.doesNotMatch(clientsRow, /\baction=/, 'Clients seats a ＋ Add beside the search that adds');
  assert.match(CLIENTS_PAGE, /<OutsideClientAdd\s+trigger=\{false\}/, 'the Clients add sheet draws its own ＋ Add again');
  assert.match(CLIENTS_ADD, /\{trigger \? \(\s*<ActionButton tone="brand" main icon=\{Plus\}/);
  assert.deepEqual(Object.keys(KEPT), ['guests-map']);
  assert.match(GUESTS, /name="guests-map"\s+field=\{field\}\s+right=\{\[arrangeMenu\]\}\s+action=\{writesOff \? null : \{ icon: Plus, label: 'Add guest'/);
  assert.match(GUESTS, /gview !== 'list' \? undefined : addTypedOrSheet/, 'the Map’s field adds AND keeps its ＋');
});

test('6 · every add way the buttons opened is still reachable', () => {
  const ways = [...GUEST_SHEET.matchAll(/\{ key: '(\w+)', label: '([^']+)' \}/g)].map((m) => m[2]!);
  assert.ok(ways.length >= 2, 'anti-vacuity: ADD_WAYS was not read');
  const doors = GUEST_DOORS.slice(GUEST_DOORS.indexOf('export function AddDoors('));
  for (const w of ways) assert.ok(doors.includes(`'${w}'`), `ADD_WAYS “${w}” is not a door AddDoors draws`);
  assert.match(GUESTS, /function TypedWays\([\s\S]{0,400}<AddDoors eventId=\{eventId\} rows \/>/);
  assert.match(GUESTS, /\{fieldOn && !waysAway && !q && gview === 'list' && !selectMode && !writesOff \? \(\s*<div className=\{styles\.emptyWays\} data-empty-ways=""[^>]*>\s*<TypedWays eventId=\{eventId\}/, 'the EMPTY Guests field offers no other way to add');
  assert.match(GUESTS, /onFocus: \(\) => \{\s*loadPeople\(\);\s*setFieldOn\(true\);\s*setWaysAway\(false\);\s*\},\s*onBlur: \(\) => setFieldOn\(false\),/, 'the empty-field ways never show (or never leave)');
  // The empty field and the typed results keep the rows; with no match, "Guest ▾" on the box holds them (word bar).
  assert.ok((GUESTS.match(/<TypedWays eventId=\{eventId\}/g) ?? []).length >= 2, 'the empty field or the typed results lost the other ways');
  assert.match(GUESTS, /addKind:\s*writesOff \|\| gview !== 'list' \? undefined : \(\s*<AddKindPick word="Guest" options=\{addWays\}/, 'the box adds with no “Guest ▾” — the other ways are gone');
  assert.match(GUESTS, /const addTypedOrSheet = \(v: string\) => \{\s*if \(addTyped\(v\) === NEEDS_BOTH_NAMES\) openAddGuest\(v\);/);
  assert.match(CLIENTS_SEARCH, /add=\{mayAdd \? \{ matches, onAdd: openOutsideClientAdd \} : undefined\}/);
  assert.match(CLIENTS_SEARCH, /onClick=\{\(\) => openOutsideClientAdd\(''\)\}>[\s\S]{0,120}Add a booking from outside/);
  assert.match(CLIENTS_PAGE, /<ClientsEmptyAdd \/>/, 'the empty Clients search offers no add');
  assert.match(CLIENTS_ADD, /window\.addEventListener\(OPEN_EVENT, onOpen\);/, 'the sheet does not hear the search');
  assert.match(CLIENTS_ADD, /if \(typed\) setName\(typed\);\s*setOpen\(true\);/, 'the typed name does not ride into the sheet');
  assert.match(CLIENTS_PAGE, /<OutsideClientAdd\s+trigger=\{false\}[\s\S]{0,200}action=\{importExternalClient\}/);
  assert.match(read('app/vendor-dashboard/customers/_components/clients-search.module.css'), /:global\(\[data-supplier-thumb\]\):has\(:global\(input\[data-search-input\]\):focus:placeholder-shown\) > \.emptyAdd \{ display: block; \}/, 'the empty-search add row never shows');
  assert.match(FIND, /const addTyped = \(typed: string\) => \{[\s\S]{0,160}onAdd\(typed\);\s*\};/);
  assert.match(FIND, /data-find-add-own=""\s+onMouseDown=\{holdFocus\}\s+onClick=\{\(\) => addTyped\(''\)\}/, 'the empty Find box lost “Add your own”');
  assert.match(FIND, /const showPanel = open && up && text\.trim\(\) === '';/, 'the empty box only opens when it has a category list');
  assert.match(FIND, /onFocus: \(\) => setOpen\(true\),/);
});

test('7 · add = red icon AND red words (the CTA red); search = ink; no other red, never the private blue', () => {
  assert.match(rule('.icon'), /(?<![-\w])color: rgb\(var\(--color-ink\)\);/, 'the search icon is not ink');
  assert.match(rule(".icon[data-mode='add']"), /(?<![-\w])color: rgb\(var\(--color-mulberry\)\);/, 'the add icon is not the CTA red');
  assert.match(rule(".icon[data-mode='add'] ~ input"), /(?<![-\w])color: rgb\(var\(--color-mulberry\)\);/, 'the words typed while adding are not red');
  assert.match(rule(".icon[data-mode='search'] ~ input"), /(?<![-\w])color: rgb\(var\(--color-ink\)\);/, 'the words typed while searching are not ink');
  assert.match(CSS, /\.mg \* \{[^}]*stroke: currentColor;/, 'the strokes do not take the icon’s colour');
  const colours = [...CSS.matchAll(/--color-[a-z0-9-]+/g)].map((m) => m[0]);
  assert.deepEqual([...new Set(colours)].sort(), ['--color-ink', '--color-mulberry'], 'another colour is in the search-or-add icon');
  assert.doesNotMatch(CSS, /#[0-9a-fA-F]{3,8}\b|--color-private|--color-danger/);
  assert.ok(ROW.indexOf('<SearchAddIcon') < ROW.indexOf('<input'), 'thumb-row: the icon is not before the input');
  assert.ok(BOX.indexOf('<SearchAddIcon') < BOX.indexOf('ref={field}'), 'search-box: the icon is not before the input');
});

test('8 · the morph — ① ring Quick (the handle draws back, the small ＋ moves with the glass) ② the ＋ grows Move, back the exact reverse, by transitions', () => {
  assert.match(PART, /<circle className=\{`mg-ring \$\{styles\.ring\}`\} cx="12" cy="12" r="6\.5" \/>\s*<line className=\{`mg-bar1 \$\{styles\.bar1\}`\} x1="0" y1="-5" x2="0" y2="5" \/>\s*<line className=\{`mg-bar2 \$\{styles\.bar2\}`\} x1="0" y1="-5" x2="0" y2="5" \/>\s*<line className=\{`mg-bar3 \$\{styles\.bar3\}`\} x1="0" y1="-5" x2="0" y2="5" \/>/);
  assert.equal((PART.match(/<svg\b/g) ?? []).length, 1);
  assert.match(rule('.ring'), /transform-origin: 12px 12px; translate: -1\.5px -1\.5px; scale: 1;/);
  assert.match(rule(".icon[data-mode='add'] .ring"), /translate: 0px 0px; scale: 1\.615; stroke-width: 1\.24;/);
  assert.match(rule('.bar1'), /translate: 17\.55px 17\.55px; rotate: -45deg; opacity: 1; stroke-dasharray: 6\.9 20; stroke-dashoffset: -1\.55;/);
  assert.match(rule(".icon[data-mode='add'] .bar1"), /opacity: 0; stroke-dasharray: 0 20;/, 'the handle is still drawn on the ＋');
  // The ＋ is bar2 (cross bar) and bar3 (upright), 10 long, centred on the outline — as before the rest look changed.
  assert.match(rule(".icon[data-mode='add'] .bar2, .icon[data-mode='add'] .bar3"), /translate: 12px 12px; stroke-dasharray: 10 20; stroke-dashoffset: 0;/);
  assert.match(CSS, /^\.bar2 \{ rotate: 90deg; \}$/m, 'bar2 is not the cross bar');
  assert.match(CSS, /^\.bar3 \{ rotate: 0deg; \}$/m, 'bar3 is not the upright');
  const Q = 'var\\(--sn-m-quick\\)', M = 'var\\(--sn-m-move\\)', S = 'var\\(--sn-m-settle\\)';
  // Forward: ① at once in Quick (ring · handle · the ＋ moving with the glass); ② the ＋ grows, Move, after Quick; the red with ②.
  assert.match(rule(".icon[data-mode='add'] .ring"), new RegExp(`transition: translate ${Q} ${S}, scale ${Q} ${S}, stroke-width ${Q} ${S};`), '① is not the ring, at once, in Quick');
  assert.match(rule(".icon[data-mode='add'] .bar1"), new RegExp(`transition: opacity ${Q} ${S}, stroke-dasharray ${Q} ${S};`), '① the handle does not draw back with the ring');
  assert.match(rule(".icon[data-mode='add'] .bar2, .icon[data-mode='add'] .bar3"), new RegExp(`translate ${Q} ${S},\\s*stroke-dasharray ${M} ${S} ${Q},\\s*stroke-dashoffset ${M} ${S} ${Q};`), '① / ② are out of step on the ＋');
  assert.match(rule(".icon[data-mode='add']"), new RegExp(`transition: color ${M} ${S} ${Q};`), 'the red does not arrive with ②');
  // Back: ② first (the ＋ shrinks, Move), then ① (Quick, after Move) — the ring, the handle and the ＋'s move last.
  assert.match(rule('.bar2, .bar3'), new RegExp(`stroke-dasharray ${M} ${S},\\s*stroke-dashoffset ${M} ${S},\\s*translate ${Q} ${S} ${M};`), 'back is not the reverse on the ＋');
  assert.match(rule('.bar1'), new RegExp(`opacity ${Q} ${S} ${M},\\s*stroke-dasharray ${Q} ${S} ${M};`), 'back, the handle is not last');
  assert.match(rule('.ring'), new RegExp(`translate ${Q} ${S} ${M},\\s*scale ${Q} ${S} ${M},\\s*stroke-width ${Q} ${S} ${M};`), 'back, the ring is not last');
  assert.match(rule('.icon'), new RegExp(`transition: color ${M} ${S};`));
  assert.doesNotMatch(CSS, /@keyframes|animation|infinite/, 'the morph loops or plays on the first drawing');
  assert.doesNotMatch(CSS, /cubic-bezier|\d(ms|s)\b/, 'a raw timing is in the morph');
  assert.match(PART, /data-mode=\{mode\}/);
  const reduced = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(CSS)?.[1] ?? '';
  for (const sel of ['.icon', '.icon .ring', '.icon .bar1', '.icon .bar2', '.icon .bar3', ".icon[data-mode='add'] .ring", ".icon[data-mode='add'] .bar1", ".icon[data-mode='add'] .bar2", ".icon[data-mode='add'] .bar3", ".icon[data-mode='add'] ~ input"]) assert.ok(reduced.includes(sel), `reduced motion still moves “${sel}”`);
  assert.match(reduced, /\{ transition: none; \}/);
  assert.match(rule('.icon'), /width: 44px; height: 44px; min-width: 44px; min-height: 44px;/);
});

test('10 · at rest a search that adds shows search AND add — the glass, its handle and a small ＋ inside it (owner 10 Dec)', () => {
  const add = () => {};
  // The real ThumbRow, an empty box: the 🔍＋ icon in its search mode, all four strokes drawn.
  const html = row({ onAdd: add, query: '', matches: true });
  assert.equal(modeOf(html), 'search');
  for (const c of ['mg-ring', 'mg-bar1', 'mg-bar2', 'mg-bar3']) assert.ok(html.includes(c), `the resting icon lost “${c}”`);
  // The rest rules draw the small ＋: both bars VISIBLE (nothing hides them at rest), centred on the glass, short enough
  // to sit inside it. The glass: centre 12 − 1.5 = 10.5, radius 6.5, a 2-wide stroke → 5.5 clear inside.
  const rest = rule('.bar2, .bar3');
  assert.doesNotMatch(rest + rule('.bar2') + rule('.bar3'), /opacity: 0/, 'the small ＋ is hidden at rest — the icon is search only');
  const at = /translate: ([\d.]+)px ([\d.]+)px;/.exec(rest);
  assert.ok(at, 'the small ＋ has no place');
  assert.equal(Number(at[1]), 12 - 1.5, 'the small ＋ is not centred on the glass (x)');
  assert.equal(Number(at[2]), 12 - 1.5, 'the small ＋ is not centred on the glass (y)');
  const dash = /stroke-dasharray: ([\d.]+) 20; stroke-dashoffset: -([\d.]+);/.exec(rest);
  assert.ok(dash, 'the small ＋ has no length');
  const len = Number(dash[1]);
  assert.ok(len >= 3, 'the small ＋ is too small to read as ＋');
  assert.ok(len / 2 + 1 <= 6.5 - 1 - 1.5, 'the small ＋ (with its round caps) touches the glass');
  assert.equal(Number(dash[2]), (10 - len) / 2, 'the small ＋ is not centred on its own line');
  // …and the handle is still the glass's handle at rest.
  assert.doesNotMatch(rule('.bar1'), /opacity: 0/, 'the handle is hidden at rest');
  // ＋ alone when nothing matches; the plain magnifier (no 🔍＋) where nothing can be added — test 4 holds the rest.
  assert.equal(modeOf(row({ onAdd: add, query: 'Zzyzx', matches: false })), 'add');
  assert.ok(!row({ query: '', matches: true }).includes('mg-bar3'), 'a search with nothing to add wears the 🔍＋');
  // The name a screen reader hears is unchanged.
  assert.match(PART, /aria-label=\{mode === 'add' \? 'Add what you typed' : `Search\$\{place \? ` \$\{place\}` : ''\}, or tap to add`\}/);
});

test('9 · as ＋, Enter adds what was typed', () => {
  const fn = /const onAddKeyDown = \(e: KeyboardEvent<HTMLInputElement>\) => \{([\s\S]*?)\n  \};/.exec(ROW)?.[1] ?? '';
  assert.ok(fn, 'the row has no Enter handler for the add');
  assert.match(fn, /const enterAdds = Boolean\(adds\) && searchAdd\.mode === 'add' && e\.key === 'Enter' && !e\.nativeEvent\.isComposing && e\.currentTarget\.value\.trim\(\) !== '';/);
  assert.match(fn, /if \(enterAdds && searchAdd\.asked\) \{\s*e\.preventDefault\(\);\s*adds\?\.onAdd\(e\.currentTarget\.value\.trim\(\)\);\s*return;\s*\}/);
  assert.match(fn, /hostKeyDown\?\.\(e\);\s*if \(enterAdds && !e\.defaultPrevented\) \{\s*e\.preventDefault\(\);\s*adds\?\.onAdd\(e\.currentTarget\.value\.trim\(\)\);/);
  assert.match(ROW, /onKeyDown=\{adds \? onAddKeyDown : field\.input\?\.onKeyDown\}/, 'the input does not hear it');
  assert.ok(ROW.indexOf('{...field.input}') < ROW.indexOf('onKeyDown={adds ? onAddKeyDown'), 'the host’s own onKeyDown overrides the add');
  assert.match(BOX, /if \(add && searchAdd\.mode === 'add' && value\.trim\(\)\) \{\s*add\.onAdd\(value\.trim\(\)\);\s*return;\s*\}/);
});

test('11 · the box has no drag, and no line teaches one (owner 10 Dec 2026, R1; March too, C5)', () => {
  // The part: no drag reading, no drag state.
  assert.doesNotMatch(PART, /searchAddDrag|SEARCH_ADD_DRAG|dragged|\bforget\b|\bdrag:/, 'the search-or-add part still reads a drag');
  // The row: no pointer handlers on the box (✕, the icon and the pick keep their own presses), no drag prop.
  const box = /<label htmlFor=\{inputId\}[^>]*>/.exec(ROW)?.[0] ?? '';
  assert.ok(box, 'the row’s box moved — re-aim this guard');
  assert.doesNotMatch(box, /onPointer|dragProps/, 'the box takes a drag again');
  assert.doesNotMatch(ROW, /setPointerCapture|dragAt|dragProps|searchAdd\.forget|dragAdd/, 'the row still drags the box');
  assert.doesNotMatch(read('components/thumb-row.module.css'), /data-drag-add/, 'the box’s drag style is back');
  // No screen opts in; the pick at the box's end is `addKind`, on Guests and on March.
  const MARCH = read('app/dashboard/[eventId]/launch/_components/details-march.tsx');
  for (const file of walk(join(WEB, 'app')).concat(walk(join(WEB, 'components')))) {
    assert.doesNotMatch(stripComments(readFileSync(file, 'utf8')), /\bdragAdd\b/, `${file} still passes dragAdd`);
  }
  assert.match(MARCH, /addKind: \(\s*<AddKindPick\s+word="Walk"/, 'March lost “Walk ▾”');
  // No hint line teaches a drag of the box — anywhere under Guests or the launch (March) pages, comments included.
  for (const dir of ['app/dashboard/[eventId]/guests', 'app/dashboard/[eventId]/launch']) {
    for (const file of walk(join(WEB, dir))) {
      const raw = readFileSync(file, 'utf8');
      assert.doesNotMatch(raw, /Drag the box right to add/i, `${file} teaches the removed drag`);
      assert.doesNotMatch(raw, /data-search-add-hint/, `${file} draws the drag hint’s line again`);
    }
  }
  // The ✕ stays in every add state — an add with words always has a way out.
  assert.match(ROW, /\{field\.kind === 'date' \? null : \(\s*<ClearButton/, 'the ✕ is hidden in some state again — an add with words has no way out');
});

test('12 · the 🔍＋ → ＋ morph is held exactly as shipped (owner 10 Dec 2026, R2)', () => {
  // Pinned by hash: ANY change to the morph's file is red. Change it only on the owner's word, then re-pin here.
  const raw = readFileSync(join(WEB, 'components/search-add.module.css'), 'utf8');
  assert.equal(createHash('sha256').update(raw).digest('hex'), '971ca80479ed89cf8c8794c5304db96406356a4426b919ef4e11b656ef324e0a', 'search-add.module.css changed — the morph is the owner’s, kept as shipped');
  // And the icon still switches by `data-mode` alone (the morph's one switch).
  assert.match(PART, /data-mode=\{mode\}/);
});

test('13 · March still adds a walk by Enter and by ＋ (controller, 10 Dec 2026)', () => {
  const MARCH = read('app/dashboard/[eventId]/launch/_components/details-march.tsx');
  // March's field hands its add to the shared row.
  assert.match(MARCH, /onAdd: addTypedWalk,/, 'March’s box no longer adds a walk');
  // The row: Enter as ＋ calls the field's onAdd; the icon's press as ＋ calls it too.
  const fn = /const onAddKeyDown = \(e: KeyboardEvent<HTMLInputElement>\) => \{([\s\S]*?)\n  \};/.exec(ROW)?.[1] ?? '';
  assert.match(fn, /adds\?\.onAdd\(e\.currentTarget\.value\.trim\(\)\)/, 'Enter as ＋ does not add');
  assert.match(ROW, /const adds = ownField\?\.onAdd && ownField\.kind !== 'date' \? \{ onAdd: ownField\.onAdd,/, 'the row does not take the field’s onAdd');
  assert.match(ROW, /<SearchAddIcon mode=\{searchAdd\.mode\} onPress=\{\(\) => searchAdd\.press\(ownInput\.current\)\}/, 'the icon does not press');
  assert.match(PART, /else add\.onAdd\(typed\);/, 'a press on ＋ does not add');
  // The walk is the tray's own move: the first "Not walking" name, from 'out', to the end of its own section — Undo and all.
  assert.match(MARCH, /const addTypedWalk = \(typed: string\) => \{[\s\S]{0,300}const hit = outFor\(v\)\[0\];[\s\S]{0,400}addWalkOf\(hit\.id\);/, 'Enter / ＋ no longer adds the first name found');
  assert.match(MARCH, /const addWalkOf = \(id: string\) => \{[\s\S]{0,300}run\(planMove\(shown, shownPrinted, \{ kind: 'out', id \}, \{ kind: 'gap', section: o\.section, index: sec \? sec\.rows\.length : 0 \}, shownOut\)\);/, 'the walk is not the tray’s own move');
  // The add line March shows while it adds stays ("→ … · end of Groomsmen" / nobody out by those words).
  assert.match(MARCH, /\{walkPreview \?\? `Nobody called “\$\{marchQ\}” is out of the march`\}/);
});

test('14 · the word bar rides on the row only while it adds, and the pin keeps results above it', () => {
  assert.match(ROW, /const adding = Boolean\(adds\) && searchAdd\.mode === 'add';\s*const above = useLeaving\(adding \? \(ownField\?\.above \?\? null\) : null\);/, 'the bar is drawn outside add mode');
  assert.match(ROW, /data-thumb-above=""/, 'the bar is not marked for the pin');
  assert.match(ROW, /\{adding && field\.addKind \? \(\s*<span className=\{styles\.kind\} data-search-add-kind="">/, '“Guest ▾ / Walk ▾” shows outside add mode');
  assert.match(read('lib/search-pin.ts'), /querySelectorAll\('[^']*\[data-thumb-above\][^']*'\)/, 'the pin does not count the word bar as a floor');
  const guests = read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx');
  assert.match(guests, /above:\s*writesOff \|\| gview !== 'list' \|\| selectMode \? undefined : \(\s*<AddWordChips/, 'the word bar shows to a viewer who may not write, or in select mode');
});

test('15 · one terracotta fill: the words typed while the row adds are ink, and so is its kind pick', () => {
  const css = read('components/thumb-row.module.css');
  const rule = (sel: string) => {
    const at = css.indexOf(`${sel} {`);
    assert.ok(at > -1, `${sel} is gone from thumb-row.module.css`);
    return css.slice(at, css.indexOf('}', at));
  };
  assert.match(rule(".field[data-search-mode='add'] .input"), /(?<![-\w])color: rgb\(var\(--color-ink\)\); caret-color: rgb\(var\(--color-ink\)\);/, 'the words typed while adding are not ink');
  const kind = rule('.kind :global([data-kind-face])');
  assert.match(kind, /background: rgb\(var\(--color-ink\) \/ 0\.06\);/, 'the kind pick is not on the ink wash');
  assert.match(kind, /(?<![-\w])color: rgb\(var\(--color-ink\)\);/, 'the kind pick is not ink');
  assert.doesNotMatch(kind, /mulberry|accent/, 'the kind pick is a second terracotta');
  // The override outranks the morph file's `.icon[data-mode='add'] ~ input` (0,2,1): class + attribute + class (0,3,0).
  assert.ok(/\.field\[data-search-mode='add'\] \.input/.test(css));
});
