/**
 * putaway-stops-captures.test.ts — a celebration put away stops taking photos.
 *
 * Owner, 2026-08-16: **"cameras and the photo wall go quiet. Everything already
 * taken stays untouched."**
 *
 * ─── WHY THE GATE IS NOT WHERE IT LOOKS LIKE IT SHOULD BE ──────────────────
 * 🪤 BOTH capture paths converge on the credit reservation
 * `papic_reserve_capture_split`, which reads like the obvious single chokepoint.
 * It is not: `recordSeatCapture` SKIPS that call entirely for an event holding
 * the "Unlock all of Papic" pass (`if (!unlocked)`, retired 2026-11-05), so a gate placed there
 * would be **silently absent on exactly the events that paid the most**. The
 * rule therefore sits beside the capture-WINDOW gate, which every seat capture
 * passes, and again in the guest route, which shares no code path with it.
 *
 * ─── THE TWO DIRECTIONS ARE DELIBERATE ─────────────────────────────────────
 * Capture fails OPEN on an unreadable row; the wall fails CLOSED. Not an
 * oversight and not something to "make consistent": a few photographs landing
 * on a tidied celebration is a tidiness problem, while a camera refusing during
 * a live wedding is the one irreversible failure in this product. The wall's
 * harm runs the other way — still playing a celebration somebody put away is
 * precisely what the couple believed they had stopped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripComments } from '@/lib/strip-comments';
import { rowAcceptsNewCaptures } from '@/lib/event-accepts-captures-rule';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = join(HERE, '..', 'app');

const SEAT_CAPTURE = join(APP, 'papic', 'actions.ts');
// The guest route is thin now: its sign and record checks live in the guest lane, which
// the route and the background-send landing (/api/papic/landed) both run.
const GUEST_CAPTURE = join(HERE, 'papic-upload', 'guest-lane.server.ts');
const WALL = join(HERE, 'live-wall.ts');

const code = (p: string) => stripComments(readFileSync(p, 'utf8'));

test('the anchor: every file this guard reasons about exists', () => {
  for (const p of [SEAT_CAPTURE, GUEST_CAPTURE, WALL, join(HERE, 'event-accepts-captures.ts')]) {
    assert.ok(
      existsSync(p) && readFileSync(p, 'utf8').length > 500,
      `${p} is missing or a stub — every assertion below would pass vacuously.`,
    );
  }
});

/* ─── THE RULE ITSELF, EXERCISED (not just read) ────────────────────────── */

test('a put-away celebration refuses new captures', () => {
  assert.equal(rowAcceptsNewCaptures({ archived: true }, false), false);
});

test('an ordinary celebration still captures', () => {
  assert.equal(rowAcceptsNewCaptures({ archived: false }, false), true);
});

test('an unreadable row fails OPEN — a live wedding never loses its cameras', () => {
  assert.equal(
    rowAcceptsNewCaptures(null, true),
    true,
    'A read failure must not stop capture. Blocking a live celebration’s ' +
      'cameras is the one failure that cannot be undone — the day does not ' +
      'happen twice.',
  );
  assert.equal(
    rowAcceptsNewCaptures(null, false),
    true,
    'A missing row must take the same fail-open branch: Supabase resolves with ' +
      '{ error } rather than throwing, so "could not read" arrives as null.',
  );
});

test('a NULL archived value is not treated as put away', () => {
  assert.equal(
    rowAcceptsNewCaptures({ archived: null }, false),
    true,
    'Only an explicit TRUE stops the shutter.',
  );
});

/* ─── BOTH ENTRY POINTS ASK IT ──────────────────────────────────────────── */

