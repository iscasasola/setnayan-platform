/**
 * LOCKING A SUPPLIER MUST NOT ERASE THE PAYMENT PLAN THE COUPLE TYPED.
 * (2026-09-21)
 *
 * The owner asked whether a self-added supplier's payment plan is "connected".
 * Tracing it answered: connected, then ERASED at lock. `finalizeVendor`
 * snapshots a plan at every lock with an `upsert`, written when only a
 * marketplace supplier could have one. For a supplier the couple added, there
 * is no service schedule to snapshot, so it seeded a generic 50/50 estimate and
 * REPLACED the couple's own "30% now, 70% two weeks before".
 *
 * The rule itself is pure and executed in `lib/self-added-payment-plan.test.ts`
 * (`lockMayOverwritePlan`). This file guards the other half, which a pure test
 * cannot see: that the lock step still ASKS it. Deleting the call would leave
 * every unit test green while the overwrite came straight back.
 *
 * ⚠ Scoped to the snapshot block — from the "THE COUPLE'S OWN PLAN SURVIVES"
 * marker to the upsert's `onConflict` — and asserts the anchor is present
 * first, so a rename fails loud instead of passing over nothing.
 *
 * 📦 RE-POINTED 2026-10-10. The block moved, whole, out of `finalizeVendor`
 * into `freezePaymentPlanAtBooking` (lib/booking-payment-plan.server.ts) so the
 * supplier's yes (`vendorAgreeToLock`) runs the same code — under the lock
 * handshake the couple's press only asks, and no plan was being written at all.
 * This file now reads the block where it lives AND holds that the lock step
 * still calls it; either half going missing brings the overwrite back.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ACTIONS = path.join(HERE, 'actions.ts');
const PLAN = path.join(HERE, '..', '..', '..', '..', 'lib', 'booking-payment-plan.server.ts');
const START = "THE COUPLE'S OWN PLAN SURVIVES THE LOCK";
const END = "{ onConflict: 'event_id,event_vendor_id' }";

describe('locking keeps the couple’s plan', () => {
  const src = readFileSync(PLAN, 'utf8');
  const a = src.indexOf(START);
  const b = src.indexOf(END, a);
  const block = a >= 0 && b > a ? src.slice(a, b) : '';

  it('the lock step still runs the snapshot — from finalizeVendor, below the handshake return', () => {
    const actions = readFileSync(ACTIONS, 'utf8');
    const fn = actions.slice(actions.indexOf('export async function finalizeVendor'));
    const call = fn.indexOf('await freezePaymentPlanAtBooking(planAdmin, {');
    assert.ok(call > -1, 'finalizeVendor no longer freezes the payment plan — the direct path writes no plan at all');
    assert.ok(call > fn.indexOf("status: 'lock_requested',"), 'the plan is frozen before the ask returns — it would be dated from a request');
    // The acting host is who the direct path tells; a booking with nobody to
    // tell is the handshake's case, never this one.
    assert.match(fn.slice(call, call + 700), /tellUserId: user\.id,/, 'the direct path no longer tells the person who pressed Book');
  });

  it('found the lock-time snapshot block', () => {
    assert.ok(
      block.length > 0,
      'could not find the payment-plan snapshot block in finalizeVendor — ' +
        'if it moved or was renamed, re-point this guard; do not delete it.',
    );
  });

  it('asks lockMayOverwritePlan before writing', () => {
    assert.match(block, /lockMayOverwritePlan\s*\(/, 'the lock step no longer consults the rule');
  });

  it('actually skips the upsert when the couple’s plan must survive', () => {
    // Consulting the rule and ignoring the answer is the other way to lose the
    // plan — "keep the call, discard its result". The replacing upsert must sit
    // behind the verdict. Since 2026-09-21 the keep branch is not a no-op: it
    // re-dates the couple's OWN plan to the lock day (see the next test) —
    // what it must never write is the freshly-computed `instances`.
    const m = block.match(/keepCouplePlan\s*\?([\s\S]*?)\s*:\s*await planAdmin\s*\.from\('event_vendor_payment_plan'\)\s*\.upsert/);
    assert.ok(m, 'the upsert is no longer gated on keepCouplePlan — a lock would overwrite the couple’s own plan with a generic estimate again.');
    const keep = m![1]!;
    assert.match(keep, /\.update\(/, 'the keep branch no longer UPDATEs in place');
    assert.doesNotMatch(
      keep,
      /instances_json:\s*instances\b/,
      'the keep branch writes the computed estimate — the couple’s plan would be replaced.',
    );
  });

  it('counts "after lock" from the day Lock was clicked (owner 2026-09-21)', () => {
    // "on the date you clicked on lock". The keep branch re-dates the
    // couple's plan to today and stamps that day, so later edits read it back.
    assert.match(block, /redateOnLockInstalments\(/, 'the lock no longer re-dates the couple’s plan');
    const stamps = (block.match(/on_lock_anchor_date:\s*lockDateIso/g) ?? []).length;
    // keep+readable, keep+unreadable, and the upsert for a plan-less supplier.
    assert.equal(stamps, 3, `expected the lock day stamped on all three paths, found ${stamps}`);
    // 20 Dec 2026 (lead, supplier walk): the marketplace path is the Manila day too — it kept the UTC day as "a separate
    // decision", so a lock between midnight and 8am Manila was dated a day early. A date boundary only.
    assert.match(src, /const lockDateIso = manilaTodayIso\(\);/,
      'the lock day is no longer the Manila day the couple clicked');
    assert.doesNotMatch(src, /lockDateIso = [^;]*toISOString\(\)/, 'the lock day is read off the UTC clock again');
  });

  it('does not overwrite a self-added supplier’s plan when the read fails', () => {
    // An unreadable plan is not an absent one. Falling back to "overwrite"
    // would clobber the only copy of what the couple typed.
    assert.match(
      block,
      /existingPlanErr\s*\?\s*!onPlatformBooking/,
      'a failed read of the existing plan now falls through to overwriting it',
    );
  });
});
