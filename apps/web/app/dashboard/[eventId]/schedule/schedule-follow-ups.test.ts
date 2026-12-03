/**
 * 🧭 THE SIMPLEST SCHEDULE'S FOLLOW-UPS (owner 3 Dec 2026, after #8704; approved drawing
 * `prototypes/schedule_simplest_2026-12-03/`). Each guard tests the claim — a rendered control or an executed rule —
 * and leans on a source line only where the claim lives in how two files are wired:
 *
 *   1 · an unset time reads as an empty, labelled field ("Not set"), never the browser's raw "--:-- --";
 *   2 · "Set time" reads "Set time" on a desktop too — and once a time exists the typed box is seen (fault 9 kept);
 *   3 · Add a chapter shows the whole date ("December 18, 2026"), never "December 18, …";
 *   4 · a Planning Stage step opens beside the list on a desktop: the next one by itself, no amount carried;
 *   5 · Planning Stage's Everything · To do is in the ONE dropdown: the same choices, the same result, `filter=todo` kept;
 *   6 · on a desktop View as is the labelled pill "Everyone ▾" — the same control, a dropdown that opens its list;
 *   7 · an event with no chapters says so with one main action — no hint text, no "Needs you" with nowhere to go;
 *   8 · with no chapters there are no moments, so no overlap block ("N places", "two places at once") is drawn — the
 *       lab's `?empty=1` draws none and Needs you there waits on nothing; the real page never draws a sample one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import { TimeRow } from '@/app/_components/form-row-time';
import { FORM_PILL_WIDTH } from '@/app/_components/form-row';
import { dayWords } from '@/lib/calendar-grid';
import { PLAN_FILTER_KEY, planFilterAddress, planFilterOf, planFilterOptions } from '@/lib/schedule-plan-filter';
import { nextStepId, planningStepsOf, type PlanningStep } from '@/lib/planning-step';
import type { PreparationItem } from '@/lib/preparation';
import { labViewAs } from '@/app/dev/chapters-lab/lab-view-as';
import { ViewAsMenu } from './_components/schedule-view-as';

// The test runner compiles JSX to `React.createElement` (tsconfig `jsx: preserve`) — the components read it globally.
(globalThis as unknown as { React: unknown }).React = React;

const HERE = 'app/dashboard/[eventId]/schedule';
const code = (rel: string) => stripComments(readFileSync(join(process.cwd(), HERE, rel), 'utf8'));

/** The pill's words and the time box, as a desktop browser would style them. */
function timeRow(value: string, empty: string) {
  const html = renderToStaticMarkup(React.createElement(TimeRow, { name: 'Ends', value, empty, clearable: true, onKeep: () => ({ ok: true }) }));
  const words = /<span data-form-row-words="" class="([^"]*)">([\s\S]*?)<\/span>/.exec(html);
  const box = /<input[^>]*data-form-row-time=""[^>]*>/.exec(html)?.[0] ?? '';
  const boxClass = /class="([^"]*)"/.exec(box)?.[1] ?? '';
  assert.ok(words, 'the pill has no words');
  return { wordsClass: words![1]!, words: words![2]!, boxClass };
}
const FINE_SHOWN = '[@media(pointer:fine)]:opacity-100';
const FINE_HIDDEN = '[@media(pointer:fine)]:hidden';

test('1 · an unset time reads "Not set" on every screen — the raw time box stays unseen', () => {
  const r = timeRow('', 'Not set');
  assert.equal(r.words, 'Not set');
  assert.ok(!r.wordsClass.includes(FINE_HIDDEN), 'a desktop hides the "Not set" words and shows the box');
  assert.ok(!r.boxClass.includes(FINE_SHOWN), 'a desktop shows the empty time box ("--:-- --")');
  assert.match(r.boxClass, /\bopacity-0\b/, 'the time box is seen on a phone');
  // It is still the real box under the pill: a press lands on it (and, typed in, it shows itself).
  assert.match(code('../../../_components/form-row-time.tsx'), /const deskBox = Boolean\(shown\) \|\| typing;/);
});

test('2 · "Set time" reads "Set time" on a desktop; a set time shows the typed box', () => {
  const unset = timeRow('', 'Set time');
  assert.equal(unset.words, 'Set time');
  assert.ok(!unset.wordsClass.includes(FINE_HIDDEN), 'a desktop pill reads the empty box, not "Set time"');
  assert.ok(!unset.boxClass.includes(FINE_SHOWN));
  // Fault 9 (owner 3 Dec): once a time exists a desktop sees — and types in — the real box.
  const set = timeRow('14:00', 'Set time');
  assert.ok(set.boxClass.includes(FINE_SHOWN), 'a set time is unseen on a desktop');
  assert.ok(set.wordsClass.includes(FINE_HIDDEN), 'a desktop shows the time twice');
  // The day list's no-time chapters use this very row.
  assert.match(code('_components/day-list.tsx'), /<TimeRow name="Set time" value="" empty="Set time"/);
});

