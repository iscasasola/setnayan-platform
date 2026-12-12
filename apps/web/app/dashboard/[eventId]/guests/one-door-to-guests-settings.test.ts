/**
 * one-door-to-guests-settings.test.ts — GUESTS' SETTINGS HAVE ONE DOOR: the ⚙ at the right end of the List · Map row.
 *
 * Owner 2026-10-27 (settings per menu, call 1, "yes"): *"Guests' 'Settings' segment becomes the ⚙; the pill is
 * List · Map"*; PLAN § 3 · § 5 row B. And 2026-10-26: *"each menu has their own settings"* — How guests get in, the
 * RSVP asks and Reply by live in Guests ⚙ only, not also on Event Details.
 *
 * Held, measured on what RENDERS (the real `GuestsScreen`, `render-guests-screen.ts`) where it can be:
 *   1 · the row's ONE ▾ names the view (List · Map in it; 2026-10-30) — no "Settings" view, no `gview=share` link;
 *   2 · with the couple's rows handed in, ONE ⚙ draws — inside the first row, as its last child — and the rows do
 *       not draw on the page while the sheet is shut (the ⚙ is the only way in); without them, no ⚙;
 *   3 · the page hands the rows to the couple only, and an old `?gview=share` / `?view=share` forwards to the ⚙;
 *   4 · Event Details no longer draws How guests get in · What to ask · Guests reply by · Guest list closes;
 *   5 · the rows sit under the three clusters, in order: Getting in · Replies · Closing the list.
 *
 * Sabotage (2026-10-27, each red then reverted): `{seg('share', 'Settings')}` restored → 1; the ⚙ moved before the
 * pill → 2; `{setup}` drawn under the pill as well → 2; `viewer.isCouple ?` dropped from the page → 3; the
 * "Guest list closes" row put back on Event Details → 4; the Replies head moved above Getting in → 5.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { guestRow, renderGuestsScreen } from './_components/render-guests-screen';
import { renderSetup } from '../_components/guest-setup/render-setup';
import { GUESTS_SETTINGS_CLUSTERS, SETTINGS_ROWS } from '@/lib/event-settings-record';

const HERE = dirname(fileURLToPath(import.meta.url));
const code = (rel: string) => stripComments(readFileSync(join(HERE, rel), 'utf8'));
const count = (s: string, re: RegExp) => [...s.matchAll(re)].length;

/** The element that starts at `at`, cut out by tag depth. */
function elementAround(html: string, at: number): string {
  const start = html.lastIndexOf('<', at);
  const tag = /^<([a-z0-9]+)/.exec(html.slice(start))?.[1];
  assert.ok(tag, 'no element around the marker');
  const re = new RegExp(`<${tag}\\b|</${tag}>`, 'g');
  re.lastIndex = start;
  let depth = 0;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[0].startsWith('</') ? -1 : 1;
    if (depth === 0) return html.slice(start, m.index + m[0].length);
  }
  throw new Error('unclosed element');
}

const ROWS = React.createElement('div', { 'data-guest-setup-marker': '' }, 'the rows');

/* 🎚 ONE TOP ROW (owner 2026-10-30, *"The menu does not work properly"*, superseding slice 2's segmented row): the row's
   ONE ▾ ("Guests · List") lists every view; List · Map are Guests' two. The property is unchanged — Settings is never a
   view (it is the ⚙), and List and Map are both still reachable from the row. */
/* 🎚 1 Dec 2026 (simpler event dashboard, G1 · G4): the `View ▾` retired — the row names its place in words (Guests ·
   Seats, or just "Guests" where nobody is seated) and List · Map moved to Show & sort's "Look". The property is
   unchanged: Settings is never a view (it is the ⚙), and List and Map are both still reachable. */
