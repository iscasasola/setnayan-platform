/**
 * the-post-wedding-walk-2-is-fixed.test.ts — THE SECOND HALF OF THE WALK AFTER THE FIRST REAL WEDDING.
 *
 * Owner, 19 Dec 2026 (the wedding was 18 Dec): *"start the post-wedding walkthrough first"*. Part 1
 * (`the-post-wedding-walk-is-fixed.test.ts`) walked the couple's After page. This half walked the cameras closing, the
 * photos and uploads after the day, the money close-out, putting the event away, and the supplier's finished job.
 * Three things were wrong; each is held here so it cannot come back quietly.
 *
 *   X1  "On — everyone, now" with no stored capture window never closed: guests could shoot for good after the day
 *   X2  the supplier's "Mark service complete" did not look at its own write: a refused save still said "Marked
 *       complete" and told the couple to confirm a delivery that was never recorded
 *   X3  four more "today"s were the server's UTC day (00:00–08:00 Manila is still yesterday in UTC): the day a payment
 *       is logged on (couple's Budget, an order's proof, the form's own default) and a supplier's reminder "due"
 *
 * SABOTAGE (each seen red): return to `opts.windowEnd ? Date.parse(opts.windowEnd) : NaN` alone · drop `markError` /
 * the `.select('vendor_id')` / notify `members` unconditionally · `new Date().toISOString().slice(0, 10)` back at any
 * of the four sites.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { guestCaptureGate } from './papic-guest-window';
import { manilaCaptureCloseIso, resolveStoredWindow } from './papic-window';
import { papicGuestCamerasLine } from './papic-guest-cameras-line';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const ms = (iso: string) => Date.parse(iso);

const DAY = '2026-12-18';
const NOW_ON = { earlyAllowed: true, eventDate: DAY, eventDatePrecision: 'day', eventEndDate: null, windowStart: null, windowEnd: null } as const;

test('X1 · "everyone, now" with no stored window closes with the day — the event day plus its twelve hours', () => {
  // Before the day and on it: open, exactly as the host asked.
  assert.equal(guestCaptureGate({ ...NOW_ON, nowMs: ms('2026-11-01T09:00:00+08:00') }).state, 'open');
  assert.equal(guestCaptureGate({ ...NOW_ON, nowMs: ms('2026-12-18T23:30:00+08:00') }).state, 'open');
  // The tail: a reception that runs past midnight still shoots, until noon the morning after.
  assert.equal(guestCaptureGate({ ...NOW_ON, nowMs: ms('2026-12-19T11:00:00+08:00') }).state, 'open');
  // After it: closed — the day after, and a week after.
  assert.equal(guestCaptureGate({ ...NOW_ON, nowMs: ms('2026-12-19T12:00:00+08:00') }).state, 'closed');
  assert.equal(guestCaptureGate({ ...NOW_ON, nowMs: ms('2026-12-26T09:00:00+08:00') }).state, 'closed');
  // The end is the one such an event already has everywhere else — never a second number.
  const closes = ms(manilaCaptureCloseIso(DAY));
  assert.equal(ms(resolveStoredWindow({ windowStart: null, windowEnd: null, eventDate: DAY, eventDatePrecision: 'day', eventEndDate: null, eventType: 'wedding' }).endIso!), closes);
  assert.equal(guestCaptureGate({ ...NOW_ON, nowMs: closes }).state, 'open');
  assert.equal(guestCaptureGate({ ...NOW_ON, nowMs: closes + 1 }).state, 'closed');
});

test('X1 · a stored window still decides, and no date at all still fails open', () => {
  const stored = { ...NOW_ON, windowEnd: '2026-12-21T11:59:59+08:00' };
  assert.equal(guestCaptureGate({ ...stored, nowMs: ms('2026-12-20T09:00:00+08:00') }).state, 'open', 'a longer stored window was cut to the event day');
  assert.equal(guestCaptureGate({ ...stored, nowMs: ms('2026-12-21T12:00:00+08:00') }).state, 'closed');
  assert.equal(guestCaptureGate({ earlyAllowed: true, eventDate: null, eventDatePrecision: 'day', eventEndDate: null, windowEnd: null, nowMs: ms('2030-01-01T00:00:00+08:00') }).state, 'open');
});

test('X1 · the host’s own card stops saying "open now" the day after', () => {
  const dates = { eventDate: DAY, eventDatePrecision: 'day', eventEndDate: null, windowStart: null, windowEnd: null };
  assert.equal(papicGuestCamerasLine({ live: true, early: true }, dates, ms('2026-12-18T15:00:00+08:00')), 'Guests’ cameras are open now');
  assert.equal(papicGuestCamerasLine({ live: true, early: true }, dates, ms('2026-12-20T09:00:00+08:00')), 'Guests’ cameras have closed');
});

test('X2 · the supplier’s mark is read back: a refusal is said, and nobody is told of a delivery that was not saved', () => {
  const actions = read('app/vendor-dashboard/clients/[eventId]/actions.ts');
  const fn = /export async function vendorMarkServiceComplete[\s\S]*?\n}/.exec(actions)?.[0] ?? '';
  assert.ok(fn, 'the writer is gone');
  assert.match(fn, /const \{ row: ev, error: evError \} = await readShopsMainLine</, 'the booking read drops its error again');
  assert.match(fn, /const \{ data: marked, error: markError \} = await admin/, 'the mark is not read back');
  assert.match(fn, /\.is\('service_marked_complete_at', null\)\s*\.select\('vendor_id'\);/, 'the update returns no row to count');
  assert.equal((fn.match(/query: \{ completed: 'error' \}/g) ?? []).length, 2, 'a refused read and a refused write each say so');
  assert.ok(fn.indexOf('if (markError)') < fn.indexOf('emitNotification'), 'the couple is told before the refusal is looked at');
  assert.match(fn, /const newlyMarked = \(marked \?\? \[\]\)\.length > 0;/);
  assert.match(fn, /for \(const m of newlyMarked \? \(members \?\? \[\]\) : \[\]\)/, 'a press that marked nothing still notifies the couple');
  const page = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
  assert.match(page, /notice === 'error' \? \([\s\S]{0,200}role="alert"[\s\S]{0,200}nothing was marked\./, 'the card has no words for a refused mark');
});

test('X3 · the day a payment is logged on, and a reminder’s "due", are Manila’s day', () => {
  for (const [file, pin] of [
    ['app/dashboard/[eventId]/budget/actions.ts', /: manilaTodayISO\(\);/],
    ['app/dashboard/[eventId]/orders/actions.ts', /: manilaTodayISO\(\);/],
    ['app/dashboard/[eventId]/_components/vendor-itemization-card.tsx', /defaultValue=\{manilaTodayISO\(\)\}/],
    ['app/vendor-dashboard/clients/[eventId]/_components/customer-card-notes.tsx', /const today = manilaTodayISO\(\);/],
  ] as const) {
    const src = read(file);
    assert.match(src, pin, `${file} reads the server's UTC day again`);
    assert.match(src, /import \{ manilaTodayISO \} from '@\/lib\/event-board';/, `${file} lost the one reader of Manila's day`);
    assert.doesNotMatch(src, /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/, `${file} still has a UTC "today"`);
  }
});
