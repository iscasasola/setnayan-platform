/**
 * 🔙 A BACK WHILE A SAVE IS OUT READS THE PAGE AGAIN — app-wide (walkthrough of PR #8695, 3 Dec 2026; reproduced 4 Dec).
 *
 * Every full-screen layer (`RiseScreen`, sheets, viewers — `useBackCloses`) closes through `history.back()`. When that
 * Back lands while a server action is still out, Next (15.5) drops the refreshed page the action sends back, so a
 * screen drawn with `useOptimistic` falls back to its props from BEFORE the save: saved on the server, stale on screen,
 * until something else refreshes it. Measured on a no-database repro: stale for the whole watch; correct with a layer
 * that never touches history, and correct with this guard.
 *
 * Next sends every server action as a `fetch` carrying the `next-action` header, through the global `fetch` at call
 * time — so one guard sees them all: it counts the actions out, notes a `popstate` that lands while any is out, and
 * once every one has answered asks for the page again (`refresh`, the router's).
 *
 * Pure apart from the `win` it is handed (tests pass a fake). Mounted once, by `<BackDuringASave />` in `Providers`.
 */

type Win = {
  fetch: typeof fetch;
  addEventListener: (type: 'popstate', fn: () => void) => void;
  removeEventListener: (type: 'popstate', fn: () => void) => void;
};

/** Whether a fetch is a Next server action (its `next-action` header; any casing, any header shape). */
export function isServerActionCall(init: RequestInit | undefined): boolean {
  const h = init?.headers;
  if (!h) return false;
  if (typeof Headers !== 'undefined' && h instanceof Headers) return h.has('next-action');
  if (Array.isArray(h)) return h.some(([k]) => k.toLowerCase() === 'next-action');
  return Object.keys(h).some((k) => k.toLowerCase() === 'next-action');
}

/** Install the guard; returns its uninstall. Installing twice on one window is a no-op (the first holds). */
export function watchBackDuringASave(win: Win, refresh: () => void): () => void {
  const marked = win as Win & { __snBackDuringASave?: boolean };
  if (marked.__snBackDuringASave) return () => {};
  marked.__snBackDuringASave = true;
  const original = win.fetch;
  let out = 0;
  let backWhileOut = false;
  const settle = () => {
    out -= 1;
    if (out === 0 && backWhileOut) {
      backWhileOut = false;
      refresh();
    }
  };
  const wrapped: typeof fetch = (input, init) => {
    if (!isServerActionCall(init)) return original.call(win, input, init);
    out += 1;
    let p: Promise<Response>;
    try {
      p = original.call(win, input, init);
    } catch (err) {
      settle();
      throw err;
    }
    // Settle when the answer's HEADERS arrive: Next runs the action before it starts the answer, so the write is done
    // by then — and asking for the page this early starts the read while the optimistic view still stands, instead of
    // after the dropped answer let it fall back (measured: waiting for the whole body showed the old data until the
    // read came back).
    return p.then(
      (res) => {
        settle();
        return res;
      },
      (err) => {
        settle();
        throw err;
      },
    );
  };
  win.fetch = wrapped;
  const onPop = () => {
    if (out > 0) backWhileOut = true;
  };
  win.addEventListener('popstate', onPop);
  return () => {
    win.removeEventListener('popstate', onPop);
    if (win.fetch === wrapped) win.fetch = original;
    marked.__snBackDuringASave = false;
  };
}
