'use server';

import { redirect } from 'next/navigation';
import { payPath } from '@/lib/pay-path';
import { keepFirstTwin, openTwinReference } from '@/lib/one-press-one-order';
import { railForNewOrder } from '@/lib/rail-for-new-order';
import { isPayChannel, PAYMENTS_PAUSED_MESSAGE, type PayChannel } from '@/lib/payment-channels';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient, createMoneyWriterClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { orderRowFor, paymentRowFor } from '@/lib/order-mint-identity';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { resolveVendorRoleForProfile, canManageVendor } from '@/lib/vendor-role';
import {
  BRANCH_LABEL_MAX,
  BRANCH_CITY_MAX,
  BRANCH_ADDRESS_MAX,
  branchServiceKey,
  branchAutoRadiusKm,
  fetchBranchFeePhp,
  parseBranchReviewState,
} from '@/lib/vendor-branches';
import {
  BRANCH_PAPER_SLOTS,
  BRANCH_PAPER_TITLE,
  branchPaperKeys,
  branchPapersComplete,
  isBranchPaperSlot,
} from '@/lib/vendor-branch-papers';
import { casMerge, dropWaiting, fileTypedValues, filedFingerprints, openSealedSlot, removeFiledPaper } from '@/lib/paper-intake';
import { MAX_FILES_PER_INTAKE, deletePaperFile, intakePapers, paperSealKey } from '@/lib/paper-intake.server';
import { WAITING_KEY, waitingPapers } from '@/lib/paper-intake-shared';
import { haversineKm } from '@/lib/geo';
import { notifyAdminsBranchSubmitted } from '@/lib/vendor-status-notify';

import { vendorPaywallApplies } from '@/lib/vendor-feature-gate';
import { TIER_LABEL, canBuyExtraBranches, planHasBranches } from '@/lib/vendor-tier-caps';
import { fetchLiveTierCaps } from '@/lib/vendor-plan-contents';
import { formatCount } from '@/lib/format-number';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BranchActionState, BranchRequestResult } from './branch-types';
import { parseCoordPair } from '@/lib/parse-coord';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { branchNeedsRegistrationRefusal } from '@/lib/one-registered-business.server';
import { manilaTodayISO } from '@/lib/event-board';

function err(message: string): BranchActionState {
  return { status: 'error', message };
}

