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

import { aPressMayGo, ourServerAnswered, ourServerAnswers, ourServerMissed, watchSilence, withSignal } from './signal-back';
import { loadedCode, rememberEveryLoadScript } from './loaded-code';
import { MISSING_FILE_WORDS, STALE_RELOAD_KEY, missingFileState, recoverStaleTab, reloadForStaleBundle } from './stale-bundle';
import { stripComments } from './strip-comments';
import { whenItLoads } from './when-it-loads';

const chunk = () => Object.assign(new Error('Loading chunk 14723 failed.'), { name: 'ChunkLoadError' });
const read = (f: string) => stripComments(readFileSync(join(import.meta.dirname, '..', f), 'utf8'));

/** A phone: its storage, whether it has a signal, whether the page on screen is the saved copy. */
function phone(o: { online?: boolean; copy?: boolean } = {}) {
  const store = new Map<string, string>();
  const heard = new Map<string, Set<() => void>>();
  const on = (t: string, fn: () => void) => void (heard.get(t) ?? heard.set(t, new Set()).get(t)!).add(fn);
  const off = (t: string, fn: () => void) => void heard.get(t)?.delete(fn);
  const asked: string[] = [];
  const net = { through: false };
  let reloads = 0;
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { window: g.window, document: g.document, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), fetch: globalThis.fetch, random: Math.random };
  Math.random = () => 0;
  g.fetch = async (u: string) => {
    asked.push(u);
    if (!net.through) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify({ ok: true }));
  };
  const nav = { onLine: o.online ?? true };
  const dataset: Record<string, string> = o.copy ? { snSavedCopy: '1' } : {};
  g.window = {
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    location: { pathname: '/ana-ben/seat', reload: () => void (reloads += 1) },
    addEventListener: on,
    removeEventListener: off,
  };
  g.document = { documentElement: { dataset }, visibilityState: 'visible', addEventListener: on, removeEventListener: off };
  Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true });
  return {
    store,
    reloads: () => reloads,
    asked,
    /** The phone says something happened (`online`, or the page came to the front); `through`: requests really get out. */
    event: async (t: 'online' | 'visibilitychange', through: boolean) => {
      net.through = through;
      if (t === 'online') nav.onLine = true;
      for (const fn of [...(heard.get(t) ?? [])]) fn();
      await new Promise((r) => setTimeout(r, 15));
    },
    /** What `DeferredObservability` does each time a page has drawn. */
    drawn: () => store.delete(STALE_RELOAD_KEY),
    done: () => {
      Math.random = before.random;
      g.fetch = before.fetch;
      g.window = before.window;
      g.document = before.document;
      if (before.navigator) Object.defineProperty(globalThis, 'navigator', before.navigator);
      else delete g.navigator;
    },
  };
}

test('no signal: never reloaded, however often the page draws and fails — one reload when the signal is back', async () => {
  const p = phone({ online: false, copy: true });
  try {
    for (let i = 0; i < 20; i += 1) {
      assert.equal(recoverStaleTab(chunk()), true);
      p.drawn();
    }
    assert.equal(p.reloads(), 0);
    assert.equal(missingFileState(chunk()), 'no-signal');
    await p.event('online', false);
    assert.equal(p.reloads(), 0, 'joining a network with nothing behind it is not a signal');
    await p.event('visibilitychange', true);
    assert.equal(p.reloads(), 1, 'twenty failures waited: one reload');
    assert.deepEqual(p.asked, ['/health', '/health'], 'twenty waiting, one watch');
    await p.event('online', true);
    assert.equal(p.asked.length, 2, 'nothing waits any more: nothing is asked');
  } finally {
    p.done();
  }
});

test('the saved copy opened on a dead network that still says "connected" is no signal too — and it opens by itself without any "online"', async () => {
  const p = phone({ online: true, copy: true });
  try {
    recoverStaleTab(chunk());
    assert.equal(p.reloads(), 0);
    assert.equal(missingFileState(chunk()), 'no-signal');
    await p.event('visibilitychange', true);
    assert.equal(p.reloads(), 1);
  } finally {
    p.done();
  }
});

