/**
 * 📱 THE PART SHEET ON A PHONE — every transition (owner 2026-10-04: *"when i
 * tap here it, collapese the names/motion popup?"*; `element-sheet-state.ts`),
 * and the sheet's ONE segmented control: Text · Motion · Arrange (owner
 * 2026-10-04: "segmented control").
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from './strip-comments';
import { ELEMENT_SHEET_CLOSED, elementSheetStep, type ElementSheetState } from './element-sheet-state';
import { PILL_PICKED_CLASS } from '../app/_components/pill-selector';

(globalThis as unknown as { React: unknown }).React = React;

type T = { key: string; el: string; range?: string | null };
const NAMES: T = { key: 'f:hero', el: 'names' };
const DATE: T = { key: 'f:hero', el: 'date' };
const closed = ELEMENT_SHEET_CLOSED as ElementSheetState<T>;
const open = (target: T, more: Partial<ElementSheetState<T>> = {}): ElementSheetState<T> => ({ target, collapsed: false, section: 'text', ...more });

test('tap a part with no sheet → it opens on it', () => {
  assert.deepEqual(elementSheetStep(closed, { t: 'tapPart', target: NAMES }), open(NAMES));
});

test('tap empty canvas → the sheet folds to its bar; tap again once folded → it closes (the tap goes through)', () => {
  const s = open(NAMES, { section: 'animate' });
  const folded = elementSheetStep(s, { t: 'tapOutside' });
  assert.deepEqual(folded, { ...s, collapsed: true }, 'nothing but the fold changes — the part and section are kept');
  assert.deepEqual(elementSheetStep(folded, { t: 'tapOutside' }), closed);
  assert.equal(elementSheetStep(closed, { t: 'tapOutside' }), closed, 'no sheet, nothing to fold');
});

test('tap the bar → restored, exactly as it was', () => {
  const folded = open(NAMES, { collapsed: true, section: 'animate' });
  assert.deepEqual(elementSheetStep(folded, { t: 'restore' }), open(NAMES, { section: 'animate' }));
  const s = open(NAMES);
  assert.equal(elementSheetStep(s, { t: 'restore' }), s);
});

test('tap ANOTHER part → the sheet switches to it, open, on the SAME section', () => {
  const s = open(NAMES, { section: 'animate' });
  assert.deepEqual(elementSheetStep(s, { t: 'tapPart', target: DATE }), open(DATE, { section: 'animate' }));
  const folded = open(NAMES, { collapsed: true, section: 'arrange' });
  assert.deepEqual(elementSheetStep(folded, { t: 'tapPart', target: DATE }), open(DATE, { section: 'arrange' }));
});

test('tap the SAME part → no change (a folded sheet opens again)', () => {
  const s = open({ ...NAMES, range: 'kept' }, { section: 'animate' });
  assert.equal(elementSheetStep(s, { t: 'tapPart', target: { ...NAMES } }), s, 'the same part re-tapped changed the sheet');
  const folded = { ...s, collapsed: true };
  assert.deepEqual(elementSheetStep(folded, { t: 'tapPart', target: { ...NAMES } }), s);
});

test('drag the handle down → folds to the bar', () => {
  const s = open(NAMES, { section: 'animate' });
  assert.deepEqual(elementSheetStep(s, { t: 'dragDown' }), { ...s, collapsed: true });
  assert.equal(elementSheetStep(closed, { t: 'dragDown' }), closed);
});

test('× / Done → closed, nothing selected (the next sheet opens on Text)', () => {
  assert.deepEqual(elementSheetStep(open(NAMES, { section: 'animate', collapsed: true }), { t: 'close' }), closed);
  assert.equal(elementSheetStep(closed, { t: 'close' }), closed);
});

test('a section chosen is kept; the Maker opening a part keeps the fold only for the same part', () => {
  const s = open(NAMES);
  assert.deepEqual(elementSheetStep(s, { t: 'section', section: 'arrange' }), open(NAMES, { section: 'arrange' }));
  const folded = open(NAMES, { collapsed: true });
  // Its selected letters re-laid: still folded.
  assert.deepEqual(elementSheetStep(folded, { t: 'set', target: (p) => (p ? { ...p, range: null } : p) }), { ...folded, target: { ...NAMES, range: null } });
  // Another part opened from the navigator: open.
  assert.deepEqual(elementSheetStep(folded, { t: 'set', target: DATE }), open(DATE));
  assert.deepEqual(elementSheetStep(folded, { t: 'set', target: null }), closed);
});

/* ── WIRED, NOT ONLY WRITTEN ──────────────────────────────────────────────── */

