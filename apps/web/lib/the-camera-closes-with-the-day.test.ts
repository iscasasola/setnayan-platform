/**
 * A supplier's camera closes when the celebration is over.
 *
 * Owner, 2026-08-28, ruling on whether the supplier capture lane stays open:
 * ***"they get to use it until event day."***
 *
 * ── WHAT WAS TRUE BEFORE ────────────────────────────────────────────────────
 * The lane had NO time bound at all. `app/api/vendor/papic-capture/route.ts`
 * gated on a session, the privacy control, a booked event (via its RLS insert
 * policy), consent and the tier's point budget — and nothing whatsoever about
 * when. A supplier booked on one celebration could keep shooting into it a year
 * later.
 *
 * ── THE RULE, AND WHY IT IS NOT A NEW ONE ───────────────────────────────────
 * "Over" already has ONE answer in this product: 06:00 in the VENUE's clock on
 * the day after `COALESCE(event_end_date, event_date)`, or the moment the host
 * presses "Close out the day". `getMenuLifecyclePhase` owns it, and the six
 * hours (a Filipino reception runs past midnight), the LAST day rather than the
 * first (a festival's middle days are not "after") and the calendar-day step
 * (never `+24h`, which lands an hour off across a DST boundary) were all argued
 * out there. This file asserts that the camera reuses that answer rather than
 * deriving a second one.
 *
 * 🔑 THE READING THIS ENCODES, stated so it can be corrected in one word:
 * *"until event day"* is taken as **through the day, closed after it** — a
 * supplier delivers ON the day, and a lane that shut before it would be useless
 * on the one day it exists for.
 */
import { EVENT_CLOCK_COLUMNS } from './event-clock';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { getMenuLifecyclePhase, morningAfterInstantMs } from '@/lib/day-of-mode';
import { readCaptureSource } from '@/lib/papic-upload/capture-route-source.test-helper';

const WEB_ROOT = join(process.cwd(), process.cwd().endsWith('/apps/web') ? '' : 'apps/web');
const ROUTE = 'app/api/vendor/papic-capture/route.ts';
const route = () => stripComments(readCaptureSource(WEB_ROOT, ROUTE));

const MNL = 'Asia/Manila';
const DAY = '2026-12-12';
const at = (iso: string) => new Date(iso).getTime();
/** The phase the route computes, for a single-day Manila celebration. */
const phaseAt = (iso: string, end: string | null = null, cleared: string | null = null) =>
  getMenuLifecyclePhase(DAY, cleared, MNL, at(iso), end);

// ── The window itself ─────────────────────────────────────────────────────

test('the camera is open on the day of the celebration', () => {
  for (const t of ['00:30', '09:00', '14:00', '23:59']) {
    assert.notEqual(
      phaseAt(`${DAY}T${t}:00+08:00`),
      'after',
      `${t} on the day itself must not be "over" — this is the day the lane exists for`,
    );
  }
});

test('the camera is open past midnight, because a reception runs past midnight', () => {
  // The single most likely real capture that a midnight boundary would refuse.
  assert.notEqual(phaseAt('2026-12-13T01:30:00+08:00'), 'after');
  assert.notEqual(phaseAt('2026-12-13T05:59:00+08:00'), 'after');
});

test('the camera closes at 06:00 the morning after, and stays closed', () => {
  assert.equal(phaseAt('2026-12-13T06:00:00+08:00'), 'after', 'the boundary itself');
  assert.equal(phaseAt('2026-12-13T09:00:00+08:00'), 'after');
  assert.equal(phaseAt('2027-06-01T09:00:00+08:00'), 'after', 'and six months later');
});

test('the camera is open in the months BEFORE — a supplier documents its own work early', () => {
  // The lane is not day-of-only: a cake maker photographs the cake when the cake
  // is made. Only the far end moved.
  assert.notEqual(phaseAt('2026-06-01T10:00:00+08:00'), 'after');
  assert.notEqual(phaseAt('2026-12-11T10:00:00+08:00'), 'after');
});

test('a celebration spanning several days stays open through the LAST one', () => {
  const END = '2026-12-14';
  assert.notEqual(phaseAt('2026-12-13T12:00:00+08:00', END), 'after', 'a middle day');
  assert.notEqual(phaseAt('2026-12-14T22:00:00+08:00', END), 'after', 'the last day');
  assert.equal(phaseAt('2026-12-15T06:00:00+08:00', END), 'after', 'the morning after the last');
});

test('the venue’s clock decides, not the server’s', () => {
  // 06:00 Manila on the 13th is 22:00 UTC on the 12th. A server reading its own
  // clock would close the lane eight hours early for a Manila wedding.
  const boundary = morningAfterInstantMs(DAY, MNL, null);
  assert.equal(new Date(boundary).toISOString(), '2026-12-12T22:00:00.000Z');
  assert.notEqual(phaseAt('2026-12-12T22:59:00+08:00'), 'after', 'still the evening in Manila');
});

