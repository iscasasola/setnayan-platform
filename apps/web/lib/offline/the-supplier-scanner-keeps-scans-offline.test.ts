/**
 * GUARD — the supplier's claim scanner (the one a supplier hands an item out with: a souvenir, a drink, a print) keeps a
 * scan made with no signal, on the SHIPPED offline daemon, and never loses one silently (owner 2026-10-28 EV3: "scans …
 * QUEUE offline and sync later; double claims surfaced, never lost"; 2026-11-23: "Scanner … must work offline: the
 * app does not function without it").
 *
 * Until 7 Dec 2026 the scanner said "No signal · Nothing was recorded" and dropped the scan, and its page
 * (`?view=scanner`) was not one the phone saved — so at a no-signal venue it neither opened nor kept anything.
 *
 * Source half: the scanner reaches the queue only through `lib/offline/supplier-scan-queue.ts` (the Check-in desk's
 * shape), which writes with `enqueueOfflineItem('supplier_scan', …)` and sends with `triggerSyncNow()`; the daemon routes
 * the store to its handler and tells it when it gives an item up; the Scanner view is a saved-copy shape in BOTH copies.
 * Behaviour half: the handler's endings run here against a stand-in action and localStorage.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { SERVICE_CODES } from './types';
import { isOfflineCopyPath } from '@/lib/offline-copy-addresses';
import { supplierOfflinePaths } from '@/lib/offline-copies';
import { scanAnswerWords } from '@/lib/supplier-scan';

const root = path.join(import.meta.dirname, '..', '..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
const SCANNER = 'app/vendor-dashboard/on-the-day/live/[eventId]/_components/supplier-scan/supplier-scanner.tsx';

test('a no-signal scan is KEPT through the daemon-backed queue, not refused', () => {
  const scanner = stripComments(read(SCANNER));
  assert.match(scanner, /import\('@\/lib\/offline\/supplier-scan-queue'\)/, 'the scanner no longer loads the daemon-backed queue');
  assert.match(scanner, /queueSupplierScan\(/, 'a no-signal scan is no longer kept');
  for (const own of [/indexedDB/, /localStorage/, /sessionStorage/, /idb-keyval/, /caches\./]) {
    assert.doesNotMatch(scanner, own, `the scanner keeps scans itself (${own}) — a second queue beside the daemon`);
  }
  // The scanner sends what it kept when the signal returns.
  assert.match(scanner, /addEventListener\('online'/, 'kept scans are no longer sent when the signal returns');
  const queue = stripComments(read('lib/offline/supplier-scan-queue.ts'));
  assert.match(queue, /enqueueOfflineItem\('supplier_scan'/, 'a scan is no longer written to the daemon’s supplier_scan store');
  assert.match(queue, /triggerSyncNow\(\)/, 'kept scans are no longer sent by the daemon');
  assert.doesNotMatch(queue, /indexedDB\.open|new IDBFactory/, 'supplier-scan-queue.ts opened its own database');
});

test('the daemon routes the supplier_scan store to its handler, and leaves a note when it gives an item up', () => {
  assert.ok(SERVICE_CODES.includes('supplier_scan'), 'supplier_scan is not one of the daemon’s queues');
  const daemon = stripComments(read('lib/offline/sync-daemon.ts'));
  assert.match(daemon, /supplier_scan:\s*syncOneSupplierScan/, 'the daemon has no handler for supplier_scan');
  assert.match(daemon, /supplier_scan:\s*supplierScanGaveUp/, 'an evicted scan would vanish without a note');
});

test('the Scanner view opens with no signal — a saved-copy shape in the app AND in sw.js', () => {
  const E = 'S89E-ABCDEFGHJK';
  const scannerPage = `/vendor-dashboard/on-the-day/live/${E}?view=scanner`;
  assert.ok(isOfflineCopyPath(scannerPage), 'the Scanner view is not a page the phone keeps');
  assert.ok(supplierOfflinePaths(E, { checkin: false }).includes(scannerPage), 'the supplier’s save does not ask for the Scanner view');
  assert.ok(!supplierOfflinePaths(E, { checkin: false, liveToday: false }).includes(scannerPage), 'the Scanner view is asked for before the day it can open');
  assert.match(read('public/sw.js'), /on-the-day\\\/live\\\/\(\[A-Za-z0-9-\]\{8,64\}\)\\\?view=scanner\$\//, 'sw.js does not keep the Scanner view');
});

test('the result line says the scan was kept — and a repeat on this phone says so', () => {
  assert.match(scanAnswerWords({ outcome: 'kept', waiting: 1 }).title, /Saved on this phone/);
  assert.match(scanAnswerWords({ outcome: 'kept', waiting: 3 }).line ?? '', /3 waiting/);
  assert.match(scanAnswerWords({ outcome: 'kept_again' }).title, /Already saved on this phone/);
});

test('sending: a recorded scan leaves; already / not a guest / refused each leave a note; no signal stays', async () => {
  const store = new Map<string, string>();
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };
  let next: unknown = null;
  const send = async () => {
    if (next instanceof Error) throw next;
    return { op: 'claim', result: next };
  };
  try {
    const h = await import('./service-handlers/supplier-scan-handler');
    const item = (id: string, viewer = 'ana') => ({
      item_id: id,
      event_id: 'E1',
      queued_at: '2026-12-07T06:00:00.000Z',
      retry_count: 0,
      payload: { viewer, coverageId: 7, service: 'Souvenirs', token: 'a'.repeat(32), via: 'qr', scannedAt: '2026-12-07T06:00:00.000Z' },
    });

    h.setSupplierScanViewer('ben');
    next = { outcome: 'claimed', number: 1, claimed: 1, total: 10 };
    assert.equal((await h.syncOneWith(item('i0'), send)).ok, false, 'another account’s scan was sent');

    h.setSupplierScanViewer('ana');
    assert.deepEqual(await h.syncOneWith(item('i1'), send), { ok: true });
    assert.equal(h.readSupplierScanNotes('ana', 'E1').length, 0, 'a recorded scan left a note');

    next = { outcome: 'already', number: 17, name: null };
    assert.deepEqual(await h.syncOneWith(item('i2'), send), { ok: true });
    next = { outcome: 'not_guest' };
    assert.deepEqual(await h.syncOneWith(item('i3'), send), { ok: true });
    next = { outcome: 'refused', message: 'This service’s scanner is off.' };
    assert.deepEqual(await h.syncOneWith(item('i4'), send), { ok: true });
    const notes = h.readSupplierScanNotes('ana', 'E1');
    assert.deepEqual(notes.map((n) => n.kind), ['already', 'refused', 'refused']);
    assert.match(notes[0]!.detail, /already claimed · #0017/);
    assert.match(notes[1]!.detail, /not a guest of this event/);
    for (const n of notes) assert.doesNotMatch(JSON.stringify(n), /a{32}/, 'a note kept the guest’s code');

    next = new Error('Failed to fetch');
    assert.equal((await h.syncOneWith(item('i5'), send)).ok, false, 'a scan that did not get through was dropped');

    h.noteGaveUp(item('i6'));
    assert.equal(h.readSupplierScanNotes('ana', 'E1').at(-1)?.kind, 'gave-up', 'a scan the daemon gave up on vanished');

    h.dismissSupplierScanNote('ana', 'i2');
    assert.equal(h.readSupplierScanNotes('ana', 'E1').some((n) => n.itemId === 'i2'), false);
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
});
