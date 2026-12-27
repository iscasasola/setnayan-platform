/**
 * 📶 R15 — NEEDS INTERNET (owner 2026-11-24, DECISION_LOG "The supplier dashboard works offline…", the greyed-buttons
 * ruling, and R18 for the guest Event Hub). One rule, on every side:
 *   · a control that cannot work without a connection STAYS IN PLACE and greys out, and its label says "Needs
 *     internet" — never hidden, never a broken page;
 *   · a tap shows one quiet line, "Needs internet · it works again when you're back online", and does nothing else
 *     (`aria-disabled`, so a screen reader says why);
 *   · it turns normal by itself when the signal returns.
 *
 * Which controls: (1) every door to an ADDRESS that needs internet, wherever that door is drawn
 * (`NEEDS_INTERNET_ADDRESSES` — the reply and its meal choices, a personal-link hop, the avatar maker, the Maker,
 * signing in or up), so a new door to one of them greys with no
 * change; and (2) a control marked `data-needs-internet` (Live Watch, the live photo wall, a guest's privacy request,
 * the song request).
 *
 * 📷 THE CAMERA'S DOORS (27 Dec 2026). A camera that is OPEN works with no signal: its shots wait on the phone and go up
 * later, from the Event Hub too. OPENING it does not: the door goes through our server, which writes the guest's pass. So
 * every door to a Papic page (`NEEDS_OUR_SERVER`) greys too — but only when our server was really asked and gave no
 * answer (`watchSilence`, lib/signal-back.ts), never on the browser's word, so a slow line keeps its camera. A press asks
 * first, for `PRESS_WAIT_MS` at most, while the door shows it is working; it goes on when the server answers. The camera's
 * door says how many shots still wait on this phone, and that photos taken with the phone's own camera can be added later
 * — only where they can (`photosAddedLater`). Nothing else is touched: a camera open in another tab stays as it is, and
 * the shots that wait are sent by the page, not by this door.
 *
 * `startNeedsInternetGuard` is the one mechanism (mounted by `app/_components/offline-ready/needs-internet-guard.tsx`
 * on the guest Event Hub and on the couple's pages that open with no signal). It only writes ATTRIBUTES — never a
 * child of a React-drawn element — and removes only what it wrote. The look is `needs-internet.css` beside the guard.
 * Held by `lib/needs-internet.test.ts`, which runs this file against a document with the network off and on.
 */
import { formatCount } from './format-number';

export const NEEDS_INTERNET_ATTR = 'data-needs-internet';
export const NEEDS_INTERNET_WORD = 'Needs internet';
export const NEEDS_INTERNET_TAP = 'Needs internet · it works again when you’re back online';

/** Set on `<html>` while the browser says it is offline — the look keys on it. */
export const OFFLINE_ATTR = 'data-sn-offline';
/** The label the look draws after a control (or above a block): the word above. */
export const NI_WORD_ATTR = 'data-sn-ni-word';
/** A control the guard greyed (not an `ActionButton`, which wears its own waiting look). */
export const NI_GREY_ATTR = 'data-sn-ni-grey';
/** A block (not a button or a link) the guard greyed: its label sits above it, not after it. */
export const NI_BLOCK_ATTR = 'data-sn-ni-block';
/** Marks an `aria-disabled` / `data-waiting` the GUARD wrote — the only ones it ever removes. */
const NI_ARIA_SET = 'data-sn-ni-aria';
const NI_WAIT_SET = 'data-sn-ni-wait';

const INTERACTIVE = 'a[href],button,input,select,textarea,summary,[role="button"],[role="link"]';

/** Not a guest page: an app area whose second word could look like an event page's. */
const APP_AREA = '(?!dashboard/|vendor-dashboard/|admin/|api/)';

/**
 * The addresses that need internet, as `pathname + search`. A door to one of them greys wherever it is drawn. None of
 * them is a page the guest's saved copy keeps (`lib/offline-copy-addresses.ts` — held disjoint by the test).
 */
