/**
 * ✍️ READ-ONLY, AROUND WHAT STAYS FREE (owner's phone, 6 Dec 2026: "Claire is editing Guests" sat under the Guests
 * pinned row, and the row itself — Guests · Seats · ✓ · ⓘ · ⚙ — was faded and dead while Claire held the list).
 *
 * While somebody else holds a part, its body is read-only (`inert`, quieter). A part may name pieces that stay free
 * with `data-part-edit-free` — the page's own navigation, like Guests' pinned top row, and the bar's own slot. Then the
 * body itself is NOT made inert (an inert ancestor cannot be undone below it); instead every branch around the free
 * pieces is, so the person can still change view or press Take over, and only the part's content is read-only.
 *
 * A body with no free piece is marked whole, exactly as before (Schedule, Mood Board).
 * DOM only, attributes only — React never sets `inert` or `data-part-edit-readonly` on these elements, so a re-render
 * never undoes a mark. 🔒 app/_components/part-edit/the-lock-bar-sits-under-the-pinned-row.test.ts
 */

export const FREE = '[data-part-edit-free]';
export const MARK = 'data-part-edit-readonly';

/** The elements to make read-only: the body itself, or every branch beside the paths down to the free pieces. */
export function readOnlyTargets(body: Element): Element[] {
  if (!body.querySelector(FREE)) return [body];
  const out: Element[] = [];
  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      if (child.matches(FREE)) continue;
      if (child.querySelector(FREE)) walk(child);
      else out.push(child);
    }
  };
  walk(body);
  return out;
}

function mark(el: Element) {
  if (!el.hasAttribute(MARK)) el.setAttribute(MARK, '');
  if (!el.hasAttribute('inert')) el.setAttribute('inert', '');
}

function unmarkAll(body: Element) {
  const marked = body.hasAttribute(MARK) ? [body] : [];
  for (const el of [...marked, ...Array.from(body.querySelectorAll(`[${MARK}]`))]) {
    el.removeAttribute(MARK);
    el.removeAttribute('inert');
  }
}

/**
 * Make the part read-only while `on`; returns the undo. While on, it follows the body: a branch drawn after the lock
 * came (the list re-read, a view swapped) is marked too.
 */
export function holdReadOnly(body: Element, on: boolean): () => void {
  unmarkAll(body);
  if (!on) return () => {};
  const apply = () => {
    // A free piece drawn inside a branch marked earlier frees that branch again (only the new targets stay marked).
    const targets = new Set(readOnlyTargets(body));
    const marked = body.hasAttribute(MARK) ? [body] : [];
    for (const el of [...marked, ...Array.from(body.querySelectorAll(`[${MARK}]`))]) {
      if (!targets.has(el)) {
        el.removeAttribute(MARK);
        el.removeAttribute('inert');
      }
    }
    targets.forEach(mark);
  };
  apply();
  let frame = 0;
  const mo =
    typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => {
          if (!frame) frame = requestAnimationFrame(() => ((frame = 0), apply()));
        })
      : null;
  mo?.observe(body, { childList: true, subtree: true });
  return () => {
    mo?.disconnect();
    if (frame) cancelAnimationFrame(frame);
    unmarkAll(body);
  };
}
