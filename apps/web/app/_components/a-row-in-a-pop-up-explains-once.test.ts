/**
 * 🪟 A ROW IN A POP-UP EXPLAINS ONCE — the simpler pop-ups (owner, 8 Dec 2026, on the guests' Show & sort sheet:
 * *"this pop up is not simplified?"* · *"start with this one. then the rest for users, event dashboard and supplier
 * dashboard"*). The controller's look rules, held here for every sheet built on the shared pieces:
 *
 *   1. ONE explanation per row inside a pop-up. A row with its ⓘ draws name + ⓘ, no grey line under the name (it said
 *      the same thing twice). A row with no ⓘ keeps its line. Full pages are unchanged. → `FormRowsInSheet` in
 *      `form-row.tsx`, set by the sheet (`ShowSortSheet`).
 *   2. No letter-spaced capital headings in a sheet of 3 groups or fewer: a 24 px gap tells the groups apart (the name
 *      kept for a screen reader). With 4 or more groups, a small normal-case heading. → `sheet-groups.tsx`
 *      (`SheetGroups` / `SheetGroup` / `SHEET_LABEL`), which Show & sort's `ShowSortTopic` draws. A label that names a
 *      value in a pop-up is `SHEET_LABEL` — small, normal case.
 *   3. A row that can't be used isn't shown until it can be. A REFUSED read is still drawn and says so — a failure
 *      never renders as nothing. EXCEPTION: the guests' "Per-guest suppliers · None yet" row stays drawn, greyed — the
 *      owner's verbatim 13 Nov ruling ("do not hide it. just grey it out…") outranks a look rule (controller, #8883;
 *      held in full by `lib/the-pax-row-greys-never-hides.test.ts`).
 *
 * Held against the REAL rendered row and topic (react-dom/server), plus the sources that decide.
 * Run: cd apps/web && npx tsx --test app/_components/a-row-in-a-pop-up-explains-once.test.ts
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;

const read = (p: string) => stripComments(readFileSync(join(__dirname, p), 'utf8'));
const FRAME = read('show-sort-sheet.tsx');
const GROUPS = read('sheet-groups.tsx');
const PANEL = read('../dashboard/[eventId]/guests/_components/guests-filter-panel.tsx');

async function row(inSheet: boolean, props: { line?: string; about?: { words: string } }): Promise<string> {
  const { FormRow, FormRowsInSheet } = await import('./form-row');
  const el = React.createElement(FormRow, { name: 'Show', data: 'probe', ...props }, React.createElement('span', null, 'pill'));
  return renderToStaticMarkup(inSheet ? React.createElement(FormRowsInSheet.Provider, { value: true }, el) : el);
}

test('1 · inside a pop-up, a row with its ⓘ draws no grey line; a row with no ⓘ keeps it; a full page keeps both', async () => {
  const LINE = 'Which guests are in the list';
  const ABOUT = { words: 'To invite is everyone not sent an invitation yet.' };
  const sheetBoth = await row(true, { line: LINE, about: ABOUT });
  assert.doesNotMatch(sheetBoth, /data-form-row-line/, 'a row in a pop-up explains twice (grey line + ⓘ)');
  assert.doesNotMatch(sheetBoth, new RegExp(LINE), 'the grey line is still in the pop-up');
  assert.doesNotMatch(sheetBoth, /py-2/, 'the row keeps the taller band of a two-line name');
  const sheetLineOnly = await row(true, { line: LINE });
  assert.match(sheetLineOnly, /data-form-row-line=""/, 'a row with no ⓘ lost its only explanation');
  const page = await row(false, { line: LINE, about: ABOUT });
  assert.match(page, /data-form-row-line=""/, 'a full page lost its grey line (the rule is for pop-ups only)');
});

test('1b · the Show & sort frame puts its rows in the pop-up mode', () => {
  assert.match(FRAME, /<SheetGroups className="[^"]*">\s*<FormRowsInSheet\.Provider value>\s*<FormRows data=\{rows\}>/, 'the Show & sort rows are not in the in-sheet mode, or its groups are not counted');
});

test('2 · a group in a sheet of ≤ 3 groups is a 24 px gap, never letter-spaced capitals; 4+ is a normal-case heading', async () => {
  const { ShowSortTopic, SHOW_SORT_HEADS_FROM } = await import('./show-sort-sheet');
  assert.equal(SHOW_SORT_HEADS_FROM, 4, 'the controller set headings from 4 groups');
  assert.match(FRAME, /return <SheetGroup name=\{name\} first=\{first\} attrs=\{\{ 'data-filter-topic': name \}\} \/>;/, 'Show & sort draws a group of its own instead of the shared one');
  const gap = renderToStaticMarkup(React.createElement(ShowSortTopic, { name: 'Who you see' }));
  assert.match(gap, /data-filter-topic="Who you see"/);
  assert.match(gap, /class="h-6 /, 'the gap between groups is not 24 px');
  assert.match(gap, /<span class="sr-only">Who you see<\/span>/, 'the group lost its name for a screen reader');
  const first = renderToStaticMarkup(React.createElement(ShowSortTopic, { name: 'Who you see', first: true }));
  assert.doesNotMatch(first, /h-6/, 'the first group opens with a gap under the title');
  // No tracked capitals anywhere in the frame or the shared groups — the heading form (4+ groups) included.
  assert.doesNotMatch(FRAME + GROUPS, /\buppercase\b|tracking-\[|font-mono/, 'letter-spaced capitals are back in the pop-up groups');
  assert.match(GROUPS, /export const SHEET_LABEL = 'text-sn-sm font-semibold text-ink\/60';/, 'the pop-up label is not small and normal case');
  assert.match(GROUPS, /if \(heads\) \{\s*return \(\s*<p \{\.\.\.attrs\} data-sheet-group=\{name\} className=\{`[^`]*\$\{SHEET_LABEL\}/, 'the 4+ heading is not the small normal-case label');
  assert.match(GROUPS, /querySelectorAll\('\[data-sheet-group\]'\)\.length \?\? 0\) >= SHEET_HEADS_FROM/, 'the pop-up does not count its groups');
});

test('3 · the per-guest row is the exception to rule 3: greyed, never hidden; a refused read says so', () => {
  assert.match(PANEL, /\{pax \? \(\s*<>\s*<ShowSortTopic name=\{PAX_TOPIC\} \/>/, 'the per-guest topic is hidden when nothing is per head (owner 13 Nov: grey it, never hide it)');
  assert.match(PANEL, /pax\.services\.length === 0 \?[\s\S]{0,200}aria-disabled="true"[\s\S]{0,120}opacity-50/, 'the per-guest row with nothing to pick is not greyed');
  assert.match(PANEL, /label: pax\.refused \? 'Couldn’t load' : 'None yet'/, 'the greyed per-guest row lost "None yet" or the refusal');
  assert.match(PANEL, /const PAX_REFUSED_LINE = 'Couldn’t load your suppliers';/);
});

/* ── PR 2 · the host's and guests' pop-ups outside the dashboards ─────────────────────────────────────────────── */

