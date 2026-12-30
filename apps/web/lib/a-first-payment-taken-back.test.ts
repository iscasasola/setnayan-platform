/**
 * A first payment the hosts take back can be recorded again, and the shop answers only a payment that is there
 * (30 Dec 2026). The database's half: `tests/db/a-first-payment-can-be-taken-back.db.test.ts`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import Module from 'node:module';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { firstPaymentRecordedAt, NO_FIRST_PAYMENT_WORDS, removePaymentWords } from './first-payment-once';
import { paymentRemovable } from './budget-page-view';
import { stripComments } from './strip-comments';

const loader = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const load = loader._load;
loader._load = function (id: string, ...rest: unknown[]) {
  return id === 'server-only' ? {} : load.call(this, id, ...rest);
};
const later = createRequire(__filename);
const { readFirstPaymentRecordedAt, whyNoFirstPayment } = later('./first-payment-there.server') as typeof import('./first-payment-there.server');

const WHEN = '2026-12-30T02:00:00Z';
const mark = { recordedAt: WHEN, acknowledgedAt: null, declinedAt: null };
/** `rows` first payments, a booking with these marks, and which question is refused. */
function shop({ rows = 0, booking = {} as Record<string, unknown> | null, mine = ['b'], refused = '' }: { rows?: number; booking?: Record<string, unknown> | null; mine?: string[]; refused?: string }) {
  const asked: string[] = [];
  const db = {
    from: (table: string) => {
      asked.push(table);
      const error = refused === table ? { message: 'refused' } : null;
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: error ? null : booking, error }),
        then: (ok: (a: unknown) => unknown) => Promise.resolve({ count: error ? null : rows, error }).then(ok),
      };
      return q;
    },
    rpc: async () => (refused === 'mine' ? { data: null, error: { message: 'refused' } } : { data: mine, error: null }),
  } as unknown as SupabaseClient;
  return { db, asked };
}

test('a mark nobody answered, with no payment behind it, is no recorded payment; a refused read changes nothing', async () => {
  assert.equal(firstPaymentRecordedAt(mark, false), null);
  assert.equal(firstPaymentRecordedAt(mark, true), WHEN);
  assert.equal(firstPaymentRecordedAt(mark, 'unread'), WHEN);
  assert.equal(firstPaymentRecordedAt({ ...mark, acknowledgedAt: WHEN }, false), WHEN);
  assert.equal(firstPaymentRecordedAt({ ...mark, declinedAt: WHEN }, false), WHEN);
  assert.equal(await readFirstPaymentRecordedAt(shop({}).db, 'b', mark), null);
  assert.equal(await readFirstPaymentRecordedAt(shop({ rows: 1 }).db, 'b', mark), WHEN);
  assert.equal(await readFirstPaymentRecordedAt(shop({ refused: 'event_vendor_payments' }).db, 'b', mark), WHEN);
  const answered = shop({});
  await readFirstPaymentRecordedAt(answered.db, 'b', { ...mark, acknowledgedAt: WHEN });
  assert.deepEqual(answered.asked, [], 'an answered payment asks nothing');
});

test('the shop answers a payment, not a mark', async () => {
  const why = (w: Parameters<typeof shop>[0]) => whyNoFirstPayment(shop(w).db, shop(w).db, 'b');
  assert.equal(await why({ rows: 1 }), null);
  assert.equal(await why({ booking: { deposit_recorded_at: WHEN, deposit_acknowledged_at: null } }), 'noRow');
  assert.equal(await why({ booking: { deposit_recorded_at: null, deposit_acknowledged_at: null } }), 'takenBack');
  assert.equal(await why({ booking: { deposit_recorded_at: WHEN, deposit_acknowledged_at: WHEN } }), null, 'the database says "already"');
  assert.equal(await why({ mine: [] }), null, 'another shop learns nothing here; the database refuses it');
  for (const refused of ['event_vendor_payments', 'mine', 'event_vendors']) assert.equal(await why({ refused }), 'unread', refused);
  assert.equal(NO_FIRST_PAYMENT_WORDS.takenBack, 'The couple took this payment back.');
});

