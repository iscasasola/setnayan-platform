/**
 * 🪟 A ROW IN A POP-UP EXPLAINS ONCE — the simpler pop-ups (owner, 8 Dec 2026, on the guests' Show & sort sheet:
 * *"this pop up is not simplified?"* · *"start with this one. then the rest for users, event dashboard and supplier
 * dashboard"*). The controller's look rules, held here for every sheet built on the shared pieces:
 *
 *   1. ONE explanation per row inside a pop-up. A row with its ⓘ draws name + ⓘ, no grey line under the name (it said
 *      the same thing twice). A row with no ⓘ keeps its line. Full pages are unchanged. → `FormRowsInSheet` in
 *      `form-row.tsx`, set by the sheet (`ShowSortSheet`).
 *   2. No letter-spaced capital headings in a sheet of 3 groups or fewer: a 24 px gap tells the groups apart (the name
 *      kept for a screen reader). With 4 or more groups, a small normal-case heading. → `ShowSortTopic`.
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
  assert.match(FRAME, /<FormRowsInSheet\.Provider value>\s*<TopicHeads\.Provider value=\{heads\}>\s*<FormRows data=\{rows\}>/, 'the Show & sort rows are not in the in-sheet mode');
});

test('2 · a group in a sheet of ≤ 3 groups is a 24 px gap, never letter-spaced capitals; 4+ is a normal-case heading', async () => {
  const { ShowSortTopic, SHOW_SORT_HEADS_FROM } = await import('./show-sort-sheet');
  assert.equal(SHOW_SORT_HEADS_FROM, 4, 'the controller set headings from 4 groups');
  const gap = renderToStaticMarkup(React.createElement(ShowSortTopic, { name: 'Who you see' }));
  assert.match(gap, /data-filter-topic="Who you see"/);
  assert.match(gap, /class="h-6 /, 'the gap between groups is not 24 px');
  assert.match(gap, /<span class="sr-only">Who you see<\/span>/, 'the group lost its name for a screen reader');
  const first = renderToStaticMarkup(React.createElement(ShowSortTopic, { name: 'Who you see', first: true }));
  assert.doesNotMatch(first, /h-6/, 'the first group opens with a gap under the title');
  // No tracked capitals anywhere in the frame — the heading form (4+ groups) included.
  assert.doesNotMatch(FRAME, /\buppercase\b|tracking-\[/, 'letter-spaced capitals are back in the Show & sort frame');
  assert.match(FRAME, /\(heads\) \{\s*return \(\s*<p data-filter-topic=\{name\} className=\{`[^`]*text-sn-sm font-semibold/, 'the 4+ heading is not a small normal-case heading');
  assert.match(FRAME, /querySelectorAll\('\[data-filter-topic\]'\)\.length \?\? 0\) >= SHOW_SORT_HEADS_FROM/, 'the frame does not count its groups');
});

test('3 · the per-guest row is the exception to rule 3: greyed, never hidden; a refused read says so', () => {
  assert.match(PANEL, /\{pax \? \(\s*<>\s*<ShowSortTopic name=\{PAX_TOPIC\} \/>/, 'the per-guest topic is hidden when nothing is per head (owner 13 Nov: grey it, never hide it)');
  assert.match(PANEL, /pax\.services\.length === 0 \?[\s\S]{0,200}aria-disabled="true"[\s\S]{0,120}opacity-50/, 'the per-guest row with nothing to pick is not greyed');
  assert.match(PANEL, /label: pax\.refused \? 'Couldn’t load' : 'None yet'/, 'the greyed per-guest row lost "None yet" or the refusal');
  assert.match(PANEL, /const PAX_REFUSED_LINE = 'Couldn’t load your suppliers';/);
});
