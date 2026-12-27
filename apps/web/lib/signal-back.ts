/**
 * 📶 WHEN THE SIGNAL IS REALLY BACK (27 Dec 2026).
 *
 * The browser's `online` event only says the phone joined a network. On a venue's Wi-Fi with nothing behind it the phone
 * says "connected" the whole time, so that event never comes when the internet does. This asks: one tiny request to
 * `/health`, which the worker (`public/sw.js`) leaves to the network and no cache answers. It is asked when the browser
 * says `online`, when the page comes to the front, and about every 30 seconds while the page is in view.
 *
 * Spread on purpose: the moments differ per phone, so a room of guests does not ask in the same second. One watch serves
 * everything on the page that waits, and it runs only while something does.
 */
const EVERY_MS = 25_000;
const SPREAD_MS = 10_000;
/** After `online` or coming to the front: not at once, and not all together. */
const SOON_SPREAD_MS = 4_000;
const GIVE_UP_MS = 8_000;
/** The same request is listened to for longer than that: an answer this late still proves a slow line is a living one. */
const LATEST_MS = 20_000;
/** An answer of ours this recent is the answer: a full room is not asked twice (`ourServerAnswered`). */
const STILL_GOOD_MS = 10_000;
/** An answer slower than this comes after a press has already said "Needs internet" (`PRESS_WAIT_MS`)… */
const SLOW_MS = 2_000;
/** …so it counts longer for the next press, or a slow line would say it at every press. */
const SLOW_STILL_GOOD_MS = 60_000;

const waiting = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let asking = false;
let answeredAt = -Infinity;
let slowGoodUntil = -Infinity;

/** Calls `go` once, when a request really gets through. Returns the way to stop waiting. */
export function onSignalBack(go: () => void): () => void {
  if (waiting.size === 0) {
    window.addEventListener('online', askSoon);
    document.addEventListener('visibilitychange', askSoon);
    askIn(EVERY_MS + Math.random() * SPREAD_MS);
  }
  waiting.add(go);
  return () => {
    waiting.delete(go);
    if (waiting.size === 0) rest();
  };
}

/** Our server just answered something this page asked anyway (the live day's pulse): no `/health` is needed, and whatever waits goes. */
export function ourServerAnswered(): void {
  answeredAt = Date.now();
  if (waiting.size > 0) letGo();
}

/**
 * Calls `go` now when our own server answers (or just did), else once when it does again. For a page that redraws ITSELF: Next turns a
 * redraw that got no answer of ours into a full page load, so without a signal the page would reload — and on a venue's
 * sign-in Wi-Fi it would leave the kept page for the sign-in page. Returns the way to stop.
 */
export function withSignal(go: () => void): () => void {
  let stop: (() => void) | null = null;
  let over = false;
  const known = answeredJustNow();
  void (known ? Promise.resolve(true) : answers()).then((ours) => {
    if (over) return;
    if (ours) go();
    else stop = onSignalBack(go);
  });
  return () => {
    over = true;
    stop?.();
  };
}

function rest(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  window.removeEventListener('online', askSoon);
  document.removeEventListener('visibilitychange', askSoon);
}

function askIn(ms: number): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void ask(), ms);
}

function askSoon(): void {
  if (waiting.size > 0 && document.visibilityState !== 'hidden') askIn(Math.random() * SOON_SPREAD_MS);
}

async function ask(): Promise<void> {
  // Out of sight nothing is asked: coming back to the front asks again (`askSoon`).
  if (asking || waiting.size === 0 || document.visibilityState === 'hidden') return;
  asking = true;
  const back = await answers();
  asking = false;
  if (waiting.size === 0) return;
  if (!back) {
    askIn(EVERY_MS + Math.random() * SPREAD_MS);
    return;
  }
  letGo();
}

function letGo(): void {
  const all = [...waiting];
  waiting.clear();
  rest();
  for (const go of all) go();
}

type Asked = {
  /** Our server answered, within `GIVE_UP_MS`. */
  soon: Promise<boolean>;
  /** …or a little later. False only when it was really asked and no answer of ours came. */
  sure: Promise<boolean>;
};
let asked: Asked | null = null;
/** One request at a time, however many things on the page ask. */
function askHealth(): Asked {
  if (asked) return asked;
  const sure = healthAnswers();
  const mine: Asked = { sure, soon: within(sure, GIVE_UP_MS) };
  asked = mine;
  void mine.soon.then(() => {
    if (asked === mine) asked = null;
  });
  return mine;
}
const answers = () => askHealth().soon;

/** Our server answered in the last few seconds: nothing needs asking. */
export function answeredJustNow(): boolean {
  return Date.now() - answeredAt < STILL_GOOD_MS;
}

/** May a press go on without asking? Our server just answered, or answered slowly within the last minute and nothing missed since. */
export function aPressMayGo(): boolean {
  return answeredJustNow() || Date.now() < slowGoodUntil;
}

/** Does our server answer, within `ms`? For a press that waits for it. */
export function ourServerAnswers(ms: number): Promise<boolean> {
  return aPressMayGo() ? Promise.resolve(true) : within(askHealth().sure, ms);
}

const onMissed = new Set<() => void>();
/** A request this page made anyway got no answer of ours. */
export function ourServerMissed(): void {
  slowGoodUntil = -Infinity;
  for (const go of [...onMissed]) go();
}

/**
 * 🔇 Tells when our server was REALLY ASKED AND GAVE NO ANSWER (`true`), and when it answers again (`false`). Asked only
 * when the signal seems gone — the phone says `offline`, a request of this page missed, `check()` — never on a timer; a
 * slow line that still answers is never "silent". While silent it waits for the signal like everything else here.
 */
export function watchSilence(tell: (silent: boolean) => void): { check: () => void; stop: () => void } {
  let over = false;
  let asking = false;
  let stopWaiting: (() => void) | null = null;
  const check = () => {
    if (over || asking || stopWaiting) return;
    asking = true;
    const at = Date.now();
    void askHealth().sure.then((ours) => {
      asking = false;
      if (over || ours || answeredAt >= at) return;
      stopWaiting = onSignalBack(() => {
        stopWaiting = null;
        tell(false);
      });
      tell(true);
    });
  };
  window.addEventListener('offline', check);
  onMissed.add(check);
  return {
    check,
    stop: () => {
      over = true;
      window.removeEventListener('offline', check);
      onMissed.delete(check);
      stopWaiting?.();
    },
  };
}

function within(p: Promise<boolean>, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const late = setTimeout(() => resolve(false), ms);
    void p.then((ours) => {
      clearTimeout(late);
      resolve(ours);
    });
  });
}

/** Our own server answered — not a venue's sign-in page, which answers anything with a page of its own. */
async function healthAnswers(): Promise<boolean> {
  const from = Date.now();
  const stop = new AbortController();
  const late = setTimeout(() => stop.abort(), LATEST_MS);
  try {
    const res = await fetch('/health', { cache: 'no-store', signal: stop.signal });
    const ours = res.ok && ((await res.json()) as { ok?: unknown }).ok === true;
    slowGoodUntil = ours && Date.now() - from > SLOW_MS ? Date.now() + SLOW_STILL_GOOD_MS : -Infinity;
    if (ours) ourServerAnswered();
    return ours;
  } catch {
    slowGoodUntil = -Infinity;
    return false;
  } finally {
    clearTimeout(late);
  }
}
