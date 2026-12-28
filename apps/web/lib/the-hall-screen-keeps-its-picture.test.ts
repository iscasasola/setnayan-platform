/**
 * 📺 THE HALL SCREEN KEEPS ITS PICTURE (27 Dec 2026).
 *
 * The TV drew its whole page again every 5 seconds without asking whether anybody answers. When the hall's internet
 * dropped, Next loaded the page anew and the TV stood on the browser's error page.
 *
 * Held here: it asks a light question instead · no answer keeps the picture and says "Reconnecting" · the answer speaks
 * for EVERYTHING the screen draws · the whole page is still drawn every few minutes · a hidden tab asks nothing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { screenStamp } from '../app/live/_lib/screen-stamp';
import type { LoadedScreen } from '../app/live/_lib/load-screen';
import { watchScreen, type ScreenWatch } from '../app/live/screen/watch-screen';
import { LIVE_SCREEN_POLL_MS, LIVE_SCREEN_REDRAW_MS } from './live-screens';
import { stripComments } from './strip-comments';

const read = (f: string) => stripComments(readFileSync(join(import.meta.dirname, '..', f), 'utf8'));

const READY = {
  state: 'ready',
  screenName: 'Screen 1',
  picture: { kind: 'mirror', embedUrl: 'https://www.youtube.com/embed/x', notice: 'behind' },
  brand: { displayName: 'Ana & Ben', initials: 'AB', markDataUri: 'data:x', markSvg: '<svg/>', markPlays: true, color: '#112233', dateWords: 'December 27, 2026' },
} satisfies LoadedScreen;

test('the stamp moves with every single thing the screen is handed — one added tomorrow included', () => {
  const same = screenStamp(READY);
  assert.equal(screenStamp(structuredClone(READY)), same);
  let leaves = 0;
  const walk = (at: Record<string, unknown>, top: Record<string, unknown>) => {
    for (const k of Object.keys(at)) {
      const was = at[k];
      if (was && typeof was === 'object') {
        walk(was as Record<string, unknown>, top);
        continue;
      }
      leaves += 1;
      at[k] = typeof was === 'boolean' ? !was : `${String(was)}-moved`;
      assert.notEqual(screenStamp(top as unknown as LoadedScreen), same, `"${k}" changed and the TV is not told`);
      at[k] = was;
    }
  };
  const copy = structuredClone(READY) as unknown as Record<string, unknown>;
  walk(copy, copy);
  assert.equal(leaves, 12);
  assert.notEqual(screenStamp({ ...READY, added: 1 } as LoadedScreen), same);
  for (const state of ['unpaired', 'revoked', 'down', 'locked'] as const) assert.notEqual(screenStamp({ state }), same);
});

test('the screen draws from that one answer and nothing beside it', () => {
  // The page hands the stage the loader's answer and its stamp, no third thing: a new prop here is a part the light
  // answer does not know. Put it in `LoadedScreen` instead.
  const page = read('app/live/screen/page.tsx');
  assert.match(page, /<ScreenStage loaded=\{loaded\} stamp=\{screenStamp\(loaded\)\} \/>/);
  assert.equal((page.match(/await /g) ?? []).length, 1, 'the page reads something the light answer does not');
  const stage = read('app/live/screen/screen-stage.tsx');
  assert.match(stage, /export function ScreenStage\(\{ loaded: drawn, stamp \}: \{ loaded: [^;]+; stamp: string \}\)/);
  assert.doesNotMatch(stage, /fetch\(|createClient|setInterval|searchParams/, 'the stage reads something of its own');
  // …through the page's own door: the same loader, so the same cookie, and nothing a stranger could not see on it.
  const route = read('app/live/screen/now/route.ts');
  assert.match(route, /const loaded = await loadLiveScreen\(\);\s*if \(loaded\.state === 'down'\) return NextResponse\.json\(\{ error: 'down' \}, \{ status: 503/);
  assert.equal((route.match(/await /g) ?? []).length, 1);
  assert.match(route, /=== v \? \{ v \} : \{ v, loaded \}/);
  assert.match(route, /'private, no-store'/);
});

/** A TV with a clock the test moves. */
function tv() {
  const g = globalThis as unknown as Record<string, unknown>;
  const before = { document: g.document, fetch: g.fetch, setInterval: g.setInterval, clearInterval: g.clearInterval, now: Date.now };
  let tick: () => void = () => undefined;
  let clock = 1_000_000;
  const shown = { visibilityState: 'visible', heard: new Set<() => void>() };
  const asked: string[] = [];
  const log: string[] = [];
  let answer: () => Promise<Response> = async () => Response.json({ v: 'one' });
  Date.now = () => clock;
  g.document = {
    get visibilityState() { return shown.visibilityState; },
    addEventListener: (_: string, fn: () => void) => void shown.heard.add(fn),
    removeEventListener: (_: string, fn: () => void) => void shown.heard.delete(fn),
  };
  g.fetch = async (u: string) => (asked.push(u), answer());
  g.setInterval = (fn: () => void, ms: number) => {
    assert.equal(ms, LIVE_SCREEN_POLL_MS);
    tick = fn;
    return 1;
  };
  g.clearInterval = () => void (tick = () => undefined);
  const settle = () => new Promise((r) => setTimeout(r, 2));
  const w: ScreenWatch = {
    stamp: 'one',
    redrawnAt: clock,
    picture: (p) => void log.push(`picture ${p.state}`),
    answered: (yes) => void log.push(yes ? 'answered' : 'reconnecting'),
    redraw: () => void log.push('redraw'),
  };
  const stop = watchScreen(w);
  return {
    asked, w, stop,
    says: (body: unknown, status = 200) => void (answer = async () => Response.json(body, { status })),
    cut: () => void (answer = async () => { throw new TypeError('Failed to fetch'); }),
    portal: () => void (answer = async () => new Response('<html>Welcome to Hotel Wi-Fi</html>')),
    after: async (ms = LIVE_SCREEN_POLL_MS) => {
      clock += ms;
      log.length = 0;
      tick();
      await settle();
      return [...log];
    },
    view: async (s: 'visible' | 'hidden') => {
      shown.visibilityState = s;
      log.length = 0;
      for (const fn of shown.heard) fn();
      await settle();
      return [...log];
    },
    done: () => {
      stop();
      Object.assign(g, { document: before.document, fetch: before.fetch, setInterval: before.setInterval, clearInterval: before.clearInterval });
      Date.now = before.now;
    },
  };
}

