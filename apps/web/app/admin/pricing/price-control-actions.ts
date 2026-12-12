'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { GLOBAL_SETTINGS_TAGS } from '@/lib/global-settings-tags';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireAdminAction } from '@/lib/admin/require-admin';
import { requireAdminCan } from '@/lib/admin/can.server';
import { BOOKING_FEE } from '@/lib/booking-fee';
import { formatPhp } from '@/lib/php';
import { VENDOR_BOOKING_FEES_PATH } from '@/lib/vendor-booking-fees';
import {
  PAPIC_ANCHOR_SHOTS,
  buildPapicLadder,
  ladderComplaints,
} from '@/lib/papic-anchor-ladder';
import {
  blockingComplaint,
  discountComplaints,
  familyForServiceCode,
  storedSignupPriceFor,
} from '@/lib/onboarding-family-discount';
import { readOnboardingDiscountPct } from '@/lib/onboarding-discount';
import { AI_TIER_SKU } from '@/lib/setnayan-ai-type-pricing';
import { saveRetailRow, type RowActionState } from './actions';
import {
  formulaCandidates,
  formulaSentence,
  readPricingFormulaSettings,
  validatePricingFormulaFields,
} from '@/lib/pricing-formula';
import { formatCount } from '@/lib/format-number';

/**
 * /admin/pricing — the three OWNER-SET controls added 2026-08-28.
 *
 *   1. `saveBookingFeeSchedule`  — the vendor booking fee's 5% / ₱100,000 / 1%.
 *   2. `savePapicLadder`         — five anchor prices; eleven rungs computed.
 *   3. `saveSignupDiscount`      — THE one sign-up discount (owner d18, 2026-10-02).
 *
 * They live in their own file rather than in `actions.ts` for the reason that
 * file's own docblock gives: every action there owns exactly ONE catalog row's
 * fields, deliberately, after a bulk-save shape once blanked 32 descriptions.
 * These three are settings/family-wide by nature and must not be filed among
 * the per-row ones where a future reader would assume the same contract.
 *
 * ⚠ ALL THREE WRITE MONEY. Each one re-reads the prior value, refuses a
 * nonsense input in plain English, writes an `admin_audit_log` row carrying
 * before → after, and returns a sentence naming what actually moved.
 */

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * A percent typed into a form, or null when it is not a usable number.
 *
 * 🪤 A BLANK BOX IS REFUSED, NEVER READ AS 0%. `Number('')` is 0, 0 is finite,
 * and 0 is a LEGAL discount — so without the emptiness test an empty field saved
 * cleanly as "0% off" and stripped the sign-up saving from every row in the
 * family at once, reporting success. Sixteen Papic prices on one accidental
 * save.
 *
 * 🔑 THIS EXACT GUARD EXISTED ON THE CONTROL THIS ONE REPLACED. The retired
 * house set-up discount refused a blank explicitly and had a test saying why;
 * the per-family control that superseded it on 2026-08-28 did not inherit
 * either. Found 2026-08-29 by asking what that retiring test had been protecting
 * before deleting it — which is the whole reason not to delete a guard just
 * because its subject moved.
 */
function parsePct(raw: FormDataEntryValue | null): number | null {
  const raw_str = String(raw ?? '').trim();
  if (raw_str === '') return null;
  const n = Number(raw_str);
  return Number.isFinite(n) ? round2(n) : null;
}

// ═══════════════════════════════════════════════════════════════════════════
// 1 · THE VENDOR BOOKING FEE
// ═══════════════════════════════════════════════════════════════════════════

/**
 * The four numbers the owner ruled his: the head rate, the band ceiling, the
 * tail rate and — owner 2026-12-09, "make it a setting beside the other four" —
 * the minimum (`booking_fee_min_php`).
 *
 * 🔒 The lock (`booking_fee_cap_php`) is not written here; it is shown under the
 * form. A minimum above the lock is refused: the fee could then never be paid.
 *
 * ⚠ THIS IS THE SUPPLIER'S FEE, NOT THE CUSTOMER'S. `setnayan_pay_fee_pct` —
 * edited a few centimetres up the same page — is a dormant gateway fee the
 * CUSTOMER would pay. Two different 5%s; they are never written together.
 */
