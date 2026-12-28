import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { guestCaptureGate } from './papic-guest-window';
import { manilaCaptureCloseIso } from './papic-window';
import { stripComments } from './strip-comments';
import { readCaptureSource } from '@/lib/papic-upload/capture-route-source.test-helper';

/**
 * GUESTS SHOOT ON THE EVENT DAY — UNLESS THE HOST OPENS THE CAMERAS EARLY.
 *
 * Owner-locked 2026-08-07: *"The guests can have the option to use the app on the
 * exact event or when the host allows it"* and *"there should be a button for the
 * host of the event to allow guests to use the papic."*
 *
 * 🚨 THE GAP THIS CLOSES. Guests had NO time gate anywhere. The only question
 * ever asked was `eventPapicGuestActive()` — does this event hold a guest-camera
 * pass — which asks WHETHER and never WHEN. A guest who redeemed their invite six
 * months out could open the camera and shoot into the couple's gallery on any
 * random Tuesday.
 *
 * It is the exact mirror of the seat-camera defect fixed the same day: seat
 * cameras were pinned to a SINGLE DAY and refused everything, guest cameras were
 * open permanently. Both wrong, in opposite directions, in the same feature.
 *
 * ⚠ RUN THIS UNDER Asia/Manila. Every boundary here is a Manila calendar day. In
 * UTC an off-by-eight-hours bug in the day boundary is invisible, which is how
 * the seat window shipped broken. CI runs UTC by default.
 */

const WEB = process.cwd();
const read = (p: string) => readCaptureSource(WEB, p);
/** Comment-stripped: assertions must hold on CODE, not on notes about it.
 *  ⚠ One shared lexer. The three-`replace` version here was blind to anything
 *  after a `video/*` in a line comment — including the upload route this file
 *  exists to check. */
const code = (p: string) => stripComments(read(p));

const DAY = '2026-12-20';
const ms = (iso: string) => Date.parse(iso);

test('switch OFF: open all of the event day in Manila, plus the capture tail', () => {
  const g = (nowMs: number) =>
    guestCaptureGate({ earlyAllowed: false, eventDate: DAY, eventDatePrecision: 'day', eventEndDate: null, nowMs }).state;

  assert.equal(g(ms(`${DAY}T00:00:00+08:00`)), 'open', 'midnight Manila');
  assert.equal(g(ms(`${DAY}T14:00:00+08:00`)), 'open', 'the ceremony');
  assert.equal(g(ms(`${DAY}T23:59:59+08:00`)), 'open', 'last second of the party');

  assert.equal(g(ms(`${DAY}T00:00:00+08:00`) - 1), 'not_open_yet', '1ms before the day');
  assert.equal(g(ms('2026-06-20T12:00:00+08:00')), 'not_open_yet', 'six months early');

  // ⏰ THIS ASSERTION USED TO READ `1ms after the day → closed`, and owner
  // 2026-09-22 moved it: capture runs twelve hours past the end of the event
  // day, so a guest at a reception that spills past midnight is no longer
  // refused her photograph. Taken from the resolver rather than written out, so
  // deleting the rule turns this red too. The full tail is walked in
  // lib/capture-runs-past-lunch.test.ts.
  const close = ms(manilaCaptureCloseIso(DAY));
  assert.equal(g(ms(`${DAY}T23:59:59.999+08:00`) + 1), 'open', 'the after-party');
  assert.equal(g(close), 'open', 'the last second of the tail');
  assert.equal(g(close + 1), 'closed', '1ms after the cameras close');
});

test('🪤 the day boundary is MANILA, not UTC — the seat-window bug, again', () => {
  // 08:00 Manila on the event day is midnight UTC. A UTC-based boundary would
  // call the eight hours before that "not yet" — so a morning-preparations shot
  // would be refused while the couple were already at the salon.
  const eightAm = ms(`${DAY}T07:00:00+08:00`); // 23:00 UTC the PREVIOUS day
  assert.equal(
    guestCaptureGate({ earlyAllowed: false, eventDate: DAY, eventDatePrecision: 'day', eventEndDate: null, nowMs: eightAm }).state,
    'open',
    '7 AM on the event day is the event day, whatever UTC thinks',
  );
});

