/**
 * Problems · the ONE browser observer (owner 2026-10-02: "spot problems before
 * users report them"; addendum: "this will only be an error if we have an
 * assigned task to it but it failed to work" — so a tap that does NOTHING is a
 * problem too, and so is the moment a person gives up).
 *
 * Installed once, lazily, at idle by app/_components/deferred-observability.tsx
 * — it is its own async chunk, so it adds nothing to the first load (the same
 * rule that keeps Sentry out of it). Nothing here is per screen. It watches:
 *
 *   SERVER ACTIONS (every one — they all ride `fetch` with a `Next-Action` header)
 *     · no answer after 15 s                          → BUTTON_TIMEOUT
 *     · answered `{ ok:false, error }` / redirected
 *       with `?error=`                                → ACTION_RETURNED_ERROR
 *     · answered fine                                 → a SUCCESS COUNT (no row)
 *     (a 5xx is NOT recorded here: the server already recorded the throw via
 *      onRequestError — recording it twice would split one failure in two.)
 *   SAME-ORIGIN /api CALLS — no answer after 15 s, or a 5xx.
 *   TAPS (one document listener)
 *     · a tap on a button / link / [role=button] that within 2 s causes no
 *       navigation, no request, no dialog, no DOM change near it, no scroll,
 *       no focus move                                 → DEAD_TAP
 *       (looked for from the press, not only the click: a press that answers
 *        on its lift — the seat plan's tables — has answered before its click)
 *     · the same element tapped 3+ times in 2 s       → RAGE_TAP
 *   DEAD ENDS — an in-app tap that lands on the not-found page, on a
 *     forwarding stub (the address you tapped is not where you ended up), or
 *     on a #section that is not on the page          → DEAD_END (+ where it came from)
 *   CRASHES — uncaught errors and unhandled rejections → PAGE_CRASH
 *     (error boundaries report through lib/telemetry/report-crash.ts)
 *   DROP-OFF — steps of the guided flows in lib/telemetry/flows.ts, as counts.
 *
 * Every label and path is scrubbed here AND again at the ingest. No personal
 * data, no per-person rows.
 */

import {
  normalizeLabel,
  normalizePath,
  readActionResult,
  redirectSaysFailed,
} from '@/lib/telemetry/fault-normalize';
import { FLOWS, reachStep, type FlowDef, type FlowRuns } from '@/lib/telemetry/flows';
import { LANE_ENDPOINT } from '@/lib/papic-upload/lanes';

export const ACTION_TIMEOUT_MS = 15_000;
export const DEAD_TAP_WINDOW_MS = 2_000;
export const RAGE_WINDOW_MS = 2_000;
export const RAGE_TAPS = 3;
const INGEST = '/api/telemetry/client-fault';

// ── pure pieces (exported for the tests) ─────────────────────────────────────

export type WireFault = {
  event_type: string;
  element_name: string | null;
  file_path: string | null;
  error_message: string | null;
  payload_snapshot: Record<string, unknown>;
};

/**
 * A rage counter: true exactly once per burst, on the RAGE_TAPS-th tap of the
 * same key within RAGE_WINDOW_MS.
 */
export function createRageCounter(windowMs = RAGE_WINDOW_MS, n = RAGE_TAPS) {
  const taps = new Map<unknown, number[]>();
  return (key: unknown, now: number): boolean => {
    const recent = (taps.get(key) ?? []).filter((t) => now - t < windowMs);
    recent.push(now);
    taps.set(key, recent);
    if (taps.size > 50) {
      for (const k of taps.keys()) {
        if (k !== key) taps.delete(k);
        if (taps.size <= 25) break;
      }
    }
    return recent.length === n;
  };
}

/** Everything a tap can cause. Any one of them is an answer. */
export type TapSignals = {
  navigated: boolean;
  requested: boolean;
  dialogOpened: boolean;
  mutatedNearby: boolean;
  scrolled: boolean;
  focusMoved: boolean;
  leftPage: boolean;
};

export function isDeadTap(s: TapSignals): boolean {
  return !(s.navigated || s.requested || s.dialogOpened || s.mutatedNearby || s.scrolled || s.focusMoved || s.leftPage);
}

/**
 * 👆 AN ANSWER ON THE PRESS IS AN ANSWER (live, Admin › Problems, Dec 2026: "Table N — drag to move button on the guest
 * list — tap did nothing", 18 times, came back twice). The seat plan — like any press that can become a drag — answers
 * a tap when the finger LIFTS (`pointerup`): the table is picked or let go then, and React draws it before the browser
 * sends the click. The watcher began looking at the click, so it never saw the answer and called the tap dead. It now
 * also looks from the press (`pointerdown`) on the same thing: a change near it between the press and the click is the
 * tap's answer. A press on one thing and a click on another proves nothing (a drag that ended elsewhere).
 * 🔒 lib/telemetry/an-answer-on-the-press-is-an-answer.test.ts
 */
