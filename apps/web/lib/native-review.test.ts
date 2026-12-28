/**
 * ⭐ APPLE'S RATING SHEET IS ASKED ONLY WHERE IT EXISTS, ONLY AT A MOMENT OF SUCCESS, AND NOTHING PRETENDS TO KNOW WHO
 * RATED (1.1 build 12; owner 8 Dec 2026: "Yes, add it" · "we want them to rate for every successful event" ·
 * "Suppliers too"; plan § 3A).
 *
 *   1 · the token is iOS-only: the iOS build announces `SetnayanReview/1` and its plugin carries `requestReview`, once per
 *       session; the shared (Android) user-agent never claims it;
 *   2 · the ONLY call sites are My Home's `RateAfterEvent` and the supplier Bookings' `RateAfterBooking`;
 *   3 · the host's "successful" imports `isFinishedEvent` / `manilaTodayISO` (lib/event-board.ts) and never
 *       re-computes the date;
 *   4 · the supplier's "completed" imports `rowReadsCompleted` (lib/vendor-thread-stage.ts) and never re-computes it;
 *   5 · no "has rated" field exists anywhere under apps/ or in a migration: StoreKit never tells us, so it would be a
 *       guess shown as a fact (CLAUDE.md § 5.4);
 *   6 · no "Rate us" copy and no pre-prompt of ours (App Review 5.6.1);
 *   7 · behaviour: one ask per finished event / completed booking per device, one per app open, never for a future,
 *       archived, guest, disputed or not-completed row, never outside the iPhone app, and never under the launch
 *       splash (the ask waits `RATING_ASK_DELAY_MS`; a page left before then never asks).
 *
 * 🛡 Sabotage runs (each break → red → restore) are listed in the PR body.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';
import { askForRatingOnce, hasNativeReview, NATIVE_REVIEW_UA_MARKER, RATING_ASK_DELAY_MS, rateAskedBookingKey, rateAskedEventKey, scheduleRatingAsk } from './native-review';
import { pickFinishedEventToRate, type RateEventFacts } from '@/app/(hub)/dashboard/_components/rate-after-event';
import { pickCompletedBookingToRate, type RateBookingFacts } from '@/app/vendor-dashboard/bookings/_components/rate-after-booking';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');
const APPS = resolve(WEB, '..');
const REPO = resolve(APPS, '..');
const read = (abs: string) => readFileSync(abs, 'utf8');
const code = (rel: string) => stripComments(read(join(WEB, rel)));

const HOST = 'app/(hub)/dashboard/_components/rate-after-event.tsx';
const SUPPLIER = 'app/vendor-dashboard/bookings/_components/rate-after-booking.tsx';
const THIS = 'lib/native-review.test.ts';

const SKIP_DIRS = new Set(['node_modules', '.next', '.turbo', 'Pods', 'build', 'DerivedData', 'dist', 'out', '.git', 'www', 'public']);
const SOURCE = /\.(ts|tsx|js|jsx|mjs|swift|java|kt|sql)$/;
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) walk(abs, out);
    else if (SOURCE.test(name)) out.push(abs);
  }
  return out;
}

/* ═══ 1 · the token is iOS-only, and the plugin carries the method ═══════════ */

