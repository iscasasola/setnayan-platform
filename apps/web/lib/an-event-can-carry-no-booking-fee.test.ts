/**
 * 🎉 AN EVENT CAN CARRY NO BOOKING FEE — the app's half (owner 13 Dec 2026: "All suppliers for Cale-Ice will have no
 * booking fee for that event"; migration 20271386054196, walked in SQL by tests/db/an-event-can-carry-no-booking-fee).
 *
 *   1 · the gate's TS twin (`readEventFeeCharges`) reads the waiver beside the charges and answers "settled" for a
 *       waived event, whatever its charges say (none included) — so the day-of page, the scanner and every fee-gated
 *       action open, as the SQL gate does.
 *   2 · the supplier reads "No booking fee for this event." before the yes (`resolveBookingFeeStanding` →
 *       `event_waived` → `bookingFeeForecast`), with no amount and no rule.
 *   3 · the admin switch is an intent on the event page's action, gated Prices & promos · escalated, done by the one
 *       SQL writer, audited.
 *
 * SABOTAGE (13 Dec 2026): drop the `waived.has(id)` early answer in readEventFeeCharges → test 1 RED. Restored.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';
import { EVENT_WAIVED_WORDS, bookingFeeForecast } from './booking-fee-disclosure';
import { eventAccessUnlocked } from './event-access-stage';
import { EVENT_FEE_WAIVER_AREA, EVENT_FEE_WAIVER_LEVEL, eventFeeWaiverLine, isEventFeeWaiverIntent } from './admin/event-fee-waiver';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const code = (rel: string) => stripComments(readFileSync(resolve(WEB, rel), 'utf8'));

test('1 · a waived event reads as settled to the gate, charges or none', () => {
  const src = code('lib/vendor-event-fee-access.server.ts');
  assert.match(src, /from\('booking_fee_event_waivers'\)\.select\('event_id'\)/, 'the gate no longer reads the waiver');
  assert.match(src, /if \(waived\.has\(id\)\) \{\s*out\.set\(id, WAIVED_EVENT_FACTS\);/, 'a waived event no longer answers settled');
  assert.match(src, /readWaivedEventIds\(admin, unique\),\s*\]\);/, 'the waiver is not read beside the charges');
  // The answer it gives opens the event, with the switch on and minting on.
  const d = eventAccessUnlocked({
    charge: { kind: 'charge', status: 'waived_import', amountPhp: 0, dueAt: null, orderId: null },
    enforced: true,
    feeMinting: true,
  });
  assert.equal(d.unlocked, true);
});

test('2 · before the yes the supplier reads "No booking fee for this event."', () => {
  const f = bookingFeeForecast({ kind: 'event_waived' }, 5000)!;
  assert.equal(f.headline, 'No booking fee for this event.');
  assert.equal(f.detail, EVENT_WAIVED_WORDS.detail);
  assert.equal(f.tone, 'good');
  assert.doesNotMatch(`${f.headline} ${f.detail}`, /₱|%/, 'a waived event names an amount or a rate');
  const server = code('lib/booking-fee-disclosure.server.ts');
  assert.match(server, /if \(waived\.has\(args\.eventId\)\) return \{ kind: 'event_waived' \};/);
});

test('3 · the admin switch: one intent, gated like the fee settings, done by the SQL writer, audited', () => {
  assert.equal(isEventFeeWaiverIntent('booking_fee_waive'), true);
  assert.equal(isEventFeeWaiverIntent('booking_fee_charge'), true);
  assert.equal(isEventFeeWaiverIntent('waive'), false);
  assert.deepEqual([EVENT_FEE_WAIVER_AREA, EVENT_FEE_WAIVER_LEVEL], ['prices_promos', 'escalated']);
  const act = code('app/admin/events/actions.ts');
  assert.match(act, /if \(isEventFeeWaiverIntent\(intent\)\) \{\s*if \(await adminCanRefusal\(EVENT_FEE_WAIVER_AREA, EVENT_FEE_WAIVER_LEVEL\)\)/);
  assert.match(act, /rpc\('booking_fee_event_waive'/);
  assert.match(act, /rpc\('booking_fee_event_unwaive'/);
  assert.match(act, /action: waive \? 'event_booking_fee_waive' : 'event_booking_fee_charge'/);
  const page = code('app/admin/events/[eventId]/page.tsx');
  assert.match(page, /name="intent" value=\{feeWaiver\.waived \? EVENT_FEE_CHARGE_INTENT : EVENT_FEE_WAIVE_INTENT\}/);
  // A refused read is said, never "charged".
  assert.match(eventFeeWaiverLine(null), /Couldn't read/);
  assert.match(eventFeeWaiverLine({ waived: true, since: null }), /No booking fee for this event/);
});
