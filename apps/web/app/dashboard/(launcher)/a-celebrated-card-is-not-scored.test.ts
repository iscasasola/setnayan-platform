/**
 * A CELEBRATED CARD IS NEVER SCORED, AND A SCORE PRINTS ONCE.
 *
 * Two defects observed live 2026-08-24: a card said "Celebrated" and
 * "0% planned" one line apart, and the ring said "7%" beside a line saying
 * "7% planned" — the D-6 double print W1-A removed from the event dashboard
 * and not from this identical surface. A fix at one site is not a fix; this
 * pins the board's own card. Comments are stripped before matching, because
 * the fixes carry comments naming the strings they removed.
 */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const stripped = (rel: string) =>
  readFileSync(path.join(__dirname, rel), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^[ \t]*\/\/.*$/gm, '');

// ─── 3 · A CELEBRATED CARD IS NEVER SCORED, AND A SCORE PRINTS ONCE ────────
// ⚖ RE-AIMED 2 Dec 2026 (simpler My Home, drawing `prototypes/my_home_simpler_2026-12-02/`). The board's card, its
// progress ring, its "Kept for good" line and the ring's sr-only "planned" noun are retired with the board ("20 of 94
// done" and "21%" → one number, "N need you"). The ruling is kept on the Yours row: a celebrated row carries no score —
// no "N need you" and no days-to-go — and Home prints no "N% planned" anywhere.
test('the board card never scores a finished celebration and never prints the figure twice', () => {
  const page = stripped('../../(hub)/dashboard/page.tsx');
  const view = stripped('./_components/unihome.tsx');

  assert.match(view, /const scored = !invited && phase !== 'celebrated';/, 'a celebrated row is scored again');
  assert.match(view, /\{scored \? <NeedWords n=\{card\.needYou\} \/> : null\}/, '"N need you" is drawn on a celebrated row');
  assert.doesNotMatch(view, /\{!invited \? <NeedWords/, '"N need you" is gated on the stance only — a celebrated row is scored again');
  assert.match(
    view,
    /const days = phase === 'today' \|\| phase === 'ahead' \? daysWord\(card\.daysLeft\) : null;/,
    'a celebrated row counts days again',
  );
  // The D-6 double print and the planned share stay dead on Home.
  assert.ok(!page.includes('% planned`') && !view.includes('% planned'), 'an "N% planned" label is back on Home');
});