/** 'SN' + 8 uppercase hex — matches the couple checkout reference format. */
function generateReferenceCode(): string {
  const arr = new Uint8Array(4);
  crypto.getRandomValues(arr);
  return (
    'SN' +
    Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

type BranchManager = {
  supabase: SupabaseClient;
  userId: string;
  vendorProfileId: string;
  /** The shop's `tier_state` as read (null = unread → treated as Free, never as a plan with branches). */
  tier: string | null;
};

/**
 * Resolve the caller's vendor + assert they may manage branches:
 * authenticated · owner/admin role · Enterprise tier. Hard auth failures
 * redirect (defense in depth — the UI also gates); recoverable states return
 * an error string so the inline form can show it. Returns the manager context
 * or an error result.
 */
async function requireBranchManager(opts: { buying: boolean } = { buying: true }): Promise<
  BranchManager | { error: BranchActionState }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return { error: err('No supplier profile found.') };

  // ⚠ SEC-4b FIX (F2): this was `resolveVendorRole(supabase, user.id)` — the
  // GLOBAL-HIGHEST role across every vendor the user sits on — which is the
  // byte-identical bug fixed in the (since retired) Custom plan actions in that PR. An
  // agent/viewer on THIS shop who happens to be owner/admin on some OTHER shop
  // passed the global check. Scope it to the profile actually being acted upon,
  // matching deep-search / ai-addon / booth-addon / photo-challenge.
  //
  // Not exploitable today — `vendor_branches` RLS
  // (`parent_vendor_profile_id IN current_vendor_profile_ids()`) blocks the
  // session-client branch INSERT/SELECT first — but that is a DIFFERENT table's
  // RLS holding this file's gate up, and the money mint below now runs as
  // service_role. The role check has to be right on its own.
  const role = await resolveVendorRoleForProfile(supabase, user.id, profile.vendor_profile_id);
  if (!canManageVendor(role)) {
    return { error: err('Only the owner or an admin can manage branches.') };
  }

  // Soft-probe tier_state (not in FULL_VENDOR_PROFILE_SELECT). Branches are
  // Enterprise-only (owner-locked 2026-06-05).
  let tier: string | null = null;
  try {
    const { data } = await supabase
      .from('vendor_profiles')
      .select('tier_state')
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .maybeSingle();
    tier = (data as { tier_state?: string } | null)?.tier_state ?? null;
  } catch {
    tier = null;
  }
  // 📐 BRANCHES PER PLAN (owner 2026-11-04, "branches 0,0,3,10"): Pro and Ultra have branches (Pro 3 included,
  // Ultra 6 included + buys more). A plan with none is a PLAN PAYWALL, asked through the one flag-aware question:
  // while VENDOR_TIER_FEATURE_GATE is on, this is where a Free · Verified · Solo shop is asked for the plan — the final
  // action, try-first. BUYING a branch is a separate rule, asked where the money is (createBranch past the included
  // ones · renewBranch): ULTRA ONLY, ALWAYS, whatever the switch says (owner 2026-11-05, "Ultra only, always").
  // Cancelling a branch a shop already holds is not a purchase and stays open to it (`buying: false`).
  if (opts.buying && vendorPaywallApplies(planHasBranches(tier))) {
    return { error: err(`Branches come with ${TIER_LABEL.pro} and ${TIER_LABEL.enterprise}. Pick one on the Plans page to add a branch.`) };
  }

  return { supabase, userId: user.id, vendorProfileId: profile.vendor_profile_id, tier };
}

/**
 * Start the apply-then-pay charge for a branch (reused by create + renew):
 * an `orders` row (event_id NULL = vendor subscription) + a pending `payments`
 * row so it lands in /admin/payments. Returns the reference code, or an error
 * tag so the caller can clean up. The fee is resolved server-side from the
 * admin-managed catalog by the caller (falls back to ₱999) and passed in here.
 */
async function startBranchPayment(
  userId: string,
  vendorProfileId: string,
  branchId: string,
  label: string,
  channel: PayChannel,
  feePhp: number,
): Promise<{ referenceCode: string } | { error: true }> {
  // ONE PRESS, ONE BILL: a second equal press lands on the unpaid bill the first one made (lib/one-press-one-order.ts).
  const twin = {
    vendorProfileId,
    userId,
    serviceKey: branchServiceKey(branchId),
    amountPhp: feePhp,
    description: `Additional Branch — ${label}`,
  };
  const unpaid = await openTwinReference(createAdminClient(), twin);
  if (unpaid) return { referenceCode: unpaid };
  const referenceCode = generateReferenceCode();

  // ── SEC-4b · service-role mint ─────────────────────────────────────────────
  // `orders` + `payments` INSERT are revoked from `authenticated` (migration
  // 20271008178212), so the money writes go through service_role. That bypasses
  // `orders_owner_write`'s `WITH CHECK (user_id = auth.uid())` — the only thing
  // RLS ever checked here (it never looked at vendor_profile_id at all).
  //
  // AUTHORIZATION IS UNCHANGED and already adequate: every caller of this helper
  // goes through `requireBranchManager()` above, which asserts authenticated →
  // `fetchOwnVendorProfile` (vendorProfileId resolved FROM THE SESSION, never
  // from form input) → owner/admin via canManageVendor → Enterprise-or-higher
  // tier. `renewBranch` additionally re-reads the branch filtered by
  // `parent_vendor_profile_id`. `userId` / `vendorProfileId` are that helper's
  // return values, so `orderRowFor` can only stamp server-derived ids.
  //
  // The helper's `supabase: SupabaseClient` parameter is GONE rather than
  // silently unused: only the two money INSERTs and their rollback are elevated,
  // and every remaining read/write in this module (requireBranchManager,
  // fetchBranchFeePhp, the vendor_branches rows) deliberately keeps the SESSION
  // client so RLS keeps scoping it. Removing the parameter makes it impossible
  // for a later edit to reach for "the client that's already in scope" here.
  const moneyWriter = createMoneyWriterClient();
  const identity = { userId, eventId: null, vendorProfileId };

  const { data: orderRow, error: oErr } = await moneyWriter
    .from('orders')
    .insert(
      orderRowFor(identity, {
        service_key: twin.serviceKey,
        description: twin.description,
        requested_total_php: twin.amountPhp,
        status: 'submitted',
        reference_code: referenceCode,
      }),
    )
    .select('order_id')
    .maybeSingle();
  if (oErr || !orderRow) return { error: true };
  const orderId = (orderRow as { order_id: string }).order_id;
  const kept = await keepFirstTwin(createAdminClient(), moneyWriter, twin, { orderId, referenceCode });
  if (!kept.keptMine) return { referenceCode: kept.reference };

  const { error: pErr } = await moneyWriter.from('payments').insert(
    paymentRowFor(
      { userId, verifiedOrderId: orderId },
      {
        amount_php: feePhp,
        channel,
        reference_number: null,
        screenshot_url: null,
        paid_at: manilaTodayISO(),
      },
    ),
  );
  if (pErr) {
    await moneyWriter.from('orders').delete().eq('order_id', orderId);
    return { error: true };
  }
  return { referenceCode };
}


/** Parse an optional finite coordinate from a form field. */

function revalidateBranchSurfaces() {
  revalidatePath('/vendor-dashboard/branches');
  revalidatePath('/vendor-dashboard/shop');
  revalidatePath('/vendor-dashboard/profile');
  // 🏬 A branch request is in the admin's review queue (owner 8 Dec 2026).
  revalidatePath('/admin/verify');
}

// ⛔ `detectBranchLocation` (reverse-geocoding a dragged pin into the add form's city box) is RETIRED with that box:
// a branch's address now comes from ITS OWN permit, confirmed on the shipped pin card (owner 8 Dec 2026; specs
// prototypes/supplier_branch_verification_2026-11-14_fable.html §1, "The map you drag and the city box are gone from
// this step"). Its export slot is the one `branchRequest` below takes (lint:server-action-budget holds the ceiling).

/** The shop's verification state, read on the server (a trust column). Null when unread — never "verified". */
async function shopVerificationState(vendorProfileId: string): Promise<string | null> {
  const { data, error } = await createAdminClient()
    .from('vendor_profiles')
    .select('verification_state')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (error) {
    logQueryError('branches.shopVerificationState', error, { vendorProfileId });
    return null;
  }
  if (!data) return null;
  return String((data as { verification_state: string | null }).verification_state ?? '') || null;
}

/** The refusal before the main shop is verified (owner 8 Dec 2026: "we need to accept one first"). */
const SHOP_NOT_VERIFIED = 'Your shop’s own papers are accepted first. Then you can add a branch.';

/** The shop's one branch that is not accepted yet, as the session reads it. `undefined` = the read failed. */
async function openRequestOf(
  supabase: SupabaseClient,
  vendorProfileId: string,
): Promise<{ branch_id: string; branch_label: string } | null | undefined> {
  const { data, error } = await supabase
    .from('vendor_branches')
    .select('branch_id,branch_label')
    .eq('parent_vendor_profile_id', vendorProfileId)
    .neq('review_state', 'accepted')
    .is('cancelled_at', null)
    .limit(1);
  if (error) {
    logQueryError('branches.openRequestOf', error, { vendorProfileId });
    return undefined;
  }
  return ((data ?? []) as Array<{ branch_id: string; branch_label: string }>)[0] ?? null;
}

export async function createBranch(
  _prev: BranchActionState,
  formData: FormData,
): Promise<BranchActionState> {
  const ctx = await requireBranchManager();
  if ('error' in ctx) return ctx.error;
  const { supabase, userId, vendorProfileId, tier } = ctx;

  const label = String(formData.get('branch_label') ?? '').trim();
  const address = String(formData.get('branch_address') ?? '')
    .trim()
    .slice(0, BRANCH_ADDRESS_MAX);
  // Third copy of the same rule, folded into the shared helper. This one was
  // correct too; the point is that a rule kept in one tested place cannot end
  // up disagreeing with itself across screens.
  const branchPin = parseCoordPair(
    formData.get('branch_latitude'),
    formData.get('branch_longitude'),
  );
  const lat = branchPin?.lat ?? null;
  const lng = branchPin?.lng ?? null;
  const channelRaw = String(formData.get('channel') ?? '').trim();

  if (!label || label.length > BRANCH_LABEL_MAX) {
    return err('Enter a branch name (1–120 characters).');
  }
  // Coords are stored as a pair or not at all (a lone axis is meaningless).
  const hasCoords = lat !== null && lng !== null;

  // 🔒 EVERY BRANCH CARRIES THE SHOP'S DTI/SEC NUMBER (owner 2026-11-22, "UNLIMITED = ONE REGISTERED BUSINESS"): a
  // branch has no number of its own, so a shop with none cannot open one. The database refuses the same insert
  // (`vendor_branches_carry_shop_registration`); this is the plain answer first.
  const needsNumber = await branchNeedsRegistrationRefusal(vendorProfileId);
  if (needsNumber) return err(needsNumber);

  // 🏬 PAPERS FIRST, ONE AT A TIME (owner 8 Dec 2026). The main shop is verified before any branch, and a shop holds
  // ONE branch that is not accepted yet. The database refuses both (`vendor_branches_need_verified_shop`,
  // `vendor_branches_one_request_at_a_time`); these are the plain answers first. An unread state is said as such.
  const verification = await shopVerificationState(vendorProfileId);
  if (verification === null) return err('We couldn’t check your shop just now. Please try again in a moment.');
  if (verification !== 'verified') return err(SHOP_NOT_VERIFIED);
  const waiting = await openRequestOf(supabase, vendorProfileId);
  if (waiting === undefined) return err('We couldn’t check your branches just now. Please try again in a moment.');
  if (waiting) return err(`${waiting.branch_label} is waiting. Add the next branch once it is accepted, or delete its request.`);

  // ── 📐 INCLUDED IN THE PLAN (owner 2026-11-04, "branches 0,0,3,10") ─────────────────────────────────────────────
  // Pro includes 3 branches and Ultra 6 (trimmed the same day), fee-free. Counted from the shop's own LIVE included branches (a cancelled
  // one frees its place). A shop already over a lowered allowance keeps every branch it has and gets 0 here — it
  // just cannot add another (owner, same day). The database holds the same number and refuses an included branch
  // past it (`enforce_included_branch_allowance`), so this count is the friendly answer, not the only gate.
  const { count: includedInUse, error: includedErr } = await supabase
    .from('vendor_branches')
    .select('branch_id', { count: 'exact', head: true })
    .eq('parent_vendor_profile_id', vendorProfileId)
    .eq('included_in_plan', true)
    .is('cancelled_at', null);
  if (includedErr) return err('We could not check your plan’s branches just now. Please try again in a moment.');
  // 🧮 The plan's branches as the admin last set them (vendor_plan_contents, owner 2026-11-13) — the same number the
  // database gate reads through vendor_tier_limit(); the code value when unread.
  const planCaps = await fetchLiveTierCaps(supabase, tier);
  if (Math.max(0, planCaps.branchesIncluded - Math.max(0, includedInUse ?? 0)) > 0) {
    // 🏬 Born a DRAFT (the column's default): no city and no pin yet — both come from its own permit, confirmed on
    // the pin card — and not live until Setnayan accepts its papers. The bookkeeping flag turns true on that accept.
    const { error: incErr } = await supabase.from('vendor_branches').insert({
      parent_vendor_profile_id: vendorProfileId,
      branch_label: label,
      branch_radius_km: branchAutoRadiusKm(),
      included_in_plan: true,
      branch_subscription_active: false,
    });
    if (incErr) {
      // The two gates, raced past the friendly reads above: said in words, never as a generic failure.
      if (incErr.code === '23505') return err('One branch at a time. Add the next one once the first is accepted.');
      if (incErr.message?.includes('once the main shop is verified')) return err(SHOP_NOT_VERIFIED);
      return err('Could not add the branch. Please try again.');
    }
    revalidateBranchSurfaces();
    return { status: 'success', kind: 'created', message: `${label} added. Upload its papers next.` };
  }
  // ⚖ Past the included ones nothing is bought any more (owner 2026-11-22 "FINAL LADDER": no add-ons — Pro and Ultra
  // have no branch limit). `canBuyExtraBranches` answers no on every plan; the buy path below stays for a future ruling.
  if (!canBuyExtraBranches(tier)) {
    const total = planCaps.branchesIncluded;
    return err(
      total > 0
        ? `Your plan includes ${formatCount(total)} branches and they are all in use.`
        : `Branches come with ${TIER_LABEL.pro} and ${TIER_LABEL.enterprise}.`,
    );
  }

  // ⚖ INERT (no plan buys a branch since 2026-11-22). Were it reopened, a bought branch still names its city here.
  const city = String(formData.get('branch_city') ?? '').trim();
  if (!city || city.length > BRANCH_CITY_MAX) {
    return err('Drop a pin on the map (or type the branch city).');
  }
  // Any account id the admin's list can hold — NOT just the two the list
  // replaced. `railForNewOrder` below is what decides whether it is OPEN.
  if (!isPayChannel(channelRaw)) {
    return err('Choose how you will pay.');
  }
  // The rail kill switch — asked BEFORE the branch row below, so a closed
  // rail leaves no inactive branch behind as well as no order.
  const channel = await railForNewOrder(supabase, channelRaw);
  if (!channel) return err(PAYMENTS_PAUSED_MESSAGE);

  // 1) Branch row — starts INACTIVE; activates when the admin approves the fee.
  //    Range is automatic (the shop's own verified range; no plan sets reach since 2026-11-19).
  const { data: branchRow, error: bErr } = await supabase
    .from('vendor_branches')
    .insert({
      parent_vendor_profile_id: vendorProfileId,
      branch_label: label,
      branch_city: city,
      branch_radius_km: branchAutoRadiusKm(),
      branch_latitude: hasCoords ? lat : null,
      branch_longitude: hasCoords ? lng : null,
      branch_address: address || null,
      branch_subscription_active: false,
    })
    .select('branch_id')
    .maybeSingle();
  if (bErr || !branchRow) return err('Could not create the branch. Please try again.');
  const branchId = (branchRow as { branch_id: string }).branch_id;

  // 2) Apply-then-pay charge. Price comes from the admin-managed catalog — and only from it: no readable row, no
  //    order (never a remembered figure).
  const feePhp = await fetchBranchFeePhp(supabase);
  if (feePhp === null) return err('We couldn’t read the branch price just now. Please try again.');
  const res = await startBranchPayment(
    userId,
    vendorProfileId,
    branchId,
    label,
    channel,
    feePhp,
  );
  if ('error' in res) {
    // Roll back the branch so we don't leave an orphan with no order.
    await supabase.from('vendor_branches').delete().eq('branch_id', branchId);
    return err('Could not start the branch payment. Please try again.');
  }

  revalidateShopPage(vendorProfileId);
  revalidateBranchSurfaces();
  // ⚠ MANAGEMENT STAYS INLINE — the owner's 2026-07-02 lock ("no more jumping
  // to a new page, just expand it there") is about adding and running branches,
  // which still all happens on this screen. Only the PAY step leaves, to the
  // one payment page that carries the amount in the QR and can take proof.
  redirect(payPath(res.referenceCode));
}

/**
 * Renew an expired (or pending) branch — a fresh apply-then-pay charge for the
 * SAME branch. On admin approval the activation hook re-activates it with a new
 * 28-day window. No new branch row; reuses the existing one.
 */
export async function renewBranch(
  _prev: BranchActionState,
  formData: FormData,
): Promise<BranchActionState> {
  const ctx = await requireBranchManager();
  if ('error' in ctx) return ctx.error;
  const { supabase, userId, vendorProfileId, tier } = ctx;

  const branchId = String(formData.get('branch_id') ?? '').trim();
  if (!branchId) return err('Missing branch.');
  // The rail kill switch (lib/rail-for-new-order.ts): never mint an order
  // nobody can pay into. A free grant needs no rail; only a paid mint gets here.
  const channel = await railForNewOrder(supabase, formData.get('channel'));
  if (!channel) return err(PAYMENTS_PAUSED_MESSAGE);

  const { data: branch } = await supabase
    .from('vendor_branches')
    .select('branch_id,branch_label,cancelled_at,included_in_plan')
    .eq('branch_id', branchId)
    .eq('parent_vendor_profile_id', vendorProfileId)
    .maybeSingle();
  if (!branch) return err('Branch not found.');
  if ((branch as { cancelled_at: string | null }).cancelled_at) {
    return err('This branch is cancelled — add a new branch instead.');
  }
  // An included branch is part of the plan (owner 2026-11-04) — there is no fee to renew, so no order is minted.
  if ((branch as { included_in_plan?: boolean | null }).included_in_plan === true) {
    return err('This branch is included in your plan — there is nothing to renew.');
  }
  // ⚖ Renewing a bought branch is a purchase — ULTRA ONLY, ALWAYS (owner 2026-11-05), whatever the switch says.
  if (!canBuyExtraBranches(tier)) {
    return err(`Extra branches are sold with ${TIER_LABEL.enterprise} only. Pick ${TIER_LABEL.enterprise} on the Plans page to renew this one.`);
  }
  const label = (branch as { branch_label: string }).branch_label;

  const feePhp = await fetchBranchFeePhp(supabase);
  if (feePhp === null) return err('We couldn’t read the branch price just now. Please try again.');
  const res = await startBranchPayment(
    userId,
    vendorProfileId,
    branchId,
    label,
    channel,
    feePhp,
  );
  if ('error' in res) return err('Could not start the renewal payment. Please try again.');

  revalidateBranchSurfaces();
  redirect(payPath(res.referenceCode));
}

export async function cancelBranch(
  _prev: BranchActionState,
  formData: FormData,
): Promise<BranchActionState> {
  const ctx = await requireBranchManager({ buying: false });
  if ('error' in ctx) return ctx.error;
  const { supabase, vendorProfileId } = ctx;

  const branchId = String(formData.get('branch_id') ?? '').trim();
  if (!branchId) return err('Missing branch.');

  // 🏬 Cancel is for an ACCEPTED branch (owner 8 Dec 2026). A request is deleted, papers and all (`branchRequest`,
  // intent `delete`) — never left behind as a cancelled draft holding its files.
  const { data: updated, error: uErr } = await supabase
    .from('vendor_branches')
    .update({ cancelled_at: new Date().toISOString(), branch_subscription_active: false })
    .eq('branch_id', branchId)
    .eq('parent_vendor_profile_id', vendorProfileId)
    .eq('review_state', 'accepted')
    .select('branch_id');
  if (uErr) return err('Could not cancel the branch.');
  if (!Array.isArray(updated) || updated.length !== 1) return err('That branch is still a request — delete the request instead.');

  revalidateShopPage(vendorProfileId);
  revalidateBranchSurfaces();
  return { status: 'success', kind: 'cancelled', message: 'Branch cancelled.' };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// 🏬 THE BRANCH REQUEST (owner 8 Dec 2026, "papers first, one at a time"; specs DECISION_LOG 98710c0d + 3d7a9e9b)
//
// ONE export, six intents — the server-action ceiling has no headroom (lint:server-action-budget), so this takes the
// slot `detectBranchLocation` gave back:
//   intake       · r2_refs (JSON)          → the one upload place files this branch's Business Permit and BIR 2303
//   typed        · slot_key, typed_json    → after the third unclear try, what the paper says (a person checks it)
//   remove_paper · slot_key                → takes a filed paper back; its file is deleted for good
//   confirm_pin  · the pin card's fields   → the permit's address becomes the branch's address, city and pin
//   send         ·                         → both papers in and the pin set: the request goes to Setnayan (`waiting`)
//   delete       ·                         → Delete request: the request and its papers go, freeing the next branch
//
// Every intent is the signed-in owner/admin's OWN shop's ONE request (draft or sent back; `delete` also while waiting),
// resolved from the session — never a branch id trusted on its own. The papers and the review columns are written
// through the service role AFTER that check (the database refuses both from a supplier's session).
// ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A nudge further than this from the permit's address is a different place, not a nudge (the shop pin's own rule). */
const BRANCH_PIN_NUDGE_MAX_KM = 2;

type BranchRequestRow = {
  branch_id: string;
  branch_label: string;
  branch_city: string | null;
  review_state: string;
};

async function ownRequest(
  supabase: SupabaseClient,
  vendorProfileId: string,
  branchId: string,
): Promise<BranchRequestRow | null | undefined> {
  const { data, error } = await supabase
    .from('vendor_branches')
    .select('branch_id,branch_label,branch_city,review_state')
    .eq('branch_id', branchId)
    .eq('parent_vendor_profile_id', vendorProfileId)
    .is('cancelled_at', null)
    .maybeSingle();
  if (error) {
    logQueryError('branches.ownRequest', error, { vendorProfileId, branchId });
    return undefined;
  }
  return (data as BranchRequestRow | null) ?? null;
}

/** The branch's papers row (service role, after the ownership check). `undefined` = the read failed. */
async function readBranchPapers(branchId: string): Promise<{ docUploads: Record<string, unknown>; version: string | null } | undefined> {
  const { data, error } = await createAdminClient()
    .from('vendor_branch_papers')
    .select('doc_uploads,updated_at')
    .eq('branch_id', branchId)
    .maybeSingle();
  if (error) {
    logQueryError('branches.readBranchPapers', error, { branchId });
    return undefined;
  }
  const row = data as { doc_uploads: Record<string, unknown> | null; updated_at: string } | null;
  return row ? { docUploads: row.doc_uploads ?? {}, version: row.updated_at } : { docUploads: {}, version: null };
}

/**
 * The main shop's OWN Business Permit and BIR 2303, by fingerprint — so a branch sent the shop's paper is told so by
 * name (specs prototypes/supplier_branch_verification_2026-11-14_fable.html §2). Read from the shop's latest accepted
 * application; an unread one gives an empty map (the file is simply read, and the admin compares).
 */
async function mainShopPaperPrints(vendorProfileId: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const { data } = await createAdminClient()
    .from('vendor_verification_applications')
    .select('doc_uploads')
    .eq('vendor_profile_id', vendorProfileId)
    .eq('status', 'approved')
    .order('created_at', { ascending: false })
    .limit(1);
  const docs = ((data ?? []) as Array<{ doc_uploads: unknown }>)[0]?.doc_uploads;
  for (const [print, slot] of filedFingerprints(docs)) {
    if (isBranchPaperSlot(slot)) out.set(print, BRANCH_PAPER_TITLE[slot]);
  }
  return out;
}

/** 📥 Let a branch's kept, unread files go: one, or all of them (`null`: the request is sent). False = nothing changed. */
async function dropWaitingFiles(branchId: string, vendorProfileId: string, ref: string | null): Promise<boolean> {
  const now = await readBranchPapers(branchId);
  if (now && waitingPapers(now.docUploads[WAITING_KEY]).length === 0) return true;
  const out = await casMerge({
    load: () => readBranchPapers(branchId).then((r) => r ?? null),
    save: (next, version) => saveBranchPapers(branchId, vendorProfileId, next, version),
    merge: (cur) => dropWaiting(cur, ref),
  });
  if (!out) return false;
  await Promise.all(out.gone.map((k) => deletePaperFile(k, vendorProfileId)));
  return true;
}

async function saveBranchPapers(
  branchId: string,
  vendorProfileId: string,
  next: Record<string, unknown>,
  version: string | null,
): Promise<boolean> {
  const admin = createAdminClient();
  if (version === null) {
    // The row's shop is the branch's own — the database derives it again (`vendor_branch_papers_follow_branch`).
    const { data, error } = await admin
      .from('vendor_branch_papers')
      .upsert({ branch_id: branchId, vendor_profile_id: vendorProfileId, doc_uploads: next }, { onConflict: 'branch_id', ignoreDuplicates: true })
      .select('branch_id');
    return !error && Array.isArray(data) && data.length === 1;
  }
  const { data, error } = await admin
    .from('vendor_branch_papers')
    .update({ doc_uploads: next })
    .eq('branch_id', branchId)
    .eq('updated_at', version)
    .select('branch_id');
  return !error && Array.isArray(data) && data.length === 1;
}

function done(): BranchRequestResult {
  revalidateBranchSurfaces();
  return { ok: true };
}

export async function branchRequest(
  _prev: BranchRequestResult | null,
  formData: FormData,
): Promise<BranchRequestResult> {
  const intent = String(formData.get('intent') ?? '').trim();
  // Deleting a request is not a purchase (the plan question is asked when a branch is ADDED).
  const ctx = await requireBranchManager({ buying: intent !== 'delete' });
  if ('error' in ctx) return { ok: false, error: ctx.error.status === 'error' ? ctx.error.message : 'Please try again.' };
  const { supabase, vendorProfileId } = ctx;

  const branchId = String(formData.get('branch_id') ?? '').trim();
  if (!branchId) return { ok: false, error: 'Missing branch.' };
  const request = await ownRequest(supabase, vendorProfileId, branchId);
  if (request === undefined) return { ok: false, error: 'We couldn’t read that branch just now. Please try again.' };
  if (!request) return { ok: false, error: 'Branch not found.' };
  const review = parseBranchReviewState(request.review_state);
  if (review === 'accepted') return { ok: false, error: 'This branch is already accepted.' };

  // ── Delete request: the request and its papers go; the next branch is free ──────────────────────────────────────
  if (intent === 'delete') {
    const papers = await readBranchPapers(branchId);
    if (papers === undefined) return { ok: false, error: 'We couldn’t read this request just now. Please try again.' };
    const { data: gone, error } = await createAdminClient()
      .from('vendor_branches')
      .delete()
      .eq('branch_id', branchId)
      .eq('parent_vendor_profile_id', vendorProfileId)
      .neq('review_state', 'accepted')
      .select('branch_id');
    if (error || !Array.isArray(gone) || gone.length !== 1) return { ok: false, error: 'The request couldn’t be deleted just now. Please try again.' };
    // The files go the way a removed shop paper's do: deleted for good from the shop's own folder (best effort by
    // contract — an orphan is the bucket's lifecycle rule's).
    await Promise.all(branchPaperKeys(papers.docUploads).map((k) => deletePaperFile(k, vendorProfileId)));
    return done();
  }

  // Everything below edits the request, which is the supplier's while it is a draft or sent back — never while waiting.
  if (review === 'waiting') return { ok: false, error: 'Setnayan is reviewing this branch. Delete the request to change it.' };

  if (intent === 'intake') {
    let refs: string[] = [];
    try {
      const parsed = JSON.parse(String(formData.get('r2_refs') ?? '[]'));
      if (Array.isArray(parsed)) refs = parsed.filter((r): r is string => typeof r === 'string' && r.trim().length > 0);
    } catch {
      refs = [];
    }
    const waiting = formData.get('waiting') === '1';
    if (refs.length === 0 && !waiting) return { ok: false, error: 'Choose a paper to upload.' };
    if (refs.length > MAX_FILES_PER_INTAKE) return { ok: false, error: 'Upload up to four papers at a time.' };
    const res = await intakePapers({
      admin: createAdminClient(),
      branch: { branchId, shopFiled: await mainShopPaperPrints(vendorProfileId) },
      vendorProfileId,
      r2Refs: refs,
      waiting,
    });
    if (!res.ok) return { ok: false, error: res.error };
    revalidateBranchSurfaces();
    return { ok: true, reports: res.reports };
  }

  if (intent === 'typed' || intent === 'remove_paper') {
    const slot = String(formData.get('slot_key') ?? '').trim();
    // 📥 A file that is kept and not read yet is named by its own key.
    const waitingRef = intent === 'remove_paper' ? String(formData.get('waiting_ref') ?? '').trim() : '';
    if (waitingRef) {
      const left = await dropWaitingFiles(branchId, vendorProfileId, waitingRef);
      return left ? done() : { ok: false, error: 'That paper couldn’t be removed just now — try again.' };
    }
    if (!isBranchPaperSlot(slot)) return { ok: false, error: 'Unknown paper.' };
    if (intent === 'typed') {
      const key = paperSealKey();
      if (!key) return { ok: false, error: 'This can’t be saved just now. Try again in a minute.' };
      let typed: Record<string, string> = {};
      try {
        const parsed = JSON.parse(String(formData.get('typed_json') ?? '{}'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) typed = parsed as Record<string, string>;
      } catch {
        typed = {};
      }
      let refused: string | null = null;
      const out = await casMerge({
        load: () => readBranchPapers(branchId).then((r) => r ?? null),
        save: (next, version) => saveBranchPapers(branchId, vendorProfileId, next, version),
        merge: (cur) => {
          const r = fileTypedValues(cur, slot, typed, key);
          if (!r.ok) {
            refused = r.error;
            return { next: (cur ?? {}) as Record<string, unknown> };
          }
          return { next: r.next };
        },
      });
      if (refused) return { ok: false, error: refused };
      if (!out) return { ok: false, error: 'Your details could not be saved — try again.' };
      return done();
    }
    const out = await casMerge({
      load: () => readBranchPapers(branchId).then((r) => r ?? null),
      save: (next, version) => saveBranchPapers(branchId, vendorProfileId, next, version),
      merge: (cur) => removeFiledPaper(cur, slot),
    });
    if (!out) return { ok: false, error: 'That paper couldn’t be removed just now — try again.' };
    if (out.removed) await deletePaperFile(out.r2Key, vendorProfileId);
    return done();
  }

  if (intent === 'confirm_pin') {
    // The shipped pin card posts `location_confirmed=yes` once "Yes, that's right" is pressed.
    if (String(formData.get('location_confirmed') ?? '') !== 'yes') return { ok: false, error: 'Confirm the pin first.' };
    const key = paperSealKey();
    if (!key) return { ok: false, error: 'This can’t be saved just now. Try again in a minute.' };
    const papers = await readBranchPapers(branchId);
    if (papers === undefined) return { ok: false, error: 'We couldn’t read this branch’s papers just now. Please try again.' };
    const raw = papers.docUploads.mayors_permit as { pin_proposal?: { lat: number; lng: number; address: string; city: string | null } | null } | undefined;
    const permit = openSealedSlot('mayors_permit', papers.docUploads.mayors_permit, key);
    const proposal = raw?.pin_proposal ?? null;
    if (!permit || !proposal) return { ok: false, error: 'There is no address from this branch’s permit to confirm.' };
    const lat = Number(formData.get('hq_latitude') ?? proposal.lat);
    const lng = Number(formData.get('hq_longitude') ?? proposal.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      return { ok: false, error: 'That pin is not a place.' };
    }
    if (haversineKm(proposal.lat, proposal.lng, lat, lng) > BRANCH_PIN_NUDGE_MAX_KM) {
      return { ok: false, error: 'That is far from the address on this branch’s permit — move the pin closer.' };
    }
    const city = (String(formData.get('location_city') ?? '').trim() || proposal.city || '').slice(0, BRANCH_CITY_MAX);
    if (!city) return { ok: false, error: 'We couldn’t tell the city from this permit — upload a clearer copy.' };
    const { error } = await supabase
      .from('vendor_branches')
      .update({
        branch_address: (permit.evidence?.model?.address ?? proposal.address).slice(0, BRANCH_ADDRESS_MAX),
        branch_city: city,
        branch_latitude: lat,
        branch_longitude: lng,
      })
      .eq('branch_id', branchId)
      .eq('parent_vendor_profile_id', vendorProfileId);
    if (error) return { ok: false, error: 'The branch’s place could not be saved — try again.' };
    return done();
  }

  if (intent === 'send') {
    const papers = await readBranchPapers(branchId);
    if (papers === undefined) return { ok: false, error: 'We couldn’t read this branch’s papers just now. Please try again.' };
    if (!branchPapersComplete(papers.docUploads)) {
      return { ok: false, error: `Upload this branch’s ${BRANCH_PAPER_SLOTS.map((k) => BRANCH_PAPER_TITLE[k]).join(' and ')} first.` };
    }
    if (!request.branch_city) return { ok: false, error: 'Confirm the address from this branch’s permit first.' };
    // 📥 Files kept and never read are not part of what is sent.
    if (!(await dropWaitingFiles(branchId, vendorProfileId, null))) return { ok: false, error: 'This branch couldn’t be sent just now. Please try again.' };
    const { data: sent, error } = await createAdminClient()
      .from('vendor_branches')
      .update({ review_state: 'waiting', review_submitted_at: new Date().toISOString(), review_reason: null })
      .eq('branch_id', branchId)
      .eq('parent_vendor_profile_id', vendorProfileId)
      .in('review_state', ['draft', 'sent_back'])
      .select('branch_id');
    if (error || !Array.isArray(sent) || sent.length !== 1) return { ok: false, error: 'This branch couldn’t be sent just now. Please try again.' };
    await notifyAdminsBranchSubmitted({ vendorProfileId, branchLabel: request.branch_label });
    return done();
  }

  return { ok: false, error: 'Unknown request.' };
}
