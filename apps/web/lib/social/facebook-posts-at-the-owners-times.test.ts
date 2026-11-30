/**
 * 🕗 FACEBOOK POSTS IN THE OWNER'S SEVEN SLOTS (owner, 30 Nov 2026: "build all 7 slots"; specs DECISION_LOG "SEVEN
 * DAILY FACEBOOK SLOTS, EACH WITH ITS JOB", superseding the three slots of 28 Nov; "THE FACEBOOK DAILY CAP COUNTS THE
 * PLANNED POSTS TOO" still holds).
 *
 * 08:00 daily post · 10:00 suppliers · 12:00 the usage fact (a holiday greeting holds it on its date) · 14:00
 * recognition and every post with no slot of its own · 16:00 Articles · 18:00 the owner's boost post · 20:00
 * commentable. One post per slot is the whole daily cap, planned posts counted; a post that finds its slot taken
 * queues for the next free slot of its kind. Nothing posts outside a slot. Manila is UTC+08:00 with no DST.
 *
 * Sabotage (measured): claimFreeSlot not adding a refused slot to `taken` turns the concurrency test red;
 * SLOT_HOUR.afternoon 14 → 13 turns "auto-posts land at 14:00" red; dropping `vendor_feature` from SOURCE_SLOT turns
 * "each source is coded to its slot" red; dropping the own-kind check in slotVerdict turns "a row publishes only on a
 * slot of its own kind" red; `takenSet` ignoring a slot turns the cap tests red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATCH_UP_MIN_GAP_MS,
  DAILY_SLOTS,
  catchUpDay,
  dailyCap,
  isCatchUpInstant,
  claimFreeSlot,
  SLOT_HOUR,
  SOURCE_SLOT,
  kindsAtHour,
  moveTargetRefusal,
  nextAvailableSlot,
  nextFreeSlot,
  phDayKey,
  postNowSlot,
  reslotKind,
  slotAt,
  slotClashLosers,
  slotVerdict,
} from './governor';

const ph = (s: string) => new Date(`${s}+08:00`);
const phTime = (d: Date) => new Date(d.getTime() + 8 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');

test('seven daily slots: 8 AM · 10 AM · 12 NN · 2 PM · 4 PM · 6 PM · 8 PM; the holiday greeting shares 12 NN', () => {
  assert.deepEqual(DAILY_SLOTS, ['morning', 'suppliers', 'noon', 'afternoon', 'articles', 'boost', 'evening']);
  assert.deepEqual(
    DAILY_SLOTS.map((s) => SLOT_HOUR[s]),
    [8, 10, 12, 14, 16, 18, 20],
  );
  assert.equal(SLOT_HOUR.holiday, 12);
  assert.deepEqual(kindsAtHour('noon').sort(), ['holiday', 'noon']);
  assert.deepEqual(kindsAtHour('suppliers'), ['suppliers']);
  assert.equal(dailyCap('2026-12-01'), 7);
});

test('each source is coded to its slot: new shop 10:00, usage fact 12:00, the rest 14:00; a stamped kind is kept', () => {
  assert.deepEqual(SOURCE_SLOT, { vendor_feature: 'suppliers', usage_fact: 'noon' });
  assert.equal(reslotKind({ source_type: 'vendor_feature', slot: null }), 'suppliers');
  assert.equal(reslotKind({ source_type: 'usage_fact', slot: null }), 'noon');
  for (const source of ['milestone', 'supplier_badge', 'event_recap', 'couple_creation', 'live_update', 'evergreen', 'announcement']) {
    assert.equal(reslotKind({ source_type: source, slot: null }), 'afternoon', source);
  }
  // An Articles teaser and the owner's own post are both `announcement`s: the slot stamped on the row decides.
  assert.equal(reslotKind({ source_type: 'announcement', slot: 'articles' }), 'articles');
  assert.equal(reslotKind({ source_type: 'announcement', slot: 'boost' }), 'boost');
  assert.equal(phTime(nextFreeSlot('suppliers', [], ph('2026-12-01T07:00:00'))), '2026-12-01 10:00');
  assert.equal(phTime(nextFreeSlot('articles', [], ph('2026-12-01T07:00:00'))), '2026-12-01 16:00');
  assert.equal(phTime(nextFreeSlot('boost', [], ph('2026-12-01T07:00:00'))), '2026-12-01 18:00');
});

test('auto-posts land at 14:00, never the old 12–1 PM or 7–9 PM windows', () => {
  assert.equal(phTime(nextFreeSlot('afternoon', [], ph('2026-11-27T08:00:00'))), '2026-11-27 14:00');
  assert.equal(phTime(nextAvailableSlot('facebook', [], ph('2026-11-27T11:15:00'))), '2026-11-27 14:00');
});

test('a slot stays open for its hour, then the next day takes over', () => {
  assert.equal(phTime(nextFreeSlot('afternoon', [], ph('2026-11-27T14:40:00'))), '2026-11-27 14:00');
  assert.equal(phTime(nextFreeSlot('afternoon', [], ph('2026-11-27T15:00:00'))), '2026-11-28 14:00');
});

test('Manila day boundaries: 23:30 Manila is already the next UTC day, 00:30 Manila is still the UTC day before', () => {
  assert.equal(phDayKey(new Date('2026-11-30T15:59:00Z')), '2026-11-30'); // 23:59 Manila
  assert.equal(phDayKey(new Date('2026-11-30T16:00:00Z')), '2026-12-01'); // 00:00 Manila
  assert.equal(phTime(nextFreeSlot('morning', [], new Date('2026-11-30T16:30:00Z'))), '2026-12-01 08:00');
  // Year end: 20:30 Manila on 31 Dec rolls to 1 Jan.
  assert.equal(phTime(nextFreeSlot('evening', [], ph('2027-12-31T21:00:00'))), '2028-01-01 20:00');
});

test('no DST: the same slot is 06:00 UTC in January and July', () => {
  assert.equal(nextFreeSlot('afternoon', [], ph('2027-01-15T09:00:00')).toISOString(), '2027-01-15T06:00:00.000Z');
  assert.equal(nextFreeSlot('afternoon', [], ph('2027-07-15T09:00:00')).toISOString(), '2027-07-15T06:00:00.000Z');
});

test('the cap counts planned posts: a 14:00 a planned post holds sends the live update to the next free 14:00', () => {
  const planned = [ph('2026-12-01T14:00:00'), ph('2026-12-02T14:00:00')];
  assert.equal(phTime(nextFreeSlot('afternoon', planned, ph('2026-12-01T09:00:00'))), '2026-12-03 14:00');
  // ISO strings from the database count the same as Dates.
  assert.equal(
    phTime(nextFreeSlot('afternoon', planned.map((d) => d.toISOString()), ph('2026-12-01T09:00:00'))),
    '2026-12-03 14:00',
  );
});

test('one post per slot: a morning and an evening plan leave 14:00 free; a third post never doubles a slot', () => {
  const day = [ph('2026-12-01T08:00:00'), ph('2026-12-01T20:00:00')];
  assert.equal(phTime(nextFreeSlot('afternoon', day, ph('2026-12-01T07:00:00'))), '2026-12-01 14:00');
  assert.equal(phTime(nextFreeSlot('afternoon', [...day, ph('2026-12-01T14:00:00')], ph('2026-12-01T07:00:00'))), '2026-12-02 14:00');
});

test('each whole slot hour is its slot; any other time is not a slot', () => {
  assert.equal(slotAt(ph('2026-12-25T12:00:00')), 'noon');
  assert.equal(slotAt(ph('2026-12-25T08:00:00')), 'morning');
  assert.equal(slotAt(ph('2026-12-25T10:00:00')), 'suppliers');
  assert.equal(slotAt(ph('2026-12-25T16:00:00')), 'articles');
  assert.equal(slotAt(ph('2026-12-25T18:00:00')), 'boost');
  assert.equal(slotAt(ph('2026-12-25T19:00:00')), null);
  assert.equal(slotAt(ph('2026-12-25T14:00:01')), null);
});

test('a row publishes only on a slot of its own kind', () => {
  const at10 = ph('2026-12-01T10:00:00').toISOString();
  assert.equal(slotVerdict({ scheduled_for: at10, slot: 'suppliers' }, ph('2026-12-01T10:05:00')), 'publish');
  assert.equal(slotVerdict({ scheduled_for: at10, slot: 'morning' }, ph('2026-12-01T10:05:00')), 'reslot');
  assert.equal(slotVerdict({ scheduled_for: at10, slot: null }, ph('2026-12-01T10:05:00')), 'publish', 'a row with no kind yet');
  const at12 = ph('2026-12-01T12:00:00').toISOString();
  assert.equal(slotVerdict({ scheduled_for: at12, slot: 'noon' }, ph('2026-12-01T12:05:00')), 'publish');
});

test('a move may land on any of the seven slots, and says so when it may not', () => {
  const now = ph('2026-12-01T07:00:00');
  for (const h of ['08', '10', '12', '14', '16', '18', '20']) {
    assert.equal(moveTargetRefusal(ph(`2026-12-01T${h}:00:00`), [], now), null, h);
  }
  assert.equal(
    moveTargetRefusal(ph('2026-12-01T11:00:00'), [], now),
    'Posts go out only at 8:00 AM, 10:00 AM, 12:00 NN, 2:00 PM, 4:00 PM, 6:00 PM or 8:00 PM.',
  );
});

test('the dispatcher publishes only inside a slot hour', () => {
  const at = ph('2026-12-01T20:00:00').toISOString();
  const row = { scheduled_for: at, slot: 'evening', source_type: 'library' };
  assert.equal(slotVerdict(row, ph('2026-12-01T19:59:00')), 'wait');
  assert.equal(slotVerdict(row, ph('2026-12-01T20:00:00')), 'publish');
  assert.equal(slotVerdict(row, ph('2026-12-01T20:59:00')), 'publish');
  // A planned post whose hour closed unposted is never posted late — and never lost: it is re-slotted.
  assert.equal(slotVerdict(row, ph('2026-12-01T21:00:00')), 'reslot');
  // A missed auto-post finds a new slot instead.
  assert.equal(slotVerdict({ ...row, slot: 'afternoon', source_type: 'vendor_feature', scheduled_for: ph('2026-12-01T14:00:00').toISOString() }, ph('2026-12-01T16:00:00')), 'reslot');
  // An old 12:30 / 19:00 window row is re-slotted, never published at its old time.
  assert.equal(slotVerdict({ scheduled_for: ph('2026-12-01T19:00:00').toISOString(), slot: null }, ph('2026-12-01T19:05:00')), 'reslot');
  assert.equal(slotVerdict({ scheduled_for: null, slot: null }, ph('2026-12-01T19:05:00')), 'wait');
});

test('the holiday extra publishes at 12:00 on its day and expires after', () => {
  const row = { scheduled_for: ph('2026-12-25T12:00:00').toISOString(), slot: 'holiday', source_type: 'library' };
  assert.equal(slotVerdict(row, ph('2026-12-25T12:10:00')), 'publish');
  assert.equal(slotVerdict(row, ph('2026-12-25T13:00:00')), 'expire');
  // A 12:00 row that does not say holiday is not a slot.
  assert.equal(slotVerdict({ ...row, slot: 'afternoon' }, ph('2026-12-25T12:10:00')), 'reslot');
});

test('a contested slot goes to the planned post; a sent post always keeps its slot', () => {
  const at = ph('2026-12-01T14:00:00').toISOString();
  const [auto, plan, live] = [
    { post_id: 'auto', source_type: 'vendor_feature', status: 'scheduled', scheduled_for: at, created_at: '2026-11-20T00:00:00Z' },
    { post_id: 'plan', source_type: 'library', status: 'scheduled', scheduled_for: at, created_at: '2026-11-29T00:00:00Z' },
    { post_id: 'live', source_type: 'live_update', status: 'scheduled', scheduled_for: at, created_at: '2026-11-21T00:00:00Z' },
  ] as const;
  assert.deepEqual(slotClashLosers([auto, plan, live]).sort(), ['auto', 'live']);
  assert.deepEqual(slotClashLosers([{ ...auto, status: 'published' }, plan]), ['plan']);
  assert.deepEqual(slotClashLosers([auto]), []);
});

test('"Post now" takes the slot open right now, else the next free 2 PM', () => {
  assert.equal(phTime(postNowSlot([], ph('2026-12-01T08:20:00')).at), '2026-12-01 08:00');
  assert.equal(postNowSlot([], ph('2026-12-01T08:20:00')).slot, 'morning');
  assert.equal(phTime(postNowSlot([ph('2026-12-01T08:00:00')], ph('2026-12-01T08:20:00')).at), '2026-12-01 14:00');
  assert.equal(postNowSlot([], ph('2026-12-01T10:00:00')).slot, 'suppliers');
  assert.equal(phTime(postNowSlot([], ph('2026-12-01T11:00:00')).at), '2026-12-01 14:00');
  assert.equal(phTime(postNowSlot([], ph('2026-12-01T21:30:00')).at), '2026-12-02 14:00');
});

test('a missed post moves to the next free slot of its OWN kind; a holiday greeting retries at 2 PM', () => {
  assert.equal(reslotKind({ source_type: 'library', slot: 'morning' }), 'morning');
  assert.equal(reslotKind({ source_type: 'library', slot: 'evening' }), 'evening');
  assert.equal(reslotKind({ source_type: 'library', slot: 'holiday' }), 'afternoon');
  assert.equal(reslotKind({ source_type: 'vendor_feature', slot: 'suppliers' }), 'suppliers');
  assert.equal(reslotKind({ source_type: 'live_update', slot: 'afternoon' }), 'afternoon');
  assert.equal(reslotKind({ source_type: 'library', slot: null }), 'afternoon');
  // A missed 1 Dec morning, with the plan holding every morning through 31 Dec 2027, lands on 1 Jan 2028.
  const plannedMornings: Date[] = [];
  for (let d = new Date('2026-12-02T00:00:00Z'); d.getTime() <= new Date('2027-12-31T00:00:00Z').getTime(); d = new Date(d.getTime() + 864e5)) {
    plannedMornings.push(nextFreeSlot('morning', [], new Date(d.getTime() - 3600e3)));
  }
  assert.equal(phTime(nextFreeSlot('morning', plannedMornings, ph('2026-12-01T09:30:00'))), '2028-01-01 08:00');
});

test('two concurrent flushes claiming the same free slot: exactly one wins it, the other takes the next', async () => {
  // The database's one-post-per-slot UNIQUE index, as a shared set: the second write to an instant is refused.
  const held = new Set<number>();
  const tryClaim = async (slot: Date) => {
    await new Promise((r) => setTimeout(r, 1)); // let the two runners interleave
    if (held.has(slot.getTime())) return 'taken' as const;
    held.add(slot.getTime());
    return 'ok' as const;
  };
  const floor = ph('2026-12-01T09:00:00');
  // Each runner read the queue before the other wrote, so both start from the same (empty) view.
  const [a, b] = await Promise.all([
    claimFreeSlot('afternoon', [], floor, tryClaim),
    claimFreeSlot('afternoon', [], floor, tryClaim),
  ]);
  assert.deepEqual([phTime(a!), phTime(b!)].sort(), ['2026-12-01 14:00', '2026-12-02 14:00']);
  assert.equal(held.size, 2, 'one post per slot');
});

test('a claim that fails for another reason gives up instead of walking the calendar', async () => {
  let calls = 0;
  const got = await claimFreeSlot('afternoon', [], ph('2026-12-01T09:00:00'), async () => {
    calls += 1;
    return 'error';
  });
  assert.equal(got, null);
  assert.equal(calls, 1);
});

// ── The 29 Nov 2026 catch-up (owner: "we can have 6 posts today. so everything goes in sync") ──────────────────────
// Sabotage (measured): deleting the '2026-11-29' row of CATCH_UP_DAYS turns "a catch-up hour publishes" red; dropping
// the `catchUpDayIsFull` check in nextFreeSlot turns "a full catch-up day takes nothing more" red.

test('the catch-up is one dated day: 6 posts on 29 Nov, the daily slots every other day', () => {
  assert.equal(dailyCap('2026-11-29'), 6);
  assert.equal(dailyCap('2026-11-28'), 7);
  assert.equal(dailyCap('2026-11-30'), 7);
  assert.equal(dailyCap('2027-11-29'), 7, 'the exception never matches again');
  assert.equal(CATCH_UP_MIN_GAP_MS, 3600e3);
  assert.equal(catchUpDay('2026-11-30'), null);
});

test('a catch-up hour is a whole Manila hour on 29 Nov only, and the day boundary falls at midnight Manila', () => {
  assert.equal(isCatchUpInstant(ph('2026-11-29T10:00:00')), true);
  assert.equal(isCatchUpInstant(ph('2026-11-29T08:00:00')), true);
  assert.equal(isCatchUpInstant(ph('2026-11-29T22:00:00')), true);
  assert.equal(isCatchUpInstant(ph('2026-11-29T23:00:00')), false, 'after the last posting hour');
  assert.equal(isCatchUpInstant(ph('2026-11-29T07:00:00')), false, 'before the first posting hour');
  assert.equal(isCatchUpInstant(ph('2026-11-29T10:30:00')), false, 'not a whole hour');
  assert.equal(isCatchUpInstant(ph('2026-11-28T23:00:00')), false, 'the day before');
  assert.equal(isCatchUpInstant(ph('2026-11-30T10:00:00')), false, 'the day after');
  assert.equal(phDayKey(ph('2026-11-29T00:00:00')), '2026-11-29');
  assert.equal(phDayKey(ph('2026-11-28T23:59:59')), '2026-11-28');
});

test('a slotted row on a catch-up hour publishes in that hour; the same hour a day either side is re-slotted', () => {
  const lib = { slot: 'morning', source_type: 'library' };
  const at29 = { ...lib, scheduled_for: ph('2026-11-29T12:00:00').toISOString() };
  assert.equal(slotVerdict(at29, ph('2026-11-29T11:00:00')), 'wait');
  assert.equal(slotVerdict(at29, ph('2026-11-29T12:10:00')), 'publish');
  assert.equal(slotVerdict(at29, ph('2026-11-29T13:00:00')), 'reslot');
  const at28 = { ...lib, scheduled_for: ph('2026-11-28T12:00:00').toISOString() };
  assert.equal(slotVerdict(at28, ph('2026-11-28T12:10:00')), 'reslot');
  const at30 = { ...lib, scheduled_for: ph('2026-11-30T12:00:00').toISOString() };
  assert.equal(slotVerdict(at30, ph('2026-11-30T12:10:00')), 'reslot');
  // An unslotted row and a holiday row get no catch-up hour (11:00 is a catch-up hour, not a daily slot).
  assert.equal(slotVerdict({ slot: null, scheduled_for: ph('2026-11-29T11:00:00').toISOString() }, ph('2026-11-29T11:10:00')), 'reslot');
  assert.equal(slotVerdict({ slot: 'holiday', scheduled_for: ph('2026-11-29T10:00:00').toISOString() }, ph('2026-11-29T10:10:00')), 'reslot');
  // The ordinary slots still work on the catch-up day.
  assert.equal(slotVerdict({ slot: 'afternoon', scheduled_for: ph('2026-11-29T14:00:00').toISOString() }, ph('2026-11-29T14:05:00')), 'publish');
});

test('a full catch-up day takes nothing more; an ordinary day is unchanged', () => {
  const six = ['08', '10', '12', '14', '16', '20'].map((h) => ph(`2026-11-29T${h}:00:00`));
  assert.equal(phTime(nextFreeSlot('evening', six.slice(0, 5), ph('2026-11-29T09:00:00'))), '2026-11-29 20:00');
  assert.equal(phTime(nextFreeSlot('evening', six.slice(0, 5).concat(ph('2026-11-29T21:00:00')), ph('2026-11-29T09:00:00'))), '2026-11-30 20:00');
  assert.equal(phTime(nextFreeSlot('afternoon', six, ph('2026-11-29T09:00:00'))), '2026-11-30 14:00');
  assert.equal(phTime(postNowSlot(six.filter((d) => d.getUTCHours() !== 0), ph('2026-11-29T08:20:00')).at), '2026-11-29 08:00');
  // On 30 Nov: the daily slots, one post each.
  assert.equal(phTime(nextFreeSlot('afternoon', [ph('2026-11-30T08:00:00')], ph('2026-11-30T07:00:00'))), '2026-11-30 14:00');
});