test('1 · the row names where you are (Guests) — List · Map · March in Show & sort — no Settings view', async () => {
  const html = await renderGuestsScreen({ guests: [guestRow()], setup: ROWS });
  assert.doesNotMatch(html, /data-guests-seg=/, 'the segmented pill is back');
  assert.doesNotMatch(html, /gview=share/, 'a link still opens the old Settings segment');
  assert.match(html, /data-guests-place-word="">Guests<|data-pill-selector="guests-places"[^]*?>Guests</, 'the row does not say where you are');
  const screen = code('_components/guests-screen.tsx');
  // 📐 F (owner 12 Dec 2026, "Approve F"): List · Map · March are one "Show as" (`GUESTS_SHOW_AS`), March where it prints.
  assert.match(screen, /const showAs: GuestsShowAs\[\] = GUESTS_SHOW_AS\.filter\(\(v\) => guestsViews\.includes\(v\)\);/, 'Guests no longer offers List · Map');
  assert.match(screen, /look=\{showAs\.length > 1 \?/, 'List · Map are no longer reachable from the List');
});

test('2 · one ⚙, last in the first row; the rows only behind it', async () => {
  const html = await renderGuestsScreen({ guests: [guestRow()], setup: ROWS });
  assert.equal(count(html, /data-menu-settings="guests"/g), 1, 'Guests does not draw exactly one ⚙');
  assert.equal(count(html, /data-first-row=""/g), 1, 'Guests does not mark exactly one first row');
  const row = elementAround(html, html.indexOf('data-first-row=""'));
  assert.match(row, /data-guests-pin-face="summary"/, 'the first row is not the place row');
  const door = elementAround(row, row.indexOf('data-menu-settings="guests"'));
  assert.ok(row.endsWith(`${door}</div>`), 'something is drawn after the ⚙ — it is not at the row’s right end');
  assert.doesNotMatch(html, /data-guest-setup-marker/, 'the settings rows draw on the page with the sheet shut — a second door');
  const none = await renderGuestsScreen({ guests: [guestRow()] });
  assert.equal(count(none, /data-menu-settings=/g), 0, 'a ⚙ draws with no rows to open');
});

test('3 · the page hands the rows to the couple only, and the old segment forwards to the ⚙', () => {
  const page = code('page.tsx');
  assert.match(page, /setup=\{\s*viewer\.isCouple \?/, 'the settings rows reach someone who is not the couple');
  assert.match(
    page,
    /if \(search\.gview === 'share' \|\| search\.view === 'share'\) redirect\(guestsSettingsHref\(eventId\)\);/,
    'an old ?gview=share link no longer lands on Guests ⚙',
  );
  assert.ok(page.indexOf("search.gview === 'share'") < page.indexOf('await createClient()'), 'the forward waits for reads');
});

test('4 · Event Details no longer draws the four guest rows', () => {
  const details = code('../details/page.tsx');
  for (const [row, label] of [
    ['guests-get-in', 'How guests get in'],
    ['rsvp-questions', 'What to ask'],
    ['reply-by', 'Guests reply by'],
    ['list-closes', 'Guest list closes'],
  ]) {
    assert.doesNotMatch(details, new RegExp(`row="${row}"`), `Event Details draws "${row}" again`);
    assert.doesNotMatch(details, new RegExp(`label="${label}"`), `Event Details says "${label}" again`);
  }
});

test('5 · the lock card leads, and each row sits in its own group', async () => {
  const html = await renderSetup({ getIn: 'list' });
  const heads = [...html.matchAll(/data-settings-cluster="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...heads].sort(), [...GUESTS_SETTINGS_CLUSTERS].sort(), `the clusters read ${heads.join(' · ')}`);
  /* The group a row is drawn in = the last head before it, and it is the group the record names. */
  const headOf = (k: string) => [...html.slice(0, html.indexOf(`data-setup-row="${k}"`)).matchAll(/data-settings-cluster="([^"]+)"/g)].at(-1)?.[1];
  for (const k of ['get-in', 'requests', 'asks', 'answer', 'reply-by', 'replies-window'] as const) {
    assert.equal(headOf(k), SETTINGS_ROWS[k].cluster, `"${k}" is not under ${SETTINGS_ROWS[k].cluster}`);
  }
  assert.equal(headOf('finalize'), undefined, 'the lock card does not lead the sheet');
  /* On a phone the two columns dissolve: `order` makes the one stack. */
  const order = (n: string) => Number(html.match(new RegExp(`\\border-([0-9])\\b[^"]*"><p data-settings-cluster="${n}"`))?.[1]);
  assert.deepEqual(GUESTS_SETTINGS_CLUSTERS.map(order), [2, 3, 4], 'the phone stack is out of order');
});