test('a venue’s sign-in page is not our answer, and the asking is gentle and spread', async () => {
  const src = read('lib/signal-back.ts');
  assert.match(src, /EVERY_MS = 25_000;[\s\S]*SPREAD_MS = 10_000;[\s\S]*SOON_SPREAD_MS = 4_000;/);
  assert.equal((src.match(/Math\.random\(\)/g) ?? []).length, 3, 'every wait is spread');
  assert.match(src, /visibilityState === 'hidden'\) return;/, 'asked while nobody is looking');
  const p = phone({ online: true, copy: true });
  try {
    (globalThis as unknown as Record<string, unknown>).fetch = async () => new Response('<html>Welcome to Hotel Wi-Fi</html>');
    recoverStaleTab(chunk());
    await p.event('visibilitychange', true);
    assert.equal(p.reloads(), 0);
    (globalThis as unknown as Record<string, unknown>).fetch = async () => new Response('{"ok":true}');
    await p.event('visibilitychange', true);
    assert.equal(p.reloads(), 1);
  } finally {
    p.done();
  }
  // The worker leaves it to the network, and no sign-in or address rule answers it.
  assert.match(read('public/sw.js'), /url\.pathname === '\/health' \|\|/);
  assert.match(read('app/health/route.ts'), /ok: true/);
});