export async function saveBookingFeeSchedule(
  _prev: RowActionState,
  formData: FormData,
): Promise<RowActionState> {
  const { userId: adminUserId } = await requireAdminAction();
  // A8·B-2: every price write is Prices & promos · Escalated (lib/admin/areas.ts).
  await requireAdminCan('prices_promos', 'escalated');
  const admin = createAdminClient();

  const rate = parsePct(formData.get('booking_fee_rate_pct'));
  const tail = parsePct(formData.get('booking_fee_tail_rate_pct'));
  const bandRaw = Number(String(formData.get('booking_fee_tier1_limit_php') ?? '').trim());
  const band = Number.isFinite(bandRaw) ? round2(bandRaw) : null;
  // 🪤 A blank box is refused, never read as ₱0 (`Number('')` is 0) — the same trap `parsePct` names.
  const minStr = String(formData.get('booking_fee_min_php') ?? '').trim();
  const minRaw = minStr === '' ? NaN : Number(minStr);
  const min = Number.isFinite(minRaw) ? round2(minRaw) : null;

  if (rate == null || rate < 0 || rate > 100) {
    return { ok: false, message: 'The first rate must be between 0% and 100%.' };
  }
  if (tail == null || tail < 0 || tail > 100) {
    return { ok: false, message: 'The rate above the threshold must be between 0% and 100%.' };
  }
  if (band == null || band <= 0) {
    return { ok: false, message: 'The threshold must be more than ₱0.' };
  }
  if (min == null || min <= 0) {
    return { ok: false, message: 'The minimum fee must be more than ₱0.' };
  }

  // ⚠ THE ONE THAT PROTECTS THE MODEL. A tail rate ABOVE the head rate turns
  // the taper into a surcharge: the fee would climb faster past the threshold
  // than below it, and a supplier would then be better off declaring LESS than
  // they agreed. The whole schedule exists to remove that incentive.
  if (tail > rate) {
    return {
      ok: false,
      message:
        `The rate above ₱${band.toLocaleString('en-PH')} (${tail}%) can't be higher than the rate below it (${rate}%) — ` +
        `that would charge more for being honest about a bigger booking.`,
    };
  }

  const { data: prior } = await admin
    .from('platform_settings')
    .select('booking_fee_rate_pct, booking_fee_tail_rate_pct, booking_fee_tier1_limit_php, booking_fee_min_php, booking_fee_cap_php')
    .eq('id', 1)
    .maybeSingle();

  // A minimum above the lock could never be charged: the SQL caps after it floors, so the "minimum" would be a lie.
  const cap = prior?.booking_fee_cap_php != null ? Number(prior.booking_fee_cap_php) : null;
  if (cap != null && Number.isFinite(cap) && min > cap) {
    return {
      ok: false,
      message: `The minimum fee (${formatPhp(min)}) can't be more than the lock (${formatPhp(cap)}).`,
    };
  }

  const before = {
    rate: prior?.booking_fee_rate_pct != null ? Number(prior.booking_fee_rate_pct) : BOOKING_FEE.rate * 100,
    tail: prior?.booking_fee_tail_rate_pct != null ? Number(prior.booking_fee_tail_rate_pct) : BOOKING_FEE.tailRate * 100,
    band: prior?.booking_fee_tier1_limit_php != null ? Number(prior.booking_fee_tier1_limit_php) : BOOKING_FEE.tier1LimitPhp,
    min: prior?.booking_fee_min_php != null ? Number(prior.booking_fee_min_php) : BOOKING_FEE.minPhp,
  };
  if (before.rate === rate && before.tail === tail && before.band === band && before.min === min) {
    return { ok: true, message: 'No changes to save.' };
  }

  const { error } = await admin
    .from('platform_settings')
    .update({
      booking_fee_rate_pct: rate,
      booking_fee_tail_rate_pct: tail,
      booking_fee_tier1_limit_php: band,
      booking_fee_min_php: min,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1);
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);
  if (error) return { ok: false, message: `Couldn't save — ${error.message}` };

  await admin.from('admin_audit_log').insert({
    action: 'booking_fee_schedule_edit',
    target_id: 'booking_fee_schedule',
    actor_user_id: adminUserId,
    metadata: {
      table: 'platform_settings',
      before,
      after: { rate, tail, band, min },
    },
  });

  revalidatePath('/admin/pricing');
  // NARROWED from a layout-scoped bust of the vendor dashboard root — which threw
  // away the whole dashboard shell, for every supplier, on an edit that happens
  // maybe twice a year, to refresh a number that shell never shows.
  // (Written without the literal call: lint-vendor-layout-revalidate.mjs scans raw
  // source and does not strip comments, so quoting it here re-trips the guard.)
  //
  // Measured, not assumed: the only public component that renders the SCHEDULE in words is
  // app/for-suppliers/_components/supplier-front-page.tsx (the approved page of 2026-11-06,
  // which replaced vendor-tier-deltas.tsx), and it is mounted on /for-suppliers ALONE (plus the
  // /dev lab, which is not public) — so the line below covers the entire public claim. Nothing under
  // /vendor-dashboard renders the schedule; the fee figures there are per-order
  // amounts already computed and stored at charge time, which a reprice does not
  // move. (booking-fees/page.tsx quotes "5% … then 1%" in a DOCBLOCK, not in JSX.)
  //
  // Kept page-scoped on the booking-fee surface because that is the vendor's money
  // document for these charges and the plausible home for a rendered schedule line
  // later; page scope costs one path instead of the shell.
  revalidatePath('/for-suppliers');
  revalidatePath(VENDOR_BOOKING_FEES_PATH);
  return {
    ok: true,
    message: `Saved — ${rate}% of the first ₱${band.toLocaleString('en-PH')}, then ${tail}%, minimum ${formatPhp(min)}.`,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 2 · THE PAPIC LADDER — five typed prices, eleven computed
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Writes all sixteen Papic regular prices from the five anchors the owner types.
 *
 * 🔑 NO SECOND SOURCE OF TRUTH IS CREATED, and this is the design decision worth
 * reading. The anchors are NOT stored anywhere. They are five of the sixteen
 * catalog rows, and the derivation happens HERE, at save time: the eleven
 * computed prices are written into their own `platform_retail_catalog_v2` rows.
 * After a save there is still exactly ONE price per rung, in the catalog, read
 * by `resolveRetailChargeCentavos` exactly as before. Nothing new is read at
 * charge time.
 *
 * ⚠ THE RESIDUAL SEAM, NAMED RATHER THAN HIDDEN: because the derivation is
 * save-time, editing a computed rung directly from the Pricing tab's row editor
 * would drift it off its anchor. `tests/db/papic-rungs-are-fundable.db.test.ts`
 * is what catches that, by asserting the per-credit bands independently.
 *
 * ⚠ THE ORDER OF THE TWO DERIVED LAYERS IS FIXED: anchors produce the REGULAR
 * prices; the family discount then produces the SIGN-UP prices from those. Both
 * run here so a save can never leave half the ladder recomputed.
 */
export async function savePapicLadder(
  _prev: RowActionState,
  formData: FormData,
): Promise<RowActionState> {
  const { userId: adminUserId } = await requireAdminAction();
  // A8·B-2: every price write is Prices & promos · Escalated (lib/admin/areas.ts).
  await requireAdminCan('prices_promos', 'escalated');
  const admin = createAdminClient();

  // The typed prices — every priced rung since 2026-10-28 — read by the shot count they anchor.
  const anchors: [number, number][] = [];
  for (const shots of PAPIC_ANCHOR_SHOTS) {
    const raw = Number(String(formData.get(`anchor_${shots}`) ?? '').trim());
    if (!Number.isFinite(raw) || raw <= 0) {
      return { ok: false, message: `The price for ${shots.toLocaleString('en-PH')} shots must be more than ₱0.` };
    }
    anchors.push([shots, round2(raw)]);
  }

  // The rung SET comes from the catalog + the tier table, never from a list in
  // code — those decide which rungs exist.
  const [{ data: tierRows }, { data: catRows }] = await Promise.all([
    admin.from('papic_pass_tiers').select('service_code, points').eq('is_active', true),
    admin
      .from('platform_retail_catalog_v2')
      .select('service_code, retail_price_php, onboarding_price_php')
      .like('service_code', 'PAPIC_GUEST%'),
  ]);
  if (!tierRows || !catRows) {
    return { ok: false, message: "Couldn't read the Papic rungs — nothing was saved." };
  }

  const shotsByCode = new Map<string, number>();
  for (const t of tierRows as { service_code?: string; points?: number }[]) {
    if (t.service_code && Number.isFinite(t.points)) shotsByCode.set(t.service_code, Number(t.points));
  }
  const priced = (catRows as { service_code: string; retail_price_php: number | string }[]).filter((r) =>
    shotsByCode.has(r.service_code),
  );
  const allShots = priced.map((r) => shotsByCode.get(r.service_code)!);

  const rungs = buildPapicLadder(allShots, anchors);
  const complaints = ladderComplaints(rungs);
  if (complaints.length > 0) {
    // ⚠ REFUSED, NOT CLAMPED. A ladder that inverts is a real defect — a rung
    // nobody should ever buy — and quietly "fixing" his numbers would hide it.
    return { ok: false, message: `Not saved — ${complaints[0]!.message}` };
  }

  // THE one sign-up discount in force (owner d18), so the sign-up half is
  // recomputed in the same save rather than left stale against the new regular
  // prices.
  const { data: settings, error: settingsErr } = await admin
    .from('platform_settings')
    .select('onboarding_discount_pct')
    .eq('id', 1)
    .maybeSingle();
  // A8·B-1: an unread discount is not 0% — saving with it would erase every sign-up price. Refuse instead.
  if (settingsErr) return { ok: false, message: 'Couldn’t read the sign-up discount, so nothing was saved. Try again.' };
  const discountPct = readOnboardingDiscountPct(settings?.onboarding_discount_pct);

  const phpByShots = new Map(rungs.map((r) => [r.shots, r.php]));
  let moved = 0;
  for (const row of priced) {
    const shots = shotsByCode.get(row.service_code)!;
    const regular = phpByShots.get(shots);
    if (regular == null) continue;
    const signup = storedSignupPriceFor(regular, discountPct);
    if (Number(row.retail_price_php) === regular) {
      // Regular unchanged — still re-derive the sign-up half in case the
      // discount moved since this row was last written.
      const { error } = await admin
        .from('platform_retail_catalog_v2')
        .update({ onboarding_price_php: signup, updated_at: new Date().toISOString() })
        .eq('service_code', row.service_code);
      if (error) return { ok: false, message: `Couldn't save ${row.service_code} — ${error.message}` };
      continue;
    }
    const { error } = await admin
      .from('platform_retail_catalog_v2')
      .update({
        retail_price_php: regular,
        onboarding_price_php: signup,
        updated_at: new Date().toISOString(),
      })
      .eq('service_code', row.service_code);
    if (error) return { ok: false, message: `Couldn't save ${row.service_code} — ${error.message}` };
    moved += 1;
  }

  await admin.from('admin_audit_log').insert({
    action: 'papic_ladder_edit',
    target_id: 'papic_ladder',
    actor_user_id: adminUserId,
    metadata: { anchors, rowsMoved: moved, discountPct },
  });

  revalidatePath('/admin/pricing');
  revalidatePath('/pricing');
  return {
    ok: true,
    message:
      moved === 0
        ? 'Saved — no rung price changed.'
        : `Saved — ${formatCount(moved)} of ${formatCount(priced.length)} rung prices changed.`,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 3 · THE ONE SIGN-UP DISCOUNT
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Sets THE sign-up discount — `platform_settings.onboarding_discount_pct` — and
 * re-derives every stored sign-up price from it.
 *
 * ⚖ Owner tracker d18 (2026-10-02): *"40% off everything bought during
 * sign-up"*, ONE admin-set number. That REPLACES the two per-family boxes
 * (Papic, Setnayan AI) of 2026-08-28 — they are gone from the screen, and
 * `papic_signup_discount_pct` / `ai_signup_discount_pct` are no longer read.
 *
 * What it moves: every Papic rung and every Setnayan AI band (the rows that
 * carry a DERIVED sign-up price — `familyForServiceCode`). Everything else at
 * sign-up is priced live from this same number by `setupPricePhp` (the card and
 * the charge), so no stored copy can lag it.
 *
 * ⚠ Event Pro is deliberately NOT re-derived: its ₱3,000 sign-up price is
 * its own owner-set row (2026-09-25), pinned by `event-hub-pro-signup-price.
 * test.ts`. `setupPricePhp` still gives it the deeper of the two.
 *
 * 🔒 The Papic 10% floor still REFUSES (the number now prices Papic too), and
 * the nonsense guards refuse. A 0% discount only WARNS.
 */
export async function saveSignupDiscount(
  _prev: RowActionState,
  formData: FormData,
): Promise<RowActionState> {
  const { userId: adminUserId } = await requireAdminAction();
  // A8·B-2: every price write is Prices & promos · Escalated (lib/admin/areas.ts).
  await requireAdminCan('prices_promos', 'escalated');
  // 🧮 The price formula's save / apply rides on this action (see `pricingFormulaOp` — the route budget is full).
  const formulaOp = String(formData.get('pricing_formula_op') ?? '');
  if (formulaOp) return pricingFormulaOp(formulaOp, formData, adminUserId);
  const admin = createAdminClient();

  const pct = parsePct(formData.get('discount_pct'));
  if (pct == null) return { ok: false, message: 'That is not a number.' };

  // The floor that applies is Papic's — the strictest family this number prices.
  const complaints = discountComplaints('papic', pct);
  const blocking = blockingComplaint(complaints);
  if (blocking) return { ok: false, message: `Not saved — ${blocking.message}` };

  const { data: prior, error: priorErr } = await admin
    .from('platform_settings')
    .select('onboarding_discount_pct')
    .eq('id', 1)
    .maybeSingle();
  if (priorErr) return { ok: false, message: "Couldn't read the current discount — nothing was saved." };

  // ⚠ SETNAYAN_AI_RENEW is deliberately absent: a renewal is not a sign-up
  // purchase, so it must never gain a sign-up price. `familyForServiceCode`
  // already excludes it.
  const SELECT_COLS = 'service_code, retail_price_php, onboarding_price_php';
  const [papicRes, aiRes] = await Promise.all([
    admin.from('platform_retail_catalog_v2').select(SELECT_COLS).like('service_code', 'PAPIC_GUEST%'),
    admin
      .from('platform_retail_catalog_v2')
      .select(SELECT_COLS)
      .in('service_code', ['SETNAYAN_AI', 'SETNAYAN_AI_B', 'SETNAYAN_AI_C', 'SETNAYAN_AI_D']),
  ]);
  const readErr = papicRes.error ?? aiRes.error;
  const rows = papicRes.data && aiRes.data ? [...papicRes.data, ...aiRes.data] : null;

  // ⚠ Supabase RESOLVES with `{ error }`. An unchecked read here would write a
  // catalogue-wide reprice against an empty row set and report success.
  if (readErr || !rows) {
    return { ok: false, message: "Couldn't read the prices — nothing was saved." };
  }

  const { error: setErr } = await admin
    .from('platform_settings')
    .update({ onboarding_discount_pct: pct, updated_at: new Date().toISOString() })
    .eq('id', 1);
  revalidateTag(GLOBAL_SETTINGS_TAGS.platformSettings);
  if (setErr) return { ok: false, message: `Couldn't save — ${setErr.message}` };

  let moved = 0;
  for (const row of rows as { service_code: string; retail_price_php: number | string; onboarding_price_php: number | string | null }[]) {
    if (familyForServiceCode(row.service_code) === null) continue;
    const regular = Number(row.retail_price_php);
    if (!Number.isFinite(regular) || regular <= 0) continue;
    const next = storedSignupPriceFor(regular, pct);
    const current = row.onboarding_price_php == null ? null : Number(row.onboarding_price_php);
    if (next === current) continue;
    const { error } = await admin
      .from('platform_retail_catalog_v2')
      .update({ onboarding_price_php: next, updated_at: new Date().toISOString() })
      .eq('service_code', row.service_code);
    if (error) return { ok: false, message: `Couldn't save ${row.service_code} — ${error.message}` };
    moved += 1;
  }

  await admin.from('admin_audit_log').insert({
    action: 'signup_discount_edit',
    target_id: 'onboarding_discount_pct',
    actor_user_id: adminUserId,
    metadata: {
      before: (prior as { onboarding_discount_pct?: number | string | null } | null)?.onboarding_discount_pct ?? null,
      after: pct,
      rowsMoved: moved,
      warnings: complaints.map((c) => c.kind),
    },
  });

  revalidatePath('/admin/pricing');
  revalidatePath('/pricing');

  const warned = complaints.find((c) => c.kind !== 'out_of_range');
  const head =
    moved === 0
      ? `Saved — ${pct}% off at sign-up. No stored sign-up price changed.`
      : `Saved — ${pct}% off at sign-up. ${moved} sign-up price${moved === 1 ? '' : 's'} changed.`;
  return { ok: true, message: warned ? `${head} ${warned.message}` : head };
}

// ═══════════════════════════════════════════════════════════════════════════
// 4 · WHICH BAND EACH KIND OF CELEBRATION PAYS
// ═══════════════════════════════════════════════════════════════════════════

const AI_BANDS = ['A', 'B', 'C', 'D', 'E'] as const;
type AiBand = (typeof AI_BANDS)[number];

/**
 * Moves ONE kind of event into ONE band.
 *
 * ⚖ Owner 2026-08-28: *"a price and a checkbox. If a checkbox is checked, it
 * should not show to the other prices."*
 *
 * 🔑 THE EXCLUSIVITY IS STRUCTURAL, NOT ENFORCED BY SWEEPING. A kind's band is
 * a single column on its own row, so writing one band IS unticking every other —
 * there is no second place it could still be ticked, and no "now clear the
 * others" pass that could half-fail and leave a kind in two bands at once. That
 * is why the assignment is a column rather than a join table.
 *
 * ⚠ AN EMPTY BAND IS A LEGAL, MEANINGFUL STATE. Passing no band writes NULL —
 * "no band chosen" — which is what the wake carries today. It is deliberately
 * NOT the same as C: an unassigned kind still RESOLVES to C, so nothing is
 * re-priced and the SEC-5 tier-crossing guard cannot be dodged, but the screen
 * shows it in the tray as an unanswered question rather than as a decision.
 */
export async function setEventTypeBand(
  _prev: RowActionState,
  formData: FormData,
): Promise<RowActionState> {
  const { userId: adminUserId } = await requireAdminAction();
  // A8·B-2: every price write is Prices & promos · Escalated (lib/admin/areas.ts).
  await requireAdminCan('prices_promos', 'escalated');
  const admin = createAdminClient();

  const eventType = String(formData.get('event_type') ?? '').trim();
  if (!eventType) return { ok: false, message: 'No kind of event was named.' };

  const raw = String(formData.get('band') ?? '').trim();
  const band: AiBand | null = raw === '' ? null : (raw as AiBand);
  if (band !== null && !(AI_BANDS as readonly string[]).includes(band)) {
    return { ok: false, message: 'Unrecognised price band.' };
  }

  const { data: prior, error: readErr } = await admin
    .from('event_type_vocab')
    .select('event_type, label_en, ai_price_tier')
    .eq('event_type', eventType)
    .maybeSingle();
  if (readErr) return { ok: false, message: `Couldn't read that event — ${readErr.message}` };
  if (!prior) return { ok: false, message: 'That kind of event no longer exists.' };

  const before = (prior as { ai_price_tier?: string | null }).ai_price_tier ?? null;
  const label = (prior as { label_en?: string | null }).label_en ?? eventType;
  if (before === band) return { ok: true, message: 'No changes to save.' };

  const { error } = await admin
    .from('event_type_vocab')
    .update({ ai_price_tier: band, updated_at: new Date().toISOString() })
    .eq('event_type', eventType);
  revalidateTag(GLOBAL_SETTINGS_TAGS.eventTypeVocab);
  if (error) return { ok: false, message: `Couldn't save — ${error.message}` };

  await admin.from('admin_audit_log').insert({
    action: 'ai_band_assignment_edit',
    target_id: eventType,
    actor_user_id: adminUserId,
    metadata: { table: 'event_type_vocab', field: 'ai_price_tier', before, after: band },
  });

  revalidatePath('/admin/pricing');
  return {
    ok: true,
    message:
      band === null
        ? `${label} has no band now — it falls through to the middle price.`
        : `${label} moved to band ${band}.`,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 5 · WHAT ONE BAND OF SETNAYAN AI COSTS
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Sets ONE Setnayan AI band's regular price, and re-derives its sign-up price
 * from the AI family discount in the same save.
 *
 * ⚖ Owner 2026-08-29: *"i need to be able to edit the prices here as well (the
 * regular price)"*. Until this existed, three of the four AI prices could only
 * be changed by a migration: bands B, C and D are `is_active = false` price
 * SOURCES, so they sat in the retired shelf of the main catalog screen rather
 * than anywhere a person would look for a live price.
 *
 * 🔑 THE SIGN-UP PRICE IS NEVER TYPED HERE, and that is deliberate. He ruled on
 * 2026-08-28 that Setnayan AI carries ONE discount for the whole family; typing
 * a second number per band would recreate the four drifted per-band discounts
 * that ruling removed. Change the price, the sign-up price follows.
 *
 * ⚠ TIER E HAS NO SKU AND THEREFORE NO PRICE. It means "not offered", not
 * "free", so it is refused here rather than being allowed to store a ₱0 that
 * would read as a free version somebody could switch on.
 */
export async function saveAiBandPrice(
  _prev: RowActionState,
  formData: FormData,
): Promise<RowActionState> {
  const { userId: adminUserId } = await requireAdminAction();
  // A8·B-2: every price write is Prices & promos · Escalated (lib/admin/areas.ts).
  await requireAdminCan('prices_promos', 'escalated');
  const admin = createAdminClient();

  const band = String(formData.get('band') ?? '').trim();
  if (!(AI_BANDS as readonly string[]).includes(band)) {
    return { ok: false, message: 'Unrecognised price band.' };
  }
  const sku = AI_TIER_SKU[band as (typeof AI_BANDS)[number]];
  if (!sku) {
    return {
      ok: false,
      message: 'This band means Setnayan AI is not offered, so it has no price to set.',
    };
  }

  const raw = String(formData.get('regular_price_php') ?? '').trim();
  const priceNum = Number(raw);
  if (raw === '' || !Number.isFinite(priceNum) || priceNum <= 0) {
    return { ok: false, message: 'A band price has to be more than ₱0.' };
  }
  const price = round2(priceNum);

  const { data: prior, error: readErr } = await admin
    .from('platform_retail_catalog_v2')
    .select('service_code, title, retail_price_php, onboarding_price_php')
    .eq('service_code', sku)
    .maybeSingle();
  // ⚠ Supabase RESOLVES with `{ error }`. Unchecked, a refused read would write
  // a price with no before-value and log a false audit row.
  if (readErr) return { ok: false, message: `Couldn't read that price — ${readErr.message}` };
  if (!prior) return { ok: false, message: 'That price row no longer exists.' };

  const { data: settings, error: settingsErr } = await admin
    .from('platform_settings')
    .select('onboarding_discount_pct')
    .eq('id', 1)
    .maybeSingle();
  // A8·B-1: an unread discount is not 0% — saving with it would erase every sign-up price. Refuse instead.
  if (settingsErr) return { ok: false, message: 'Couldn’t read the sign-up discount, so nothing was saved. Try again.' };
  const discountPct = readOnboardingDiscountPct(settings?.onboarding_discount_pct);

  // THE one sign-up discount decides the sign-up half — the same function the
  // discount save uses, so one band edited here and every price re-derived
  // there can never produce two different answers for the same inputs.
  const signup = storedSignupPriceFor(price, discountPct);

  const before = {
    regular: Number(prior.retail_price_php),
    signup: prior.onboarding_price_php == null ? null : Number(prior.onboarding_price_php),
  };
  if (before.regular === price && before.signup === signup) {
    return { ok: true, message: 'No changes to save.' };
  }

  const { error } = await admin
    .from('platform_retail_catalog_v2')
    .update({
      retail_price_php: price,
      onboarding_price_php: signup,
      updated_at: new Date().toISOString(),
      updated_by_admin_id: adminUserId,
    })
    .eq('service_code', sku);
  if (error) return { ok: false, message: `Couldn't save — ${error.message}` };

  await admin.from('admin_audit_log').insert({
    action: 'ai_band_price_edit',
    target_id: sku,
    actor_user_id: adminUserId,
    metadata: {
      table: 'platform_retail_catalog_v2',
      band,
      before,
      after: { regular: price, signup },
      discountPct,
    },
  });

  revalidatePath('/admin/pricing');
  revalidatePath('/pricing');
  return {
    ok: true,
    message:
      signup == null
        ? `Saved — band ${band} is ₱${price.toLocaleString('en-PH')}.`
        : `Saved — band ${band} is ₱${price.toLocaleString('en-PH')}, ₱${signup.toLocaleString('en-PH')} during set-up.`,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// 6 · THE REST OF PAPIC — the products that are not ladder rungs
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Sets ONE non-rung Papic product's regular price.
 *
 * ⚖ Owner 2026-08-29, of the Papic tab: *"free credits should be here. with the
 * rest of papic services and the thank you video."* The tab held the credit
 * ladder and nothing else, so the whole Papic picture was never in one place.
 *
 * ⛔ SCOPED TO PAPIC, AND THE SCOPE IS THE SECURITY. The code arrives from a
 * browser; without this test the action would be a general "write any price"
 * endpoint reachable from one admin screen. A rung is refused too — those are
 * derived from the ladder's anchors and typing one here would be overwritten by
 * the next ladder save, silently.
 *
 * 🔑 THE FOUR CAMERA RATES ARE EDITABLE HERE EVEN THOUGH THEY ARE SWITCHED OFF,
 * and that is deliberate rather than an oversight. `fetchCameraRates` reads all
 * four PAST `is_active`, and two of them price a charge a couple can make today.
 * A price that still charges must be visible where prices are set — burying it
 * on a "switched off" shelf is how a live number stops being looked at.
 */
export async function savePapicProductPrice(
  _prev: RowActionState,
  formData: FormData,
): Promise<RowActionState> {
  const { userId: adminUserId } = await requireAdminAction();
  // A8·B-2: every price write is Prices & promos · Escalated (lib/admin/areas.ts).
  await requireAdminCan('prices_promos', 'escalated');
  const admin = createAdminClient();

  const code = String(formData.get('service_code') ?? '').trim().toUpperCase();
  if (!code.startsWith('PAPIC')) {
    return { ok: false, message: 'That is not a Papic price.' };
  }
  if (/^PAPIC_GUEST(_|$)/.test(code)) {
    return {
      ok: false,
      message: 'Credit rungs are set by the ladder above — a price typed here would be overwritten.',
    };
  }

  const raw = String(formData.get('regular_price_php') ?? '').trim();
  if (raw === '') return { ok: false, message: 'A price is needed.' };
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return { ok: false, message: 'A price must be ₱0 or more.' };
  const price = round2(n);

  const { data: prior, error: readErr } = await admin
    .from('platform_retail_catalog_v2')
    .select('service_code, title, retail_price_php, is_active')
    .eq('service_code', code)
    .maybeSingle();
  // ⚠ Supabase RESOLVES with `{ error }`. Unchecked, a refused read would write
  // a price with no before-value and log a false audit row.
  if (readErr) return { ok: false, message: `Couldn't read that price — ${readErr.message}` };
  if (!prior) return { ok: false, message: 'That price no longer exists.' };

  const before = Number(prior.retail_price_php);
  if (before === price) return { ok: true, message: 'No changes to save.' };

  const { error } = await admin
    .from('platform_retail_catalog_v2')
    .update({
      retail_price_php: price,
      updated_at: new Date().toISOString(),
      updated_by_admin_id: adminUserId,
    })
    .eq('service_code', code);
  if (error) return { ok: false, message: `Couldn't save — ${error.message}` };

  await admin.from('admin_audit_log').insert({
    action: 'papic_product_price_edit',
    target_id: code,
    actor_user_id: adminUserId,
    metadata: {
      table: 'platform_retail_catalog_v2',
      before: { regular: before },
      after: { regular: price },
      wasActive: prior.is_active === true,
    },
  });

  revalidatePath('/admin/pricing');
  revalidatePath('/pricing');
  return { ok: true, message: `Saved — ₱${price.toLocaleString('en-PH')}.` };
}

/**
 * ONE EVENT TYPE'S CREDIT SIZING — the per-head figure, and its clamp.
 *
 * ⚖ Owner 2026-09-22: *"each event has different levels of complexity. wedding
 * is one of the most services we can use."* Seventeen rows were seeded with his
 * own confirmed numbers; this is how they move afterwards, so a per-head figure
 * never has to come back through a migration.
 *
 * 🛑 THE CLAMP IS PART OF THE ANSWER, so all three numbers are edited together.
 * A per-head figure saved against somebody else's floor is the exact defect the
 * seed was built to avoid: 50/head under a 5,000 floor recommends 5,000 credits
 * for a dinner for two.
 *
 * ⚠ IT WRITES `points_per_guest`, NEVER `learned_points_per_guest`. The owner's
 * figure and the learned one sit side by side on purpose — overwriting the
 * initial with an edit would destroy the only thing a learned number can be
 * compared against.
 */
export async function savePapicTypeSizing(
  _prev: RowActionState,
  formData: FormData,
): Promise<RowActionState> {
  const { userId: adminUserId } = await requireAdminAction();
  // A8·B-2: every price write is Prices & promos · Escalated (lib/admin/areas.ts).
  await requireAdminCan('prices_promos', 'escalated');
  const admin = createAdminClient();

  const key = String(formData.get('config_key') ?? '').trim();
  if (!key || key === 'default') {
    return { ok: false, message: 'Pick an event type — the global row is not edited here.' };
  }

  /** A whole number of credits, or the complaint to show instead. */
  function readCredits(field: string): number | string {
    const raw = String(formData.get(field) ?? '').trim();
    if (raw === '') return 'All three numbers are needed.';
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
      return 'Credits must be a whole number, zero or more.';
    }
    return n;
  }

  const perHead = readCredits('points_per_guest');
  const floor = readCredits('floor_points');
  const ceiling = readCredits('ceiling_points');
  for (const v of [perHead, floor, ceiling]) {
    if (typeof v === 'string') return { ok: false, message: v };
  }
  const nums = {
    points_per_guest: perHead as number,
    floor_points: floor as number,
    ceiling_points: ceiling as number,
  };
  if (nums.ceiling_points < nums.floor_points) {
    return { ok: false, message: 'The most an event may hold cannot be below the least.' };
  }

  const { data: prior, error: readErr } = await admin
    .from('papic_event_pool_config')
    .select('config_key, points_per_guest, floor_points, ceiling_points')
    .eq('config_key', key)
    .maybeSingle();
  // ⚠ Supabase RESOLVES with `{ error }`. Unchecked, a refused read writes a
  // number with no before-value and logs a false audit row.
  if (readErr) return { ok: false, message: `Couldn't read that row — ${readErr.message}` };
  if (!prior) return { ok: false, message: 'That event type has no sizing row.' };

  const unchanged =
    Number(prior.points_per_guest) === nums.points_per_guest &&
    Number(prior.floor_points) === nums.floor_points &&
    Number(prior.ceiling_points) === nums.ceiling_points;
  if (unchanged) return { ok: true, message: 'No changes to save.' };

  const { error } = await admin
    .from('papic_event_pool_config')
    .update({ ...nums, updated_at: new Date().toISOString() })
    .eq('config_key', key);
  if (error) return { ok: false, message: `Couldn't save — ${error.message}` };

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'papic_event_type_sizing_edit',
    target_id: key,
    actor_user_id: adminUserId,
    metadata: {
      table: 'papic_event_pool_config',
      before: {
        perHead: Number(prior.points_per_guest),
        floor: Number(prior.floor_points),
        ceiling: Number(prior.ceiling_points),
      },
      after: { perHead: nums.points_per_guest, floor: nums.floor_points, ceiling: nums.ceiling_points },
    },
  });
  if (auditErr) {
    // Don't roll back — the edit above already succeeded, and a missing audit row
    // is a known degradation, not a corruption. Same shape as createDiscountCode.
    console.error('[savePapicTypeSizing] audit log insert failed', auditErr.message);
  }

  revalidatePath('/admin/pricing');
  return {
    ok: true,
    message: `Saved — ${formatCount(nums.points_per_guest)} credits a head for a ${key.replace(/_/g, ' ')}.`,
  };
}

/**
 * RECOMPUTE THE LEARNED FIGURES — and nothing else ever calls this.
 *
 * ⚠ THERE IS NO SCHEDULER, DELIBERATELY. A recommendation that governs how much
 * money a couple is told to spend should not change while nobody is looking, so
 * a learned number only ever appears because an admin pressed this and could
 * see what it was replacing.
 */
export async function recomputePapicPoolLearning(
  _prev: RowActionState,
  _formData: FormData,
): Promise<RowActionState> {
  const { userId: adminUserId } = await requireAdminAction();
  // A8·B-2: every price write is Prices & promos · Escalated (lib/admin/areas.ts).
  await requireAdminCan('prices_promos', 'escalated');
  const admin = createAdminClient();

  const { data, error } = await admin.rpc('papic_recompute_pool_learning');
  if (error) return { ok: false, message: `Couldn't recompute — ${error.message}` };

  const changed = Array.isArray(data) ? data.length : 0;
  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'papic_pool_learning_recompute',
    target_id: 'papic_event_pool_config',
    actor_user_id: adminUserId,
    metadata: { changed, rows: data ?? [] },
  });
  if (auditErr) {
    // Don't roll back — the edit above already succeeded, and a missing audit row
    // is a known degradation, not a corruption. Same shape as createDiscountCode.
    console.error('[recomputePapicPoolLearning] audit log insert failed', auditErr.message);
  }

  revalidatePath('/admin/pricing');
  return {
    ok: true,
    message:
      changed === 0
        ? 'Nothing changed — no event type has enough finished events yet.'
        : `${changed} event type${changed === 1 ? '' : 's'} updated.`,
  };
}

// ═══════════════════════════════════════════════════════════════════════════
// THE PRICE FORMULA (owner 2026-11-21) — four numbers that SUGGEST a price
// ═══════════════════════════════════════════════════════════════════════════

/**
 * The 2026-11-21 price formula's save and apply, HOSTED by `saveSignupDiscount`
 * (a form carrying `pricing_formula_op` = save | apply) instead of exported as
 * actions of their own: every exported 'use server' function is a Vercel route,
 * and the budget (scripts/lint-server-action-budget.mjs) is full — main sat at
 * 1251 / 1251 when this landed, with no unimported export left to drop. Same
 * hosting shape as admin/vendors/actions.ts (op=setnayan_gift) and
 * admin/colours/actions.ts (op=reset). The formula is a page-wide pricing
 * setting, which is what this file holds (see its docblock).
 *
 * 🔒 ADMIN-ONLY NUMBERS (controller ruling 2026-11-22). The four numbers are our
 * markup, so they are NOT on `platform_settings` (every signed-in account can
 * read that table). They are the one row of `pricing_formula_settings`
 * (migration 20271356452488): RLS on, no policy, no grant to anon or
 * authenticated — only the service-role client reaches it, and only below
 * `requireAdminAction()` in `saveSignupDiscount`.
 */
async function pricingFormulaOp(op: string, formData: FormData, adminUserId: string): Promise<RowActionState> {
  if (op === 'save') {
    return savePricingFormulaSettings(adminUserId, {
      opexFactor: String(formData.get('pricing_opex_factor') ?? ''),
      marginFactor: String(formData.get('pricing_margin_factor') ?? ''),
      feeTaxCover: String(formData.get('pricing_fee_tax_cover') ?? ''),
      roundStepPhp: String(formData.get('pricing_round_step_php') ?? ''),
    });
  }
  if (op === 'apply') {
    const codes = [...new Set(formData.getAll('service_code').map((v) => String(v).trim()).filter(Boolean))];
    const shown = new Map(codes.map((c) => [c, Number(formData.get(`shown_price_${c}`))]));
    return applyFormulaPrices(codes, shown);
  }
  return { ok: false, message: 'Unknown formula action.' };
}

/**
 * Saves `price = base cost × opex × margin ÷ cover`, rounded up to a step.
 *
 * 🔒 THIS MOVES NO PRICE. The four numbers only change the "Formula ₱X" shown
 * beside each catalog row. Validation is `validatePricingFormulaFields`
 * (a blank box is refused, never read as 0). Audited as `pricing_formula_edit`.
 */
async function savePricingFormulaSettings(
  adminUserId: string,
  raw: { opexFactor: string; marginFactor: string; feeTaxCover: string; roundStepPhp: string },
): Promise<RowActionState> {
  const admin = createAdminClient();
  const validated = validatePricingFormulaFields(raw);
  if (!validated.ok) return { ok: false, message: validated.message };
  const next = validated.next;

  const { data: prior, error: readErr } = await admin
    .from('pricing_formula_settings')
    .select('pricing_opex_factor, pricing_margin_factor, pricing_fee_tax_cover, pricing_round_step_php')
    .eq('id', 1)
    .maybeSingle();
  if (readErr) return { ok: false, message: `Couldn't read the formula — ${readErr.message}` };
  const before = readPricingFormulaSettings(prior);
  if (
    before &&
    before.opexFactor === next.opexFactor &&
    before.marginFactor === next.marginFactor &&
    before.feeTaxCover === next.feeTaxCover &&
    before.roundStepPhp === next.roundStepPhp
  ) {
    return { ok: true, message: 'No changes to save.' };
  }

  // `.select('id')` so a save that matched no row is refused, never reported as saved (the one row is seeded by
  // migration 20271356452488). No settings-cache tag to drop: these numbers are not in the cached platform settings.
  const { data: written, error } = await admin
    .from('pricing_formula_settings')
    .update({
      pricing_opex_factor: next.opexFactor,
      pricing_margin_factor: next.marginFactor,
      pricing_fee_tax_cover: next.feeTaxCover,
      pricing_round_step_php: next.roundStepPhp,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 1)
    .select('id');
  if (error) return { ok: false, message: `Couldn't save — ${error.message}` };
  if (!written || written.length === 0) {
    return { ok: false, message: "Couldn't save — the formula settings row is missing. Nothing was changed." };
  }

  const { error: auditErr } = await admin.from('admin_audit_log').insert({
    action: 'pricing_formula_edit',
    target_id: 'pricing_formula',
    actor_user_id: adminUserId,
    metadata: { table: 'pricing_formula_settings', before, after: next },
  });
  if (auditErr) console.error('[price formula save] audit insert failed (non-fatal):', auditErr);

  revalidatePath('/admin/pricing');
  return { ok: true, message: `Saved — ${formulaSentence(next)}. No price has changed.` };
}

/**
 * "Apply to all rows with a cost" — the 2026-11-21 formula price, saved by
 * `saveRetailRow` ITSELF, once per row (owner: the formula suggests; nothing
 * changes a price on its own).
 *
 * 🔑 THE SAME DOOR AS A TYPED EDIT, NOT A SECOND ONE. Each row is submitted to
 * `saveRetailRow` as a form holding every field exactly as stored, with only
 * `price` replaced — so it is validated by `validateRetailRowFields`
 * (lib/admin/pricing-row-diff), parked behind the § 9.1 second-admin approval,
 * and audited, exactly like a price typed into the row card. Only
 * `retail_price_php` can move; on-sale state is never in the form.
 *
 * 🔒 THE SERVER DECIDES THE NUMBERS, NEVER THE FORM. The form carries only the
 * codes the confirm list showed and the price it showed for each. Costs and
 * settings are re-read here and the set is `formulaCandidates` — the function
 * that drew the list. A row whose fresh formula price is not what the admin was
 * shown is SKIPPED and named, never written at a figure nobody saw.
 */
async function applyFormulaPrices(
  shownCodes: string[],
  shown: Map<string, number>,
): Promise<RowActionState> {
  const admin = createAdminClient();
  if (shownCodes.length === 0) return { ok: false, message: 'Nothing to apply.' };

  const [settingsRes, rowsRes] = await Promise.all([
    admin
      .from('pricing_formula_settings')
      .select('pricing_opex_factor, pricing_margin_factor, pricing_fee_tax_cover, pricing_round_step_php')
      .eq('id', 1)
      .maybeSingle(),
    admin
      .from('platform_retail_catalog_v2')
      .select(
        'service_code,title,description,retail_price_php,saas_overhead_cost_php,onboarding_price_php,billing_period,is_pax_priced,pax_floor,pax_floor_price_php,pax_increment_size,pax_increment_price_php,is_active,bundle_of_service_code',
      )
      .in('service_code', shownCodes),
  ]);
  const settings = settingsRes.error ? null : readPricingFormulaSettings(settingsRes.data);
  if (!settings) return { ok: false, message: "Couldn't read the formula settings — nothing was changed." };
  if (rowsRes.error) return { ok: false, message: `Couldn't read the prices — ${rowsRes.error.message}` };

  const stored = new Map((rowsRes.data ?? []).map((r) => [r.service_code as string, r]));
  const plan = new Map(
    formulaCandidates(
      [...stored.values()].map((r) => ({
        code: r.service_code as string,
        title: r.title as string,
        price: Number(r.retail_price_php),
        cost: Number(r.saas_overhead_cost_php),
        isActive: r.is_active === true,
        isGiftBundle: r.bundle_of_service_code != null,
        billingPeriod: r.billing_period as string,
      })),
      settings,
    ).map((p) => [p.code, p]),
  );

  const blank = (v: unknown) => (v == null ? '' : String(v));
  let sent = 0;
  const skipped: string[] = [];
  for (const code of shownCodes) {
    const p = plan.get(code);
    const r = stored.get(code);
    if (!p || !r || p.newPrice !== shown.get(code)) {
      skipped.push(`${code} (changed since you looked)`);
      continue;
    }
    const fd = new FormData();
    fd.set('service_code', code);
    fd.set('title', blank(r.title));
    fd.set('desc', blank(r.description));
    fd.set('price', String(p.newPrice));
    fd.set('cost', blank(r.saas_overhead_cost_php));
    fd.set('onboarding_price', blank(r.onboarding_price_php));
    fd.set('billing_period', blank(r.billing_period));
    if (r.is_pax_priced === true) fd.set('is_pax_priced', 'on');
    fd.set('pax_floor', blank(r.pax_floor));
    fd.set('pax_floor_price', blank(r.pax_floor_price_php));
    fd.set('pax_increment_size', blank(r.pax_increment_size));
    fd.set('pax_increment_price', blank(r.pax_increment_price_php));

    const res = await saveRetailRow({ ok: false, message: null }, fd);
    // Since 23 Nov 2026 a price change is live on save (owner: "no need for a second admin. auto approve"), so ok is
    // the only success; anything else is a real refusal and is named.
    if (res.ok) sent += 1;
    else skipped.push(`${code} (${res.message ?? 'not saved'})`);
  }

  const head =
    sent === 0
      ? 'No price was changed.'
      : `${formatCount(sent)} price${sent === 1 ? '' : 's'} live now.`;
  return {
    ok: skipped.length === 0 && sent > 0,
    message: skipped.length > 0 ? `${head} Skipped: ${skipped.join('; ')}.` : head,
  };
}
