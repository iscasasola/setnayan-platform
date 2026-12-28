/**
 * THE THREE SEAT PAGES SHARE ONE WAITING STATE, WITH ONE SENTENCE.
 *
 * A guest's walk, 2026-10-11 (fault N20): before seats are shown, `/find-seat`, `/seat` and `/find-my-table` told
 * it three ways — three titles and three different promises. Owner the same day: one waiting state, one sentence;
 * the rule under it (2026-09-30, seats show on the event day unless the couple opens them early) is unchanged.
 *
 * WHAT IS HELD:
 *   (1) AS DRAWN: one title, ONE sentence (one full stop's worth), nothing to press, no frame; with no date the one
 *       extra line says the date is still to be confirmed, and with a date it is not there.
 *   (2) EACH OF THE THREE PAGES draws THIS state — once, for the answer "seats are not shown yet" — and none of them
 *       keeps a title or a sentence of its own for it.
 *   (3) THE RULE IS STILL ASKED on each page: the state stands behind `guestsMaySeeSeatsFor`.
 *   (4) A NAMED GUEST gets the same state as a stranger on all three (added 2026-10-11 — see its note).
 *   (5) /everyone's "Check back closer to the day." follows the same no-date rule.
 *
 * SABOTAGE RUN 2026-10-11 (committed first, put back by `git checkout`): the seat page given back its own
 * "Seating shows on the day" card → (2) red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { DATE_STILL_TO_BE_CONFIRMED } from '../_lib/day-words';
import { SEATS_WAITING_TITLE, SeatsShowOnTheDay, seatsWaitingLine } from './seats-show-on-the-day';

(globalThis as unknown as { React: unknown }).React = React;
const ROOT = join(__dirname, '..');
const page = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'));

test('(1) as drawn: one title, one sentence, nothing to press, no frame — and the date line only when there is no date', () => {
  const { renderToStaticMarkup } = require('react-dom/server') as typeof import('react-dom/server');
  const dated = renderToStaticMarkup(React.createElement(SeatsShowOnTheDay, { eventDate: '2026-12-12' }));
  const dateless = renderToStaticMarkup(React.createElement(SeatsShowOnTheDay, { eventDate: null }));
  for (const html of [dated, dateless]) {
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    assert.ok(html.includes(`>${SEATS_WAITING_TITLE}</h1>`));
    assert.equal((html.match(/<p\b/g) ?? []).length, 1, 'more than one line under the title');
    assert.doesNotMatch(html, /<(?:a|button)\b/, 'the waiting state has something to press');
    assert.doesNotMatch(html, /\bborder\b|rounded-|shadow|bg-cream/, 'the waiting state is drawn in a frame');
  }
  const sentences = (s: string) => s.split(/(?<=[.!?])\s+/).filter(Boolean);
  assert.equal(sentences(seatsWaitingLine('2026-12-12')).length, 1, 'with a date the state says more than one sentence');
  assert.deepEqual(sentences(seatsWaitingLine(null)).slice(1), [DATE_STILL_TO_BE_CONFIRMED]);
  assert.ok(!dated.includes(DATE_STILL_TO_BE_CONFIRMED) && dateless.includes(DATE_STILL_TO_BE_CONFIRMED));
  assert.match(seatsWaitingLine('2026-12-12'), /on the day/);
});

// (find-my-table left 6 Dec 2026: its page is gone, the address forwards to find-seat — lib/legacy-redirects.ts.)
const PAGES = ['find-seat/page.tsx', 'seat/page.tsx'];
/** How many times each page asks "may guests see seats?" for a viewer — and so how many times it draws the state. */
const MOUNTS: Record<string, number> = { 'find-seat/page.tsx': 1, 'seat/page.tsx': 2 };
/** The titles and promises each page used to keep for itself — a stranger's, and a named guest's. */
const OLD_WORDS = [
  'Seating shows on the day',
  'Your table shows on the day',
  'seating plan opens here on the day',
  'shows here on the day. This table',
  'your table and a map to it will be right here',
  'Come back to this link then',
  // The named guest's (the tester's walk of the joined batch, 2026-10-11).
  'Your seat is being arranged. On the day',
  'your exact table and a map to it will appear right here',
];

test('(2) each of the three pages draws this state for every waiting branch, and keeps no title or sentence of its own for it', () => {
  for (const rel of PAGES) {
    const src = page(rel);
    assert.equal((src.match(/<SeatsShowOnTheDay\b/g) ?? []).length, MOUNTS[rel], `${rel} does not draw the one waiting state once per waiting branch`);
    assert.ok(!src.includes(SEATS_WAITING_TITLE), `${rel} types the title itself instead of drawing the shared state`);
    for (const old of OLD_WORDS) assert.ok(!src.includes(old), `${rel} still tells its own story: ${JSON.stringify(old)}`);
  }
});

/**
 * /seat asks the rule ONCE, ahead, beside the other questions that let somebody in (27 Dec 2026), and both ways in wait
 * for that one answer. Each way in is held from the rule to the state, link by link:
 *   · a table's code — `if (!(await publishedAhead) …)` draws the state;
 *   · a guest's own pass — the seat is asked only on a "yes" (`seatsShown`), the pass is handed that seat or null and
 *     nothing else, and on null it draws the state before anything about a table.
 * As drawn, by both ways in, with no seat asked for: lib/guest-hub-speed.test.ts (`passDraft`, `signDraft`).
 */
