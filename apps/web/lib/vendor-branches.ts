import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Vendor Branches — sub-location accounts ("multiple accounts depending on plans").
 *
 * 📐 BRANCHES PER PLAN (owner 2026-11-04, DECISION_LOG, verbatim: *"branches 0,0,3,10"*): Pro includes 3 branches and
 * Ultra 6 (trimmed the same day) — an INCLUDED branch (`vendor_branches.included_in_plan`) is live from the moment it is added, with no fee
 * and no order. Only Ultra may BUY more, through the paid flow below. The number lives in
 * `TIER_CAPS[t].branchesIncluded`; the database holds the same number (`vendor_tier_limit(…,'branches_included')`) and
 * refuses an included branch past it, so the free path cannot be forged around the action. A shop already over a
 * lowered allowance keeps every included branch it has, live; it just cannot add another.
 *
 * Original lock, for the PAID branch (owner 2026-06-05): ₱999 / 28-day add-on,
 * Enterprise tier only, paid via the existing apply-then-pay order flow
 * (iteration 0034) and reconciled by a Setnayan admin at /admin/payments.
 *
 * The `vendor_branches` table + its RLS already exist (owner+admin manage via
 * current_vendor_profile_ids()). This module is the app layer: types, the
 * fixed fee, the order-keying convention, and the read that joins each branch
 * to its activation order so the dashboard can show active / pending / expired.
 *
 * LIFECYCLE: create → pay → admin approves → branch activates with a 28-day
 * window (orders.expires_at, stamped by the admin approval hook). A branch's
 * live status is DERIVED from its latest activation order — paid + in-window =
 * active; paid + past the window = expired (a "Renew" creates a fresh ₱999
 * order); unpaid = pending payment. So lapse is automatic at read time (no
 * cron, no sweep — the suffixed service_key is excluded from the generic
 * subscription sweep on purpose). Renewal is one tap → a new apply-then-pay
 * order; auto-charge is N/A in the apply-then-pay model (no card on file).
 */

/*
 * 💰 NO TYPED BRANCH FEE (truth sweep, owner 2026-11-13: the site carries no typed prices). The Additional-Branch
 * fee is the `vendor_billing_catalog` row `vendor_additional_branch`, read by `fetchBranchFeePhp()`. The
 * `BRANCH_FEE_PHP` literal that stood in for an unread row is deleted — it had already been a back door under the
 * price once (it read ₱999 for the whole day the row said ₱1,000, 2026-08-27), and it was both shown on the Purchase
 * button and minted into the order. An unread row now shows no figure and the sale is refused.
 */

/** The catalog sku_code the branch fee is read from (seeded by migration). */
export const BRANCH_SKU_CODE = 'vendor_additional_branch';

/** 28-day billing window. The admin approval hook stamps orders.expires_at. */
export const BRANCH_PERIOD_DAYS = 28;

/**
 * Order service_key convention: `vendor_additional_branch__{branch_id}`.
 * The suffix lets the admin approval hook map the paid order back to the exact
 * branch to activate.
 *
 * ⚠ This used to say it "mirrors the established `setnayan_service__{category}`
 * keying". That convention was REMOVED 2026-07-26 (owner ruling) and the two
 * were never really alike in the way that matters: the branch fee is read from
 * `vendor_billing_catalog` via `fetchBranchFeePhp()` — an ADMIN-set table —
 * whereas the Setnayan-service key ultimately priced off
 * `event_vendors.total_cost_php`, a column the paying customer writes. A
 * suffixed non-catalog service_key is fine; a suffixed key whose price comes
 * from a customer-writable column is the bug. Do not cite the removed one as
 * precedent.
 */
export const BRANCH_SERVICE_KEY_PREFIX = 'vendor_additional_branch__';

export function branchServiceKey(branchId: string): string {
  return `${BRANCH_SERVICE_KEY_PREFIX}${branchId}`;
}

export function branchIdFromServiceKey(serviceKey: string): string | null {
  if (!serviceKey.startsWith(BRANCH_SERVICE_KEY_PREFIX)) return null;
  const id = serviceKey.slice(BRANCH_SERVICE_KEY_PREFIX.length);
  return id.length > 0 ? id : null;
}

/**
 * The live Additional-Branch fee (in PHP) from the admin-managed catalog — or null when the
 * `vendor_additional_branch` row is missing, inactive, unpriced or unreadable. Null means "no figure, no sale".
 */
