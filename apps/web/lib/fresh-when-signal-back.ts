/**
 * 📶 THE SAVED PAGE FINDS THE LINE BACK (28 Dec 2026).
 *
 * A page opened from the phone's saved copy says how old it is. When our server really answers again (`onSignalBack`, so
 * never on the browser's word), it loads the latest by itself: a guest reads her table on it. Once, and never over
 * something she is doing: a field she typed in, an open ticket or sheet, a camera or a sending page. Then it waits for the
 * next answer. After the one time, "Update now" is there (`HubSavedMark`).
 */
import { PASS_ANCHOR } from './arrival-action';
import { hasUnsavedTyping, pageIsKept } from './build-version';
import { onSignalBack } from './signal-back';

const KEY = 'setnayan:copy-refreshed:';
/** The same address loads itself again no sooner than this: on a line that only just answers, the copy may come back. */
export const FRESH_AGAIN_MS = 30 * 60_000;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Takes the one refresh of this address. A storage that cannot remember it gives none. */
export function claimFresh(store: Store | null, path: string, now: number): boolean {
  if (!store) return false;
  try {
    const last = Number(store.getItem(KEY + path));
    if (last && now - last < FRESH_AGAIN_MS) return false;
    store.setItem(KEY + path, String(now));
    return store.getItem(KEY + path) === String(now);
  } catch {
    return false;
  }
}

/** 🎫 Her ticket is being shown: it stands on the Me page itself, not over it. At the door it must not blink away. */
export function ticketOnScreen(doc: Pick<Document, 'getElementById'>, screenHeight: number): boolean {
  const ticket = doc.getElementById(PASS_ANCHOR);
  if (!ticket) return false;
  const r = (ticket.querySelector('img') ?? ticket).getBoundingClientRect();
  return r.height > 0 && Math.min(r.bottom, screenHeight) - Math.max(r.top, 0) >= r.height / 3;
}

/** Is something open over the page, or in her hands? */
function inUse(doc: Document): boolean {
  if (pageIsKept(doc) || hasUnsavedTyping(doc) || ticketOnScreen(doc, window.innerHeight)) return true;
  return Array.from(doc.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open]')).some((el) => el.getClientRects().length > 0);
}

/** Starts the wait; returns the way to stop it. */
export function freshWhenSignalBack(o: {
  store: Store | null;
  path: string;
  busy: () => boolean;
  reload: () => void;
  back?: (go: () => void) => () => void;
  now?: () => number;
}): () => void {
  const back = o.back ?? onSignalBack;
  const now = o.now ?? Date.now;
  let stop = () => {};
  const wait = () => {
    stop = back(() => {
      if (o.busy()) wait();
      else if (claimFresh(o.store, o.path, now())) o.reload();
    });
  };
  wait();
  return () => stop();
}

/** …on this page. A keystroke anywhere on it counts for as long as the page stands. */
export function freshThisPage(): () => void {
  let typed = false;
  const onInput = () => void (typed = true);
  document.addEventListener('input', onInput, true);
  let store: Store | null = null;
  try {
    store = window.sessionStorage;
  } catch {
    // No storage: it cannot promise "once", so the button alone.
  }
  const stop = freshWhenSignalBack({
    store,
    path: window.location.pathname + window.location.search,
    busy: () => typed || inUse(document),
    reload: () => window.location.reload(),
  });
  return () => {
    document.removeEventListener('input', onInput, true);
    stop();
  };
}