function seatArms(): { sign: boolean; pass: boolean } {
  const src = page('seat/page.tsx');
  const rule = /const publishedAhead = startAhead\(guestsMaySeeSeatsFor\(admin, event\.event_id, \{ throwOnReadError: true \}\)\);/.test(src);
  const state = String.raw`\{\s*return \(\s*<SeatPassShell[^>]*>\s*<SeatsShowOnTheDay eventDate=\{knownEventDay\(event\.event_date, event\.event_date_precision\)\} \/>`;
  const sign = new RegExp(String.raw`if \(!\(await publishedAhead\) \|\| !seatedAhead\) ${state}`).test(src);
  const passFrom = src.slice(src.indexOf('async function PersonalPass('));
  const waits = new RegExp(String.raw`if \(!seat\) ${state}`).exec(passFrom);
  const pass =
    /const seatsShown = await publishedAhead\.catch\(\(\) => false\);/.test(src) &&
    /const seatAhead = seatsShown \? startAhead\(ownSeat\(admin, event\.event_id, guestRow\.guest_id\)\) : null;/.test(src) &&
    (src.match(/\bownSeat\(/g) ?? []).length === 2 && // its own line, and the one call above
    (src.match(/<PersonalPass\b/g) ?? []).length === 1 &&
    /<PersonalPass\b[^>]*\sseat=\{seatAhead \? await seatAhead : null\}/.test(src) &&
    waits !== null &&
    // …before the pass says a table, a chair or a map.
    !/tables\b.*[.(]|WayfindingMap|targetTable/.test(passFrom.slice(passFrom.indexOf(') {'), waits.index));
  return { sign: rule && sign, pass: rule && pass };
}

test('(3) the rule is still asked: the state stands behind guestsMaySeeSeatsFor on each page', () => {
  for (const rel of PAGES) {
    const src = page(rel);
    assert.match(src, /guestsMaySeeSeatsFor\(/, `${rel} no longer asks whether guests may see seats`);
  }
  // seat: the state is the arm of the answer "no" — on both ways in (`seatArms`).
  const { sign, pass } = seatArms();
  assert.ok(sign, 'a table’s code: the state no longer stands behind the rule');
  assert.ok(pass, 'a guest’s own pass: the state no longer stands behind the rule');
});

/*
  ── A NAMED GUEST GETS THE SAME STATE AS A STRANGER (the tester's walk of the joined batch, 2026-10-11) ──
  As the named guest of an event with no date: /find-my-table ended "The date is still to be confirmed." while
  /find-seat read "not set yet · You're on the list, Bean… No need to check back — this updates by itself." and /seat
  read "Your seat is being arranged. On the day, your exact table and a map to it will appear right here." — three
  stories again, one of them telling the guest NOT to come back beside two telling them to. The first build had
  only replaced each page's stranger branch.

  SABOTAGE RUN 2026-10-11 (committed first, put back by `git checkout`): the shared state taken off find-seat's
  named branch (`) : null}` in place of `<NotPostedYet …>`) → (4) red.
*/
test('(4) the named guest’s waiting branch on each page is this state too — never a page’s own "being arranged" or "no need to check back"', () => {
  // /find-seat — the named viewer's return: YourSeat only once seats are shown; before that, the shared state.
  const find = page('find-seat/page.tsx');
  assert.equal((find.match(/<YourSeat\b/g) ?? []).length, 1);
  assert.match(find, /\{published \? \(\s*<YourSeat\b[\s\S]*?\/>\s*\) : \(\s*<NotPostedYet slug=\{slug\} backHref=\{backHref\} eventDate=\{knownEventDay\(event\.event_date, event\.event_date_precision\)\} \/>\s*\)\}/, 'a named guest is shown the page’s own "not set yet" before seats are shown');
  assert.equal((find.match(/<NotPostedYet\b/g) ?? []).length, 2, 'the stranger and the named guest no longer share the one waiting state');
  const notPosted = find.slice(find.indexOf('function NotPostedYet('));
  assert.match(notPosted, /<SeatsShowOnTheDay eventDate=\{eventDate\}/);
  // The words a named guest was told, and where they are still true: only once seats are shown.
  const yourSeat = page('find-seat/_components/your-seat.tsx');
  assert.match(yourSeat, /No need to check back — this updates by itself\./, 'anti-vacuity: the seated-soon line moved');
  assert.ok(!find.includes('No need to check back'));

  // /seat — BOTH passes (a table's code, a guest's own pass) stand behind the rule and draw the state.
  const seat = page('seat/page.tsx');
  assert.deepEqual(seatArms(), { sign: true, pass: true }, '/seat draws the shared state on fewer than its 2 waiting branches');
  assert.equal((seat.match(/guestsMaySeeSeatsFor\(/g) ?? []).length, 1, 'a second reading of the rule appeared on /seat — hold its waiting branch here too');
  assert.equal((seat.match(/\bpublishedAhead\b/g) ?? []).length, 5, 'the one answer is used in a new place on /seat — hold its waiting branch here too');
});

test('(5) /everyone’s "check back closer to the day" follows the same rule for an event with no day', () => {
  const src = page('everyone/page.tsx');
  assert.match(src, /The entourage hasn&rsquo;t been shared yet\.\{' '\}\s*\{withDayNote\('Check back closer to the day\.', knownEventDay\(event\.event_date, event\.event_date_precision\)\)\}/);
  // Round 3 (20 Dec 2026): the date now comes with the clock's own columns (EVENT_CLOCK_COLUMNS starts with event_date),
  // and after the day the line is not said at all ("The entourage wasn’t shared.").
  assert.match(src, /\.select\(`event_id, slug, display_name, event_date_precision, landing_page_visibility, \$\{EVENT_CLOCK_COLUMNS\}`\)/, 'the page does not read the event’s date');
});