export type PressWatch = { el: unknown; at: number; mutated: boolean };
export function answeredDuringPress(press: PressWatch | null, clicked: unknown, now: number): boolean {
  return press !== null && press.el === clicked && press.mutated && now - press.at <= DEAD_TAP_WINDOW_MS;
}

/** A stepper or a carousel arrow is MEANT to be tapped fast. */
/* …and so is a stepper that names what it steps (live, Admin › Problems, Dec 2026: "Next month" 11 times, "More guests",
   "Previous month", "Zoom in" / "Zoom out" — a person paging a calendar to a date a year away taps Next month a dozen
   times, and each tap DID answer). Only these step words, each followed by one of these nouns — a slow "Next step" or
   "More options" is still a rage tap. 🔒 lib/telemetry/a-stepper-is-not-a-rage-tap.test.ts */
const REPEATABLE_LABEL =
  /^(?:\+|-|−|＋|plus|minus|increase|decrease|add one|remove one|next|previous|prev|more|less|›|‹|>|<|zoom in|zoom out|(?:next|previous|prev) (?:month|year|week|day|photo|page)|(?:more|fewer|less) (?:guests?|seats?|tables?|days?))$/i;
export function isRepeatableLabel(label: string): boolean {
  return REPEATABLE_LABEL.test(label.trim());
}

/** Errors that are noise, not a person's failure. */
export function isIgnorableError(message: string): boolean {
  return /ResizeObserver loop|^Script error\.?$|NEXT_REDIRECT|NEXT_NOT_FOUND|AbortError|The user aborted|Load failed$|cancelled|canceled/i.test(
    message,
  );
}

/**
 * IN-APP BROWSER BRIDGE NOISE (live, Dec 2026: the Facebook ad landing pages). Facebook, Instagram, Messenger,
 * TikTok, WeChat and the Google app open our links in their own web view and inject their own scripts into it.
 * Those scripts throw on their own (a bridge that is not ready, a Java object Android already released) and the
 * throw reaches OUR `window.error` listener, so it was counted as a "page crash" of /start and /for-suppliers
 * although the page never broke. Our code calls none of these bridges (`git grep` finds no use of any name below).
 *
 * A message is skipped ONLY when BOTH hold: it names one of these bridges, AND it came from a script that is not
 * our bundle (no `/_next/` file and no `/_next/` frame in its stack). The same words thrown from our own bundle
 * are still a crash. `in-app-browser-bridge-noise.test.ts` holds this list and both halves.
 */
export const WEBVIEW_BRIDGE_ERRORS: readonly RegExp[] = [
  /WebViewJavascriptBridge/, // iOS in-app browsers (TikTok and others) — the bridge object is not defined yet
  /Java object is gone/, // Android web view: the app released its injected Java object (Facebook / Instagram / Messenger)
  /Error invoking postMessage/, // the same Android bridge's postMessage call
  /_AutofillCallbackHandler/, // Facebook / Instagram iOS autofill script
  /WeixinJSBridge/, // WeChat
  /instantSearchSDKJSBridgeClearHighlight/, // Microsoft Edge on iOS
  /Can't find variable: gmo\b/, // the Google app on iOS
];

/** True when a file or stack frame is our own Next.js bundle. */
export function fromOurBundle(where: { file?: string | null; stack?: string | null }): boolean {
  return /\/_next\//.test(where.file ?? '') || /\/_next\//.test(where.stack ?? '');
}

/** An in-app browser's own injected script threw. Never true for an error from our bundle. */
export function isInAppBridgeNoise(message: string, where: { file?: string | null; stack?: string | null }): boolean {
  if (!WEBVIEW_BRIDGE_ERRORS.some((re) => re.test(message))) return false;
  return !fromOurBundle(where);
}

/**
 * Chromium writes "Uncaught " in front of every ErrorEvent message. The name scrub then read "Uncaught Error" as a
 * person's two-word name and stored "Error: [name]: …". The prefix says nothing the event type does not.
 */
export function crashMessage(name: string, message: string): string {
  return `${name || 'Error'}: ${message.replace(/^Uncaught\s+(?:\w*Error:\s*)?/, '')}`;
}

/** Where a crash's script lives, without its query: our path, another site, or none (an injected script). */
export function scriptWhere(file: string | null | undefined, origin: string): string {
  if (!file) return 'none';
  try {
    const u = new URL(file, origin);
    if (u.origin !== origin) return 'other-site';
    return u.pathname.startsWith('/_next/') ? u.pathname.slice(0, 200) : normalizePath(u.pathname);
  } catch {
    return 'unreadable';
  }
}

