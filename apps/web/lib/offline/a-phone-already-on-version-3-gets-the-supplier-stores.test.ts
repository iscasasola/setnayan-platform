/**
 * 📶 A PHONE ALREADY ON VERSION 3 GETS THE SUPPLIER OFFLINE STORES (merge of #8839 into #8765, 7 Dec 2026).
 *
 * The supplier scanner (#8839, LIVE) took the offline database to version 3 with its `supplier_scan_queue` store. The
 * supplier offline phone part (#8765) was also written as version 3, with different stores. A phone that opened the
 * live scanner already holds version 3, so a second "version 3" never runs the upgrade there: the supplier queue, keys
 * and answers would never be created, and every keep would fail on exactly those phones.
 *
 * Fails if:
 *   1 · the database version is not above the live 3;
 *   2 · opening it on a phone that holds the live version 3 does not create every missing store — or touches a store the
 *       phone already holds (a queued scan must survive the upgrade).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

type FakeStore = { indexes: string[] };

/** A phone holding the LIVE version 3: every queue up to the scanner's, none of the supplier offline stores. */
function phoneOnVersion3() {
  const stores = new Map<string, FakeStore>(
    ['papic', 'panood', 'patiktok', 'camera_bridge', 'live_wall', 'checkin', 'supplier_scan'].map((s) => [`${s}_queue`, { indexes: ['event_id', 'queued_at'] }]),
  );
  const keptScan = stores.get('supplier_scan_queue')!;
  let version = 3;
  let asked: number | undefined;
  const db = {
    objectStoreNames: { contains: (n: string) => stores.has(n) },
    createObjectStore(name: string) {
      assert.ok(!stores.has(name), `the upgrade re-created ${name}, which the phone already holds`);
      const store: FakeStore = { indexes: [] };
      stores.set(name, store);
      return { createIndex: (i: string) => store.indexes.push(i) };
    },
    close() {},
  };
  const indexedDB = {
    open(_name: string, v?: number) {
      asked = v;
      const req: Record<string, unknown> & { onupgradeneeded?: () => void; onsuccess?: () => void } = { result: db };
      setTimeout(() => {
        if (v !== undefined && v > version) {
          req.onupgradeneeded?.();
          version = v;
        }
        req.onsuccess?.();
      }, 0);
      return req;
    },
  };
  return { indexedDB, stores, keptScan, asked: () => asked };
}

test('a phone on the live version 3 is upgraded, gets every supplier store, and keeps its scans', async () => {
  const phone = phoneOnVersion3();
  const g = globalThis as Record<string, unknown>;
  const was = { window: g.window, indexedDB: g.indexedDB };
  g.window = {};
  g.indexedDB = phone.indexedDB;
  try {
    const { openOfflineDB, SUPPLIER_KEYS_STORE, SUPPLIER_OUTCOMES_STORE } = await import('./db');
    await openOfflineDB();
    assert.ok((phone.asked() ?? 0) > 3, `the database still asks for version ${phone.asked()}: a phone on the live 3 never upgrades`);
    for (const name of ['supplier_queue', SUPPLIER_KEYS_STORE, SUPPLIER_OUTCOMES_STORE]) {
      assert.ok(phone.stores.has(name), `a phone on the live version 3 has no ${name}`);
    }
    assert.deepEqual(phone.stores.get('supplier_queue')!.indexes, ['event_id', 'queued_at']);
    assert.equal(phone.stores.get('supplier_scan_queue'), phone.keptScan, 'the scanner’s queue was replaced by the upgrade');
  } finally {
    g.window = was.window;
    g.indexedDB = was.indexedDB;
  }
});