test('switch ON: the event window governs instead', () => {
  const start = '2026-06-20T09:00:00+08:00';
  // Deliberately the PRE-TAIL shape — a row the 2026-09-22 migration has not
  // reached. The cameras close at the later of this and the event day's own
  // end, which carries the twelve hours after the day.
  const end = '2026-12-20T23:59:59+08:00';
  const g = (nowMs: number) =>
    guestCaptureGate({
      earlyAllowed: true,
      eventDate: DAY, eventDatePrecision: 'day', eventEndDate: null,
      windowStart: start,
      windowEnd: end,
      nowMs,
    }).state;

  // The whole point: a date that is REFUSED with the switch off is ALLOWED with
  // it on. If these two ever agree, the button does nothing.
  const julyAfternoon = ms('2026-07-04T15:00:00+08:00');
  assert.equal(
    guestCaptureGate({ earlyAllowed: false, eventDate: DAY, eventDatePrecision: 'day', eventEndDate: null, nowMs: julyAfternoon }).state,
    'not_open_yet',
  );
  assert.equal(g(julyAfternoon), 'open', 'the host opened the cameras — this must differ');

  // 📷 UPDATED ON PURPOSE 2026-11-22 (owner, live fix — "On — everyone, now" did not open the camera): the host's
  // button means NOW. A stored window START no longer holds guests at "not open yet"; only the END closes.
  // 📅 13 Dec 2026 (owner: "Papic can only run 6 months before the target event date"): "now" holds from the six-month
  // floor (20 Jun 00:00 Manila here), so the before-the-start check moved inside it; before it is not open yet.
  assert.equal(g(ms('2026-06-20T08:00:00+08:00')), 'open', 'before the stored start — the host said now');
  assert.equal(g(ms('2026-06-19T09:00:00+08:00')), 'not_open_yet', 'before the six-month floor');
  assert.equal(g(ms('2026-12-21T11:58:00+08:00')), 'open', 'the twelve hours after the event day');
  assert.equal(g(ms('2026-12-21T12:00:01+08:00')), 'closed', 'after the window');
});

test('📷 "On — everyone, now" opens NOW even when the capture days start on the event day (owner 2026-11-22)', () => {
  // The owner's own shape: event Fri 18 Dec, the couple's capture days begin that morning, today is 22 Nov.
  const dates = {
    eventDate: '2026-12-18', eventDatePrecision: 'day', eventEndDate: null,
    windowStart: '2026-12-18T00:00:00+08:00',
    windowEnd: '2026-12-19T11:59:59+08:00',
    nowMs: ms('2026-11-22T10:00:00+08:00'),
  };
  assert.equal(guestCaptureGate({ earlyAllowed: true, ...dates }).state, 'open', 'the card says "open now" and the camera refuses');
  // The default (the switch off) is untouched: still the event day.
  assert.equal(guestCaptureGate({ earlyAllowed: false, ...dates }).state, 'not_open_yet');
  // And the END still closes it — the window's end, tail included.
  assert.equal(guestCaptureGate({ earlyAllowed: true, ...dates, nowMs: ms('2026-12-19T12:00:00+08:00') }).state, 'closed');
});

test('missing data FAILS OPEN — never brick a camera at a live party', () => {
  // An event with no date has no "event day"; refusing there would silence a
  // guest standing at a real celebration over a field the couple never filled
  // in. Whether guest cameras exist at all is a different check.
  assert.equal(guestCaptureGate({ earlyAllowed: false, eventDate: null, eventDatePrecision: 'day', eventEndDate: null }).state, 'open');
  assert.equal(guestCaptureGate({ earlyAllowed: null, eventDate: undefined, eventDatePrecision: 'day', eventEndDate: null }).state, 'open');
  assert.equal(
    guestCaptureGate({ earlyAllowed: false, eventDate: 'not-a-date', eventDatePrecision: 'day', eventEndDate: null }).state,
    'open',
  );
  assert.equal(
    guestCaptureGate({ earlyAllowed: true, eventDate: DAY, eventDatePrecision: 'day', eventEndDate: null, windowStart: null, windowEnd: null, nowMs: ms(`${DAY}T20:00:00+08:00`) })
      .state,
    'open',
    'switch on with no stored window must not close the camera',
  );
  // …and with no event day either there is nothing to close on — open, as it always was.
  assert.equal(guestCaptureGate({ earlyAllowed: true, eventDate: null, eventDatePrecision: 'day', eventEndDate: null, windowStart: null, windowEnd: null }).state, 'open');
});