for (const [name, file] of [
  ['the paparazzi seat', SEAT_CAPTURE],
  ['the guest’s own camera', GUEST_CAPTURE],
] as const) {
  test(`${name} asks the gate before capturing`, () => {
    assert.match(
      code(file),
      /await eventAcceptsNewCaptures\(/,
      `${name}: does not ask the put-away gate. The two capture paths share no ` +
        'code, so a rule written once is a rule enforced once.',
    );
  });
}

test('the seat gate is NOT hidden inside the credit reservation', () => {
  const src = code(SEAT_CAPTURE);
  /*
    🪤 THE REGRESSION THIS CATCHES is a tidy-looking refactor: moving the check
    next to the spend because every capture "goes through" it. A rule about the
    EVENT belongs before the price is worked out and before the record call.
    (This used to anchor on the Unlock pass's `if (!unlocked)` branch; that
    branch is gone with the pass, owner 2026-11-05.)
  */
  const gateAt = src.indexOf('eventAcceptsNewCaptures(');
  const priceAt = src.indexOf('meterCost = papicCaptureCost(');
  const spendAt = src.indexOf("'papic_record_seat_capture'");
  assert.ok(gateAt > 0 && priceAt > 0 && spendAt > 0, 'Expected all three markers to be present.');
  assert.ok(
    gateAt < priceAt && gateAt < spendAt,
    'The put-away gate moved after the price or the spend — a rule about the ' +
      'event must be asked before either.',
  );
});

/* ─── THE WALL ──────────────────────────────────────────────────────────── */

test('the guest wall mirror closes on a put-away celebration', () => {
  const src = code(WALL);
  /*
    ⚠ RULE, NOT SPELLING. The first cut of these two pinned
    `.select('live_photo_wall_visibility, archived')` and
    `if (row.archived === true) return false;` character for character — which
    is the EXACT brittleness this PR had to repair one file away, where a pinned
    select string reddened CI on a behaviour-preserving widening. Reversing the
    column order, adding a third column, or renaming the local `row` to `ev` are
    all no-ops that would have failed.

    Both still refuse the mutations that matter: `[^']*` cannot leave the select
    string literal, so a column only MENTIONED in the type cast does not satisfy
    the first; and the second requires an identity test against `true` reaching
    a `return false`, so weakening it to a truthy check or dropping the refusal
    still fails.
  */
  assert.match(
    src,
    /\.select\('[^']*\barchived\b[^']*'\)/,
    'The wall gate must read `archived` on the select it ALREADY makes — a ' +
      'second query on a feed that re-asks every 25s is a cost with no reason.',
  );
  assert.match(
    src,
    /\.archived === true\)?\s*(?:\{\s*)?return false;/,
    'The wall gate no longer closes on a put-away celebration. Closing the ' +
      'mirror closes the DATA, not just the component — the feed re-serves ' +
      'tiles to anyone holding the address.',
  );
});

/* ─── THE REFUSAL HAS TO REACH A PERSON ─────────────────────────────────────
   Everything above proves the server REFUSES. None of it proves anybody is
   TOLD. When this PR was first reviewed, `EVENT_PUT_AWAY_CAPTURE_COPY` — the
   one sentence written to explain the refusal, which even names the way back —
   was imported by NOTHING. Only its declaration and its re-export. Meanwhile
   every client surface absorbed the refusal into a message that meant something
   else. A refusal nobody can read is the same shape as the gate with no handle:
   built, correct, and unreachable.
─────────────────────────────────────────────────────────────────────────────*/

const GUEST_CAM = join(APP, 'papic', 'guest', '_components', 'papic-guest-capture.tsx');
// 📷 ONE CAMERA (owner 2026-11-22): a seat shoots on the guest camera, which shows a seat's put-away refusal through
// its own seat wording (`seatKeptMessage`) — that is the seat's reader of the sentence now.
const SEAT_CAM = join(APP, 'papic', 'guest', '_components', 'papic-guest-capture.tsx');
const DECORATOR = join(APP, 'papic', 'decorate', '_components', 'kwento-decorator.tsx');
const DRAIN = join(HERE, 'offline', 'service-handlers', 'papic-drain.ts');

test('the put-away sentence has readers — it is rendered, not merely declared', () => {
  for (const p of [GUEST_CAM, SEAT_CAM, DECORATOR]) {
    assert.ok(existsSync(p), `${p} is missing — this assertion would pass vacuously.`);
    assert.match(
      code(p),
      /EVENT_PUT_AWAY_CAPTURE_COPY/,
      `${p.split('/').slice(-1)[0]} must SHOW the put-away sentence. Without it ` +
        `the person is told something that is not true about why their photo ` +
        `did not save.`,
    );
  }
  // …and a SEAT's kept shot reaches it through the seat's own wording, not only a guest's.
  assert.match(
    code(SEAT_CAM),
    /function seatKeptMessage[\s\S]{0,600}if \(code === 'event_put_away'\) return EVENT_PUT_AWAY_CAPTURE_COPY;/,
    'a seat camera no longer tells its photographer the event was put away',
  );
});

test('put-away and the window KEEP the guest’s shot — only blocked ends one', async () => {
  /*
    🔒 REVIEW 2026-10-23, BLOCKER 1 (and 2026-10-24: terms keep too). The save-first camera used to DROP a shot the
    server refused for put-away, the capture window or event-over — erasing a
    photograph taken in-window that merely ARRIVED late (no signal at the
    reception, signal the next afternoon). "Everything already taken stays
    untouched" (owner, 2026-08-16) is about exactly that shot.

    The property, three ways:
      1. the classifier: put-away / closed / not-open-yet are `kept`, never
         `drop`; only `blocked` drops (terms_required is kept too);
      2. the camera: put-away still shows the put-away sentence (never "out of
         shots"), from the KEPT branch — the shot is not thrown away;
      3. the server: the window is judged by the SHUTTER (captured_at_ms, with
         skew bounds — lib/papic-upload/shot-time.ts), not by arrival.
    The replayer's own suite (lib/papic-upload/replayer.test.ts) RUNS a closed
    window for ten days and proves the shot is still on the phone.
  */
  const { classifyAnswer, DROP_REFUSALS } = await import('./papic-upload/schedule');
  for (const code of ['event_put_away', 'guest_capture_closed', 'guest_capture_not_open_yet']) {
    assert.equal(classifyAnswer(409, { status: code }).verdict, 'kept', `${code} must keep the shot`);
  }
  assert.equal(classifyAnswer(409, { status: 'camera_points_exhausted' }).verdict, 'credits');
  assert.deepEqual([...DROP_REFUSALS].sort(), ['blocked'], 'only a blocked guest loses a shot — a new refusal may not drop one');

  const src = code(GUEST_CAM);
  assert.equal((src.match(/\buploader\.on\(/g) ?? []).length, 1, 'one uploader handler in the camera');
  const credits = src.indexOf("if (e.type === 'credits')");
  const kept = src.indexOf("if (e.type === 'kept')");
  const refused = src.indexOf("if (e.type === 'refused')");
  assert.ok(credits > -1 && kept > -1 && refused > -1, 'the three branches moved — re-point this guard');
  assert.match(src.slice(kept, refused), /e\.code === 'event_put_away'\) setSaveError\(EVENT_PUT_AWAY_CAPTURE_COPY\)/);
  assert.doesNotMatch(src.slice(credits, kept), /event_put_away/, 'put-away must never reach the out-of-shots branch');
  assert.doesNotMatch(src.slice(refused, refused + 600), /event_put_away/, 'put-away must never reach the drop branch');

  const route = code(GUEST_CAPTURE);
  assert.match(route, /judgedShotInstant\(/, 'the guest route must judge the window by the shutter');
  const { judgedShotInstant, CLOCK_SKEW_MS, OLDEST_SHOT_MS } = await import('./papic-upload/shot-time');
  const now = Date.parse('2026-11-02T06:00:00Z');
  const lastNight = now - 7 * 3_600_000;
  assert.equal(judgedShotInstant(lastNight, now), lastNight, 'an in-window shot arriving late is judged by its shutter');
  assert.equal(judgedShotInstant(now + CLOCK_SKEW_MS + 1, now), now, 'a phone clock in the future is not believed');
  assert.equal(judgedShotInstant(now - OLDEST_SHOT_MS - 1, now), now, 'older than any queue can hold is not believed');
  assert.equal(judgedShotInstant(undefined, now), now);
});

test('a put-away refusal is terminal, so the camera never promises a later upload', () => {
  /*
    🪤 BOUNDED BY THE DECLARATION, NOT BY A CHARACTER BUDGET. The first cut was
    `/PAPIC_TERMINAL_ERRORS[\s\S]{0,600}?'event_put_away'/` and it FAILED against
    correct code — `stripComments` blanks a comment while preserving its length,
    so the explanatory note written inside the set pushed the entry past the
    600-char window. Second time in one session that a match window shrank the
    moment somebody documented the code. Slice to `]);` and the guard is bounded
    by what the thing IS.
  */
  const src = code(DRAIN);
  const start = src.indexOf('PAPIC_TERMINAL_ERRORS');
  assert.ok(start > -1, 'PAPIC_TERMINAL_ERRORS should still exist');
  const set = src.slice(start, src.indexOf(']);', start));
  assert.match(
    set,
    /'event_put_away'/,
    'without this the shot is QUEUED and the photographer is told it "will ' +
      'finish uploading once you are back online" — they are online, it can ' +
      'never land, and it is evicted silently after 7 days',
  );
});

test('the put-away gate is not nested inside the per-camera SKU branch', () => {
  /*
    🪤 THE ORDER TEST CANNOT SEE THIS, and that is the point. Asserting
    `indexOf('eventAcceptsNewCaptures(') < indexOf('if (!unlocked)')` is
    satisfied by the buggy placement too — the gate sat INSIDE `if (cameraTier)`
    and still came first. An order check says nothing about which conditional
    you are nested in.

    Measured by INDENTATION on the stripped source: the gate's `if (!accepts…)`
    must sit at the function's own top level, not deeper than the
    `if (cameraTier) {` that follows it. A rule about the EVENT must not be
    scoped to a per-camera SKU allow-list.
  */
  const lines = code(SEAT_CAPTURE).split('\n');
  const gate = lines.findIndex((l) => /if \(!acceptsCaptures\)/.test(l));
  const tier = lines.findIndex((l) => /if \(cameraTier\) \{/.test(l));
  assert.ok(gate > -1, 'the put-away gate should still exist in recordSeatCapture');
  assert.ok(tier > -1, 'the per-camera SKU branch should still exist');

  const indentOf = (i: number) => (lines[i] ?? '').search(/\S/);
  assert.ok(
    gate < tier,
    'the put-away gate must be reached before the per-camera branch',
  );
  assert.ok(
    indentOf(gate) <= indentOf(tier),
    `the put-away gate is indented deeper (${indentOf(gate)}) than the ` +
      `per-camera branch (${indentOf(tier)}), so it is nested inside some ` +
      `conditional — a seat outside PER_CAMERA_SKUS would skip it entirely`,
  );
});

test('the card does not promise that everything keeps working exactly as now', () => {
  /*
    THE CROSS-PR DEFECT. The put-away button and the capture gate shipped as two
    separate changes. The button's card told the couple, immediately before they
    pressed it, that "the photos, the guest list and the page your guests use all
    keep working exactly as they do now" — true on its own, and false the moment
    this PR made the shutter and the guests' photo wall go quiet.

    🔑 A PROMISE MADE BY ONE CHANGE CAN BE BROKEN BY THE NEXT, and nothing fails
    when it happens. This assertion is the thing that fails.
  */
  const card = join(
    APP, 'dashboard', '[eventId]', 'details', '_components', 'put-away-card.tsx',
  );
  assert.ok(existsSync(card), 'the put-away card should exist');
  const src = code(card);

  assert.doesNotMatch(
    src,
    /keep working\s+exactly as they do now/,
    'the card still promises everything keeps working exactly as now — the ' +
      'cameras and the guests’ photo wall do not',
  );
  assert.match(
    src,
    /cameras and Memory lane go quiet/,
    'the card must say what STOPS. A couple cannot discover the cameras going ' +
      'quiet any other way before they press.',
  );
});
