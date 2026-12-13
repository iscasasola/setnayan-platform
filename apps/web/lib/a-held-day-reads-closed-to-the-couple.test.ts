/**
 * 📶 A DAY THE SHOP'S TEAM HOLDS READS CLOSED TO THE COUPLE (owner 2026-11-24, expo mode — "only the holder can book
 * them"; the B review on #8764). The database refuses a booking on a held day with `date_held`
 * (`event_vendors_respect_offline_holds`, migration 20271377622517). The couple is never told who holds it or why: to
 * them the day is closed, in the closed-day sentence. The supplier side has its own words (`lib/lock-answer-notice.ts`).
 *
 * Fails if:
 *   1 · `isDateHeldRefusal` stops reading the refusal as Postgres or PostgREST hands it over, or starts reading a word
 *       that merely contains it;
 *   2 · `couplesWordsForBookingRefusal` stops turning it into `CLOSED_DAY_COUPLE_MESSAGE`, or changes any other message
 *       (a refusal that is not a hold must still say what it is);
 *   3 · the trigger stops raising exactly `date_held` (the reader and the writer would drift apart in silence);
 *   4 · a couple door that can land on a held day stops reading the refusal through this helper.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { CLOSED_DAY_COUPLE_MESSAGE, couplesWordsForBookingRefusal, isDateHeldRefusal } from '@/lib/closed-day';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

test('1 · a held-day refusal is read however it arrives, and nothing else is', () => {
  for (const m of [
    'date_held',
    'ERROR: date_held',
    'date_held (DETAIL: held by 0b7c… since 2026-12-05)',
    '{"code":"P0001","message":"date_held"}',
  ]) {
    assert.equal(isDateHeldRefusal(m), true, `not read as a held day: ${m}`);
  }
  for (const m of [null, undefined, '', 'date_full', 'date_held_by_team', 'not_date_held', 'vendor_not_verified: shop is paused']) {
    assert.equal(isDateHeldRefusal(m), false, `read as a held day: ${String(m)}`);
  }
});

test('2 · the couple reads the closed-day sentence for a hold, and any other message unchanged', () => {
  assert.equal(couplesWordsForBookingRefusal('date_held'), CLOSED_DAY_COUPLE_MESSAGE);
  assert.equal(couplesWordsForBookingRefusal('ERROR: date_held'), CLOSED_DAY_COUPLE_MESSAGE);
  const words = couplesWordsForBookingRefusal('date_held');
  assert.doesNotMatch(words, /date_held|held by|teammate|expo/i, 'the couple was told who or why');

  assert.equal(couplesWordsForBookingRefusal('vendor_not_verified: shop is paused'), 'vendor_not_verified: shop is paused');
  assert.equal(couplesWordsForBookingRefusal(null), '');
  assert.equal(couplesWordsForBookingRefusal(undefined), '');
});

test('3 · the hold trigger raises exactly the word the reader looks for', () => {
  const sql = read('../../supabase/migrations/20271377622517_supplier_offline_engine.sql');
  const fn = sql.slice(sql.indexOf('FUNCTION public.event_vendors_respect_offline_holds()'));
  assert.ok(fn.length > 0, 'the booking hold trigger is gone from its migration');
  const body = fn.slice(0, fn.indexOf('$$;'));
  const raised = [...body.matchAll(/RAISE EXCEPTION '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(raised, ['date_held'], 'the booking hold trigger raises something the couple’s doors do not read');
  assert.equal(isDateHeldRefusal(raised[0]), true);
});

test('4 · every couple door that can land on a held day reads the refusal through the helper', () => {
  const DOORS: Record<string, RegExp> = {
    'app/dashboard/[eventId]/vendors/actions.ts': /couplesWordsForBookingRefusal\(/,
    'app/dashboard/[eventId]/vendors/packages/actions.ts': /couplesWordsForBookingRefusal\(/,
    'app/dashboard/[eventId]/wizard-actions.ts': /couplesWordsForBookingRefusal\(/,
    'lib/chat-lock-booking.server.ts': /isDateHeldRefusal\(/,
    'app/vendor/lock/[token]/actions.ts': /isDateHeldRefusal\(/,
  };
  for (const [file, uses] of Object.entries(DOORS)) {
    assert.match(stripComments(read(file)), uses, `${file} no longer reads a held day as a closed day`);
  }
  // The Booked QR page has the words for the status its claim sends back.
  const page = stripComments(read('app/vendor/lock/[token]/page.tsx'));
  assert.match(page, /date_held:\s*CLOSED_DAY_COUPLE_MESSAGE/, 'the Booked QR page has no words for a held day');
});
