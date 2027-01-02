/**
 * param-toast.ts — WHAT `<ToastFromParams>` does with a flagged address. Pure (no React, no DOM), so the rule is
 * tested directly (`param-toast.test.ts`); the component only reads the page and writes the address.
 *
 * ── THE DEFECT THIS EXISTS FOR (measured 2026-11-06) ─────────────────────────────────────────────────────────
 * A door that refuses something redirects to itself with `?error=…` and prints the reason ON THE PAGE —
 * /signup's "This password has appeared in a known data breach…", /reset-password, /join → set password,
 * Profile, ~70 pages in all. The app-wide bridge then saw `?error=`, fired a GENERIC toast ("Something went
 * wrong — please try again.") and `router.replace`d the address without it — a server round trip that drew
 * the page again WITHOUT its error. Measured on /signup?error=password_leaked: the banner is in the server
 * HTML, and gone once the page settles. A specific failure became a vague one, in a different place.
 *
 * ── THE RULE ─────────────────────────────────────────────────────────────────────────────────────────────────
 *   1. The flags still leave the address (a refresh must not fire the toast again) — but the component does it
 *      with `history.replaceState`, which the router follows WITHOUT asking the server for the page again, so
 *      whatever the page drew from the flag stays on screen.
 *   2. An error the page already SHOWS (a visible `role="alert"`) gets no second, vaguer toast.
 *   3. Everything else is unchanged: success flags toast; an error the page does not show toasts, with `msg`
 *      when given.
 *   4. A FLAG THE PAGE READS IS THE PAGE'S (QA walk, 15 Dec 2026). The Store's Install lands on the Shop with
 *      `?added=tool:<key>` and the Shop marks that row New from the address. This bridge read it as its own
 *      "added": a second toast, "Added tool:scanner" (the key, not words), under the Store's own "Added to your
 *      tools." — and it then took the flag off the address, so the New mark went out the moment it drew. A value
 *      shaped `kind:key` is a marker for the page: no toast, and it stays in the address.
 *   5. A CODE IS NOT WORDS. `?saved=guest_qr_reissued` drew "Saved — guest_qr_reissued". A snake_case code says
 *      which thing was saved to the PAGE; the toast says the plain word ("Saved.").
 *   6. A REFUSAL IS NOT A SUCCESS. `?completed=reads` is a press that marked nothing: the page says why, and no toast
 *      says "Done." over it.
 */

/** The flags this bridge reads — and removes from the address. */
export const SUCCESS_PARAMS: ReadonlyArray<readonly [string, (v: string) => string | null]> = [
  ['saved', (v) => (v && v !== '1' ? `Saved — ${dec(v)}` : 'Saved.')],
  ['created', (v) => (v && v !== '1' ? `Created — ${dec(v)}` : 'Created.')],
  ['updated', (v) => (v && v !== '1' ? `Updated — ${dec(v)}` : 'Updated.')],
  ['added', (v) => (v && v !== '1' ? `Added ${dec(v)}` : 'Added.')],
  ['sent', () => 'Sent.'],
  ['removed', () => 'Removed.'],
  ['deleted', () => 'Deleted.'],
  // Only `1` is a done mark: any other value is the page's reason why nothing was marked (rule 6).
  ['completed', (v) => (v === '1' ? 'Done.' : null)],
  ['done', (v) => (v === 'approved' ? 'Approved.' : v === 'rejected' ? 'Rejected.' : 'Done.')],
];

export const HANDLED_KEYS: readonly string[] = ['error', 'msg', ...SUCCESS_PARAMS.map(([k]) => k)];

export const GENERIC_ERROR = 'Something went wrong — please try again.';

/** How long an error flag waits for a page still on its loading screen before the generic toast is allowed. */
export const PAGE_SETTLE_MS = 3000;

/**
 * ⏳ Walkthrough 4 (1 Dec 2026): wait while the page is still loading, up to `PAGE_SETTLE_MS` — the page that arrives
 * may print the error itself (a `role="alert"`), and then it gets no second, vaguer toast.
 * A page with no loading screen gets a short while too (walk, 24 Dec 2026): Service cards said "Your plan shows 1
 * service card live." and, over it, "Something went wrong — please try again."; its line had arrived after the address.
 */
export const PAGE_ARRIVES_MS = 1200;
export function waitForPage(pageLoading: boolean, waitedMs: number): boolean {
  return waitedMs < (pageLoading ? PAGE_SETTLE_MS : PAGE_ARRIVES_MS);
}

/** `tool:scanner`, `graph:views` — a marker the page itself reads (rule 4): never this bridge's to toast or remove. */
export function isPageMarker(v: string): boolean {
  return /^[a-z][a-z0-9-]*:\S+$/.test(dec(v));
}

/** `guest_qr_reissued`, `event_deleted` — a code for the page, not words for a person (rule 5). */
export function isCode(v: string): boolean {
  return /^[a-z0-9]+(?:_[a-z0-9]+)+$/.test(v);
}

function dec(v: string): string {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

export type ParamToastPlan = {
  /** The toast to fire, or null when the page already says it. */
  toast: { tone: 'error' | 'success'; message: string } | null;
  /** The address to leave behind (query without the handled flags, `?` included when non-empty). */
  search: string;
};

/**
 * null = the address carries no flag this bridge handles: do nothing.
 * `pageShowsError` = the page on screen already shows an error to the person (see the component).
 */
export function planParamToast(params: URLSearchParams, pageShowsError: boolean): ParamToastPlan | null {
  const msg = params.get('msg');
  let toast: ParamToastPlan['toast'] = null;
  let handled = false;
  // Rule 4 — the page's own markers, whatever else the address carries.
  const kept = new Set(SUCCESS_PARAMS.map(([k]) => k).filter((k) => isPageMarker(params.get(k) ?? '')));

  if (params.get('error') !== null) {
    handled = true;
    // The page printed it (its own words, specific to what failed): a generic toast over it is a second,
    // vaguer message in a second place. Say it once.
    if (!pageShowsError) toast = { tone: 'error', message: msg ?? GENERIC_ERROR };
  } else {
    for (const [key, build] of SUCCESS_PARAMS) {
      const v = params.get(key);
      if (v === null || kept.has(key)) continue;
      handled = true;
      const said = build(isCode(v) ? '1' : v);
      toast = said === null ? null : { tone: 'success', message: msg ?? said };
      break;
    }
  }
  if (!handled) return null;

  const next = new URLSearchParams(params.toString());
  for (const k of HANDLED_KEYS) if (!kept.has(k)) next.delete(k);
  const qs = next.toString();
  return { toast, search: qs ? `?${qs}` : '' };
}
