/**
 * A save on the shop's days and waiting list says what was really written, and who may (2027-01-01).
 *
 * The schedules, how many a day, how far away and the waiting list's settings are the owner's rows; the days not
 * available and the waiting list's clients are also a Shop Manager's. Another person's update changes no row and gives
 * no error, so each save asks first and counts what came back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { datesRefusal } from './dates-notices';

const src = readFileSync('app/vendor-dashboard/calendar/actions.ts', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const body = (name: string) => {
  const from = src.indexOf(`async function ${name}(`);
  assert.ok(from > 0, `${name} is gone`);
  return src.slice(from, src.indexOf('\n}\n', from));
};

test('the owner’s rows are asked for before anything is written', () => {
  for (const n of ['updateWaitlistSettings', 'updatePoolCapacity', 'saveBookingWindow', 'reassignCategoryPool', 'createCalendar', 'editCalendar']) {
    assert.match(body(n), /await requireShopOwner\(formData\)/, n);
  }
  assert.match(body('requireShopOwner'), /profile\.user_id !== shop\.user\.id\) backToCalendar\(formData, 'owner_only'\)/);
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
  for (const n of ['updateWaitlistSettings', 'updatePoolCapacity', 'editCalendar']) assert.match(body(n), /\|\| !saved\?\.length\) backToCalendar\(formData, 'save_failed'\)/, n);
});

test('a picked client is told only after their row is stamped', () => {
  const pick = body('pickWaitlistCouple');
  const stamped = pick.indexOf("!stamped?.length) backToCalendar(formData, 'save_failed')");
  assert.ok(stamped > 0 && stamped < pick.indexOf('emitNotification('), 'the notice waits for the row');
  assert.match(pick, /\.eq\('vendor_profile_id', vp\)\s*\.in\('status', \['pending', 'notified'\]\)\s*\.is\('accepted_at', null\)\s*\.select\('waitlist_id'\)/);
  assert.match(pick, /if \(nextErr\)/, 'the row is read by the shop’s own session first');
});

test('both answers read as not saved, and name who can', () => {
  assert.equal(datesRefusal('owner_only'), 'Only the shop’s owner can change this. Nothing was saved.');
  assert.equal(datesRefusal('managers_only'), 'The shop’s owner or a Shop Manager does this. Nothing was saved.');
});

test('Clients settings and the month draw no control for who sets no days', () => {
  const gear = readFileSync('app/vendor-dashboard/customers/_components/customers-settings-body.tsx', 'utf8');
  assert.match(gear, /\{manages \? <DaysSettings/);
  assert.match(gear, /\{manages \? daysTools : null\}/);
  assert.match(readFileSync('app/vendor-dashboard/customers/page.tsx', 'utf8'), /dayActions: setsDays \? monthPart\.month\.dayActions : null/);
});