export async function fetchBranchFeePhp(
  supabase: SupabaseClient,
): Promise<number | null> {
  try {
    const { data, error } = await supabase
      .from('vendor_billing_catalog')
      .select('price_php')
      .eq('sku_code', BRANCH_SKU_CODE)
      .eq('is_active', true)
      .maybeSingle();
    if (error) {
      console.error('[supabase-error] vendor-branches: branch fee unread', error);
      return null;
    }
    if (!data) return null;
    const price = Number((data as { price_php: number | string }).price_php);
    return Number.isFinite(price) && price > 0 ? price : null;
  } catch {
    return null;
  }
}

export const BRANCH_RADIUS_MIN_KM = 1;
export const BRANCH_RADIUS_MAX_KM = 200;
export const BRANCH_LABEL_MAX = 120;
export const BRANCH_CITY_MAX = 120;
export const BRANCH_ADDRESS_MAX = 300;

/**
 * Automatic branch service radius (km). Range is no longer a manual input
 * (owner 2026-07-02 "range is automatic"). It used to inherit the plan's reach;
 * since 2026-11-19 reach is NOT a plan allowance (owner: "unlock the range. not
 * plan dependend anymore"), so every branch gets the column's stored max — what
 * Ultra's nationwide reach already resolved to. The same on every plan.
 */
export function branchAutoRadiusKm(): number {
  return BRANCH_RADIUS_MAX_KM;
}

/**
 * 🏬 THE BRANCH'S REVIEW (owner 8 Dec 2026, "papers first, one at a time"; specs DECISION_LOG 98710c0d + 3d7a9e9b).
 * A branch is born a `draft` (the supplier adds its own Business Permit and BIR 2303), is `waiting` once sent,
 * comes back `sent_back` with a reason, and is `accepted` only by a Setnayan admin — the ONLY review state in which
 * it is live. The SQL column `vendor_branches.review_state` holds the same four words (migration 20271381219862).
 */
export const BRANCH_REVIEW_STATES = ['draft', 'waiting', 'sent_back', 'accepted'] as const;
export type BranchReviewState = (typeof BRANCH_REVIEW_STATES)[number];

/** A stored word that is not one of the four reads as a draft — never as accepted. */
export function parseBranchReviewState(v: unknown): BranchReviewState {
  return (BRANCH_REVIEW_STATES as readonly unknown[]).includes(v) ? (v as BranchReviewState) : 'draft';
}

export type BranchStatus =
  | 'active'
  | 'draft'
  | 'waiting'
  | 'sent_back'
  | 'pending_payment'
  | 'expired'
  | 'cancelled';

/**
 * The ONE question every branch surface asks: may this branch be USED?
 *
 * 🏬 Owner 8 Dec 2026: only an ACCEPTED branch is `active` — `deriveBranchStatus` never answers `active` for a
 * draft, a waiting or a sent-back branch, so this one test holds the papers rule everywhere it is asked.
 *
 * Owner-ruled 2026-08-28, one word — **"paid"**. A branch is a paid add-on, so
 * nothing it unlocks happens before the fee is in and the 28-day window is
 * live: it is not shown to customers, and no service card may be newly filed
 * under it. `pending_payment` and `expired` are both "not yet"; `cancelled`
 * is "no".
 *
 * ⚠ WHAT THIS REPLACED, because the shape recurs: the branch picker and the
 * My Shop list both filtered on `status !== 'cancelled'`, so a branch that had
 * never been paid for was fully usable and paying flipped a chip from orange
 * to green and did nothing else. One rule, one name, one place — the picker,
 * the server-side resolve and the public read all call THIS.
 */
export function branchIsUsable(status: BranchStatus): boolean {
  return status === 'active';
}

/** The refusal a vendor reads when they try to file a card under an unpaid branch. */
export const BRANCH_NOT_ACTIVE_MESSAGE =
  'That branch is not active yet \u2014 until then, file this under your main location.';

export type BranchAssignment =
  | { ok: true; branchId: string | null }
  | { ok: false; message: string };

/**
 * The refusal when the branch's paid state could not be READ at all.
 * Deliberately not {@link BRANCH_NOT_ACTIVE_MESSAGE}: telling a vendor their
 * paid branch is unpaid because a query stumbled is a false statement about
 * their money, and they would go and pay again.
 */
