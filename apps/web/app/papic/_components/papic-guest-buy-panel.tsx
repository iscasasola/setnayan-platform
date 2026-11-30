import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { fetchPapicPassTiers } from '@/lib/papic-pass-tiers';
import { papicGuestBuyEnabled } from '@/lib/papic-guest-buy-flag';
import { eventIsOver } from '@/lib/event-is-over.server';
import { signInHrefKeepingIntent } from '@/lib/signup-intent';
import {
  guestPoolRungs,
  papicGuestSheetOrders,
  papicOwnCreditsLeft,
  type PapicGuestOffer,
  type PapicGuestSheetOrders,
} from '@/lib/papic-guest-buy';
import { isSameDayInManila, buyWaitCopy } from '@/lib/papic-buy-urgency';
import { resolveSeatDedicatedStanding } from '@/lib/papic-guest-own-camera';
import { PapicBuyShell } from './papic-buy-shell';

/**
 * The server half of the guest's "Add credits" doorway.
 *
 * Does the reading; the client shell does the painting. Everything on screen is
 * DERIVED — points from the admin-editable rung table, the peso figure from
 * `platform_retail_catalog_v2`. No number is written here, so the owner
 * repricing a rung moves this surface without anyone editing it.
 *
 * ── WHAT THE GUEST BUYS (owner, 1 Dec 2026) ───────────────────────────────
 * *"when they are guests, they can always buy"* · *"but what they buy is only
 * for their own credits."* One ladder (the active PAPIC_GUEST rungs); a pack is
 * the guest's OWN credits by default, or — their choice, *"yes a"* — a gift to
 * everyone's shared pool. Unused own credits expire with the event.
 *
 * ── SELF-GATING, like its siblings ────────────────────────────────────────
 * Renders null on any of:
 *   • the flag is off (NEXT_PUBLIC_PAPIC_GUEST_BUY) — the whole feature;
 *   • no rung has a live catalog price — nothing is on sale, so offering it
 *     would be a button that can only fail;
 *   • the event is over (owner 2026-08-21).
 * And it NARROWS when `canReloadOwnCamera` is false: "Just me" is not offered
 * and every pack goes to the shared pool. Both live capture surfaces pass true;
 * the default stays false so a new caller has to opt in deliberately.
 *
 * ⚠ It never decides ENTITLEMENT. Whether this caller may actually buy — which
 * event, whose camera, is one already pending — is re-decided from the
 * credential in app/papic/buy/actions.ts. A surface that gates and an action
 * that trusts the surface is the shape that goes wrong; here the surface is
 * only ever an offer.
 */
export async function PapicGuestBuyPanel({
  seatToken,
  returnTo,
  error,
  canReloadOwnCamera = false,
  eventId = null,
  ownSeatId = null,
  guestId = null,
}: {
  /** The claim token when this renders on a seat camera; null on the guest camera. */
  seatToken?: string | null;
  returnTo: string;
  error?: string | null;
  /**
   * May the caller keep credits for themselves ("Just me")? Only a camera of
   * their own — a SEAT — can carry its own balance; the guest camera mints one
   * at purchase (ensureGuestOwnCameraAdmin), so it passes true.
   *
   * ⚠ This used to mean "a camera that ALREADY has dedicated points", which was
   * circular: nobody could buy their first private shots. Widened 2026-08-02 —
   * any camera its holder claimed may buy credits for itself.
   */
  canReloadOwnCamera?: boolean;
  /** Drives the wait the guest is promised. Omitted → the ordinary 24-hour line. */
  eventId?: string | null;
  /**
   * The caller's OWN camera, if the page already resolved one — the source of
   * the "Your credits" number on top of the sheet. DISPLAY ONLY: the purchase
   * re-resolves the camera from the credential in app/papic/buy/actions.ts.
   * Omitted → the guest has no camera of their own yet, so their own balance
   * is a true 0.
   */
  ownSeatId?: string | null;
  /**
   * The guest-QR buyer's guest id (the guest camera), so the sheet can show
   * their orders still being checked and the one that just landed. Read off the
   * page's own signed session — DISPLAY ONLY, the buy action re-reads the cookie.
   */
  guestId?: string | null;
}) {
  if (!papicGuestBuyEnabled()) return null;

  const admin = createAdminClient();
  const [poolTiers, eventDate, standing, isOver, signedIn, sheetOrders] = await Promise.all([
    fetchPapicPassTiers(admin),
    fetchEventDate(admin, eventId),
    ownSeatId ? resolveSeatDedicatedStanding(admin, ownSeatId) : Promise.resolve(null),
    /*
      ── THE CELEBRATION IS OVER: STOP OFFERING ────────────────────────────
      Owner, 2026-08-21: **"no. it needs to be in a new event."** Papic credits
      are scoped to ONE celebration, and there is nothing left to shoot. A
      guest's OWN credits expire with it too (owner, 1 Dec 2026: *"expire with
      the event"*).

      🔑 THE DOORWAY, NOT THE RULE. The rule is enforced in the buy action —
      every export of a 'use server' module is POST-able whether or not any UI
      references it, so hiding this panel closes the button and not the door.
      This is here so a guest is not offered something they would then be
      refused.

      Rides in the SAME parallel batch as the other reads here, so it costs no
      extra round trip.
    */
    eventId ? eventIsOver(admin, eventId) : Promise.resolve(false),
    hasRealAccount(),
    fetchSheetOrders(admin, { guestId, seatId: guestId ? null : ownSeatId }),
  ]);
  if (isOver) return null;
  // Same-day → the guest is promised the front of the queue, and /admin/payments
  // puts them there off the SAME function. Missing date → the ordinary 24-hour
  // line, because over-promising a wait we might not beat is the worse failure.
  const wait = buyWaitCopy(isSameDayInManila(eventDate));

  // ONE ladder (owner, 1 Dec 2026): the active PAPIC_GUEST rungs. Who the pack
  // is for is chosen on the sheet; the retired Papic One rungs are not offered.
  const rungs = guestPoolRungs(poolTiers);
  if (rungs.length === 0) return null;

  const prices = await fetchRungPrices(
    admin,
    rungs.map((r) => r.serviceCode),
  );

  const offers: PapicGuestOffer[] = rungs
    .map((r) => {
      const pricePhp = prices.get(r.serviceCode);
      if (pricePhp == null || !(pricePhp > 0)) return null;
      return { serviceCode: r.serviceCode, points: r.points, pricePhp } satisfies PapicGuestOffer;
    })
    .filter((o): o is PapicGuestOffer => o !== null);
  if (offers.length === 0) return null;

  // The guest's own balance. No camera of their own yet → 0 is TRUE (nothing
  // was ever bought for them). A camera whose standing could not be read →
  // null → "Couldn't read", never a 0 that looks like an empty balance.
  const ownLeft = ownSeatId ? papicOwnCreditsLeft(standing) : 0;

  // Signed out → the main button is "Sign in & buy", and it goes to sign-in and
  // straight back here with the sheet open (owner 2026-08-21: buying needs an
  // account; owner 1 Dec: handled quietly, not with a paragraph).
  const back = `${returnTo}${returnTo.includes('?') ? '&' : '?'}papic_buy=open`;
  const signInHref = signedIn ? null : signInHrefKeepingIntent(back, 'customer');

  return (
    <PapicBuyShell
      offers={offers}
      seatToken={seatToken ?? null}
      returnTo={returnTo}
      error={error ?? null}
      wait={wait}
      ownLeft={ownLeft}
      canKeepForSelf={canReloadOwnCamera}
      orders={sheetOrders}
      signInHref={signInHref}
    />
  );
}