test('the host closing out the day closes the camera immediately', () => {
  assert.equal(
    phaseAt(`${DAY}T14:00:00+08:00`, null, `${DAY}T13:00:00+08:00`),
    'after',
    'a host who says the day is done has said it for the suppliers too',
  );
});

// ── The route reuses the rule, and fails open ─────────────────────────────

test('the route asks the ONE resolver — it does not re-derive "over"', () => {
  const src = route();
  // ⏱ The one clock: `eventClockOf(row).menu` is `getMenuLifecyclePhase` on the venue's zone (lib/event-clock.ts).
  assert.match(src, /eventClockOf\(ev, \{ nowMs: shotAtMs \}\)\.menu === 'after'/, 'the route must call the shared resolver');
  assert.ok(
    !/06:?00|21600000|60 \* 60 \* 6/.test(src),
    'the route must not carry its own copy of the six-hour boundary',
  );
  assert.match(src, /'event_over'/, 'and refuse with a named reason');
});

test('the route reads the LAST day and the venue’s zone, not just the first date', () => {
  // 🪤 THIS TEST USED TO MATCH THE COLUMN NAMES ANYWHERE IN THE FILE AND WAS
  // DECORATION — mutation testing proved it. The names also appear in the
  // `.select(...)`, so stopping PASSING them to the resolver (the actual
  // regression: a festival closing on day one, the server's clock deciding, a
  // host's close-out ignored) left all three strings in place and the test
  // green. It asserts the ARGUMENT LIST now.
  // ⏱ Since the one clock (10 Nov 2026) the route hands the clock the ROW (`eventClockOf(ev, …)`), and the clock
  // reads the first day, the last day, the close-out and the venue's coordinates off it — so what must hold is that
  // the row the route hands over really CARRIES them. Dropping a column from the select is the regression now.
  const src = route();
  assert.match(src, /eventClockOf\(ev, \{ nowMs: shotAtMs \}\)/, 'the resolver call must be findable');
  assert.match(src, /\.select\(`\$\{EVENT_CLOCK_COLUMNS\}`\)/, 'the row must be the clock\'s own columns, or the clock reads them as absent');
  for (const col of ['event_date', 'event_end_date', 'cleared_at', 'venue_latitude', 'venue_longitude']) {
    assert.ok(EVENT_CLOCK_COLUMNS.split(',').map((c) => c.trim()).includes(col), `EVENT_CLOCK_COLUMNS must carry ${col}`);
  }
  assert.doesNotMatch(src, /\.timezone\b/, 'the venue’s zone comes from its coordinates, never events.timezone');
});

test('the gate runs BEFORE anything is uploaded or spent', () => {
  // A capture refused after the R2 write has already cost storage and points.
  // 📮 Since 2026-10-23 the bytes go straight to storage on a URL this route
  // signs, so "before the upload" means before the SIGN; "before the spend"
  // means before the row is inserted (the meter counts rows).
  const src = route();
  const sign = src.slice(src.indexOf("if (op === 'sign')"), src.indexOf("if (op === 'record')"));
  const record = src.slice(src.indexOf("if (op === 'record')"), src.indexOf("if (op === 'attach')"));
  assert.ok(sign.length > 100 && record.length > 100, 'all landmarks must exist');
  const gateS = sign.indexOf("'event_over'");
  const signAt = sign.indexOf('signCaptureTierPut(admin');
  assert.ok(gateS > 0 && signAt > gateS, 'the window must be checked before a PUT is signed');
  const gateR = record.indexOf("'event_over'");
  const insert = record.indexOf(".from('vendor_papic_captures')\n      .insert(");
  assert.ok(gateR > 0 && (insert < 0 ? record.indexOf('.insert(') : insert) > gateR, 'and before the row (the spend) is written');
});

test('an unreadable event leaves the lane OPEN', () => {
  // Fail-open is deliberate: a transient read failure must never stop a
  // supplier capturing on the one day they are standing at the venue.
  const src = route();
  assert.match(
    src,
    /if \(!ev\) return false;/,
    'the phase check must be inside a guard on the event having been read',
  );
  assert.equal(getMenuLifecyclePhase(null, null, MNL, at('2027-01-01T09:00:00+08:00')), 'plan');
});

// ── The docblock that misled six weeks of planning ───────────────────────

test('the route no longer claims the lane is switched off', () => {
  // The old comment said "default OFF … this route 403s". The control has been
  // ACTIVE in production since 2026-07-16, and planning read the comment.
  // 🪤 The correction QUOTES the sentence it is correcting, so a bare
  // /default OFF/ match finds the fix and calls it the defect. Assert the
  // original ASSERTION is gone — the parenthetical that stated it as fact —
  // and that the correction is present.
  const raw = readCaptureSource(WEB_ROOT, ROUTE);
  assert.ok(
    !/`vendor_papic_capture`, default OFF\)/.test(raw),
    'the route must not state the control is off — it has been active since 2026-07-16',
  );
  assert.ok(!/this route 403s and no guest PI is collected/.test(raw));
  assert.match(raw, /ACTIVE IN PRODUCTION SINCE 2026-07-16/);
  assert.match(raw, /they get to use it until event day/, 'and carry the ruling it implements');
});