export const BRANCH_STATUS_UNREADABLE_MESSAGE =
  'We could not check that branch just now. Please try again in a moment.';

/** "Owned, but we could not tell whether it is paid up." */
export type RequestedBranchStatus = BranchStatus | 'unknown' | null;

/**
 * Decide which branch a service card is filed under. PURE on purpose — the
 * ownership lookup and the paid-status read happen in the server action; this
 * is the rule, and it is the thing the tests pin.
 *
 * - nothing requested → main (no branch). Unchanged.
 * - a branch this vendor does not own → main. Unchanged: a foreign id is a
 *   forgery, and coercing it is the long-standing behaviour.
 * - an ACTIVE branch → filed there.
 * - an unpaid / lapsed branch the card is ALREADY filed under → kept.
 *   Keeping a card where it already sits is not a NEW use of an unpaid branch,
 *   and silently moving it to "main" during an unrelated edit would delete the
 *   vendor's own filing with nothing said on screen. The branch is still
 *   invisible to customers either way.
 * - an unpaid / lapsed branch, newly chosen → REFUSED, in words.
 * - a branch whose paid state could not be READ → refused in DIFFERENT words.
 *   "Your branch is not active" and "we could not check" are not the same
 *   sentence, and only one of them is true during an outage.
 */
export function resolveBranchAssignment(input: {
  requested: string | null;
  requestedStatus: RequestedBranchStatus;
  current: string | null;
}): BranchAssignment {
  const { requested, requestedStatus, current } = input;
  if (!requested) return { ok: true, branchId: null };
  if (requestedStatus === null) return { ok: true, branchId: null };
  if (requestedStatus !== 'unknown' && branchIsUsable(requestedStatus)) {
    return { ok: true, branchId: requested };
  }
  if (current !== null && current === requested) return { ok: true, branchId: requested };
  return {
    ok: false,
    message:
      requestedStatus === 'unknown'
        ? BRANCH_STATUS_UNREADABLE_MESSAGE
        : BRANCH_NOT_ACTIVE_MESSAGE,
  };
}

export type VendorBranchRow = {
  branch_id: string;
  parent_vendor_profile_id: string;
  branch_label: string;
  /** Null while the branch is a draft: the city comes from its own permit (owner 8 Dec 2026). */
  branch_city: string | null;
  branch_radius_km: number;
  branch_latitude: number | null;
  branch_longitude: number | null;
  branch_address: string | null;
  branch_subscription_active: boolean;
  /** Included in the plan (no fee, no order) — owner 2026-11-04 "BRANCHES PER PLAN". */
  included_in_plan: boolean;
  created_at: string;
  cancelled_at: string | null;
  /** 🏬 The review (owner 8 Dec 2026): draft · waiting · sent_back · accepted. */
  review_state: BranchReviewState;
  review_submitted_at: string | null;
  reviewed_at: string | null;
  /** The send-back reason the supplier reads; null otherwise. */
  review_reason: string | null;
};

/** The columns every branch read selects — one list, so no reader forgets the review. */
export const VENDOR_BRANCH_COLUMNS =
  'branch_id,parent_vendor_profile_id,branch_label,branch_city,branch_radius_km,branch_latitude,branch_longitude,branch_address,branch_subscription_active,included_in_plan,created_at,cancelled_at,review_state,review_submitted_at,reviewed_at,review_reason';

export type VendorBranchView = VendorBranchRow & {
  status: BranchStatus;
  /** Reference code on the latest activation order — shown to the vendor to pay. */
  reference_code: string | null;
  /** End of the paid window (ISO), when the branch is/was active. */
  expires_at: string | null;
};

/** The latest activation order for a branch, as far as status derivation needs. */
type LatestOrder = {
  reference_code: string | null;
  status: string | null;
  expires_at: string | null;
};

/**
 * Derive a branch's live status from its latest activation order. Lapse is
 * automatic here — a paid order past its 28-day window reads as `expired`
 * (no cron / no sweep needed). `nowMs` is the comparison clock.
 */
