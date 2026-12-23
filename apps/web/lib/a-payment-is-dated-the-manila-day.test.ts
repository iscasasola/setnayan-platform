import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { manilaTodayISO } from '@/lib/event-board';
import { RECEIPT_DATE_MAX_AGE_DAYS, receiptPaidOnToLog } from '@/lib/payment-receipt-read';
import { stripComments } from '@/lib/strip-comments';

/**
 * A PAYMENT IS DATED THE MANILA DAY, NEVER THE SERVER'S UTC DAY.
 *
 * Ship's decision, made under the owner's 20 Dec 2026 *"you do not ask decisions from me"*. It is a DATE LABEL
 * only: no amount, price, fee, share, split, status or payment rule is changed here.
 *
 * `payments.paid_at` is a DATE, printed on the payer's receipt page and history. The server's clock is UTC, which
 * is still yesterday until 8 a.m. in Manila, so a payment logged before breakfast was dated the day before:
 *   · checkout and /pay, when no receipt date was read;
 *   · the supplier purchases (subscription add-ons, store, branches, team, booth, portfolio pack);
 *   · the Papic guest order, the pay-code, the booking-fee lock, Maya and the App Store payment
 *     (the Manila day of Apple's purchase instant);
 *   · `receiptPaidOnToLog`, which measured its "not future, not stale" window from the UTC today.
 *
 * MUTATION: put `new Date().toISOString().slice(0, 10)` back on any `paid_at`, or measure the receipt window from
 * `Date.UTC(now.getUTCFullYear(), …)` → this fails. Put back the one day of future slack (removed by the owner's
 * "yes to all", 23 Dec 2026) → this fails too.
 */

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');

function sources(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) sources(p, out);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

/** `paid_at:` followed (same statement) by a day sliced off a UTC ISO string. */
const UTC_PAID_AT = /paid_at:[^,;}]*toISOString\(\)\s*\.(slice\(0, ?10\)|split\('T'\)\[0\])/;

test('no payment writer dates paid_at with the UTC day', () => {
  const files = [...sources(join(WEB, 'app')), ...sources(join(WEB, 'lib'))];
  assert.ok(files.length > 500, 'the scan found the source tree');
  const bad = files
    .filter((f) => !relative(WEB, f).startsWith(join('app', 'dev')))
    .filter((f) => UTC_PAID_AT.test(stripComments(readFileSync(f, 'utf8'))))
    .map((f) => relative(WEB, f));
  assert.deepEqual(bad, []);
});

test('the known writers use manilaTodayISO', () => {
  for (const rel of [
    'app/dashboard/[eventId]/checkout/actions.ts',
    'app/pay/[reference]/actions.ts',
    'app/pay/[reference]/pay-code.ts',
    'app/papic/buy/actions.ts',
    'app/vendor-dashboard/subscription/ultra-addon-actions.ts',
    'app/vendor-dashboard/subscription/booth-addon-actions.ts',
    'app/vendor-dashboard/subscription/ai-addon-actions.ts',
    'app/vendor-dashboard/subscription/photo-challenge-actions.ts',
    'app/vendor-dashboard/subscription/specialized-tools-purchase.ts',
    'app/vendor-dashboard/shop/store/store-actions.ts',
    'app/vendor-dashboard/branches/actions.ts',
    'app/vendor-dashboard/team/actions.ts',
    'app/vendor-dashboard/clients/[eventId]/booth-event-actions.ts',
    'app/vendor-dashboard/on-the-day/live/[eventId]/papic/portfolio-pack-actions.ts',
    'lib/booking-fee-lock.server.ts',
    'lib/maya-checkout.server.ts',
    'lib/iap/fulfil.server.ts',
  ]) {
    const src = stripComments(readFileSync(join(WEB, rel), 'utf8'));
    assert.match(src, /paid_at:[^,;}]*manilaTodayISO\(/, rel);
  }
});

test('the receipt window is measured from the Manila day', () => {
  // 01:30 on 21 Dec in Manila — still 20 Dec in UTC.
  const now = new Date('2026-12-20T17:30:00Z');
  assert.equal(manilaTodayISO(now), '2026-12-21');
  assert.equal(receiptPaidOnToLog('2026-12-21', now), '2026-12-21');
  // The window's old edge, counted from the Manila day: 60 days back is 22 Oct, not 21 Oct.
  assert.equal(RECEIPT_DATE_MAX_AGE_DAYS, 60);
  assert.equal(receiptPaidOnToLog('2026-10-22', now), '2026-10-22');
  assert.equal(receiptPaidOnToLog('2026-10-21', now), null);
  // 🗓 OWNER 23 Dec 2026, "yes to all": no future slack. A receipt dated after today's Manila day is flagged.
  assert.equal(receiptPaidOnToLog('2026-12-22', now), null);
  assert.equal(receiptPaidOnToLog('2026-12-23', now), null);
});

test('a receipt dated after the Manila day is flagged — no future slack (owner 23 Dec 2026, "yes to all")', () => {
  // 23:30 on 23 Dec in Manila (15:30 UTC): today is the 23rd, tomorrow is the 24th.
  const now = new Date('2026-12-23T15:30:00Z');
  assert.equal(receiptPaidOnToLog('2026-12-23', now), '2026-12-23');
  assert.equal(receiptPaidOnToLog('2026-12-24', now), null);
  // 00:10 on 24 Dec in Manila (still the 23rd in UTC): the 24th is today now, so it is kept.
  const after = new Date('2026-12-23T16:10:00Z');
  assert.equal(receiptPaidOnToLog('2026-12-24', after), '2026-12-24');
  assert.equal(receiptPaidOnToLog('2026-12-25', after), null);
  // The source has no slack term left: MUTATION `t > today + day` → this fails.
  const src = stripComments(readFileSync(join(WEB, 'lib/payment-receipt-read.ts'), 'utf8'));
  assert.match(src, /if \(t > today\) return null;/);
});
