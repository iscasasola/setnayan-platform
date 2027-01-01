/**
 * A save on the shop's days and waiting list says what was really written, and who may (2027-01-01).
 *
 * They are the owner's and a Shop Manager's to set. Another person's update changes no row and gives no error, so each
 * save asks first and counts what came back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from '@/lib/strip-comments';
import { datesRefusal } from './dates-notices';

const src = stripComments(readFileSync('app/vendor-dashboard/calendar/actions.ts', 'utf8'));
const body = (name: string) => {
  const from = src.indexOf(`async function ${name}(`);
  assert.ok(from > 0, `${name} is gone`);
  return src.slice(from, src.indexOf('\n}\n', from));
};

test('the shop’s numbers and schedules: the owner or a Shop Manager', () => {
  for (const n of ['updateWaitlistSettings', 'updatePoolCapacity', 'saveBookingWindow', 'reassignCategoryPool', 'createCalendar', 'editCalendar']) {
    assert.match(body(n), /await requireShopDays\(formData\)/, n);
  }
  assert.match(body('requireShopDays'), /await requireShopManager\(formData\)/);
});

test('the four settings of the shop’s row go through the one function that writes them', () => {
  const save = body('saveBookingRules');
  assert.match(save, /rpc\('set_shop_booking_rules', \{ p_vendor_profile_id: vendorProfileId, p_changes: changes \}\)/);
  assert.match(save, /saved: data === true/, 'false is not a save');
  assert.match(save, /error\.code !== 'PGRST202' && error\.code !== '42883'/, 'the older way only when the function isn’t there');
  for (const n of ['updateWaitlistSettings', 'saveBookingWindow']) {
    assert.match(body(n), /if \(!saved\) backToCalendar\(formData, lost\(error\)\)/, n);
    assert.doesNotMatch(body(n), /\.update\(/, n);
  }
});

test('the days not available and the waiting list’s clients: the owner or a Shop Manager', () => {
  for (const n of ['pickWaitlistCouple', 'setCalendarDayState', 'notifyWaitlistSlot']) assert.match(body(n), /await requireShopManager\(formData\)/, n);
  for (const n of ['addManualBlock', 'removeBlock']) {
    assert.match(body(n), /await requireShopManager\(formData, fail\)/, n);
  }
  const gate = body('requireShopManager');
  assert.match(gate, /if \(!standing\) return fail\('save_failed'\)/, 'a role not read stops the save');
  assert.match(gate, /!canManageVendor\(standing\.role\)\) return fail\('managers_only'\)/);
});

test('a save is said only when a row came back', () => {
  for (const n of ['updatePoolCapacity', 'editCalendar']) assert.match(body(n), /\|\| !saved\?\.length\) backToCalendar\(formData, lost\(\w+\)\)/, n);
});

test('a picked client: the mark first, then the notice, and the shop reads what happened', () => {
  const pick = body('pickWaitlistCouple');
  const at = (x: string) => {
    const i = pick.indexOf(x);
    assert.ok(i > 0, x);
    return i;
  };
  assert.ok(at("if (!stamped?.length) backToCalendar(formData, 'waitlist_taken')") < at('emitNotification('), 'the notice waits for the row');
  assert.match(pick, /\.eq\('waitlist_id', picked\.waitlist_id\)\s*\.eq\('vendor_profile_id', vp\)\s*\.in\('status', \['pending', 'notified'\]\)\s*\.is\('accepted_at', null\)\s*\.select\('waitlist_id'\)/);
  assert.match(pick, /onRow: \(\) => \{\s*told = true;/);
  assert.match(pick, /told \? 'waitlist_picked' : 'waitlist_picked_untold'/);
  // The next client is read before the count, so the number holds when two people press at once (the note in the action).
  assert.ok(at(".order('created_at', { ascending: true })") < at("count: 'exact', head: true"), 'read the client, then count');
  assert.ok(at('if (nextErr)') < at('createAdminClient()'), 'the row is read by the shop’s own session first');
});

/** The two presses, step by step, in every order: one row is marked once, and the shop's number is never passed. */
test('two presses at once make one pick, in every order of their steps', () => {
  const orders: number[][] = [];
  const walk = (o: number[], a: number, b: number): void => {
    if (a + b === 0) orders.push(o);
    if (a > 0) walk([...o, 0], a - 1, b);
    if (b > 0) walk([...o, 1], a, b - 1);
  };
  walk([], 3, 3);
  for (const cap of [1, 2]) {
    for (const order of orders) {
      const rows = [{ marked: 0 }, { marked: 0 }, { marked: 0 }];
      const press = [0, 1].map(() => ({ step: 0, row: -1, full: false }));
      for (const who of order) {
        const p = press[who]!;
        if (p.step === 0) p.row = rows.findIndex((r) => r.marked === 0);
        else if (p.step === 1) p.full = rows.filter((r) => r.marked > 0).length >= cap;
        else if (!p.full && rows[p.row]!.marked === 0) rows[p.row]!.marked += 1;
        p.step += 1;
      }
      const marked = rows.filter((r) => r.marked > 0).length;
      assert.ok(marked >= 1 && marked <= cap, `${order.join('')} with ${cap}: ${marked}`);
      assert.ok(rows.every((r) => r.marked <= 1));
    }
  }
});

test('both answers read as not saved, and name who can', () => {
  assert.equal(datesRefusal('owner_only'), 'Only the shop’s owner can change this. Nothing was saved.');
  assert.equal(datesRefusal('managers_only'), 'The shop’s owner or a Shop Manager does this. Nothing was saved.');
  assert.ok(datesRefusal('waitlist_taken'));
  assert.equal(datesRefusal('waitlist_picked_untold'), null, 'it was picked');
});

test('Clients settings and the month draw no control for who sets no days', () => {
  const gear = readFileSync('app/vendor-dashboard/customers/_components/customers-settings-body.tsx', 'utf8');
  assert.match(gear, /\{manages \? <DaysSettings/);
  assert.match(gear, /\{manages \? daysTools : null\}/);
  assert.match(readFileSync('app/vendor-dashboard/customers/page.tsx', 'utf8'), /dayActions: setsDays \? monthPart\.month\.dayActions : null/);
});