export function deriveBranchStatus(
  branch: Pick<VendorBranchRow, 'cancelled_at'> & { included_in_plan?: boolean | null; review_state: unknown },
  order: LatestOrder | undefined,
  nowMs: number,
): BranchStatus {
  if (branch.cancelled_at) return 'cancelled';
  // 🏬 Papers first (owner 8 Dec 2026): a branch Setnayan has not accepted is its review state — never live, whatever
  // its plan or its order says. An unknown word reads as a draft (`parseBranchReviewState`), never as accepted.
  const review = parseBranchReviewState(branch.review_state);
  if (review !== 'accepted') return review;
  // 📐 An INCLUDED branch (owner 2026-11-04, "branches 0,0,3,10") is live with no order — it is part of the plan, and
  // it stays live after a downgrade (a shop keeps what it has). `=== true` so a row read without the column is paid.
  if (branch.included_in_plan === true) return 'active';
  if (order?.status === 'paid') {
    const exp = order.expires_at ? Date.parse(order.expires_at) : NaN;
    if (Number.isFinite(exp) && exp <= nowMs) return 'expired';
    return 'active';
  }
  return 'pending_payment';
}

/**
 * The latest activation order per branch, newest first (so renewals win).
 * Split out of {@link fetchVendorBranches} because the PUBLIC read needs the
 * same derivation without the dashboard's session-scoped branch read.
 */
export async function fetchLatestBranchOrders(
  orderReader: SupabaseClient,
  branchIds: string[],
): Promise<Map<string, LatestOrder>> {
  const latest = new Map<string, LatestOrder>();
  if (branchIds.length === 0) return latest;
  const { data, error } = await orderReader
    .from('orders')
    .select('service_key,reference_code,status,expires_at,created_at')
    .in('service_key', branchIds.map(branchServiceKey))
    .order('created_at', { ascending: false });
  // 🔑 THROWS rather than returning an empty map. "I could not read the orders"
  // and "this branch has never been paid for" produce the same empty result,
  // and now that the answer decides whether a branch is public and usable, the
  // two need different handling: the public read must claim nothing, the
  // dashboard must still list the branch, and the write path must refuse in
  // words that are TRUE. Each caller says which it wants; none may inherit
  // "unpaid" from a network blip by accident.
  if (error) throw new Error(`fetchLatestBranchOrders failed: ${error.message}`);
  for (const o of (data ?? []) as Array<LatestOrder & { service_key: string }>) {
    const id = branchIdFromServiceKey(o.service_key);
    if (id && !latest.has(id)) {
      latest.set(id, {
        reference_code: o.reference_code,
        status: o.status,
        expires_at: o.expires_at,
      });
    }
  }
  return latest;
}

/**
 * Read a vendor's branches and enrich each with its latest activation order so
 * the dashboard can show active / pending / expired + the reference code to pay.
 * The BRANCH rows run under the caller's RLS (vendor_branches admits
 * owner+admin), which is right: they are that shop's rows.
 *
 * ⚠ `orderReader` — PASS A SERVICE-ROLE CLIENT. The activation orders are read
 * under `orders_owner_read` (`user_id = auth.uid() OR is_admin() OR …`), so a
 * shop's OTHER manager cannot see the order the shop's owner paid: the branch
 * reads back to them as `pending_payment` while it is live. That was merely
 * cosmetic while nothing gated on the status. It is a FALSE REFUSAL now that
 * being usable and being public both hang off it — so every manager of the
 * shop must read the same answer. The id it is scoped by is resolved from the
 * session, never from form input.
 *
 * It is REQUIRED rather than defaulting to `supabase` on purpose: a default
 * that is the wrong value is how the next caller inherits a bug silently. The
 * compiler now asks every new caller which client it means.
 */
