/**
 * 📊 A USAGE-FACT POST STATES ONLY REAL, ROUNDED FACTS, AND CODE CHECKS EVERY DRAFT (owner, 30 Nov 2026: "posts that
 * boosts true facts of the effectiveness of the platform" · "post can repeat but executed differently, so we will
 * always have something to share" · "Scheduled 7 days ahead").
 *
 * Sabotage (measured):
 *   • `postableUsageFacts` passing the raw count → "counts are round totals" goes red;
 *   • `checkUsageDraft` skipping the number scan → "an invented number is refused" goes red;
 *   • `pickUsageFact` returning the first fact always → "rotation" goes red;
 *   • `pickUsageSlot` taking a held 12:00 → "its own 12:00 only" goes red.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { featurePage } from '@/lib/feature-pages';
import { slotInstant } from '@/lib/social/governor';
import {
  USAGE_ANGLES,
  allowedNumbers,
  angleFor,
  buildUsagePrompt,
  checkUsageDraft,
  factIdOfRef,
  isoWeekKey,
  parseUsageDraft,
  parseUsageFacts,
  pickUsageFact,
  pickUsageSlot,
  postableUsageFacts,
  usageAllowedPaths,
  USAGE_SLOT,
  usageSourceRef,
  weekOfRef,
  type PostableFact,
} from './usage-facts';

/** The prod read of 30 Nov 2026 (test, sample and internal data left out). */
const PROD_30_NOV = {
  events_created: 26,
  events_new_30d: 16,
  event_kinds: ['anniversary', 'birthday', 'date', 'debut', 'simple_event', 'wedding'],
  vendors_verified: 2,
  users_joined: 34,
  guests_invited: 31,
  checklist_items: 342,
  checklist_done: null,
  checklist_events: 11,
  schedule_moments: 127,
  schedule_events: 11,
  supplier_chat_events: 11,
  supplier_reply_threads: 9,
  supplier_reply_median_minutes: 2.1,
  papic_photos: 11,
  papic_events: 4,
  seated_guests: 0,
  guests_checked_in: 0,
};

const facts = parseUsageFacts(PROD_30_NOV);
const postable = postableUsageFacts(facts, null);
const byId = (id: string) => postable.find((f) => f.id === id);

test('counts are round totals from the ladder; below 10 and unread facts are never offered', () => {
  assert.equal(byId('events_created')?.shown, '25+');
  assert.equal(byId('checklist_items')?.shown, '250+');
  assert.equal(byId('schedule_moments')?.shown, '100+');
  assert.equal(byId('guests_invited')?.shown, '25+');
  assert.equal(byId('vendors_verified'), undefined, '2 suppliers is below the first rung');
  assert.equal(byId('seated_guests'), undefined);
  assert.equal(byId('checklist_done'), undefined, 'an unread fact is null, never 0');
  for (const f of postable) assert.ok(!/\b(26|342|127|31|34)\b/.test(f.shown), `${f.id} leaks a raw count`);
});

test('a median waits for its base; event kinds are named, never counted, and unknown types are dropped', () => {
  assert.equal(byId('supplier_reply_median'), undefined, '9 chats is below the base');
  const big = postableUsageFacts(parseUsageFacts({ ...PROD_30_NOV, supplier_reply_threads: 80 }), null);
  assert.equal(big.find((f) => f.id === 'supplier_reply_median')?.shown, '3 minutes');
  assert.equal(byId('event_kinds')?.shown, 'anniversaries, birthdays, debuts and weddings');
});

test('"in the last 30 days" comes from the snapshot history, rounded the same way', () => {
  const withHistory = postableUsageFacts(facts, { checklist_items: 80, events_created: 20 });
  assert.equal(withHistory.find((f) => f.id === 'checklist_items_30d')?.shown, '250+');
  assert.equal(withHistory.find((f) => f.id === 'events_created_30d'), undefined, 'a growth of 6 is below 10');
});

test('rotation: an untold fact first, then the one told longest ago, so there is always something to share', () => {
  const none = pickUsageFact(postable, []);
  assert.equal(none?.id, postable[0]!.id);
  const allTold = postable.map((f, i) => ({ factId: f.id, createdAt: new Date(Date.UTC(2026, 10, 1 + i)).toISOString() }));
  assert.equal(pickUsageFact(postable, allTold)?.id, postable[0]!.id, 'the oldest comes back');
  const firstRetold = [...allTold, { factId: postable[0]!.id, createdAt: '2026-12-30T00:00:00Z' }];
  assert.equal(pickUsageFact(postable, firstRetold)?.id, postable[1]!.id);
  assert.equal(pickUsageFact([], []), null);
  assert.notEqual(angleFor(0), angleFor(1), 'a repeat takes a new angle');
  assert.equal(angleFor(USAGE_ANGLES.length), angleFor(0));
});

test('source refs: one per (week, fact), and both halves read back', () => {
  const ref = usageSourceRef(isoWeekKey('2026-12-02'), 'checklist_items');
  assert.equal(ref, 'usage:2026-W49:checklist_items');
  assert.equal(factIdOfRef(ref), 'checklist_items');
  assert.equal(weekOfRef(ref), '2026-W49');
  assert.equal(isoWeekKey('2027-01-01'), '2026-W53');
});