test('3 · Add a chapter shows the whole date', () => {
  const sheets = code('_components/chapter-sheets.tsx');
  const start = sheets.indexOf('export function NewChapterSheet');
  const body = sheets.slice(start, sheets.indexOf('const TYPE_A_NAME', start));
  const width = /<FormRows width="(\w+)">/.exec(body)?.[1] as keyof typeof FORM_PILL_WIDTH | undefined;
  assert.ok(width, 'the sheet has no list width');
  const px = Number(/w-\[(\d+)px\]/.exec(FORM_PILL_WIDTH[width!])?.[1] ?? 0);
  // The longest date the pill can read, at the pill's 14 px medium (≤ 8 px a character), plus the pill's own room:
  // 14 + 10 padding, a 16 px mark and a 6 px gap. Measured live too (the shots): scrollWidth ≤ clientWidth.
  const longest = Math.max(...Array.from({ length: 12 }, (_, m) => dayWords(`2026-${String(m + 1).padStart(2, '0')}-30`).length));
  assert.ok(px >= longest * 8 + 46, `a ${px} px pill cuts "${dayWords('2026-09-30')}" (needs ${longest * 8 + 46})`);
});

test('4 · a Planning Stage step opens beside the list — the next one by itself, no amount carried', () => {
  const item = (id: string, day: string | null, extra: Partial<PreparationItem> = {}): PreparationItem => ({
    id,
    source: 'task',
    date: day ? new Date(`${day}T00:00:00Z`) : null,
    daysFromNow: null,
    title: id,
    subtitle: '',
    taskItemId: `t-${id}`,
    dateIso: day,
    done: false,
    ...extra,
  });
  const steps: PlanningStep[] = planningStepsOf([
    item('past-done', '2026-11-01', { done: true }),
    item('overdue', '2026-11-20'),
    item('next', '2026-12-04'),
    item('pay', '2026-12-07', { source: 'payment', taskItemId: undefined, amountPhp: 5000, href: '/budget' }),
  ]);
  assert.equal(nextStepId(steps, '2026-12-03'), 'next', 'the middle does not open the next step');
  assert.equal(nextStepId(steps, null), 'overdue');
  assert.equal(nextStepId(steps.slice(0, 1), '2026-12-03'), 'past-done');
  assert.equal(nextStepId([], '2026-12-03'), null);
  const pay = steps.find((s) => s.id === 'pay')!;
  assert.equal(pay.tick, null, 'an autofill row got a tick');
  assert.ok(!JSON.stringify(steps).includes('5000'), 'a payment step carries its amount into the pane');
  assert.equal(steps.find((s) => s.id === 'next')!.from, 'Your checklist');
  const host = code('_components/chapters-host.tsx');
  assert.match(host, /: nextStepId\(steps, wallNow \? wallNow\.slice\(0, 10\) : null\)/);
  assert.match(host, /\) : stepShown \? \(\s*<PlanningStepPane /, 'the step is not drawn in the middle pane');
  const agenda = code('_components/preparation-agenda.tsx');
  assert.match(agenda, /steps=\{planningStepsOf\(agenda\.items\)\}/, 'the agenda does not hand its steps up');
  assert.match(agenda, /<PlanningStepDoor stepId=\{item\.id\} href=\{item\.href \?\? null\}>/, 'a step row is not a door');
  // A phone keeps the row's own page (the door returns before preventing the press).
  const door = code('_components/planning-todo-controls.tsx');
  assert.match(door, /if \(!ch \|\| !window\.matchMedia\('\(min-width: 1024px\)'\)\.matches\) return;\s*e\.preventDefault\(\);/);
});