const code = (file: string) => stripComments(readFileSync(join(__dirname, '..', file), 'utf8'));

test('both answers of the shop ask before they write, and say it under the button', () => {
  const src = code('app/vendor-dashboard/clients/[eventId]/actions.ts');
  for (const [name, rpc] of [['vendorAcknowledgeDeposit', 'acknowledge_vendor_deposit'], ['vendorRejectDeposit', 'reject_vendor_deposit']] as const) {
    const fn = src.slice(src.indexOf(`export async function ${name}(`)).split('\nexport ')[0]!;
    const asks = fn.indexOf('await whyNoFirstPayment(');
    assert.ok(asks > 0 && asks < fn.indexOf(`rpc('${rpc}'`), name);
    assert.match(fn, /env\.status === 'not_recorded'\) return \{ status: 'error', message: NO_FIRST_PAYMENT_WORDS\.takenBack \}/, name);
    assert.ok(fn.indexOf("'not_recorded'") < fn.indexOf('emitNotification('), `${name}: the hosts are told of an answer that was not saved`);
  }
  assert.match(code('lib/vendor-overview.ts'), /loggedRead \? read\.rows\.filter\(\(r\) => loggedBy\.has\(r\.vendor_id\)\) : read\.rows/, 'Today asks about a payment that is not there');
});

test('recordDeposit writes the missing payment, keeps the first moment, and never gives back a day it did not take', () => {
  const src = code('app/dashboard/[eventId]/vendors/actions.ts');
  const fn = src.slice(src.indexOf('export async function recordDeposit('));
  assert.match(fn, /markAlone = Boolean\(ev\.deposit_recorded_at\) && !all\.some\(\(r\) => r\.is_deposit_record\);/);
  assert.match(fn, /depositRecordedAt: markAlone \? null : ev\.deposit_recorded_at/);
  assert.match(fn, /deposit_recorded_at: ev\.deposit_recorded_at \?\? markedAt/);
  assert.match(fn, /if \(proofUrl !== null\) update\.deposit_proof_url = proofUrl;/, 'the old picture is lost when no new one is given');
  assert.match(fn, /letDayGo: async \(\) => \{\s*if \(markAlone\) return;/);
});

test('booking with a first payment that cannot be written leaves no mark, and tells the shop nothing', () => {
  const src = code('app/dashboard/[eventId]/vendors/actions.ts');
  const fn = src.slice(src.indexOf('[finalizeVendor] downpayment ledger insert failed'));
  const off = fn.indexOf('deposit_recorded_at: null');
  assert.ok(off > 0 && off < fn.indexOf('if (!payErr && targetVendor.marketplace_vendor_id)'));
  assert.match(fn.slice(off, off + 400), /\.eq\('deposit_recorded_at', markedAt\)/);
});

test('removing says what happens to the day first, wherever it is offered, and only while nobody answered', () => {
  assert.match(removePaymentWords(true, 'Luna').body, /^Luna is no longer asked to confirm it\. .*the day is open again until you record it\.$/);
  assert.doesNotMatch(removePaymentWords(false, 'Luna').body, /day/);
  assert.deepEqual((['waiting', 'own', 'confirmed', 'refused'] as const).map(paymentRemovable), [true, true, false, false]);
  assert.match(code('app/dashboard/[eventId]/budget/_components/budget-sheets.tsx'), /if \(p\.asksTheSupplier\) \{[\s\S]{0,320}return close\(\);\s*\}\s*deleteWithUndo\(/);
  assert.match(code('app/dashboard/[eventId]/_components/vendor-itemization-card.tsx'), /removePaymentWords\(p\.is_deposit_record === true && standing === 'waiting', vendorName\)/);
  const line = code('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/wrong-picture.tsx');
  assert.match(line, /filter\(\(r\) => !r\.confirmed && !r\.refused\)/);
  assert.ok(line.indexOf('await confirm(') < line.indexOf('await deletePayment('));
  assert.match(code('app/dashboard/[eventId]/vendors/[vendorId]/workspace/_components/deposit-reservation.tsx'), /readOnly \? null : <WrongPicture/);
});