export const NEEDS_INTERNET_ADDRESSES: ReadonlyArray<{ why: string; re: RegExp }> = [
  { why: 'the reply and its meal choices', re: new RegExp(`^/${APP_AREA}(?:[a-z0-9-]+/)?[a-z0-9-]+/invite(?:[/?#]|$)`) },
  { why: 'a personal-link hop', re: /[?&]invite=/ },
  { why: 'a pass hop', re: new RegExp(`^/${APP_AREA}(?:[a-z0-9-]+/)?[a-z0-9-]+/(?:redeem|open-as-pass)(?:[/?#]|$)`) },
  // 📶 The 3D walk (`/venue`) and The Day's photos tab (`?tab=gallery`) left this list on 8 Dec 2026: both are pages
  // of the guest's saved copy now (the Gallery as a shell — its photos say "Photos need a signal."), so their doors
  // stay live with no signal and open the copy.
  { why: 'the avatar maker', re: new RegExp(`^/${APP_AREA}(?:[a-z0-9-]+/)?[a-z0-9-]+/avatar(?:[/?#]|$)`) },
  { why: 'the Maker', re: /^\/dashboard\/[^/?#]+\/launch(?:[/?#]|$)/ },
  { why: 'signing in or up', re: /^\/(?:login|signup)(?:[/?#]|$)/ },
];

/** Does a door to `href` (as drawn, resolved against the page's address) need internet? Same-origin only. */
export function needsInternetHref(href: string | null | undefined, pageHref: string): boolean {
  if (!href) return false;
  let at: URL;
  let page: URL;
  try {
    page = new URL(pageHref);
    at = new URL(href, page);
  } catch {
    return false;
  }
  if (at.origin !== page.origin) return false;
  const address = at.pathname + at.search;
  return NEEDS_INTERNET_ADDRESSES.some((a) => a.re.test(address));
}

/** The pages behind our server that no copy is kept of: every door of the Papic camera and its photos. */
export const NEEDS_OUR_SERVER = /^\/papic\//;
/** …of which these open the camera itself. */
const CAMERA_DOOR = /^\/papic\/(?:guest(?:[/?#]|$)|seat\/|me\/[^/?#]+\/session\?(?:[^#]*&)?next=guest(?:&|$))/;
/** How long a press waits for our server before it says so. */
export const PRESS_WAIT_MS = 6_000;
/** Set while a pressed door asks our server. */
export const NI_ASKING_ATTR = 'data-sn-ni-asking';
/** The shots waiting on this phone, on the camera's door. */
export const NI_WAITING_ATTR = 'data-sn-ni-waiting';

export type EventDaysSpan = { first: string; last: string };

/**
 * May a photo taken NOW with the phone's own camera be added later? Only on the event's own day(s) (no other day's photo
 * goes in — `phoneUploadGate`), and only while the hosts allow adding photos (`days` is null when they do not, or when it
 * could not be read). `today` is Manila's day, the gate's own.
 */
export function photosAddedLater(days: EventDaysSpan | null | undefined, today: string): boolean {
  return !!days && today >= days.first && today <= days.last;
}

const waitingWords = (n: number) => (n === 1 ? '1 photo is waiting on this phone' : `${formatCount(n)} photos are waiting on this phone`);

/** What a press on a camera's door says when our server does not answer. The note holds two short lines on a phone and cuts
 *  the rest, so it says one thing; how many shots wait stands on the door itself (`NI_WAITING_ATTR`). */
export function cameraDoorWords(o: { addLater: boolean; waiting: number }): string {
  if (o.addLater) return 'Needs internet. Use your phone’s camera, add photos here later.';
  return o.waiting > 0 ? `${NEEDS_INTERNET_WORD}. ${waitingWords(o.waiting)}.` : NEEDS_INTERNET_TAP;
}

/** What the guard asks about our server and this phone. Absent: the camera's doors are left alone. */
export type OurServer = {
  watch: (tell: (silent: boolean) => void) => { check: () => void; stop: () => void };
  answeredJustNow: () => boolean;
  answers: (ms: number) => Promise<boolean>;
  /** The saved copy is on screen: the page was opened because the network failed. */
  onCopy: () => boolean;
  addLater: () => boolean;
  waiting: () => Promise<number>;
};

type GuardWindow = Pick<Window, 'addEventListener' | 'removeEventListener' | 'location'> & {
  navigator: { onLine: boolean };
  requestAnimationFrame?: (cb: () => void) => number;
  MutationObserver?: typeof MutationObserver;
};

/**
 * Starts the one mechanism on a page. `say` shows the quiet line (the house toast). Returns the stop function.
 * Offline: every needs-internet control is `aria-disabled`, greyed and labelled, and a press on it is stopped before
 * any handler, link or form sees it. Online: every mark it wrote is gone, and the page is exactly as drawn.
 */
export function startNeedsInternetGuard(doc: Document, win: GuardWindow, say: (words: string) => void, server?: OurServer): () => void {
  const html = doc.documentElement;
  const offline = () => win.navigator.onLine === false;
  /** Our server was asked and gave no answer. */
  let silent = false;
  let waiting = 0;
  let pressed: Element | null = null;

  /** The address of a door to a Papic page, as `pathname + search`; null for anything else. A download is no door. */
  const papicDoor = (el: Element): string | null => {
    if (!server || el.hasAttribute('download')) return null;
    try {
      const page = new URL(win.location.href);
      const at = new URL(el.getAttribute('href') ?? '', page);
      return at.origin === page.origin && NEEDS_OUR_SERVER.test(at.pathname) ? at.pathname + at.search : null;
    } catch {
      return null;
    }
  };

  const targets = (): Element[] => {
    const off = offline();
    const out = new Set<Element>(off ? Array.from(doc.querySelectorAll(`[${NEEDS_INTERNET_ATTR}]`)) : []);
    for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
      if (off && needsInternetHref(a.getAttribute('href'), win.location.href)) out.add(a);
      else if (silent && papicDoor(a) !== null) out.add(a);
    }
    return [...out];
  };

  const press = (el: Element): Element[] => (el.matches(INTERACTIVE) ? [el] : Array.from(el.querySelectorAll(INTERACTIVE)));

  const mark = (el: Element) => {
    const actionButton = el.classList.contains('ab');
    const label = actionButton ? (el.querySelector('.lbl') ?? el) : el;
    label.setAttribute(NI_WORD_ATTR, NEEDS_INTERNET_WORD);
    if (actionButton) {
      if (!el.hasAttribute('data-waiting')) {
        el.setAttribute('data-waiting', '');
        el.setAttribute(NI_WAIT_SET, '');
      }
    } else {
      el.setAttribute(NI_GREY_ATTR, '');
      if (!el.matches(INTERACTIVE)) el.setAttribute(NI_BLOCK_ATTR, '');
    }
    for (const p of press(el)) {
      if (!p.hasAttribute('aria-disabled')) {
        p.setAttribute('aria-disabled', 'true');
        p.setAttribute(NI_ARIA_SET, '');
      }
    }
    if (waiting > 0 && CAMERA_DOOR.test(papicDoor(el) ?? '')) {
      label.setAttribute(NI_WORD_ATTR, `${NEEDS_INTERNET_WORD} · ${formatCount(waiting)} waiting`);
      el.setAttribute(NI_WAITING_ATTR, String(waiting));
    }
  };

  const clearAll = () => {
    for (const el of Array.from(doc.querySelectorAll(`[${NI_WORD_ATTR}],[${NI_GREY_ATTR}],[${NI_BLOCK_ATTR}]`))) {
      el.removeAttribute(NI_WORD_ATTR);
      el.removeAttribute(NI_GREY_ATTR);
      el.removeAttribute(NI_BLOCK_ATTR);
      el.removeAttribute(NI_WAITING_ATTR);
    }
    for (const el of Array.from(doc.querySelectorAll(`[${NI_ARIA_SET}]`))) {
      el.removeAttribute('aria-disabled');
      el.removeAttribute(NI_ARIA_SET);
    }
    for (const el of Array.from(doc.querySelectorAll(`[${NI_WAIT_SET}]`))) {
      el.removeAttribute('data-waiting');
      el.removeAttribute(NI_WAIT_SET);
    }
  };

  const apply = () => {
    clearAll();
    if (offline() || silent) {
      html.setAttribute(OFFLINE_ATTR, '');
      for (const el of targets()) mark(el);
    } else {
      html.removeAttribute(OFFLINE_ATTR);
    }
  };

  const count = async () => {
    waiting = server ? await server.waiting().catch(() => 0) : 0;
  };
  const countAgain = () => void count().then(() => silent && !stopped && apply());
  /** Back from the camera (its own tab, or the browser's button): more may wait by now. */
  const onFront = () => {
    if (silent && doc.visibilityState !== 'hidden') countAgain();
  };
  doc.addEventListener('visibilitychange', onFront);
  const watch = server?.watch((now) => {
    silent = now;
    apply();
    if (now) countAgain();
  });
  if (server?.onCopy()) watch?.check();

  /** A press on a Papic door: our server is asked first, unless it just answered. True when the press is ours. */
  const asksFirst = (e: Event): boolean => {
    const m = e as MouseEvent;
    const door = e.target && (e.target as Element).closest ? (e.target as Element).closest('a[href]') : null;
    if (!server || !door || papicDoor(door) === null) return false;
    // A new tab, or a press another part already took, is not this page leaving.
    if (m.button || m.metaKey || m.ctrlKey || m.shiftKey || m.altKey || door.getAttribute('target') === '_blank' || e.defaultPrevented) return false;
    if (!pressed && server.answeredJustNow()) return false;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (pressed) return true;
    pressed = door;
    door.setAttribute(NI_ASKING_ATTR, '');
    door.setAttribute('aria-busy', 'true');
    const done = () => {
      door.removeAttribute(NI_ASKING_ATTR);
      door.removeAttribute('aria-busy');
      pressed = null;
    };
    void server.answers(PRESS_WAIT_MS).then(async (ours) => {
      if (stopped) return;
      if (ours) {
        const href = door.getAttribute('href');
        // Still marked while the page leaves; a page that comes back from the browser's memory is as drawn.
        win.addEventListener('pagehide', done, { once: true });
        if (href) win.location.assign(href);
        return;
      }
      done();
      watch?.check();
      const camera = CAMERA_DOOR.test(papicDoor(door) ?? '');
      if (camera) await count();
      say(camera ? cameraDoorWords({ addLater: server.addLater(), waiting }) : NEEDS_INTERNET_TAP);
    });
    return true;
  };

  // A press on a needs-internet control, offline: stopped here (capture), before any handler, link or form.
  const blocked = (target: EventTarget | null): boolean => {
    if (!offline()) return false;
    const el = target && (target as Element).closest ? (target as Element).closest(`[${NEEDS_INTERNET_ATTR}],a[href]`) : null;
    if (!el) return false;
    return el.hasAttribute(NEEDS_INTERNET_ATTR) || needsInternetHref(el.getAttribute('href'), win.location.href);
  };
  const stop = (e: Event, target: EventTarget | null) => {
    if (!blocked(target)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    say(NEEDS_INTERNET_TAP);
  };
  const onClick = (e: Event) => {
    if (!asksFirst(e)) stop(e, e.target);
  };
  const onSubmit = (e: Event) => stop(e, (e as SubmitEvent).submitter ?? e.target);

  // Pages draw more after load (a soft navigation, a streamed part): marked as they arrive while offline.
  let queued = false;
  let stopped = false;
  const later = () => {
    if (queued || !(offline() || silent)) return;
    queued = true;
    const run = () => {
      queued = false;
      apply();
    };
    if (win.requestAnimationFrame) win.requestAnimationFrame(run);
    else run();
  };
  const observer = win.MutationObserver ? new win.MutationObserver(later) : null;

  doc.addEventListener('click', onClick, true);
  doc.addEventListener('submit', onSubmit, true);
  win.addEventListener('online', apply);
  win.addEventListener('offline', apply);
  if (doc.body) observer?.observe(doc.body, { childList: true, subtree: true });
  apply();

  return () => {
    stopped = true;
    watch?.stop();
    doc.removeEventListener('visibilitychange', onFront);
    doc.removeEventListener('click', onClick, true);
    doc.removeEventListener('submit', onSubmit, true);
    win.removeEventListener('online', apply);
    win.removeEventListener('offline', apply);
    observer?.disconnect();
    html.removeAttribute(OFFLINE_ATTR);
    clearAll();
  };
}
