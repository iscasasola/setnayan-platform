/**
 * GUARD — HOME IS READ IN THE ORDER IT IS SEEN (2026-10-23; RE-AIMED 2026-10-24 to the control center).
 *
 * A CSS grid can draw a piece anywhere, but a screen reader and the Tab key follow the page's own order — so a piece
 * placed above one that comes before it in the page reads out of order (review of #6858). The control center
 * (owner-approved `home_control_center_2026-10-24_fable.html`) gets its order from the DOM alone, never from placement:
 *
 *   1. COMPACT (below md): the tiles sit in the grid in the order drawn — Countdown / Guests · Event Hub / Suppliers ·
 *      Checklist / Budget — row by row, which IS the reading order (no `order`, no `grid-row`).
 *   2. DETAIL (from md): two independent stacks, drawn column by column — Countdown · Event Hub · Budget, then Guests ·
 *      Suppliers · Checklist — so Tab walks the left column, then the right, exactly as the eye does.
 *   3. No Home piece is placed by `grid-column` / `grid-row` / `order` at any width — the old ≥1024 placement block is
 *      gone with the pieces it placed (Next card · numbers · money · What's next).
 *
 * Sabotage (2026-10-24): swap Budget and Checklist in the detail columns (2 red); add `order: 2` to `.hc-tile` (3 red).
 *
 * RE-AIMED 23 Nov 2026 (owner, v5 drawing in the website look): the phone's tiles (1) and the md copy (2) are retired —
 * the board's two columns are the ONE copy at every width, stacked under the list below 1280 in the page's own order:
 * Guests · Budget · Schedule, then Suppliers · Event Hub (the drawing's order). Tests 1 and 2 now hold that.
 *
 * RE-AIMED 1 Dec 2026 (owner, *"Approve it"* on the simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/`, desktop: "Today is one 720 px column: the mast and the list"):
 * Today reads mast → list, one column at every width; the board's columns LEFT it and keep their own order where they
 * are mounted (`drawBoard`). 2b's three-column board is retired with "HOME IS THE EVENT'S CONTROL CENTER".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { drawBoard, drawHome, loadHome, slice } from './home-render.harness';

test.before(loadHome);
const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const CSS = read('app/globals.css');
const order = (html: string, marker: string) => [...html.matchAll(new RegExp(`${marker}="([a-z]+)"`, 'g'))].map((m) => m[1]);

// 🎴 Home redraw 2026-11-02 (round 3): the Countdown rides the event card and To do is the list under it.
test('1 · where the board is mounted, its widgets read in the order drawn — Guests · Budget · Schedule · Suppliers · Event Hub', () => {
  const html = drawBoard();
  assert.equal(html.split('data-home-control="compact"').length - 1, 0, 'the retired phone tiles are back');
  const board = slice(html, 'data-home-board="middle"', ['data-home-services']);
  assert.deepEqual(order(board, 'data-home-card-key'), ['guests', 'budget', 'sup', 'hub']);
});

test('2 · Today reads the mast, then the list — and no board under it', () => {
  const html = drawHome();
  assert.ok(html.indexOf('data-home-cover') < html.indexOf('data-event-today=""'), 'the mast is not first');
  assert.ok(html.indexOf('data-home-card-numbers') < html.indexOf('data-event-today=""'), 'the number line is not above the list');
  for (const gone of ['data-home-board', 'data-home-services', 'data-home-control=']) assert.equal(html.split(gone).length - 1, 0, `${gone} is back under the list`);
});

test('2b · from 1280 Today is still ONE column — no three-column board', () => {
  const html = drawHome();
  assert.equal(html.split('data-home-board-col=').length - 1, 0, 'the 1280 board’s column wrappers are back on Today');
  assert.match(html, /<section data-home-first-screen="true"[^>]*class="[^"]*\bmax-w-3xl\b/, 'Today is not the one reading column (48 rem, the drawing’s 720 px column)');
  assert.doesNotMatch(html, /xl:grid-cols-3/, 'a three-column grid is back');
});

test('3 · no Home piece is placed out of the page order, at any width', () => {
  assert.doesNotMatch(CSS, /\[data-home-column\] > \[data-home-[a-z-]+\][^{]*\{[^}]*grid-(column|row)/, 'a Home piece is placed by the grid');
  for (const rule of [...CSS.matchAll(/\.(hc-[a-z-]+)[^{]*\{([^}]*)\}/g)]) {
    assert.doesNotMatch(rule[2]!, /(^|;|\s)order\s*:/, `.${rule[1]} reorders what the page says`);
    assert.doesNotMatch(rule[2]!, /grid-row\s*:/, `.${rule[1]} places a widget on a row`);
  }
  assert.doesNotMatch(CSS, /@media \(min-width: 1024px\) \{\s*\[data-home-column\] \{/, 'the old desktop placement block is back');
  // Today's website sheet (23 Nov 2026) lays pieces side by side but never reorders what the page says.
  const sheet = read('app/dashboard/[eventId]/_components/today-website.css');
  assert.doesNotMatch(sheet, /(^|;|\{|\s)order\s*:/, 'the Today sheet reorders what the page says');
});