test('a page that redraws itself asks our server first: without an answer it waits, and comes once', async (t) => {
  const p = phone({ online: true });
  const answer = (body: string) => ((globalThis as unknown as Record<string, unknown>).fetch = async () => new Response(body));
  const settle = () => new Promise((r) => setTimeout(r, 15));
  try {
    let drawn = 0;
    const now = Date.now;
    let later = 0;
    Date.now = () => now() + later;
    t.after(() => void (Date.now = now));
    answer('{"ok":true}');
    withSignal(() => void (drawn += 1));
    await settle();
    assert.equal(drawn, 1, 'with signal it is drawn at once');
    withSignal(() => void (drawn += 1))();
    await settle();
    assert.equal(drawn, 1, 'drawn after its page was left, while the answer was on its way');
    for (const none of ['<html>Welcome to Hotel Wi-Fi</html>', null]) {
      drawn = 0;
      later += 60_000;
      if (none) answer(none);
      else (globalThis as unknown as Record<string, unknown>).fetch = async () => Promise.reject(new TypeError('Failed to fetch'));
      withSignal(() => void (drawn += 1));
      const left = withSignal(() => assert.fail('drawn after its page was left'));
      await settle();
      await p.event('visibilitychange', true);
      assert.equal(drawn, 0, 'drawn without an answer of ours');
      left();
      answer('{"ok":true}');
      await p.event('visibilitychange', true);
      await p.event('visibilitychange', true);
      assert.equal(drawn, 1, 'the owed redraw did not come exactly once');
    }
  } finally {
    p.done();
  }
  // Every redraw a guest's page makes by itself goes through it.
  const pulse = read('lib/use-event-pulse.ts');
  assert.equal((pulse.match(/onChangeRef\.current\(\)/g) ?? []).length, 1);
  assert.match(pulse, /if \(refreshTimer\) return;\s*refreshTimer = setTimeout\(\(\) => \{\s*stopWaiting = withSignal\(\(\) => \{\s*refreshTimer = null;\s*stopWaiting = null;\s*if \(alive\) onChangeRef\.current\(\);/);
  assert.match(pulse, /alive = false;[\s\S]*stopWaiting\?\.\(\);/);
  const tick = read('app/_components/live-refresher.tsx');
  assert.match(tick, /const redraw = useWithSignal\(\(\) => router\.refresh\(\)\);\s*useDayOfLiveTick\(pulsed \? null : eventDate, redraw, /);
  const back = read('app/[slug]/find-seat/_components/refresh-on-return.tsx');
  assert.match(back, /const redraw = useWithSignal\(\(\) => router\.refresh\(\)\);/);
  assert.equal((back.match(/router\.refresh\(\)/g) ?? []).length, 1);
  assert.match(back, />= minAwayMs\) redraw\(\);/);
});

test('an answer the page already got is the answer: a full room is asked nothing extra, and an owed redraw comes with it', async () => {
  const p = phone({ online: true });
  const settle = () => new Promise((r) => setTimeout(r, 15));
  const now = Date.now;
  let clock = now() + 3_600_000;
  Date.now = () => clock;
  try {
    let drawn = 0;
    const go = () => void (drawn += 1);
    // The pulse has just answered: drawn, and `/health` not asked. The answer is good for ten seconds.
    ourServerAnswered();
    clock += 9_000;
    withSignal(go);
    await settle();
    assert.deepEqual([drawn, p.asked], [1, []]);
    // Longer ago, on a dead line: asked, once for two that ask together, and nothing drawn…
    clock += 9_000;
    withSignal(go);
    withSignal(() => void (drawn += 1));
    await settle();
    assert.deepEqual([drawn, p.asked], [1, ['/health']]);
    // …until the pulse gets its answer: both come, with nothing more asked.
    ourServerAnswered();
    assert.deepEqual([drawn, p.asked], [3, ['/health']]);
  } finally {
    Date.now = now;
    p.done();
  }
  const pulse = read('lib/use-event-pulse.ts');
  assert.match(pulse, /if \(verdict\.refresh\) redraw\(verdict\.because\);\s*ourServerAnswered\(\);/);
  assert.match(pulse, /if \(!res\.ok\) \{\s*if \(res\.headers\.get\('content-type'\)\?\.includes\('json'\)\) ourServerAnswered\(\);\s*throw/);
});

test('“no answer” is said only when our server was really asked: on a slow line never, and it is taken back when it answers', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = phone({ online: true });
  const turn = async () => {
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
  };
  const now = Date.now;
  let clock = now() + 7_200_000;
  Date.now = () => clock;
  const g = globalThis as unknown as Record<string, unknown>;
  const told: boolean[] = [];
  const watch = watchSilence((s) => void told.push(s));
  try {
    // Nothing seems gone: nothing is asked, however long the page stands.
    t.mock.timers.tick(300_000);
    await turn();
    assert.deepEqual([told, p.asked], [[], []]);
    // A line that needs 15 seconds for the smallest answer. A press waits its moment; the door is never called shut.
    let answer: (r: Response) => void = () => {};
    g.fetch = () => new Promise<Response>((r) => (answer = r));
    const press = ourServerAnswers(2_500);
    watch.check();
    t.mock.timers.tick(2_500);
    assert.equal(await press, false);
    t.mock.timers.tick(12_500);
    answer(new Response('{"ok":true}'));
    await turn();
    await turn();
    assert.deepEqual(told, []);
    assert.equal(await ourServerAnswers(2_500), true, 'the late answer is not known');
    // A request of the page misses, and our server gives no answer: said once, however many miss.
    clock += 60_000;
    g.fetch = async () => Promise.reject(new TypeError('Failed to fetch'));
    ourServerMissed();
    ourServerMissed();
    await turn();
    ourServerMissed();
    await turn();
    assert.deepEqual(told, [true]);
    // Any answer of ours takes it back.
    ourServerAnswered();
    assert.deepEqual(told, [true, false]);
  } finally {
    watch.stop();
    Date.now = now;
    p.done();
  }
  assert.match(read('lib/use-event-pulse.ts'), /\} catch \{\s*ourServerMissed\(\);/);
});

test('a line that needs 6 seconds: the first press says so, every press of the next minute goes on, and one miss ends that', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const p = phone({ online: true });
  const turn = async () => {
    for (let i = 0; i < 30; i += 1) await Promise.resolve();
  };
  const now = Date.now;
  let clock = now() + 14_400_000;
  Date.now = () => clock;
  const pass = async (ms: number) => {
    clock += ms;
    t.mock.timers.tick(ms);
    await turn();
  };
  const g = globalThis as unknown as Record<string, unknown>;
  const told: boolean[] = [];
  const watch = watchSilence((s) => void told.push(s));
  let answer: (r: Response) => void = () => {};
  const slowly = async (ms: number) => {
    g.fetch = () => new Promise<Response>((r) => (answer = r));
    const press = ourServerAnswers(2_500);
    watch.check();
    await pass(ms);
    answer(new Response('{"ok":true}'));
    await turn();
    return press;
  };
  try {
    assert.equal(await slowly(6_000), false);
    assert.equal(aPressMayGo(), true);
    await pass(50_000);
    assert.equal(aPressMayGo(), true, 'the same slow line says "Needs internet" at every press');
    await pass(11_000);
    assert.equal(aPressMayGo(), false, 'one slow answer counts for ever');
    // A quick line is asked again after its few seconds.
    assert.equal(await slowly(300), true);
    await pass(11_000);
    assert.equal(aPressMayGo(), false);
    // The line goes: the slow answer no longer counts.
    await slowly(6_000);
    await pass(11_000);
    g.fetch = async () => Promise.reject(new TypeError('Failed to fetch'));
    ourServerMissed();
    await turn();
    assert.deepEqual([aPressMayGo(), told], [false, [true]]);
  } finally {
    watch.stop();
    Date.now = now;
    p.done();
  }
  assert.match(read('app/_components/offline-ready/needs-internet-guard.tsx'), /answeredJustNow: aPressMayGo,/);
});

/** A document with `n` pictures loaded before the late file. */
function loads(n: number, remember: boolean) {
  const g = globalThis as unknown as Record<string, unknown>;
  let limit = 250;
  const list: Array<{ name: string }> = [];
  const add = (name: string) => void (list.length < limit && list.push({ name }));
  const before = { window: g.window, document: g.document, performance: Object.getOwnPropertyDescriptor(globalThis, 'performance') };
  const win: Record<string, unknown> = { location: { href: 'https://www.setnayan.com/ana-ben', origin: 'https://www.setnayan.com' } };
  const performance = { getEntriesByType: () => list, setResourceTimingBufferSize: (x: number) => void (limit = x) };
  g.window = win;
  g.document = { scripts: [{ src: 'https://www.setnayan.com/_next/static/chunks/webpack-0a1b2c3d.js' }], querySelectorAll: () => [] };
  Object.defineProperty(globalThis, 'performance', { value: performance, configurable: true });
  if (remember) new Function('window', 'performance', rememberEveryLoadScript)(win, performance);
  for (let i = 0; i < n; i += 1) add(`https://img.setnayan.com/${i}.webp`);
  add('https://www.setnayan.com/_next/static/chunks/97254-5c97ffa0.js?dpl=x');
  const got = loadedCode();
  g.window = before.window;
  g.document = before.document;
  Object.defineProperty(globalThis, 'performance', before.performance!);
  return got;
}

test('300 pictures on the page: the late file is still on the list — and a full list is never taken for a whole one', () => {
  assert.ok(loads(300, true)?.includes('/_next/static/chunks/97254-5c97ffa0.js?dpl=x'));
  assert.equal(loads(300, false), null, 'the browser stopped remembering at 250 and the list said it was whole');
  assert.ok(loads(20, false)?.length === 2);
  assert.equal(loads(6000, true), null);
  // First in <head>, before any file is asked for.
  assert.match(read('app/layout.tsx'), /<head>\s*(?:\{\s*\}\s*)?<script dangerouslySetInnerHTML=\{\{ __html: rememberEveryLoadScript \}\} \/>/);
  assert.match(read('app/_components/offline-ready/use-offline-copy.ts'), /const code = loadedCode\(\);\s*if \(!code\) return null;/);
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
