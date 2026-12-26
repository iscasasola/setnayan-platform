/**
 * 📶 A SAVED PAGE NEVER RELOADS ITSELF (27 Dec 2026).
 *
 * In the lab: an Event Hub opened once with signal, then with none. One small file the page asks for late was not on the
 * phone; the error screen took it for a new build and reloaded; the saved page drew, cleared the "already reloaded" mark
 * and missed the same file — about nine times a second.
 *
 * Held here: no reload for a missing file while there is no signal · with signal one per page and build, a mark the page's
 * own drawing cannot clear · then plain words and a button · and a piece the page is whole without never takes it down.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MISSING_FILE_WORDS, STALE_RELOAD_KEY, missingFileState, recoverStaleTab, reloadForStaleBundle } from './stale-bundle';
import { stripComments } from './strip-comments';
import { whenItLoads } from './when-it-loads';

const chunk = () => Object.assign(new Error('Loading chunk 14723 failed.'), { name: 'ChunkLoadError' });
const read = (f: string) => stripComments(readFileSync(join(import.meta.dirname, '..', f), 'utf8'));

/** A phone: its storage, whether it has a signal, whether the page on screen is the saved copy. */
function phone(o: { online?: boolean; copy?: boolean } = {}) {
  const store = new Map<string, string>();
  const online: Array<() => void> = [];
  let reloads = 0;
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { window: g.window, document: g.document, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') };
  const nav = { onLine: o.online ?? true };
  const dataset: Record<string, string> = o.copy ? { snSavedCopy: '1' } : {};
  g.window = {
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    location: { pathname: '/ana-ben/seat', reload: () => void (reloads += 1) },
    addEventListener: (t: string, fn: () => void) => void (t === 'online' && online.push(fn)),
  };
  g.document = { documentElement: { dataset } };
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  return {
    store,
    reloads: () => reloads,
    signalBack: () => {
      nav.onLine = true;
      for (const fn of online.splice(0)) fn();
    },
    /** What `DeferredObservability` does each time a page has drawn. */
    drawn: () => store.delete(STALE_RELOAD_KEY),
    done: () => {
      g.window = before.window;
      g.document = before.document;
      if (before.navigator) Object.defineProperty(globalThis, 'navigator', before.navigator);
      else delete g.navigator;
    },
  };
}

test('no signal: never reloaded, however often the page draws and fails — one reload when the signal is back', () => {
  const p = phone({ online: false, copy: true });
  try {
    for (let i = 0; i < 20; i += 1) {
      assert.equal(recoverStaleTab(chunk()), true);
      p.drawn();
    }
    assert.equal(p.reloads(), 0);
    assert.equal(missingFileState(chunk()), 'no-signal');
    p.signalBack();
    assert.equal(p.reloads(), 1, 'twenty failures waited: one reload');
  } finally {
    p.done();
  }
});

test('the saved copy opened on a dead network that still says "connected" is no signal too', () => {
  const p = phone({ online: true, copy: true });
  try {
    recoverStaleTab(chunk());
    assert.equal(p.reloads(), 0);
    assert.equal(missingFileState(chunk()), 'no-signal');
  } finally {
    p.done();
  }
});

test('with signal: one reload for this page and build, though the page draws in between — then the words and a button', () => {
  const p = phone();
  try {
    assert.equal(recoverStaleTab(chunk()), true);
    p.drawn();
    assert.equal(recoverStaleTab(chunk()), false, 'the page drew, cleared the mark and would have looped');
    assert.equal(p.reloads(), 1);
    assert.equal(missingFileState(chunk()), 'load-again');
  } finally {
    p.done();
  }
});

test('a later build gets its own reload, and so does another page', () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  let reloads = 0;
  const go = (build: string, path: string) => {
    store.delete(STALE_RELOAD_KEY);
    return reloadForStaleBundle(storage, () => void (reloads += 1), build, { path, signal: true, whenSignal: () => {} });
  };
  assert.deepEqual([go('a', '/x'), go('a', '/x'), go('b', '/x'), go('b', '/y'), go('b', '/y')], [true, false, true, true, false]);
  assert.equal(reloads, 3);
});

test('a real crash is still a crash', () => {
  assert.equal(missingFileState(new Error('boom')), null);
  assert.equal(missingFileState(null), null);
});

test('the screens a saved page can fall to say it in plain words, and their button loads the page', () => {
  for (const f of ['app/[slug]/error.tsx', 'app/error.tsx', 'app/global-error.tsx', 'app/vendor-dashboard/error.tsx']) {
    const src = read(f);
    assert.match(src, /const missing = missingFileState\(error\);/, f);
    assert.match(src, /MISSING_FILE_WORDS\[missing\]/, f);
    for (const w of ['title', 'body', 'button']) assert.match(src, new RegExp(`words\\.${w}`), `${f}: ${w}`);
    assert.match(src, /window\.location\.reload\(\)/, f);
  }
  // The invitation's own retry asks the server again, which with no signal ends in a reload: not for a missing file.
  assert.match(read('app/[slug]/error.tsx'), /autoDecided\.current = true;\s*if \(missing\) return;/);
  assert.match(MISSING_FILE_WORDS['no-signal'].title, /No signal/);
});

test('a piece the page is whole without never takes it down: it waits for the signal, or the page goes without', async () => {
  const Extra = () => null;
  let asked = 0;
  const load = (failures: number) => async () => {
    asked += 1;
    if (asked <= failures) throw chunk();
    return Extra;
  };
  const p = phone({ online: false });
  try {
    let back: () => void = () => {};
    const waiting = whenItLoads(load(1), { signalBack: () => new Promise<void>((r) => (back = r)) });
    let settled = false;
    void waiting.then(() => (settled = true));
    await new Promise((r) => setImmediate(r));
    assert.equal(settled, false, 'with no signal it waits — it neither throws nor gives up');
    back();
    assert.equal(await waiting, Extra);
    asked = 0;
    const gone = await whenItLoads(load(9), { signalBack: async () => {} });
    assert.equal((gone as () => null)(), null);
    asked = 0;
    const Place = () => null;
    assert.equal(await whenItLoads(load(9), { instead: Place }), Place, 'its own place is filled at once');
    assert.equal(asked, 1);
    await assert.rejects(whenItLoads(async () => Promise.reject(new Error('a real bug'))), /a real bug/);
  } finally {
    p.done();
  }
});

test('every piece loaded after the page app-wide goes through it', () => {
  const src = read('app/providers.tsx');
  const all = src.match(/dynamic\(\(\) =>/g) ?? [];
  const safe = src.match(/dynamic\(\(\) => whenItLoads\(/g) ?? [];
  assert.ok(all.length >= 2);
  assert.equal(safe.length, all.length, 'an app-wide piece can take a saved page down when its file is not on the phone');
  assert.match(read('app/_components/back-during-a-save.tsx'), /import\('@\/lib\/back-during-a-save'\)[\s\S]*\}\)\.catch\(/);
});