export async function fetchVendorBranches(
  supabase: SupabaseClient,
  vendorProfileId: string,
  orderReader: SupabaseClient,
): Promise<VendorBranchView[]> {
  const { data, error } = await supabase
    .from('vendor_branches')
    .select(VENDOR_BRANCH_COLUMNS)
    .eq('parent_vendor_profile_id', vendorProfileId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(`fetchVendorBranches failed: ${error.message}`);
  const branches = ((data ?? []) as unknown as VendorBranchRow[]).map((b) => ({
    ...b,
    review_state: parseBranchReviewState(b.review_state),
  }));
  if (branches.length === 0) return [];

  // Direction on a read error: KEEP LISTING THE BRANCHES. This is the shop's
  // own management screen — hiding a vendor's branches because one query
  // stumbled is worse than showing them without their reference code. They
  // read as `pending_payment`, which is what the screen showed before this
  // function could tell the two apart; the WRITE path is where a wrong answer
  // would cost something, and it fails differently on purpose.
  const latestByBranch = await fetchLatestBranchOrders(
    orderReader,
    branches.map((b) => b.branch_id),
  ).catch(() => new Map<string, LatestOrder>());

  const nowMs = Date.now();
  return branches.map((b) => {
    const order = latestByBranch.get(b.branch_id);
    return {
      ...b,
      status: deriveBranchStatus(b, order, nowMs),
      reference_code: order?.reference_code ?? null,
      expires_at: order?.expires_at ?? null,
    };
  });
}

/** What a CUSTOMER is shown about a branch: its name and the city it is in. */
export type PublicVendorBranch = {
  branchId: string;
  branchLabel: string;
  branchCity: string;
};

/**
 * The shop's other locations, as a customer may see them (owner-ruled
 * 2026-08-28: **yes**, customers should see a supplier's branches).
 *
 * 🔒 THREE DELIBERATE NARROWINGS, all of them the point of this function:
 *
 * 1. **ACCEPTED AND LIVE ONLY.** `branchIsUsable` is the gate, so a branch
 *    whose papers Setnayan has not accepted (owner 8 Dec 2026), an unpaid,
 *    lapsed or cancelled one is not a public claim about where this shop works.
 *    The read itself asks for accepted rows only, so a request never leaves
 *    the database for a public page.
 * 2. **NAME AND CITY ONLY.** The street address, the pin, the service radius,
 *    the parent id and the internal `branch_subscription_active` flag are
 *    never projected. A customer needs to know the shop is in their city; the
 *    rest is the shop's operational detail.
 * 3. **FAILS CLOSED.** A read error returns an empty list, never a partial or
 *    unfiltered one — a public page must not make a claim it could not check.
 *
 * ⚠ `reader` must be a SERVICE-ROLE client. `vendor_branches` has policies for
 * `authenticated` only and none for `anon`, so a public page cannot read it
 * through a visitor's session — and the fix for that is NOT a blanket `anon`
 * read on the table (which would hand out every unpaid and cancelled branch,
 * with its address and coordinates, to anyone with the public key). This is
 * the shop's own public data, keyed by the shop the page is already rendering.
 */
export async function fetchPublicVendorBranches(
  reader: SupabaseClient,
  vendorProfileId: string,
  nowMs: number = Date.now(),
): Promise<PublicVendorBranch[]> {
  const { data, error } = await reader
    .from('vendor_branches')
    .select('branch_id,branch_label,branch_city,included_in_plan,cancelled_at,created_at,review_state')
    .eq('parent_vendor_profile_id', vendorProfileId)
    .eq('review_state', 'accepted')
    .is('cancelled_at', null)
    .order('created_at', { ascending: true });
  if (error || !data) {
    if (error) console.error('[supabase-error] lib/vendor-branches.ts · from:vendor_branches.select', error);
    return [];
  }
  const rows = data as unknown as Array<
    Pick<VendorBranchRow, 'branch_id' | 'branch_label' | 'branch_city' | 'cancelled_at' | 'included_in_plan' | 'review_state'>
  >;
  if (rows.length === 0) return [];

  let latest: Map<string, LatestOrder>;
  try {
    latest = await fetchLatestBranchOrders(
      reader,
      rows.map((r) => r.branch_id),
    );
  } catch (err) {
    // Claim nothing (no branch is public on an unread payment) — and say so, never silently.
    console.error('[supabase-error] lib/vendor-branches.ts · public branches: activation orders unread', err);
    return [];
  }

  return rows
    .filter((r) => branchIsUsable(deriveBranchStatus(r, latest.get(r.branch_id), nowMs)) && Boolean(r.branch_city))
    .map((r) => ({
      branchId: r.branch_id,
      branchLabel: r.branch_label,
      branchCity: r.branch_city as string,
    }));
}

/**
 * 🏬 ONE BRANCH AT A TIME (owner 8 Dec 2026: "they cannot open another branch until that branch has been accepted").
 * The shop's one branch that is neither cancelled nor accepted — its request — or null. The database holds the same
 * rule (`vendor_branches_one_request_at_a_time`); this is the screen's answer to "may I add one?".
 */
export function branchRequestOf<B extends Pick<VendorBranchRow, 'cancelled_at' | 'review_state'>>(branches: readonly B[]): B | null {
  return branches.find((b) => !b.cancelled_at && parseBranchReviewState(b.review_state) !== 'accepted') ?? null;
}
