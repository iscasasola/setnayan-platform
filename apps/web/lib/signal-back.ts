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
/** An answer of ours this recent is the answer: a full room is not asked twice (`ourServerAnswered`). */
const STILL_GOOD_MS = 10_000;

const waiting = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let asking = false;
let answeredAt = -Infinity;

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
  const known = Date.now() - answeredAt < STILL_GOOD_MS;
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

let asked: Promise<boolean> | null = null;
/** One request at a time, however many things on the page ask. */
function answers(): Promise<boolean> {
  asked ??= askHealth().finally(() => {
    asked = null;
  });
  return asked;
}

/** Our own server answered — not a venue's sign-in page, which answers anything with a page of its own. */
async function askHealth(): Promise<boolean> {
  const stop = new AbortController();
  const late = setTimeout(() => stop.abort(), GIVE_UP_MS);
  try {
    const res = await fetch('/health', { cache: 'no-store', signal: stop.signal });
    const ours = res.ok && ((await res.json()) as { ok?: unknown }).ok === true;
    if (ours) answeredAt = Date.now();
    return ours;
  } catch {
    return false;
  } finally {
    clearTimeout(late);
  }
}