test('1 · iOS announces SetnayanReview/1 and its plugin asks Apple at most once per session; Android never claims it', () => {
  assert.equal(NATIVE_REVIEW_UA_MARKER, 'SetnayanReview/1');
  for (const ua of ['', 'Mozilla SetnayanApp', 'Mozilla SetnayanApp SetnayanIAP/4 SetnayanPush/1', 'SetnayanReview/0']) {
    assert.equal(hasNativeReview(ua), false, `${ua || '(none)'} may ask for a rating`);
  }
  assert.equal(hasNativeReview('Mozilla SetnayanApp SetnayanReview/1'), true);
  assert.equal(hasNativeReview('Mozilla SetnayanApp SetnayanReview/12'), true, '/12 read as /1');

  const cfg = read(join(APPS, 'mobile', 'capacitor.config.ts'));
  const ios = /ios:\s*\{[\s\S]*?appendUserAgent:\s*'([^']+)'/.exec(cfg)?.[1] ?? '';
  assert.equal(hasNativeReview(ios), true, 'the iOS build does not announce Apple’s rating sheet');
  const global = /\n  appendUserAgent:\s*'([^']+)'/.exec(cfg)?.[1] ?? '';
  assert.ok(global.length > 0, 'the shared user-agent is gone');
  assert.equal(hasNativeReview(global), false, 'the shared user-agent (Android) claims Apple’s rating sheet');

  const swift = stripComments(read(join(APPS, 'mobile', 'ios', 'App', 'App', 'SetnayanStorePlugin.swift')));
  assert.match(swift, /CAPPluginMethod\(name: "requestReview"/, 'the plugin no longer offers requestReview');
  assert.match(swift, /guard !self\.reviewAskedThisSession else \{\s*call\.resolve\(\["asked": false, "reason": "already_this_session"\]\)/);
  assert.match(swift, /self\.reviewAskedThisSession = true/);
  assert.match(swift, /AppStore\.requestReview\(in: scene\)/);
  assert.match(swift, /SKStoreReviewController\.requestReview\(in: scene\)/);
  assert.doesNotMatch(swift, /call\.reject\("[^"]*", "NO_SCENE"\)/, 'a missing scene rejects instead of resolving asked: false');
});

/* ═══ 2 · the only two call sites ═══════════════════════════════════════════ */

test('2 · only My Home and the supplier Bookings ask for a rating', () => {
  const callers: string[] = [];
  for (const abs of walk(WEB)) {
    const rel = relative(WEB, abs);
    if (rel === 'lib/native-review.ts' || /\.test\.tsx?$/.test(rel)) continue;
    const src = stripComments(read(abs));
    if (/\b(askForRatingOnce|scheduleRatingAsk)\s*\(|['"]requestReview['"]|from ['"]@\/lib\/native-review['"]|from ['"][./]+native-review['"]/.test(src)) callers.push(rel);
  }
  assert.deepEqual(callers.sort(), [HOST, SUPPLIER].sort(), 'a new place asks for a rating');

  const home = code('app/(hub)/dashboard/page.tsx');
  assert.match(home, /\{!refusedAny \? \(\s*<RateAfterEvent\s+events=\{celebrated\.map\(/, 'My Home asks after a refused read, or not from its own Finished shelf');
  const bookings = code('app/vendor-dashboard/bookings/surface.tsx');
  assert.match(bookings, /rateRows = doneRes\.error\s*\?\s*null/, 'the Bookings ask runs on a failed read');
  assert.match(bookings, /\{rateRows && rateRows\.length > 0 \? <RateAfterBooking rows=\{rateRows\} \/> : null\}/);
});

/* ═══ 3 · 4 · the shared readers, never a second copy ════════════════════════ */

test('3 · the host’s "successful" is isFinishedEvent + manilaTodayISO, never a re-computed date', () => {
  const src = code(HOST);
  assert.match(src, /import \{ isFinishedEvent, manilaTodayISO \} from '@\/lib\/event-board';/);
  assert.match(src, /isFinishedEvent\(\{ event_date: e\.event_date, event_end_date: e\.event_end_date, event_date_precision: e\.event_date_precision, archived: false \}, todayISO\)/);
  assert.match(src, /pickFinishedEventToRate\(events, manilaTodayISO\(\), ratingAlreadyAsked\)/);
  assert.doesNotMatch(src, /[<>]=?\s*todayISO|todayISO\s*[<>]|\.slice\(0,\s*10\)|toLocaleDateString|new Date\(/, 'the host check re-computes the date');
  assert.match(src, /e\.member_type === 'couple'/, 'a guest or helper may be asked');
  assert.match(src, /!e\.archived/, 'an archived event may be asked');
});

test('4 · the supplier’s "completed" is rowReadsCompleted, never a re-computed predicate', () => {
  const src = code(SUPPLIER);
  assert.match(src, /import \{ rowReadsCompleted \} from '@\/lib\/vendor-thread-stage';/);
  assert.match(src, /rowReadsCompleted\(r\)/);
  assert.doesNotMatch(src, /auto_confirmed|'delivered'|'complete'|'confirmed'/, 'the supplier check re-computes "completed"');
  assert.match(src, /!r\.completion_disputed_at/, 'a disputed booking may be asked');
});

/* ═══ 5 · 6 · nothing pretends to know who rated; no copy of ours ═══════════ */

test('5 · no "has rated" field anywhere under apps/ or in a migration', () => {
  const offenders: string[] = [];
  const files = [...walk(APPS), ...walk(join(REPO, 'supabase', 'migrations'))];
  for (const abs of files) {
    if (relative(WEB, abs) === THIS) continue;
    if (/\b(hasRated|has_rated|rated_at|hasRatedApp|ratedApp|rated_app)\b/.test(read(abs))) offenders.push(relative(REPO, abs));
  }
  assert.deepEqual(offenders, [], 'a "has rated" field: StoreKit never says whether a person rated');
});

test('6 · no "Rate us" copy and no pre-prompt of ours (App Review 5.6.1)', () => {
  const offenders: string[] = [];
  for (const dir of ['app', 'components', 'lib']) {
    for (const abs of walk(join(WEB, dir))) {
      const rel = relative(WEB, abs);
      if (/\.test\.tsx?$/.test(rel)) continue;
      const src = stripComments(read(abs));
      // About THE APP only: "Leave a review" is the host's review of a supplier (a feature), never an app rating.
      if (/rate us|rate (the|our|this) app|rate setnayan|review setnayan|enjoying setnayan|(like|love|enjoy) setnayan\?|app store review/i.test(src)) {
        offenders.push(rel);
      }
    }
  }
  assert.deepEqual(offenders, [], 'our own rating ask: only Apple’s sheet may ask');
  for (const rel of [HOST, SUPPLIER]) assert.match(code(rel), /return null;\s*\}\s*$/, `${rel} draws something`);
});

/* ═══ 7 · behaviour ══════════════════════════════════════════════════════════ */

const ev = (over: Partial<RateEventFacts>): RateEventFacts => ({
  public_id: 'S89EVT-0000000001',
  member_type: 'couple',
  event_date: '2026-12-01',
  event_end_date: null,
  archived: false,
  ...over,
});

test('7a · a host is asked about the first finished, not-archived event of theirs this device has not asked about', () => {
  const today = '2026-12-08';
  const none = () => false;
  assert.equal(pickFinishedEventToRate([ev({ event_date: '2026-12-09' })], today, none), null, 'a future event');
  assert.equal(pickFinishedEventToRate([ev({ event_date: today })], today, none), null, 'today is not finished');
  assert.equal(pickFinishedEventToRate([ev({ event_date: '2026-12-07', event_end_date: '2026-12-09' })], today, none), null, 'a ranged event still on');
  assert.equal(pickFinishedEventToRate([ev({ archived: true })], today, none), null, 'an archived event');
  assert.equal(pickFinishedEventToRate([ev({ member_type: 'guest' })], today, none), null, 'a guest');
  assert.equal(pickFinishedEventToRate([ev({ member_type: 'coordinator' })], today, none), null, 'a helper');
  assert.equal(pickFinishedEventToRate([ev({ event_date: null })], today, none), null, 'an undated event');

  const a = ev({ public_id: 'S89EVT-A', event_date: '2026-12-06' });
  const b = ev({ public_id: 'S89EVT-B', event_date: '2026-11-20' });
  assert.equal(pickFinishedEventToRate([a, b], today, none)?.public_id, 'S89EVT-A', 'not the shelf’s first');
  const askedA = (k: string) => k === rateAskedEventKey('S89EVT-A');
  assert.equal(pickFinishedEventToRate([a, b], today, askedA)?.public_id, 'S89EVT-B', 'the same event asked twice');
  assert.equal(rateAskedEventKey('S89EVT-A'), 'setnayan.rate-asked.S89EVT-A');
});

const bk = (over: Partial<RateBookingFacts>): RateBookingFacts => ({
  public_id: 'S89EVV-0000000001',
  completion_status: 'confirmed',
  customer_confirmed_received_at: null,
  status: 'contracted',
  completion_disputed_at: null,
  ...over,
});

test('7b · a supplier is asked about a completed, undisputed booking once', () => {
  const none = () => false;
  assert.equal(pickCompletedBookingToRate([bk({ completion_status: null })], none), null, 'not completed');
  assert.equal(pickCompletedBookingToRate([bk({ completion_disputed_at: '2026-12-07T00:00:00Z' })], none), null, 'disputed');
  assert.equal(pickCompletedBookingToRate([bk({ public_id: null })], none), null, 'no public id');
  assert.ok(pickCompletedBookingToRate([bk({ completion_status: null, status: 'delivered' })], none), 'delivered counts');
  assert.ok(pickCompletedBookingToRate([bk({ completion_status: null, customer_confirmed_received_at: '2026-12-07T00:00:00Z' })], none));
  const asked = (k: string) => k === rateAskedBookingKey('S89EVV-0000000001');
  assert.equal(pickCompletedBookingToRate([bk({})], asked), null, 'the same booking asked twice');
  assert.equal(rateAskedBookingKey('S89EVV-X'), 'setnayan.rate-asked.booking.S89EVV-X');
});

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    map: m,
  };
}

function withShell(ua: string, platform: string, run: (calls: string[], local: ReturnType<typeof fakeStorage>) => void) {
  const g = globalThis as Record<string, unknown>;
  const prevWindow = Object.getOwnPropertyDescriptor(g, 'window');
  const prevNavigator = Object.getOwnPropertyDescriptor(g, 'navigator');
  const calls: string[] = [];
  const local = fakeStorage();
  Object.defineProperty(g, 'window', {
    configurable: true,
    value: {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => platform,
        nativePromise: (plugin: string, method: string) => {
          calls.push(`${plugin}.${method}`);
          return Promise.resolve({ asked: true });
        },
      },
      localStorage: local,
      sessionStorage: fakeStorage(),
    },
  });
  Object.defineProperty(g, 'navigator', { configurable: true, value: { userAgent: ua } });
  try {
    run(calls, local);
  } finally {
    if (prevWindow) Object.defineProperty(g, 'window', prevWindow);
    else delete g.window;
    if (prevNavigator) Object.defineProperty(g, 'navigator', prevNavigator);
    else delete g.navigator;
  }
}

test('7c · askForRatingOnce: one ask per key, one per app open, only in a SetnayanReview/1 iPhone build', () => {
  withShell('Mozilla SetnayanApp SetnayanIAP/4 SetnayanReview/1', 'ios', (calls, local) => {
    assert.equal(askForRatingOnce(rateAskedEventKey('E1')), true);
    assert.deepEqual(calls, ['SetnayanStore.requestReview']);
    assert.ok(local.map.has('setnayan.rate-asked.E1'), 'the device key was not written');
    assert.equal(askForRatingOnce(rateAskedEventKey('E1')), false, 'the same event asked twice');
    assert.equal(askForRatingOnce(rateAskedBookingKey('B1')), false, 'two asks in one app open');
    assert.ok(!local.map.has('setnayan.rate-asked.booking.B1'), 'a refused ask burned the booking’s key');
    assert.equal(calls.length, 1);
  });
  withShell('Mozilla SetnayanApp SetnayanIAP/3 SetnayanPush/1', 'ios', (calls, local) => {
    assert.equal(askForRatingOnce(rateAskedEventKey('E1')), false, '1.0.1 (no token) was asked');
    assert.deepEqual(calls, []);
    assert.equal(local.map.size, 0);
  });
  withShell('Mozilla SetnayanApp SetnayanReview/1', 'android', (calls) => {
    assert.equal(askForRatingOnce(rateAskedEventKey('E1')), false, 'Android was asked');
    assert.deepEqual(calls, []);
  });
});

test('7d · the ask waits until the page is on screen, past the launch splash, and a page left before then never asks', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const splashBackstop = Number(/launchShowDuration:\s*(\d+)/.exec(read(join(APPS, 'mobile', 'capacitor.config.ts')))?.[1]);
  assert.ok(splashBackstop > 0, 'the splash backstop is unreadable');
  assert.ok(RATING_ASK_DELAY_MS > splashBackstop, 'the ask can fire under the launch splash, where Apple shows nothing');
  for (const rel of [HOST, SUPPLIER]) {
    assert.match(code(rel), /return pick(\?\.public_id)? \? scheduleRatingAsk\(/, `${rel} asks at mount, or never cancels`);
    assert.doesNotMatch(code(rel), /\baskForRatingOnce\b/, `${rel} asks without waiting for the page`);
  }
  withShell('Mozilla SetnayanApp SetnayanReview/1', 'ios', (calls, local) => {
    const cancel = scheduleRatingAsk(rateAskedEventKey('E2'));
    t.mock.timers.tick(RATING_ASK_DELAY_MS - 1);
    assert.deepEqual(calls, [], 'asked before the page settled');
    cancel();
    t.mock.timers.tick(RATING_ASK_DELAY_MS);
    assert.deepEqual(calls, [], 'a page the person left still asked');
    assert.equal(local.map.size, 0, 'a cancelled ask burned the key');
    scheduleRatingAsk(rateAskedEventKey('E3'));
    t.mock.timers.tick(RATING_ASK_DELAY_MS);
    assert.deepEqual(calls, ['SetnayanStore.requestReview']);
  });
});