test('5 · Everything · To do lives in the one dropdown — same choices, same result, same address', () => {
  // The same two choices from the one source, either key reading back to the same filter.
  const opts = planFilterOptions({ all: 94, todo: 20, open: 6 });
  assert.deepEqual(opts.map((o) => [o.key, o.label, o.trail]), [['all', 'Everything', '94'], ['todo', 'To do', '6 of 20 open']]);
  for (const f of ['all', 'todo'] as const) {
    assert.equal(planFilterOf(f), f);
    assert.equal(planFilterOf(PLAN_FILTER_KEY[f]), f);
  }
  assert.equal(planFilterOf('event-day'), null, 'a view key reads as a filter');
  // `filter=todo` is kept (the old /checklist link), and Everything drops it; nothing else in the address moves.
  const base = 'https://setnayan.com/dashboard/e/schedule?view=preparation#task-1';
  assert.equal(planFilterAddress(base, 'todo'), 'https://setnayan.com/dashboard/e/schedule?view=preparation&filter=todo#task-1');
  assert.equal(planFilterAddress(planFilterAddress(base, 'todo'), 'all'), base);
  // The one dropdown offers them on Planning Stage and sets the page's filter; the agenda draws what is picked and keeps
  // its own dropdown only where the one line is not drawn (the Maker's Details).
  const line = code('_components/schedule-one-line.tsx');
  assert.match(line, /view === 'preparation' && chapters\.planning\s*\? planFilterOptions\(chapters\.planning\.counts\)/, 'the one dropdown lost Everything · To do');
  assert.match(line, /if \(chapters && plan\) return chapters\.setPlanFilter\(plan\);/);
  const frame = code('_components/planning-todo-controls.tsx');
  assert.match(frame, /const filter = ch \? ch\.planFilter : own;/);
  assert.match(frame, /data-plan-filter=\{filter\}/);
  assert.match(frame, /\{ch \? null : \(\s*<div className="flex items-center gap-2">\s*<PickMenu/, 'a second filter dropdown shows under the one line');
  assert.match(frame, /options=\{planFilterOptions\(/, 'the Maker’s own dropdown offers different choices');
  const host = code('_components/chapters-host.tsx');
  assert.match(host, /setPlanFilterState\(f\);\s*keepPlanFilterInAddress\(f\);/, 'the address no longer keeps filter=todo');
  assert.match(code('page.tsx'), /initialPlanFilter=\{planFilter\}/, '?filter=todo no longer opens To do');
});

test('6 · on a desktop View as is the labelled pill "Everyone ▾" — one control, a dropdown', () => {
  const html = renderToStaticMarkup(
    React.createElement(ViewAsMenu, { input: { ...labViewAs(true), proHref: null }, lens: { kind: 'everyone' }, onLens: () => undefined, round: true }),
  );
  assert.equal((html.match(/data-schedule-lens=""/g) ?? []).length, 1, 'View as is drawn twice');
  const button = /<button[^>]*data-schedule-lens=""[^>]*>/.exec(html)?.[0] ?? '';
  assert.match(button, /aria-haspopup="listbox"/, 'View as does not open a list');
  assert.match(button, /lg:flex/, 'the desktop face is still the bare round');
  const pill = /<span class="([^"]*)" data-view-as-pill="">([\s\S]*?)<\/span><\/button>/.exec(html);
  assert.ok(pill, 'no labelled pill');
  assert.match(pill![1]!, /\bhidden\b/);
  assert.match(pill![1]!, /lg:flex/, 'the pill is never shown on a desktop');
  assert.match(pill![2]!, />Everyone</, 'the pill does not say what the day is seen as');
  assert.match(pill![2]!, /data-view-as-arrow=""/, 'the pill has no dropdown arrow');
});

test('7 · an event with no chapters: the fact, one main action, no hint', () => {
  const rail = code('_components/day-rail.tsx');
  const start = rail.indexOf('function ChaptersEmpty(');
  const body = rail.slice(start, rail.indexOf('\n}\n', start));
  assert.match(body, />\s*No chapters yet\s*</);
  assert.match(body, /<ActionButton tone="brand" main icon=\{Plus\} label="Add a chapter"/);
  assert.doesNotMatch(body, /<p\b/, 'hint text under the empty state');
  assert.match(rail, /\{ch && ch\.chapters\.length === 0 \? \(\s*<ChaptersEmpty/);
  assert.match(rail, /hidden=\{selected !== null \|\| Boolean\(ch\?\.openId\) \|\| ch\?\.chapters\.length === 0\}/, 'two Add a chapter on an empty phone');
  assert.match(code('_components/schedule-one-line.tsx'), /chapterCount === 0 \? 'No chapters'/);
  const host = code('_components/chapters-host.tsx');
  assert.match(host, /if \(liveChapters\.length === 0\) return \[\];/, 'with no chapter a supplier still "needs a chapter"');
  assert.match(code('_components/schedule-people.tsx'), /\?\? 'No chapter yet'/);
  // A phone's day keeps its own "+ Add a chapter": the next chapter the desktop opens by itself never puts its thumb row there.
  assert.match(host, /phoneHidden=\{!picked\}/);
  assert.match(host, /picked=\{Boolean\(pickedId\)\}/);
});

test('8 · with no chapters, the overlap block is absent and nothing is waiting', () => {
  // The lab page reaches `server-only` through the host, so it cannot render here; the claim lives in its wiring.
  const lab = code('../../../dev/chapters-lab/page.lab.tsx');
  const at = lab.indexOf('<section data-lab="moment-tasks"');
  assert.ok(at > 0, 'the lab lost its run-of-show sample — this guard no longer tests anything');
  assert.match(lab.slice(0, at), /\{q\.empty === '1' \? null : \(\s*$/, 'an event with no chapters (`?empty=1`) still draws the overlap block');
  assert.match(lab, /\{tasks\.length\} tasks across \{new Set\(/, 'the sample’s place count no longer reads "N tasks across N places"');
  assert.doesNotMatch(lab, /\} places at once\./, '"N places at once." beside "No one is in two places at once." contradicts itself');
  assert.match(code('../../../dev/chapters-lab/lab-schedule-chapters.tsx'), /noRequests=\{defaults \|\| empty\}/, 'the empty event still carries the sample supplier requests ("5 need you")');
  for (const f of ['day-rail.tsx', 'schedule-one-line.tsx', 'chapters-host.tsx', 'schedule-people.tsx']) {
    assert.doesNotMatch(code(`_components/${f}`), /data-task-places|\} places at once\./, `${f} draws a sample overlap block`);
  }
});