/** Where an in-app tap ended up, judged once the navigation settled. */
export function judgeLanding(input: {
  tappedPath: string;
  tappedHash: string;
  fromPath: string;
  landedPath: string;
  notFoundShown: boolean;
  sectionFound: boolean | null; // null = not checked (no hash)
}): { reason: 'not_found' | 'forwarded' | 'missing_section'; to: string; landed?: string } | null {
  const to = input.tappedPath + (input.tappedHash || '');
  if (input.notFoundShown) return { reason: 'not_found', to };
  if (input.landedPath !== input.tappedPath) {
    // A sign-in wall is a gate, not a stub.
    if (/^\/(?:login|signup|auth|reset-password|forgot-password)(?:\/|$)/.test(input.landedPath)) return null;
    if (input.landedPath === input.fromPath) return null; // never left: a dead tap, judged elsewhere
    return { reason: 'forwarded', to, landed: input.landedPath };
  }
  if (input.tappedHash && input.sectionFound === false) return { reason: 'missing_section', to };
  return null;
}

/**
 * ⏳ A PAGE STILL LOADING IS NOT A MISSING SECTION (live, Admin › Problems, Dec 2026: "A link to
 * /dashboard/…/vendors/…/workspace#deposit on the couple's suppliers — led to a section that is not on the page").
 * The "Amount to pay" link is a soft navigation into the supplier workspace, and the Suppliers route's own loading
 * screen (`vendors/loading.tsx`: a skeleton, or the last-seen copy) is what is on the page 1.8 s after the tap — the
 * deposit card (`#deposit`) arrives with the workspace a moment later. While a loading screen is up the section is
 * asked for again, up to `LANDING_WAIT_MS` after the tap; a loaded page without it is still filed.
 */
export const LANDING_WAIT_MS = 12_000;
/** What a loading screen wears: the skeletons' `aria-busy` (`components/skeletons`), the last-seen copy's mark. */
export const LOADING_SCREEN = '[aria-busy="true"], [data-last-seen-view]';
export function waitForSection(input: {
  hash: boolean;
  sectionFound: boolean | null;
  loading: boolean;
  sinceTapMs: number;
}): boolean {
  return input.hash && input.sectionFound === false && input.loading && input.sinceTapMs < LANDING_WAIT_MS;
}

/**
 * ✍ WHERE A HARD LOAD CAME FROM — or null when it is not a page a person went to (live, Dec 2026: `DEAD_END ·
 * missing_section /[slug]#your-details ← /dashboard/[id]/launch`). The Event Hub Maker draws the guest page in a
 * FRAME (`makerPageCanvasSrc`, the RSVP "replied" canvas asks for `#your-details`); a frame's referrer is the Maker,
 * so its load was judged as if the couple had tapped a link there — and with the RSVP card off, the sheet is not
 * drawn and the frame was filed as a dead end. A framed page is a picture inside another page, not a destination:
 * only a top-level load is judged here. Taps INSIDE a frame are still judged as taps.
 */
export function hardArrivalFrom(input: { referrer: string; origin: string; framed: boolean }): string | null {
  if (input.framed || !input.referrer) return null;
  const ref = new URL(input.referrer);
  return ref.origin === input.origin ? ref.pathname : null;
}

/** Build the wire body the ingest accepts. Paths/labels normalised here (and again server-side). */
export function wire(
  kind: string,
  parts: {
    action?: string | null;
    actionId?: string | null;
    element?: string | null;
    message?: string | null;
    page: string;
    from?: string | null;
    to?: string | null;
    extra?: Record<string, unknown>;
  },
): WireFault {
  return {
    event_type: kind,
    element_name: parts.element ? normalizeLabel(parts.element) : null,
    file_path: null,
    error_message: parts.message ? parts.message.slice(0, 2000) : null,
    payload_snapshot: {
      page: normalizePath(parts.page, true),
      ...(parts.from ? { from: normalizePath(parts.from, true) } : {}),
      ...(parts.to ? { to: normalizePath(parts.to, true) } : {}),
      ...(parts.action ? { action: parts.action } : {}),
      ...(parts.actionId ? { action_id: parts.actionId } : {}),
      ...(parts.extra ?? {}),
    },
  };
}

/**
 * ✍ RW-285d (live walk, 14 Nov 2026): the words a person can see, one space between pieces. `textContent` glued an
 * avatar's hidden initial onto the name ("I" + "Indalecio" → "IIndalecio") and ran pieces together; hidden text
 * (`aria-hidden="true"`) is skipped and each text piece is separated.
 */
