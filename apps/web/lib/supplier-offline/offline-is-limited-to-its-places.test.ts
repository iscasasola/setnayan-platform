/**
 * 📶 SUPPLIER OFFLINE STAYS IN ITS PLACES, BEHIND ITS SWITCH (owner 24 Nov: offline is LIMITED to 5 places, read-only
 * elsewhere, staged; restated 6 Dec, specs DECISION_LOG 63ce4ef9: the phone part "must not switch it on for everyone").
 *
 * Fails if:
 *   1 · the place rule keeps a change anywhere but at an expo (this member's own live hold covers today) or on an event
 *       day (the shop has a booked event today);
 *   2 · the switch reads ON when unset, or stops reading through the shared parser;
 *   3 · a door that keeps work on the phone (`queueSupplierAction`, `makeOfflineQr`) asks the switch and the place
 *       AFTER it keeps or signs anything — or a door that readies the phone (`ensurePhoneKey`, `claimDates`) skips the
 *       switch;
 *   4 · anything but `lib/offline/supplier-queue.ts` writes the supplier queue (a second door would skip the rule).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { manilaToday, OFFLINE_ONLY_IN_ITS_PLACES, supplierOfflinePlace, supplierOfflineSwitchOn } from './places';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

const ME = 'member-1';
const MATE = 'member-2';

test('1 · offline is kept only at an expo (my own hold today) or on an event day', () => {
  const today = '2026-12-12';
  const empty = { holds: [], bookedDays: [] };
  assert.equal(supplierOfflinePlace(ME, today, empty), null, 'an ordinary day kept offline work');
  assert.equal(supplierOfflinePlace(ME, today, null), null, 'no saved copy kept offline work');

  assert.equal(supplierOfflinePlace(ME, today, { holds: [{ memberUserId: ME, start: '2026-12-11', end: '2026-12-13' }], bookedDays: [] }), 'expo');
  assert.equal(supplierOfflinePlace(ME, today, { holds: [{ memberUserId: ME, start: today, end: today }], bookedDays: [] }), 'expo', 'a one-day expo');
  assert.equal(
    supplierOfflinePlace(ME, today, { holds: [{ memberUserId: MATE, start: '2026-12-11', end: '2026-12-13' }], bookedDays: [] }),
    null,
    'a teammate’s expo made this member’s day an expo',
  );
  assert.equal(supplierOfflinePlace(ME, today, { holds: [{ memberUserId: ME, start: '2026-12-13', end: '2026-12-14' }], bookedDays: [] }), null, 'an expo that has not started');
  assert.equal(supplierOfflinePlace(ME, today, { holds: [{ memberUserId: ME, start: '2026-12-10', end: '2026-12-11' }], bookedDays: [] }), null, 'an expo that has ended');

  assert.equal(supplierOfflinePlace(ME, today, { holds: [], bookedDays: ['2026-12-01', today] }), 'event_day');
  assert.equal(supplierOfflinePlace(ME, today, { holds: [], bookedDays: ['2026-12-13'] }), null, 'tomorrow’s event made today an event day');

  assert.equal(supplierOfflinePlace('', today, { holds: [], bookedDays: [today] }), null, 'no member');
  assert.equal(supplierOfflinePlace(ME, 'not-a-day', { holds: [], bookedDays: ['not-a-day'] }), null, 'a malformed day');
});

test('1b · today is the Manila day', () => {
  assert.equal(manilaToday(new Date('2026-12-11T16:30:00Z')), '2026-12-12', 'past midnight in Manila is still yesterday');
  assert.equal(manilaToday(new Date('2026-12-11T15:59:00Z')), '2026-12-11');
});

test('2 · the switch is OFF unless set, and reads through the shared parser', () => {
  const was = process.env.NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED;
  try {
    delete process.env.NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED;
    assert.equal(supplierOfflineSwitchOn(), false, 'unset turned supplier offline on');
    process.env.NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED = 'false';
    assert.equal(supplierOfflineSwitchOn(), false);
    process.env.NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED = ' TRUE ';
    assert.equal(supplierOfflineSwitchOn(), true, 'the shared parser is not used');
  } finally {
    if (was === undefined) delete process.env.NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED;
    else process.env.NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED = was;
  }
  assert.match(stripComments(read('lib/supplier-offline/places.ts')), /envFlagEnabled\(process\.env\.NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED\)/);
  assert.match(OFFLINE_ONLY_IN_ITS_PLACES, /^This needs internet\./, 'the refusal stopped reading as the R15 "needs internet"');
});

/** The body of one exported function in the queue (comments removed). */
function bodyOf(src: string, name: string): string {
  const start = src.indexOf(`export async function ${name}(`);
  assert.ok(start > -1, `${name} is gone from the queue`);
  const next = src.indexOf('\nexport ', start + 1);
  return src.slice(start, next === -1 ? undefined : next);
}

test('3 · every door that keeps or readies offline work asks first', () => {
  const queue = stripComments(read('lib/offline/supplier-queue.ts'));
  const GATE = /if \(!supplierOfflineSwitchOn\(\) \|\| !supplierOfflinePlace\(input\.member, manilaToday\(\), input\.where\)\)/;

  const keep = bodyOf(queue, 'queueSupplierAction');
  const asked = keep.search(GATE);
  assert.ok(asked > -1, 'queueSupplierAction keeps work without asking the switch and the place');
  assert.ok(asked < keep.indexOf('enqueueOfflineItem('), 'queueSupplierAction keeps work before it asks');
  assert.ok(asked < keep.indexOf('registerSyncDaemon('), 'queueSupplierAction arms the sync before it asks');

  const qr = bodyOf(queue, 'makeOfflineQr');
  const qrAsked = qr.search(GATE);
  assert.ok(qrAsked > -1 && qrAsked < qr.indexOf('signOfflineQr('), 'an offline QR is signed before the switch and the place are asked');
  for (const call of qr.match(/queueSupplierAction\(\{[\s\S]*?\}\);/g) ?? []) {
    assert.match(call, /where: input\.where/, 'an offline QR keeps its copy without saying where');
  }

  for (const name of ['ensurePhoneKey', 'claimDates']) {
    const body = bodyOf(queue, name);
    const gate = body.indexOf('if (!supplierOfflineSwitchOn()) return null;');
    const firstWork = Math.min(...['await ', 'door('].map((w) => body.indexOf(w)).filter((i) => i > -1));
    assert.ok(gate > -1 && gate < firstWork, `${name} readies the phone with the switch off`);
  }
  for (const name of ['reconfirmMoney', 'requeueWith']) {
    assert.match(bodyOf(queue, name), /queueSupplierAction\(\{[^)]*\bwhere\b[^)]*\}\)/, `${name} keeps work without saying where`);
  }
});

test('4 · only the queue writes the supplier store', () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) {
        const src = stripComments(readFileSync(full, 'utf8'));
        // Adding an item is the only way in (the sign-out wipe in `supplier-keys.ts` clears the store; it adds nothing).
        if (/enqueueOfflineItem\(\s*['"]supplier['"]/.test(src)) offenders.push(relative(WEB, full));
      }
    }
  };
  for (const root of ['app', 'components', 'lib']) walk(join(WEB, root));
  assert.deepEqual(offenders, ['lib/offline/supplier-queue.ts'], 'a second door writes the supplier queue');
});