const WEB = join(__dirname, '..');
const E = 'app/dashboard/[eventId]/website/editor/_components';
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('the Maker drives the part sheet through the one reducer, and a stray tap on the canvas FINISHES it (the lower third)', () => {
  const SHELL = read(`${E}/editor-shell.tsx`);
  assert.match(SHELL, /useReducer\([\s\S]{0,200}elementSheetStep\(st, ev\)/);
  assert.match(SHELL, /sheetDo\(\{ t: 'tapPart', target:/);
  for (const ev of ['close', 'section']) assert.match(SHELL, new RegExp(`sheetDo\\(\\{ t: '${ev}'`), `${ev} is not wired`);
  // 🧰 Since 2026-10-05 the part's tools are the lower third's: no fold, no slim bar — a tap on the empty page closes them.
  assert.doesNotMatch(SHELL, /sheetDo\(\{ t: '(?:tapOutside|dragDown|restore)'/, 'the part sheet folds to a slim bar again');
  assert.match(read('app/[slug]/_components/editor-bridge.tsx'), /t: 'tapOutside'/);
  const SHEET = read(`${E}/element-sheet.tsx`);
  assert.doesNotMatch(SHEET, /<Sheet(?:Grip|Scrim)\b/, 'a grip or a scrim is back on the part sheet');
});

const ROUTER = { refresh() {}, push() {}, replace() {}, back() {}, forward() {}, prefetch() {} };
async function sheet(props: Record<string, unknown> = {}): Promise<string> {
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { ElementSheet } = await import(`../${E}/element-sheet`);
  return renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: ROUTER as never },
      React.createElement(ElementSheet, {
        eventId: 'e1',
        target: { key: 'f:hero', widgetType: 'hero', el: 'names' },
        canvas: {},
        palette: { ink: '#1b1a17', heading: '#1b1a17', accent: '#a0522d', muted: '#6b6b6b', surface: '#ffffff' },
        ownsPro: true,
        draftAction: async () => {
          throw new Error('opening the sheet wrote to the draft');
        },
        onClose: () => {},
        ...props,
      }),
    ),
  );
}

test('▣ the part sheet has exactly ONE segmented control — Text · Motion · Arrange — the chosen one the white thumb', async () => {
  const html = await sheet({ section: 'animate' });
  const groups = html.match(/<div role="group" aria-label="Edit this part"[^>]*>[\s\S]*?<\/div>/g) ?? [];
  assert.equal(groups.length, 1, `${groups.length} section controls`);
  const labels = [...groups[0]!.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
  assert.deepEqual(labels, ['Text', 'Motion', 'Arrange']);
  const chosen = /<button[^>]*aria-pressed="true"[^>]*>Motion<\/button>/.exec(groups[0]!);
  assert.ok(chosen, 'Motion is not the chosen section');
  /* 🔁 RE-AIMED 2026-10-09: "in wine" was spelled `bg-mulberry text-white`; the app's picked choice is now ONE
     setting — the accent token (`PILL_ON_CLASS`, `app/_components/pill-selector.tsx`; wine today). The claim is
     unchanged: the chosen section is FILLED with the app's "on" colour, and its words are that colour's own ink.
     🔁 RE-AIMED 2026-12-10 (owner, DECISION_LOG "ONE ORANGE PER SCREEN"): a picked segment is the WHITE thumb with the
     first ink (`PILL_PICKED_CLASS`), never the accent — the accent fill is the one main button on a screen. */
  assert.equal(PILL_PICKED_CLASS, 'bg-frame text-ink dark:bg-surface-soft');
  for (const cls of PILL_PICKED_CLASS.split(' ')) assert.ok(chosen[0].includes(cls), `the chosen section is not the white thumb (${cls})`);
  assert.doesNotMatch(chosen[0], /\bbg-sn-accent\b/, 'the chosen section wears the accent');
  for (const other of groups[0]!.match(/<button[^>]*aria-pressed="false"[^>]*>/g) ?? []) assert.doesNotMatch(other, /\bbg-frame\b|\bbg-sn-accent\b/, 'a section that is not chosen is filled too');
  assert.doesNotMatch(html, /role="tablist"|data-inspector-tabs-pick/, 'the old tabs are still drawn');
  assert.match(html, /data-part-tab="animate"/, 'the Motion section is not the one shown');
});

test('🧰 the part sheet is a TOOL of the lower third — over it, beside the column, never folded', async () => {
  const html = await sheet({ section: 'animate' });
  assert.doesNotMatch(html, /data-element-sheet-bar/, 'the part sheet’s slim bar is back');
  assert.match(html, /<aside[^>]*class="[^"]*max-lg:h-\[calc\(var\(--maker-lt-h\)-8px\)\]/, 'the part sheet is not sized to the lower third');
});

/* ── ▁ THE HALF SHEET'S MOVES (PR-0, 2026-10-04) — the scene sheet runs this same
   reducer with a string target (`MakerHalfSheet`, launch/_components/maker-sheet.tsx):
   drag up → raised; down → half; down again → the bar; a grip tap is half ⇄ up;
   Peek held → slid away, let go → back; another target → switch, same section. */

const at = (target: string) => elementSheetStep(ELEMENT_SHEET_CLOSED as ElementSheetState<string>, { t: 'set', target });

test('▁ a scene sheet opens at HALF on its target — not raised, not peeking, not folded', () => {
  const s = at('scene:names');
  assert.deepEqual(s, { target: 'scene:names', collapsed: false, section: 'text' });
});

test('▲ the handle: up → raised; down → half again; down from half → the bar; the bar restores to where it was', () => {
  const half = at('scene:names');
  const up = elementSheetStep(half, { t: 'dragUp' });
  assert.equal(up.raised, true, 'a drag up does not give more rows');
  assert.equal(elementSheetStep(up, { t: 'dragUp' }), up, 'a second drag up changed something');
  const back = elementSheetStep(up, { t: 'dragDown' });
  assert.deepEqual(back, half, 'a drag down from up does not drop back to half');
  const bar = elementSheetStep(back, { t: 'dragDown' });
  assert.equal(bar.collapsed, true, 'a drag down from half does not fold to the bar');
  assert.deepEqual(elementSheetStep(bar, { t: 'restore' }), half);
  // A sheet folded while raised comes back raised.
  const upBar = elementSheetStep(up, { t: 'tapOutside' });
  assert.equal(upBar.collapsed, true);
  assert.equal(elementSheetStep(upBar, { t: 'restore' }).raised, true, 'a raised sheet did not come back raised');
  // A tap on the handle (or a key) is half ⇄ up, and restores the bar.
  assert.equal(elementSheetStep(half, { t: 'gripTap' }).raised, true);
  assert.deepEqual(elementSheetStep(up, { t: 'gripTap' }), half);
  assert.equal(elementSheetStep(bar, { t: 'gripTap' }).collapsed, false);
});

test('👁 Peek: held → slid away; let go → back exactly; never on the bar or with no sheet', () => {
  const half = at('scene:names');
  const held = elementSheetStep(half, { t: 'peekStart' });
  assert.equal(held.peeking, true);
  assert.deepEqual(elementSheetStep(held, { t: 'peekEnd' }), half, 'letting go of Peek did not put the sheet back');
  const up = elementSheetStep(half, { t: 'dragUp' });
  assert.deepEqual(elementSheetStep(elementSheetStep(up, { t: 'peekStart' }), { t: 'peekEnd' }), up, 'Peek on a raised sheet did not return it raised');
  const bar = elementSheetStep(half, { t: 'tapOutside' });
  assert.equal(elementSheetStep(bar, { t: 'peekStart' }).peeking, undefined, 'Peek on the slim bar');
  assert.equal(elementSheetStep(ELEMENT_SHEET_CLOSED as ElementSheetState<string>, { t: 'peekStart' }).peeking, undefined);
  // Folding, switching or closing lets go.
  assert.equal(elementSheetStep(held, { t: 'tapOutside' }).peeking, undefined);
  assert.equal(elementSheetStep(held, { t: 'set', target: 'scene:date' }).peeking, undefined);
  assert.deepEqual(elementSheetStep(held, { t: 'close' }), ELEMENT_SHEET_CLOSED);
});

test('🔁 a scene sheet: another target switches it (same section, same size); the same target changes nothing; × closes', () => {
  const s = { ...at('scene:names'), section: 'animate' as const };
  const up = elementSheetStep(s, { t: 'dragUp' });
  const other = elementSheetStep(up, { t: 'set', target: 'scene:date' });
  assert.deepEqual([other.target, other.section, other.raised], ['scene:date', 'animate', true]);
  assert.equal(elementSheetStep(up, { t: 'set', target: 'scene:names' }), up, 'the same target changed the sheet');
  const bar = elementSheetStep(s, { t: 'tapOutside' });
  assert.equal(elementSheetStep(bar, { t: 'set', target: 'scene:date' }).collapsed, false, 'another target did not bring the sheet back');
  assert.deepEqual(elementSheetStep(up, { t: 'close' }), ELEMENT_SHEET_CLOSED);
});