export function visibleText(el: Element): string {
  const parts: string[] = [];
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      parts.push(n.nodeValue ?? '');
      return;
    }
    if (n.nodeType !== 1) return;
    if ((n as Element).getAttribute('aria-hidden') === 'true') return;
    n.childNodes.forEach(walk);
  };
  walk(el);
  return parts.join(' ');
}

/** The visible name of a tapped thing. */
export function labelOf(el: Element): string {
  const aria = el.getAttribute('aria-label') || el.getAttribute('title');
  if (aria) return aria;
  const text = visibleText(el).replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 60);
  const img = el.querySelector('img[alt]');
  if (img) return img.getAttribute('alt') ?? '';
  return el.tagName.toLowerCase();
}

export type RequestEnv = {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (h: never) => void;
  send: (w: WireFault) => void;
  count: (key: string) => void;
};

/**
 * ✍ THE VERSION CHECK IS A CONNECTION PROBE, NOT A PRESS (live, Dec 2026: Admin › Problems' top row, 22 times in 60
 * days — `BUTTON_TIMEOUT · route:/api/health` on `/[slug]/invite/enter`, "no answer after 15s").
 * `/api/health` answers from memory (no database, no storage: `app/api/health/route.ts`), so it is never slow on our
 * side. The root layout's stale-tab check (`app/_components/stale-tab-notice.tsx`) calls it when a tab is shown again —
 * a guest coming back to the invitation from Messenger on a phone that is still waking its network. When it does not
 * answer, that is the guest's connection, and the notice itself already says nothing. So no timeout is filed for it.
 * Only this exact path, only the timeout: a 5xx from it is still recorded.
 */
export const CONNECTION_PROBE_PATHS: readonly string[] = ['/api/health'];

export function isConnectionProbe(apiPath: string | null): boolean {
  return apiPath !== null && CONNECTION_PROBE_PATHS.includes(apiPath);
}

/**
 * 📷 A SHOT'S WAY UP IS THE QUEUE'S, NOT THE PRESS'S (live, Admin › Problems, Dec 2026: "Stop recording button on
 * /papic/seat/… — no answer", 5 times, came back once). Stop ends the clip at once and the clip is SAVED ON THE PHONE
 * first (`saveShot`, lib/papic-upload/browser.ts — the timer tag says "Saved"); the uploader then sends it through its
 * lane (`callLane`, lib/papic-upload/lanes.ts) whenever there is signal, and keeps trying. That lane call starts within
 * a second of the tap, so on a wedding hall's weak signal its slow answer was filed against Stop as a hung button —
 * though nobody was waiting on it: the camera was already free, and the thumbnail's ring and the line under it say how
 * the sending is going (and "Couldn't save N" when it cannot). So a lane call's TIMEOUT is not filed. Only these exact
 * paths, only the timeout: a 5xx from them is still recorded. 🔒 lib/telemetry/a-shot-on-its-way-up-is-not-a-press.test.ts
 */
export const QUEUE_SEND_PATHS: readonly string[] = Object.values(LANE_ENDPOINT);

export function isQueueSend(apiPath: string | null): boolean {
  return apiPath !== null && QUEUE_SEND_PATHS.includes(apiPath);
}

/**
 * Watch ONE request a person's press started — a Server Action (`actionId`)
 * or a same-origin /api call (`apiPath`). Exported so the tests drive the real
 * branch with a fake clock and a fake response.
 */
export function watchRequest(
  p: Promise<Response>,
  meta: { actionId: string | null; apiPath: string | null; page: string; element: string | null },
  env: RequestEnv,
): void {
  const { actionId, apiPath, page, element } = meta;
  const action = apiPath ? `route:${normalizePath(apiPath)}` : null;
  let answered = false;
  const timer = env.setTimeout(() => {
    if (answered || isConnectionProbe(apiPath) || isQueueSend(apiPath)) return;
    env.send(wire('BUTTON_TIMEOUT', { action, actionId, element, page, message: `no answer after ${ACTION_TIMEOUT_MS / 1000}s` }));
  }, ACTION_TIMEOUT_MS);

  p.then(
    (res) => {
      answered = true;
      env.clearTimeout(timer as never);
      if (res.status >= 500) {
        // An action's 5xx is a THROW the server already recorded (onRequestError);
        // an /api 5xx may be a returned one, so it is recorded.
        if (apiPath) env.send(wire('ACTION_RETURNED_ERROR', { action, element, page, message: `HTTP ${res.status}` }));
        return;
      }
      if (apiPath) {
        env.count(`route:${apiPath}`);
        return;
      }
      const redirectFailure = redirectSaysFailed(res.headers.get('x-action-redirect'));
      if (redirectFailure) {
        env.send(wire('ACTION_RETURNED_ERROR', { actionId, element, page, message: redirectFailure }));
        return;
      }
      res
        .clone()
        .text()
        .then((text) => {
          const r = readActionResult(text);
          if (r.failed) env.send(wire('ACTION_RETURNED_ERROR', { actionId, element, page, message: r.message }));
          else env.count(`id:${actionId}`);
        })
        .catch(() => {});
    },
    () => {
      answered = true;
      env.clearTimeout(timer as never);
    },
  );
}