const POPUPS: Array<{ file: string; groups?: string[]; label?: number; why: string }> = [
  { file: 'get-directions.tsx', groups: ['Open in', 'Or send it'], why: 'Get directions' },
  { file: 'memories/memories-select-sheets.tsx', groups: ['On these photos', 'Add someone'], why: 'Memories › Tag photos' },
  { file: 'plan3d/booth-vendor-card.tsx', label: 2, why: 'the 3D venue’s booth card' },
  { file: '../v/[slug]/_components/photos-by-service.tsx', why: 'a supplier page’s photos by service' },
  { file: '../dashboard/(account)/people/_components/people-roster-view.tsx', groups: ['Together'], label: 1, why: 'People › a person’s card, and its label’s ⓘ' },
  { file: '../dashboard/(account)/people/_components/found-person-card.tsx', label: 1, why: 'People › a person found on Setnayan' },
];

test('2b · the host’s and guests’ pop-ups tell their groups by space and label in normal case — no tracked capitals', () => {
  for (const p of POPUPS) {
    const src = read(p.file);
    // Get directions keeps its sheet's own title row ("Get directions to"): the sheet header is the #8833 builder's.
    const body = p.file === 'get-directions.tsx' ? src.slice(src.indexOf('<SheetGroups')) : src;
    for (const g of p.groups ?? []) {
      assert.match(body, new RegExp(`<SheetGroup name="${g}"( first)? />`), `${p.why}: "${g}" is not a shared pop-up group`);
    }
    if (p.label) assert.equal((src.match(/\{SHEET_LABEL\}/g) ?? []).length, p.label, `${p.why}: a label left the shared small normal-case look`);
    if (p.file.includes('people-roster-view')) {
      // The page's own section headings are a FULL PAGE (rule 2 is for pop-ups): only the ⓘ's label is held here.
      assert.match(src, /labelClassName=\{SHEET_LABEL\}/, `${p.why}: the ⓘ's label is tracked capitals again`);
      assert.match(src, /<SheetGroup name=\{`What \$\{first\} is to you`\} \/>/, `${p.why}: "What … is to you" is not a shared pop-up group`);
      assert.doesNotMatch(src, /ps\.eyebrow/, `${p.why}: the card's mono eyebrow is back`);
      continue;
    }
    assert.doesNotMatch(body, /uppercase[^"'`]*tracking-|tracking-[^"'`]*uppercase/, `${p.why}: tracked capitals are back in the pop-up`);
  }
  assert.doesNotMatch(read('../v/[slug]/_components/photos-by-service.tsx'), />No photos yet</, 'the photos sheet says "No photos yet" over the same words again');
  assert.doesNotMatch(readFileSync(join(__dirname, '../dashboard/(account)/people/_components/people-screen.module.css'), 'utf8'), /\.eyebrow\s*\{/, 'the People mono eyebrow style is back');
});