/** A real (non-anonymous) account, the same test the buy action makes. */
async function hasRealAccount(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user && !user.is_anonymous);
  } catch {
    return false;
  }
}

/**
 * This buyer's guest orders, for the sheet's "checking" and "added" views.
 * Keyed on the SAME axis the buy action's one-open-order rule uses (guest id on
 * the guest camera, seat id on a seat camera). Degrades to "nothing to say" on
 * any failure — the views are a courtesy; the order page is the record.
 */
async function fetchSheetOrders(
  admin: ReturnType<typeof createAdminClient>,
  who: { guestId: string | null; seatId: string | null },
): Promise<PapicGuestSheetOrders> {
  const none: PapicGuestSheetOrders = { pending: [], justSettled: null };
  const column = who.guestId ? 'guest_id' : who.seatId ? 'seat_id' : null;
  const value = who.guestId ?? who.seatId;
  if (!column || !value) return none;
  try {
    const { data, error } = await admin
      .from('papic_guest_orders')
      .select('order_id, purchase_kind, points, order:orders(status, updated_at, requested_total_php)')
      .eq(column, value)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) {
      // Unreadable → the sheet shows no order pills (the packs still work); said, never silent.
      console.error('[supabase-error] papic sheet orders: papic_guest_orders', error);
      return none;
    }
    if (!Array.isArray(data)) return none;
    return papicGuestSheetOrders(data as Parameters<typeof papicGuestSheetOrders>[0], Date.now());
  } catch (e) {
    console.error('[supabase-error] papic sheet orders threw', e);
    return none;
  }
}

/**
 * Live rung prices, straight from the catalog — the single billing source.
 * `is_active` is honoured here so a rung an admin retires stops being offered
 * the moment they retire it. Degrades to an empty map rather than throwing: a
 * missing price hides the offer, which is recoverable; a thrown error would
 * take down the camera, which is not.
 */
async function fetchRungPrices(
  admin: ReturnType<typeof createAdminClient>,
  codes: readonly string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (codes.length === 0) return out;
  try {
    const { data, error } = await admin
      .from('platform_retail_catalog_v2')
      .select('service_code, retail_price_php, is_active')
      .in('service_code', codes as string[]);
    if (error) {
      // No price shown rather than a guessed one — and the reason is kept.
      console.error('[supabase-error] papic pack prices: platform_retail_catalog_v2', error);
      return out;
    }
    if (!Array.isArray(data)) return out;
    for (const row of data) {
      if ((row as { is_active?: unknown }).is_active !== true) continue;
      const n = Number((row as { retail_price_php?: unknown }).retail_price_php ?? 0);
      if (Number.isFinite(n) && n > 0) {
        out.set(String((row as { service_code?: unknown }).service_code ?? ''), n);
      }
    }
    return out;
  } catch {
    return out;
  }
}

/**
 * The event's date, for the same-day check. Degrades to null on anything at all
 * — a missing date costs the guest the priority LINE, never the camera.
 */
async function fetchEventDate(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string | null,
): Promise<string | null> {
  if (!eventId) return null;
  try {
    const { data, error } = await admin
      .from('events')
      .select('event_date')
      .eq('event_id', eventId)
      .maybeSingle();
    if (error) return null;
    return (data?.event_date as string | null) ?? null;
  } catch {
    return null;
  }
}