test('its own 12:00 only, at or after the 7-day floor, never a taken slot (a holiday greeting holds its own)', () => {
  assert.equal(USAGE_SLOT, 'noon');
  const floor = new Date('2026-12-11T09:00:00+08:00'); // a Friday morning
  assert.equal(pickUsageSlot([], floor)?.toISOString(), slotInstant('2026-12-11', 'noon').toISOString());
  const fri = slotInstant('2026-12-11', 'noon');
  assert.equal(pickUsageSlot([fri], floor)?.toISOString(), slotInstant('2026-12-12', 'noon').toISOString(), 'the next free 12:00');
  const late = new Date('2026-12-11T13:00:00+08:00');
  assert.equal(pickUsageSlot([], late)?.toISOString(), slotInstant('2026-12-12', 'noon').toISOString());
  const christmas = slotInstant('2026-12-25', 'holiday');
  assert.equal(pickUsageSlot([christmas], new Date('2026-12-25T09:00:00+08:00'))?.toISOString(), slotInstant('2026-12-26', 'noon').toISOString());
});

const fact = byId('checklist_items')!;
const given: PostableFact[] = [fact];
const paths = usageAllowedPaths();
const GOOD = {
  title: 'The notebook, retired',
  body: [
    'The planner’s notebook. The group chat. A screenshot of a list from years ago. ⤵',
    '',
    'Hosts on Setnayan have already written 250+ checklist items into their events, ticked off one by one in one place.',
    '',
    'Every task sits with the event it belongs to, next to the guests and the suppliers.',
    '',
    'What’s the one task you always forget until the last week?',
    '',
    'Try it: start your checklist at setnayan.com.',
  ].join('\n'),
};

test('a draft in the library voice that keeps every rule passes', () => {
  assert.deepEqual(checkUsageDraft(GOOD, { fact, given, allowedPaths: paths, earlier: [] }), []);
});

test('an invented number, a price, a banned word, an unknown link or a near-copy is refused', () => {
  const check = (body: string, earlier: string[] = []) =>
    checkUsageDraft({ title: GOOD.title, body }, { fact, given, allowedPaths: paths, earlier });
  assert.ok(check(GOOD.body.replace('250+', '342')).some((r) => r.includes('number it was not given')));
  assert.ok(check(`${GOOD.body}\nOver 90% finish on time.`).some((r) => r.includes('number')));
  assert.ok(check(`${GOOD.body}\nAll for ₱0.`).some((r) => r.includes('money')));
  assert.ok(check(`${GOOD.body}\nPlanning is free.`).some((r) => r.includes('free')));
  assert.ok(check(GOOD.body.replace('suppliers', 'vendors')).some((r) => r.includes('vendor')));
  assert.ok(check(`${GOOD.body}\nThe only app you need.`).some((r) => r.includes('rank')));
  assert.ok(check(`${GOOD.body}\nYour event is safe with us.`).some((r) => r.includes('safety')));
  assert.ok(check(GOOD.body.replace('setnayan.com.', 'setnayan.com/pricing.')).some((r) => r.includes('unknown page')));
  assert.ok(check(GOOD.body.replace('setnayan.com.', 'example.com.')).some((r) => r.includes('outside')));
  assert.ok(check(`Tired of lists?\n${GOOD.body}`).some((r) => r.includes('pain-point')));
  assert.ok(check(GOOD.body.replace('250+', 'many')).some((r) => r.includes('fact as given')));
  assert.ok(check(GOOD.body, [GOOD.body]).some((r) => r.includes('earlier post')), 'a repeat must be told differently');
});

test('the prompt carries the facts exactly as shown, the examples and the earlier posts', () => {
  const p = buildUsagePrompt({
    fact,
    supporting: [],
    examples: [{ title: 'Example', body: 'Example body ⤵' }],
    earlier: ['An earlier post'],
    angle: angleFor(1),
    site: 'https://setnayan.com',
  });
  assert.ok(p.user.includes('"250+"'));
  assert.ok(!p.user.includes('342'), 'the raw count never reaches the model');
  assert.ok(p.user.includes('Example body'));
  assert.ok(p.user.includes('An earlier post'));
  assert.ok(p.system.includes('ONLY numbers'));
  assert.deepEqual([...allowedNumbers(given)], ['250']);
  assert.deepEqual(parseUsageDraft('Here: {"title":"A","body":"B"} done'), { title: 'A', body: 'B' });
  assert.equal(parseUsageDraft('no json'), null);
});

test('every page a usage post may link to is a real page', () => {
  for (const path of paths) {
    if (path === '/') continue;
    const feature = /^\/features\/([a-z0-9-]+)$/.exec(path);
    if (feature) {
      assert.ok(featurePage(feature[1]!), `${path} is not a feature page`);
      continue;
    }
    assert.ok(existsSync(join(process.cwd(), 'app/(shell)', path, 'page.tsx')), `${path} has no page`);
  }
});