test('nothing changed: one light question, nothing drawn. Changed: drawn from the answer, the page is not asked', async () => {
  const t = tv();
  try {
    assert.deepEqual(await t.after(), ['answered']);
    assert.deepEqual(t.asked, ['/live/screen/now?v=one']);
    t.says({ v: 'two', loaded: READY });
    assert.deepEqual(await t.after(), ['answered', 'picture ready']);
    t.says({ v: 'two' });
    assert.deepEqual(await t.after(), ['answered']);
    assert.equal(t.asked.at(-1), '/live/screen/now?v=two');
    t.says({ v: 'three', loaded: { state: 'locked' } });
    assert.deepEqual(await t.after(), ['answered', 'picture locked']);
  } finally {
    t.done();
  }
});

test('no answer, a sign-in page or a refused read: "Reconnecting", the picture stays, and the page is never asked for', async () => {
  const t = tv();
  try {
    for (const lose of [t.cut, t.portal, () => t.says({ error: 'down' }, 503)]) {
      lose();
      for (let i = 0; i < 100; i += 1) assert.deepEqual(await t.after(), ['reconnecting']);
    }
    t.says({ v: 'one' });
    // The whole page was due long ago: it comes with the first answer, once.
    assert.deepEqual(await t.after(), ['answered', 'redraw']);
    assert.deepEqual(await t.after(), ['answered']);
  } finally {
    t.done();
  }
  const stage = read('app/live/screen/screen-stage.tsx');
  assert.match(stage, /const reconnecting = unanswered \|\| loaded\.state === 'down';/);
  assert.match(stage, /const shown = loaded\.state === 'ready' \? loaded : lastGood;/);
  assert.match(read('app/live/screen/use-screen-now.ts'), /const redrawWithSignal = useWithSignal\(redraw\);[\s\S]*redraw: redrawWithSignal,/);
});

test('the whole page is drawn again every few minutes, and at once when the screen was removed', async () => {
  const t = tv();
  try {
    assert.ok(LIVE_SCREEN_REDRAW_MS <= 5 * 60_000);
    assert.deepEqual(await t.after(LIVE_SCREEN_REDRAW_MS - 1), ['answered']);
    assert.deepEqual(await t.after(1), ['answered', 'redraw']);
    assert.deepEqual(await t.after(), ['answered']);
    for (const state of ['revoked', 'unpaired']) {
      t.says({ v: 'gone', loaded: { state } });
      assert.deepEqual(await t.after(), ['answered', 'redraw'], 'the page says it, never an empty stage');
    }
  } finally {
    t.done();
  }
});

test('a hidden tab asks nothing; seen again it asks at once; left, it is quiet', async () => {
  const t = tv();
  try {
    await t.view('hidden');
    await t.after();
    assert.equal(t.asked.length, 0);
    assert.deepEqual(await t.view('visible'), ['answered']);
    t.stop();
    await t.after();
    assert.equal(t.asked.length, 1);
  } finally {
    t.done();
  }
});

test('a hall screen that could not be read at all says one quiet word and asks again by itself — the photo wall too', () => {
  const b = read('app/live/screen/error.tsx');
  assert.match(b, /if \(recoverStaleTab\(error\)\) return;/);
  assert.match(b, /Reconnecting…/);
  assert.doesNotMatch(b, /<button|<a |<Link/, 'nobody stands at that screen to press');
  assert.match(b, /const again = useWithSignal\(/);
  assert.match(b, /setTimeout\(\(\) => again\(\), jittered\(AGAIN_MS\)\)/);
  assert.match(read('app/wall/[eventId]/error.tsx'), /export \{ default \} from '@\/app\/live\/screen\/error';/);
});