test('🔑 the UPLOAD ROUTE enforces it — the page is only a courtesy', () => {
  const route = code('app/api/papic/guest-capture/route.ts');
  assert.ok(route.length > 1000, 'self-check: route read as near-empty');

  assert.match(
    route,
    /guestCaptureGate\(/,
    'the guest upload route must run the gate. A page-only check is not a gate: ' +
      'this route is reachable directly, and the RPC behind it checks ownership ' +
      'and quota, never time.',
  );
  assert.match(
    route,
    /guest_capture_not_open_yet/,
    'the refusal must carry a NAMED code — an unnamed 4xx becomes a generic ' +
      '"try again" the guest can never satisfy',
  );

  // A piece that FOLLOWS an accepted shot must stay exempt (the old web-copy
  // follow-up's rule, 2026-10-23 save-first): attach, and a sign after record,
  // complete a shot we already accepted — refusing them once the day rolls over
  // strands the row with no display copy. The gate runs for a NEW shot only.
  const attach = route.slice(route.indexOf('async function handleAttach('), route.indexOf('export interface GuestLaneOptions'));
  assert.ok(attach.length > 100, 'handleAttach moved — re-point this guard');
  assert.doesNotMatch(attach, /windowRefusal\(|guestCaptureGate\(/, 'attach must not be refused by the window');
  const sign = route.slice(route.indexOf('async function handleSign('), route.indexOf('async function handleRecord('));
  const priorBranch = sign.slice(sign.indexOf('if (prior) {'), sign.indexOf('} else {'));
  assert.ok(priorBranch.length > 50, 'handleSign moved — re-point this guard');
  assert.doesNotMatch(priorBranch, /windowRefusal\(/, 'a piece of an accepted shot must not be refused by the window');
  // …judged by the SHUTTER, not by arrival (review 2026-10-23, blocker 1: an
  // in-window shot that finds signal the next afternoon is still in-window).
  // 📷 Since Papic by chapter (owner 2026-11-01) a NEW shot meets the window through `chapterGate`: with no chapter it
  // is exactly `windowRefusal`; a chapter the database says this guest may shoot into IS the window (a meeting before
  // the day), and any other answer falls back to `windowRefusal` (lib/papic-chapter.test.ts holds the decision).
  assert.match(
    sign.slice(sign.indexOf('} else {')),
    /chapterGate\(session, admin, body, judgedShotInstant\(body\.captured_at_ms, Date\.now\(\)\)\)/,
    'a NEW shot must meet the window at sign, judged by its shutter',
  );
  const record = route.slice(route.indexOf('async function handleRecord('), route.indexOf('async function afterVisible('));
  assert.match(record, /const shotAtMs = judgedShotInstant\(body\.captured_at_ms, Date\.now\(\)\);/, 'the record must judge the window by the shutter');
  assert.match(record, /chapterGate\(session, admin, body, shotAtMs\)/, 'a NEW shot must meet the window at record');
  const gate = route.slice(route.indexOf('async function chapterGate('), route.indexOf('async function moderationRefusal('));
  assert.ok(gate.length > 100, 'chapterGate moved — re-point this guard');
  assert.match(gate, /if \(!chapterId\) return \{ res: await windowRefusal\(session, admin, shotAtMs\)/, 'no chapter → the window alone, unchanged');
  assert.match(gate, /verdict === null \? null : await windowRefusal\(session, admin, shotAtMs\)/, 'a refused chapter → the window decides');
});

test('🔑 both server callers use the SHARED resolver, not their own date maths', () => {
  // Two copies of a time comparison is exactly how the seat window broke:
  // Date.parse('2026-09-19') is midnight UTC, so a one-day window collapsed to a
  // single instant and every shot was refused.
  for (const f of ['app/api/papic/guest-capture/route.ts', 'app/papic/guest/page.tsx']) {
    assert.match(code(f), /guestCaptureGate\(/, `${f} must use the shared resolver`);
  }
});

test('🚨 a refusal the guest cannot SEE is indistinguishable from a crash', () => {
  const client = code('app/papic/guest/_components/papic-guest-capture.tsx');

  assert.match(
    client,
    /guestWindowRejectMessage/,
    'the camera must translate the window codes into copy. Without this they ' +
      'fall through to "please try again" — advice the guest can never act on, ' +
      'because nothing they do will work until a date.',
  );
  // 📮 ONE handler since 2026-10-23: photo and clip both reach the server through
  // the uploader, whose refusal event is heard in one place — so the helper has
  // its definition plus exactly ONE call site, and no second copy to forget.
  assert.equal(
    (client.match(/guestWindowRejectMessage\(/g) ?? []).length,
    2,
    'expected the helper definition plus the ONE uploader-refusal call site',
  );
});

test('🔒 the host button is membership-checked and its write is error-checked', () => {
  const action = code(
    'app/dashboard/[eventId]/studio/papic/guest-window-actions.ts',
  );
  assert.ok(action.length > 500, 'self-check: action read as near-empty');

  assert.match(
    action,
    /member_type', 'couple'/,
    'only a couple member may decide when other people may shoot into their gallery',
  );
  assert.match(
    action,
    /if \(!membership\) redirect\(/,
    'a non-member must be turned away before the write',
  );
  // Supabase resolves with { error } instead of throwing, so an unchecked write
  // would redirect to the success state after failing.
  assert.match(
    action,
    /if \(error\) redirect\(/,
    'the write must be error-checked, or a failed save reports success',
  );
});

test('🔒 the column is not writable by authenticated', () => {
  const sql = readFileSync(
    join(WEB, '../../supabase/migrations/20271121501756_papic_guest_capture_host_switch.sql'),
    'utf8',
  ).replace(/--[^\n]*/g, ' ');

  assert.match(sql, /ADD COLUMN IF NOT EXISTS papic_guest_capture_early/);
  assert.match(
    sql,
    /REVOKE UPDATE \(papic_guest_capture_early\) ON public\.events FROM anon, authenticated/,
    'events UPDATE RLS is ROW-level, so a column authenticated can write is ' +
      'writable by anyone who can update the row at all',
  );
});