// ── the installer ────────────────────────────────────────────────────────────

type Win = Window & typeof globalThis & { __snFaultObserver?: boolean };

const TAPPABLE = 'button, a[href], [role="button"], [role="link"], summary';
const DIALOGS = 'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]';

export function installFaultObserver(win: Win = window as Win): void {
  if (win.__snFaultObserver) return;
  win.__snFaultObserver = true;
  const doc = win.document;
  const loc = win.location;
  const origFetch = win.fetch.bind(win);

  // ── reporting ──
  const sentAt = new Map<string, number>();
  let budget = 25; // per page lifetime — a loop must not become a flood
  function send(body: WireFault): void {
    const key = `${body.event_type}|${String(body.payload_snapshot.action ?? '')}|${body.element_name ?? ''}|${body.error_message ?? ''}`;
    const now = Date.now();
    if ((sentAt.get(key) ?? 0) > now - 30_000 || budget <= 0) return;
    sentAt.set(key, now);
    budget -= 1;
    try {
      void origFetch(INGEST, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        keepalive: true,
      }).catch(() => {});
    } catch {
      /* never surface */
    }
  }

  // ── success counts (and flow steps) — batched, flushed on hide ──
  const counts = new Map<string, number>();
  function count(key: string): void {
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  function flush(): void {
    if (counts.size === 0) return;
    const body = JSON.stringify({ counts: [...counts].map(([a, ok]) => ({ a, ok })) });
    counts.clear();
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (!(win.navigator.sendBeacon && win.navigator.sendBeacon(INGEST, blob))) {
        void origFetch(INGEST, { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
      }
    } catch {
      /* dropped counts are acceptable; a thrown flush is not */
    }
  }
  win.addEventListener('pagehide', flush);
  doc.addEventListener('visibilitychange', () => {
    if (doc.visibilityState === 'hidden') flush();
  });
  win.setInterval(flush, 60_000);

  // ── what was tapped last (an action's failure names the button) ──
  let lastTap: { label: string; at: number } | null = null;
  let netCount = 0;

  // ── fetch: actions, /api calls ──
  win.fetch = function observedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    netCount += 1;
    let actionId: string | null = null;
    let url = '';
    try {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
      actionId = headers.get('next-action');
      url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    } catch {
      /* unreadable request — observe nothing */
    }
    const p = origFetch(input as RequestInfo, init);
    let apiPath: string | null = null;
    if (!actionId && url) {
      try {
        const u = new URL(url, loc.href);
        if (u.origin === loc.origin && u.pathname.startsWith('/api/') && !u.pathname.startsWith('/api/telemetry/')) {
          apiPath = u.pathname;
        }
      } catch {
        /* not a URL */
      }
    }
    if (!actionId && !apiPath) return p;

    watchRequest(p, {
      actionId,
      apiPath,
      page: loc.pathname,
      element: lastTap && Date.now() - lastTap.at < 3_000 ? lastTap.label : null,
    }, { setTimeout: win.setTimeout.bind(win), clearTimeout: win.clearTimeout.bind(win), send, count });
    return p;
  } as typeof fetch;

  // ── navigation (soft nav patches + popstate + hashchange) ──
  let pending: { path: string; hash: string; from: string; at: number } | null = null;
  function afterNav(): void {
    win.setTimeout(scanFlows, 700);
    const nav = pending;
    if (!nav || Date.now() - nav.at > 10_000) return;
    const judge = () => {
      if (pending !== nav) return;
      const hash = nav.hash.slice(1);
      let sectionFound: boolean | null = null;
      if (hash) {
        let id = hash;
        try {
          id = decodeURIComponent(hash);
        } catch {
          /* keep raw */
        }
        const esc = (s: string) => s.replace(/["\\]/g, '\\$&');
        sectionFound = Boolean(
          doc.getElementById(id) ||
            doc.getElementsByName(id)[0] ||
            doc.querySelector(
              `[href$="#${esc(id)}"][aria-current],[href$="#${esc(id)}"][aria-selected="true"],[href$="#${esc(id)}"][data-active],[href$="#${esc(id)}"][data-state="active"]`,
            ),
        );
      }
      /* ⏳ The page that holds the #section may still be loading (its skeleton, or its last-seen copy) — wait for it
         before calling the section missing. 🔒 a-loading-page-is-not-a-missing-section.test.ts */
      if (
        waitForSection({
          hash: Boolean(hash),
          sectionFound,
          loading: Boolean(doc.querySelector(LOADING_SCREEN)),
          sinceTapMs: Date.now() - nav.at,
        })
      ) {
        win.setTimeout(judge, 600);
        return;
      }
      pending = null;
      const verdict = judgeLanding({
        tappedPath: nav.path,
        tappedHash: nav.hash,
        fromPath: nav.from,
        landedPath: loc.pathname,
        notFoundShown: Boolean(doc.querySelector('[data-dead-end]')),
        sectionFound,
      });
      if (verdict) {
        send(
          wire('DEAD_END', {
            // One issue per DOOR: the dead address AND the page whose link
            // led there — the page is what gets retargeted.
            action: `${verdict.reason} ${normalizePath(verdict.to, true)} ← ${normalizePath(nav.from)}`,
            page: loc.pathname + loc.hash,
            from: nav.from,
            to: verdict.to,
            message: verdict.reason,
            extra: verdict.landed ? { landed: normalizePath(verdict.landed) } : {},
          }),
        );
      }
    };
    win.setTimeout(judge, 1_800);
  }
  for (const m of ['pushState', 'replaceState'] as const) {
    const orig = win.history[m].bind(win.history);
    win.history[m] = function patched(...args: Parameters<History['pushState']>) {
      const r = orig(...args);
      afterNav();
      return r;
    } as History['pushState'];
  }
  win.addEventListener('popstate', afterNav);
  win.addEventListener('hashchange', afterNav);

  // ── a page reached from one of OUR pages (hard navigation) ──
  try {
    const from = hardArrivalFrom({ referrer: doc.referrer, origin: loc.origin, framed: win.self !== win.top });
    if (from) {
      pending = { path: loc.pathname, hash: loc.hash, from, at: Date.now() };
      afterNav();
    }
  } catch {
    /* no referrer, or a frame whose parent cannot be compared */
  }

  // ── flows ──
  let runs: FlowRuns = {};
  try {
    runs = JSON.parse(win.sessionStorage.getItem('sn-flow-runs') ?? '{}') as FlowRuns;
  } catch {
    runs = {};
  }
  function reach(flow: FlowDef, step: string): void {
    const counted = reachStep(runs, flow, step, Date.now());
    if (!counted) return;
    count(`flow:${flow.flow}:${counted}`);
    try {
      win.sessionStorage.setItem('sn-flow-runs', JSON.stringify(runs));
    } catch {
      /* private mode — runs live for this page only */
    }
  }
  function scanFlows(): void {
    for (const flow of FLOWS) {
      for (const s of flow.steps) {
        if (s.on !== 'view') continue;
        if (s.path && !s.path.test(loc.pathname)) continue;
        if (s.query && !s.query.test(loc.search)) continue;
        if (s.selector && !doc.querySelector(s.selector)) continue;
        if (!s.path && !s.query && !s.selector) continue;
        reach(flow, s.step);
      }
    }
  }
  function eventSteps(on: 'change' | 'submit' | 'tap', target: Element): void {
    for (const flow of FLOWS) {
      for (const s of flow.steps) {
        if (s.on !== on || !s.selector) continue;
        const hit = on === 'submit' ? target.matches(s.selector) : Boolean(target.closest(s.selector));
        if (hit) reach(flow, s.step);
      }
    }
  }
  doc.addEventListener(
    'change',
    (e) => {
      if (e.target instanceof Element) eventSteps('change', e.target);
    },
    true,
  );
  doc.addEventListener(
    'submit',
    (e) => {
      if (e.target instanceof Element) eventSteps('submit', e.target);
      win.setTimeout(scanFlows, 900);
    },
    true,
  );
  scanFlows();

  // ── taps ──
  const isRage = createRageCounter();
  let watching: (() => void) | null = null;
  let lastPickerAt = 0;
  /* 📤 THE PHONE'S SHARE SHEET IS AN ANSWER TOO (live, Admin › Problems, Dec 2026: "Send … their invite button on the
     couple's suppliers — tap did nothing", 3 times). The press opens the share sheet (`navigator.share`, through
     `shareInvite`), which is drawn by the phone, not the page — and iOS fires no blur or visibilitychange for it. The
     sheet's opening is noted here, the same way as the photo picker's. 🔒 a-share-sheet-is-an-answer.test.ts */
  let lastSheetAt = 0;
  try {
    const nav = win.navigator as Navigator & { share?: (data?: ShareData) => Promise<void> };
    if (typeof nav.share === 'function') {
      const origShare = nav.share.bind(nav);
      Object.defineProperty(nav, 'share', {
        configurable: true,
        writable: true,
        value: (data?: ShareData) => {
          lastSheetAt = Date.now();
          return origShare(data);
        },
      });
    }
  } catch {
    /* a browser that will not let it be wrapped — its sheets are judged as before */
  }
  /** The few ancestors around a pressed thing whose change counts as its answer (a portal on <body> counts too). */
  const nearOf = (el: Element): Element => {
    let near: Element = el;
    for (let i = 0; i < 3 && near.parentElement && near.parentElement !== doc.body; i++) near = near.parentElement;
    return near;
  };
  /* 👆 The press, watched from `pointerdown` (`answeredDuringPress`): what a press-and-lift answers before its click.
     Capture phase on the document, so it is listening before the page's own press handlers run. */
  let press: (PressWatch & { stop: () => void }) | null = null;
  doc.addEventListener(
    'pointerdown',
    (e) => {
      press?.stop();
      press = null;
      const el = e.target instanceof Element ? e.target.closest(TAPPABLE) : null;
      if (!el) return;
      const p: PressWatch & { stop: () => void } = { el, at: Date.now(), mutated: false, stop: () => {} };
      const seen = () => {
        p.mutated = true;
      };
      const mo = new MutationObserver(seen);
      mo.observe(nearOf(el), { subtree: true, childList: true, attributes: true, characterData: true });
      const bodyMo = new MutationObserver(seen);
      bodyMo.observe(doc.body, { childList: true });
      const timer = win.setTimeout(() => p.stop(), DEAD_TAP_WINDOW_MS);
      p.stop = () => {
        // Records still queued (the lift's render, a moment before the click) are read before letting go.
        if (mo.takeRecords().length || bodyMo.takeRecords().length) p.mutated = true;
        mo.disconnect();
        bodyMo.disconnect();
        win.clearTimeout(timer);
      };
      press = p;
    },
    true,
  );
  doc.addEventListener(
    'click',
    (e) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      /* 📷 A button that opens a HIDDEN file input (`input.click()`) answers with the phone's photo picker, which this
         page cannot see (live: "Upload a photo — tap did nothing" on create-an-event). The input's own click comes
         through here first; note it, so the tap that caused it is never called dead. 🔒 a-stepper-is-not-a-rage-tap */
      if (target instanceof HTMLInputElement && target.type === 'file') {
        lastPickerAt = Date.now();
        return;
      }
      eventSteps('tap', target);
      win.setTimeout(scanFlows, 900);
      const el = target.closest(TAPPABLE);
      if (!el) return;
      const label = labelOf(el);
      lastTap = { label, at: Date.now() };
      const page = loc.pathname;

      // Excluded: disabled, decorative, opt-outs, things whose answer happens
      // outside this page (new tab, download, phone, mail, file picker), and a
      // submit the browser refused because a field is invalid.
      const a = el instanceof HTMLAnchorElement ? el : null;
      const fileInput =
        el.querySelector('input[type="file"]') ||
        (el.closest('label')?.querySelector('input[type="file"]') ?? null);
      const form = el instanceof HTMLButtonElement && el.type === 'submit' ? el.form : null;
      if (
        (el as HTMLButtonElement).disabled ||
        el.getAttribute('aria-disabled') === 'true' ||
        /* ⏳ A button that SAYS it is working (`aria-busy="true"` — ActionButton's `busy`, "Closing…") already answered
           the first press; another press while it works is not a tap that went unanswered, nor a rage tap (live:
           "Close button on /open-shop — tapped again and again"). 🔒 lib/telemetry/a-shot-on-its-way-up-is-not-a-press.test.ts */
        el.getAttribute('aria-busy') === 'true' ||
        el.closest('[data-decorative], [aria-hidden="true"], [inert], [data-tap-ok]') ||
        (a && (a.target === '_blank' || a.hasAttribute('download') || /^(?:tel|mailto|sms|javascript|blob|data):/i.test(a.getAttribute('href') ?? ''))) ||
        fileInput ||
        (form && !form.checkValidity())
      ) {
        return;
      }

      if (isRage(el, Date.now()) && !el.closest('[data-repeat-ok], [role="spinbutton"]') && !isRepeatableLabel(label)) {
        send(wire('RAGE_TAP', { action: `${normalizePath(page)} · ${normalizeLabel(label)}`, element: label, page, message: `tapped ${RAGE_TAPS}+ times in ${RAGE_WINDOW_MS / 1000}s` }));
      }

      // Dead-end tracking for in-app links.
      if (a) {
        try {
          const u = new URL(a.href, loc.href);
          if (u.origin === loc.origin) pending = { path: u.pathname, hash: u.hash, from: page, at: Date.now() };
        } catch {
          /* unparsable href */
        }
      }

      // Dead tap: did ANYTHING answer within the window?
      watching?.();
      const tapAt = Date.now();
      const before = { href: loc.href, net: netCount, dialogs: doc.querySelectorAll(DIALOGS).length, active: doc.activeElement };
      const s: TapSignals = { navigated: false, requested: false, dialogOpened: false, mutatedNearby: false, scrolled: false, focusMoved: false, leftPage: false };
      // 👆 What the press already answered, on its lift, before this click (`answeredDuringPress`).
      const pressed = press as (PressWatch & { stop: () => void }) | null;
      pressed?.stop();
      if (answeredDuringPress(pressed, el, tapAt)) s.mutatedNearby = true;
      press = null;
      const near = nearOf(el);
      const mo = new MutationObserver(() => {
        s.mutatedNearby = true;
      });
      mo.observe(near, { subtree: true, childList: true, attributes: true, characterData: true });
      const bodyMo = new MutationObserver(() => {
        s.mutatedNearby = true; // a portal: sheet / toast appended to <body>
      });
      bodyMo.observe(doc.body, { childList: true });
      // 💬 The app's one toast row (`toast-provider.tsx`) sits inside the app, far from the button: a note rising there is
      //    the answer ("Done is off — …"). 🔒 lib/telemetry/a-note-is-an-answer.test.ts
      const toasts = doc.querySelector('[data-toasts]');
      if (toasts) bodyMo.observe(toasts, { childList: true });
      const onScroll = () => {
        s.scrolled = true;
      };
      const onLeave = () => {
        s.leftPage = true;
      };
      const onInput = () => {
        s.mutatedNearby = true;
      };
      win.addEventListener('scroll', onScroll, true);
      win.addEventListener('blur', onLeave);
      doc.addEventListener('visibilitychange', onLeave);
      doc.addEventListener('input', onInput, true);
      doc.addEventListener('change', onInput, true);
      const stop = () => {
        mo.disconnect();
        bodyMo.disconnect();
        win.removeEventListener('scroll', onScroll, true);
        win.removeEventListener('blur', onLeave);
        doc.removeEventListener('visibilitychange', onLeave);
        doc.removeEventListener('input', onInput, true);
        doc.removeEventListener('change', onInput, true);
        win.clearTimeout(timer);
        if (watching === stop) watching = null;
      };
      const timer = win.setTimeout(() => {
        s.navigated = loc.href !== before.href;
        s.requested = netCount !== before.net;
        s.dialogOpened = doc.querySelectorAll(DIALOGS).length !== before.dialogs;
        s.focusMoved = doc.activeElement !== before.active && doc.activeElement !== el;
        if (lastPickerAt >= tapAt || lastSheetAt >= tapAt) s.leftPage = true; // a picker or share sheet opened: the answer is outside this page
        const connected = el.isConnected;
        stop();
        if (connected && isDeadTap(s)) {
          send(wire('DEAD_TAP', { action: `${normalizePath(page)} · ${normalizeLabel(label)}`, element: label, page, message: `nothing happened within ${DEAD_TAP_WINDOW_MS / 1000}s` }));
        }
      }, DEAD_TAP_WINDOW_MS);
      watching = stop;
    },
    true,
  );

  // ── crashes nobody caught ──
  const crash = (message: string, extra: Record<string, unknown>, where: { file?: string | null; stack?: string | null }) => {
    if (!message || isIgnorableError(message)) return;
    if (isInAppBridgeNoise(message, where)) return; // an in-app browser's own script threw; our page did not
    send(
      wire('PAGE_CRASH', {
        action: `uncaught ${normalizePath(loc.pathname)}`,
        page: loc.pathname,
        message,
        extra: { ...extra, script: scriptWhere(where.file, loc.origin), ours: fromOurBundle(where) },
      }),
    );
  };
  win.addEventListener('error', (e) => {
    // Resource load errors (an <img> 404) have no `error` and are not crashes.
    if (!(e instanceof ErrorEvent) || !e.error) return;
    const err = e.error as Error;
    crash(crashMessage(err.name ?? 'Error', e.message), { source: 'window.error', line: e.lineno || null }, {
      file: e.filename,
      stack: typeof err.stack === 'string' ? err.stack : null,
    });
  });
  win.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as unknown;
    crash(r instanceof Error ? `${r.name}: ${r.message}` : String(r ?? ''), { source: 'unhandledrejection' }, {
      file: null,
      stack: r instanceof Error && typeof r.stack === 'string' ? r.stack : null,
    });
  });
}
