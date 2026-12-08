import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parseStoredAsset } from '@/lib/uploads';
import { pabuyaQrPath } from '@/lib/pabuya-qr-url';
import type { EgiftMethodKind } from '@/lib/egift-kinds';
import { envFlagEnabled } from '@/lib/env-flag';
import { giftsAreOn } from '@/lib/event-answers';
import { eventRowOnce } from '@/lib/event-row-once';
import { askedOnce } from '@/lib/request-once';

/**
 * apps/web/lib/egift.ts (server-only)
 *
 * Read side of the Pabuya e-gift surface. Fetches a couple's e-gift
 * destinations (event_egift_methods · migration 20270725000000) and resolves
 * each uploaded QR image's `r2://…` ref to a PERMANENT display URL — the
 * `/api/pabuya/qr/<public_id>` route, never a time-limited signed one.
 *
 * Used by BOTH the couple dashboard (/dashboard/[eventId]/pabuya, user-scoped
 * client — RLS returns the couple's own rows) AND the public guest surface
 * (/[slug]/pabuya, service-role admin client behind the published gate). The
 * `enabledOnly` flag is what the public read passes so hidden rows never leak.
 */

/** Raw row shape (the table is untyped in the Supabase client). */
export type EgiftMethodRow = {
  egift_method_id: string;
  public_id: string;
  event_id: string;
  method_kind: EgiftMethodKind;
  label: string;
  account_name: string | null;
  handle: string | null;
  qr_r2_key: string | null;
  note: string | null;
  is_enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

/** Render-ready view: the row + a resolved QR image URL. */
export type EgiftMethodView = EgiftMethodRow & {
  /**
   * PERMANENT URL for the QR image, or null when none uploaded.
   *
   * This used to be a 24-hour R2 presigned GET. It is now the stable
   * `/api/pabuya/qr/<public_id>` path — a gift page is read for months, and a
   * URL that expires renders as a broken QR on the one surface where a broken
   * QR reads as "these payment details are wrong". See lib/pabuya-qr-url.ts.
   */
  qrDisplayUrl: string | null;
};

const SELECT_COLUMNS =
  'egift_method_id, public_id, event_id, method_kind, label, account_name, handle, qr_r2_key, note, is_enabled, sort_order, created_at, updated_at';

/**
 * Rollout flag for the PUBLIC guest surface (/[slug]/pabuya). OFF by default —
 * the couple can build + preview their e-gift set in the dashboard immediately,
 * but the public route only goes live once the owner sets
 * `PABUYA_PUBLIC_ROUTE_ENABLED=1` in the environment. Keeps net-new public
 * surface behind an owner-controlled switch (the route returns notFound while
 * off), so it can't surprise-ship. The dashboard reads this to decide whether
 * to show the "Open ↗" link.
 */
export function isPabuyaPublicRouteEnabled(): boolean {
  /*
    🔴 THIS USED TO BE `v === '1' || v === 'true'` — TWO EXACT SPELLINGS,
    case-sensitive and untrimmed — and it cost the owner a switch he had already
    set.

    He turned the page on, redeployed, and `/[slug]/pabuya` still answered 404.
    Every other gate was measured and passed: the event exists, weddings carry
    the `website` surface, and the visibility gate REDIRECTS rather than 404s. It
    was this line. `TRUE`, `True`, or `true ` with a trailing space — trivially
    easy to produce in a web form — each failed silently, and a flag that is off
    renders as a page that was never built.

    🔑 THE REPO ALREADY HAD THE ANSWER: `envFlagEnabled` accepts
    true · 1 · yes · on, case-insensitively and trimmed. This function was a
    private re-implementation of a shared rule, and being private is exactly why
    it was stricter than the rule it was copying.
  */
  return envFlagEnabled(process.env.PABUYA_PUBLIC_ROUTE_ENABLED);
}

/**
 * Fetch a single event's e-gift methods in display order (sort_order, then
 * created_at as a stable tiebreaker), each with its QR image resolved to its
 * permanent route URL.
 *
 * Fully fail-soft: any read error (e.g. the migration not yet applied on prod)
 * returns [] rather than throwing, so a couple's dashboard / the public page
 * never crashes over a missing table.
 */
export async function fetchEgiftMethods(
  supabase: SupabaseClient,
  eventId: string,
  opts: { enabledOnly?: boolean } = {},
): Promise<EgiftMethodView[]> {
  return (await fetchEgiftMethodsRead(supabase, eventId, opts)).methods;
}

/**
 * `fetchEgiftMethods`, saying whether it was READ — the same one question per render. The Event Hub's day row uses
 * it so a refused read draws "E-Gifts didn't load", never the couple-takes-no-gifts row (#8907 review 1).
 */
export async function fetchEgiftMethodsRead(
  supabase: SupabaseClient,
  eventId: string,
  opts: { enabledOnly?: boolean } = {},
): Promise<{ methods: EgiftMethodView[]; read: boolean }> {
  /* ⚡ ASKED ONCE PER RENDER (2026-10-14, E-Gifts drawn on the Welcome page): the guest page counts the ways to give
     for its doorway facts, and the Welcome then draws them — one question, one request (`lib/request-once.ts`:
     per authority, per event, per filter; outside a render every call reads, as before). Nobody changes the list. */
  return askedOnce(supabase, 'egift methods', [eventId, opts.enabledOnly ? 'enabled' : 'all'], () =>
    readEgiftMethods(supabase, eventId, opts),
  );
}

/**
 * The same read, saying whether it was READ (owner 2026-10-06 Maker E-Gifts
 * field): a refused read must never draw as "no methods yet" with an add form
 * under it — the caller shows a could-not-load line instead.
 */
export async function readEgiftMethods(
  supabase: SupabaseClient,
  eventId: string,
  opts: { enabledOnly?: boolean } = {},
): Promise<{ methods: EgiftMethodView[]; read: boolean }> {
  let query = supabase
    .from('event_egift_methods')
    .select(SELECT_COLUMNS)
    .eq('event_id', eventId);
  if (opts.enabledOnly) query = query.eq('is_enabled', true);

  const [{ data, error }, giftsSwitch] = await Promise.all([
    query.order('sort_order', { ascending: true }).order('created_at', { ascending: true }),
    // 🗂 THE HOST'S "Accept gifts?" (owner 2026-10-02, "EVERY ANSWER … LIVES IN
    // EVENT DETAILS"): read only for the GUEST-FACING list (`enabledOnly` — the
    // Event Hub's doors, the gift page, the prints). The host's own E-Gifts page
    // still lists every method they made.
    opts.enabledOnly
      ? eventRowOnce(supabase, eventId, 'gifts_on', () =>
          supabase.from('events').select('gifts_on').eq('event_id', eventId).maybeSingle(),
        )
      : Promise.resolve(null),
  ]);

  if (error || !data) return { methods: [], read: false };
  // An explicit No hides every method from guests at once; an unread switch makes no claim.
  if (giftsSwitch && !giftsSwitch.error && giftsSwitch.data && !giftsAreOn((giftsSwitch.data as { gifts_on?: unknown }).gifts_on)) {
    return { methods: [], read: true };
  }

  const rows = data as unknown as EgiftMethodRow[];
  return { methods: rows.map((row): EgiftMethodView => ({ ...row, qrDisplayUrl: qrUrlFor(row) })), read: true };
}

/**
 * The QR URL for one row.
 *
 * An `r2://…` ref resolves to the permanent route; a legacy external URL the
 * couple pasted before R2 upload existed passes straight through, exactly as
 * the old shared resolver did for it.
 *
 * 🔑 NO AWAIT, AND THAT IS PART OF THE FIX. The old shape signed every row on
 * every render — an N-call round trip to R2 to produce URLs that then expired.
 * Building a path needs neither.
 */
function qrUrlFor(row: EgiftMethodRow): string | null {
  if (!row.qr_r2_key) return null;
  const ref = parseStoredAsset(row.qr_r2_key);
  if (!ref) return null;
  return ref.kind === 'legacy_url' ? ref.url : pabuyaQrPath(row.public_id);
}
