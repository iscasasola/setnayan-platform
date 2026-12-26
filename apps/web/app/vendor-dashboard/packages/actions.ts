'use server';

/**
 * PACKAGE AUTHORING — server actions (PR-2 of the authoring wave).
 *
 * The couple-side package configurator has shipped at `/v/[slug]` for a while,
 * but prod holds ZERO `vendor_packages` rows because nothing has ever inserted
 * one. These are the writes that fix that.
 *
 * Three guards, in order, on every write:
 *
 *   1. FLAG — `packageAuthoringEnabled()`. Off by default, so this file is inert
 *      in production until the surface is reviewed on preview.
 *   2. OWNERSHIP — the package must belong to the caller's own vendor profile.
 *      Checked against `vendor_profile_id` on every path, never inferred from
 *      the submitted payload.
 *   3. SHAPE — `validatePackageDraft`, the cross-row invariants. The single-row
 *      rules stay CHECK constraints in the database (migration 20271006413374)
 *      and are deliberately not duplicated here.
 *
 * Plus the one that only matters after launch: a package with live bookings is
 * a CONTRACT. `editScopeForPackage` freezes it to metadata, because
 * `event_vendor_packages.customizations.removed_item_ids` and
 * `event_vendors.package_item_id` both point at item rows, and the locked total
 * derives from `total_price_centavos`. Restructuring underneath a booking
 * re-prices a couple's contract and orphans their provenance links.
 */

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { SupabaseClient } from '@supabase/supabase-js';

import { shopRefusal, someRefused } from '@/lib/shop-refusal';
import { swapPackageItems } from '@/lib/package-item-swap';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { packageAuthoringEnabled } from '@/lib/package-authoring-flag';
import {
  validatePackageDraft,
  editScopeForPackage,
  structuralChanges,
  planItemInsertOrder,
  type DraftPackage,
  type DraftProblem,
} from '@/lib/package-authoring';
import {
  loadPackageDraft,
  countActiveBookings,
} from '@/lib/package-draft-loader';
import { type VendorPackageItemOptionRow } from '@/lib/vendor-packages';
import { autoName, findVendorTextViolation } from '@/lib/service-text-integrity';
import { fairPresentationRefusal } from '@/lib/fair-presentation.server';
import { packageGiftColumns, PACKAGE_GIFT_SETNAYAN } from '@/lib/package-gift';
import { freeByKind, freeOfPack } from '@/lib/shop-gifts';
import { fetchShopGiftPacks, fetchShopGiftStock } from '@/lib/shop-gifts.server';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { readBundleCards, readLockShop } from '@/lib/bundle-cards.server';
import {
  bundleProblems,
  bundleSums,
  planDraftsOrDefault,
  resolveBundlePlan,
  totalCentavos,
  type BundleProblem,
  type BundlePlanDrafts,
} from '@/lib/bundle-sums';
import { sanitizeScheduleDrafts } from '@/lib/proposal-payment-schedule';
import { canUse } from '@/lib/locks';
import { formatPhpRounded } from '@/lib/php';

export type SavePackageResult =
  | { status: 'ok'; packageId: string }
  | { status: 'invalid'; problems: Array<DraftProblem | BundleProblem> }
  /** 🔒 The Bundle Maker is locked for this shop (`canUse('bundleMaker')`) — the same rule the lock row draws. */
  | { status: 'locked' }
  | { status: 'frozen'; changed: string[] }
  | { status: 'not_found' }
  | { status: 'disabled' }
  | { status: 'error'; message: string };

async function ensureProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) redirect('/vendor-dashboard');
  return { supabase, profile };
}

/**
 * Create a package, or replace an existing one's contents.
 *
 * Items and options are REPLACED wholesale rather than diffed, the new written before the old are removed. That is safe
 * precisely because it is only reachable at `full` scope — no booking points at
 * the rows being dropped. Once a booking exists the write is refused before it
 * gets here.
 */
export async function savePackage(
  input: DraftPackage & {
    packageId?: string;
    primary_canonical_service?: string;
    /**
     * The service CARD this package is being minted for, when it is the maker's
     * ★ Customization step calling. Standalone packages authored in the
     * packages editor pass nothing and stay unlinked, which is the normal case.
     *
     * 🔒 NOT A PERMISSION. The database refuses a card belonging to a different
     * vendor (trg_vendor_package_service_same_owner) — the FK proves the card
     * EXISTS, never that it is YOURS, and `vendor_packages` is writable by its
     * owning vendor through PostgREST.
     *
     * CREATE ONLY. An update never re-points an existing package at a different
     * card: a package a couple may already have locked must not silently change
     * which card's record it feeds.
     */
    vendorServiceId?: string | null;
  },
): Promise<SavePackageResult> {
  if (!packageAuthoringEnabled()) return { status: 'disabled' };

  const { supabase, profile } = await ensureProfile();
  const vendorProfileId = profile.vendor_profile_id as string;

  // 🧺 A BUNDLE PRICES ITSELF (Build 6 · Lane D; owner 9 Nov). A draft whose lines include service CARDS is the
  // Bundle Maker's; the card maker's ★ Customization step (a package minted FOR one card, `vendorServiceId`) keeps its
  // typed price exactly as before. For a bundle the server: (1) asks the shared lock, (2) re-reads the shop's cards,
  // their prices and discounts HONESTLY, (3) computes the new total and writes only that — the client's total is
  // never trusted, (4) checks the extra discount and the plan, (5) drops the gift (gifts live only in offers).
  const isBundle = !input.vendorServiceId && input.items.some((i) => i.vendorServiceId);
  if (isBundle) {
    const priced = await priceTheBundle(supabase, vendorProfileId, input);
    if ('status' in priced) return priced;
    input = priced.draft;
  }

  const problems = validatePackageDraft(input);
  if (problems.length > 0) return { status: 'invalid', problems };

  // Card-text integrity (owner 2026-07-27 · flag-dark): no off-platform contact
  // info in anything a couple reads on the configurator. Runs before the first
  // write on BOTH the update and create branches below.
  //
  // It rides the `invalid` channel, but note WHERE it surfaces: the editor's
  // inline note list is rendered from the CLIENT copy of validatePackageDraft,
  // which cannot see this server-only rule — so package-editor.tsx renders
  // `res.problems` into the alert instead. Do not "simplify" that back to a
  // fixed string: it pointed the vendor at notes that did not exist.
  {
    const viol = findVendorTextViolation([
      { field: 'Package name', value: input.package_name },
      ...input.items.flatMap((item, i) => [
        { field: `Item ${i + 1}`, value: item.service_description },
        ...item.options.map((o, j) => ({
          field: `Item ${i + 1} option ${j + 1}`,
          value: o.label,
        })),
      ]),
    ]);
    if (viol) {
      return { status: 'invalid', problems: [{ code: 'text_not_allowed', message: viol }] };
    }
  }

  // 🚫 FAIR PRESENTATION ON THE BUNDLE NAME (owner 2026-11-08 — "package names"): the editor's live note kept Save
  // off; the same check again here, before the first write on both branches (`lib/fair-presentation.server.ts`).
  {
    const fair = await fairPresentationRefusal({
      vendorProfileId,
      texts: [{ field: 'package_name', value: input.package_name }],
    });
    if (fair) {
      return { status: 'invalid', problems: [{ code: 'text_not_allowed', message: fair }] };
    }
  }

  // A BLANK NAME IS FILLED IN, NOT REFUSED (owner 2026-07-27: "saving builds
  // blank will make us autocreate a name for the build"). `addChoice` seeds two
  // options with `label: ''` and validatePackageDraft has no blank-option rule,
  // so an untouched choice row reaches this point blank and would otherwise
  // save an unreadable bullet onto a public card. Items are covered too, as
  // defence in depth — today `item_description_empty` above already stops a
  // blank one, so that branch is unreachable unless that rule is relaxed.
  input = {
    ...input,
    items: input.items.map((item, i) => ({
      ...item,
      service_description:
        item.service_description.trim().length > 0
          ? item.service_description
          : autoName('item', i),
      options: item.options.map((o, j) => ({
        ...o,
        label: o.label.trim().length > 0 ? o.label : autoName('option', j),
      })),
    })),
  };

  // ---- UPDATE ----
  // 🔒 A SERVICE CARD LINE IS LOCKED (the bundle maker, owner 2026-11-07): it is in the bundle as the card, so the
  // couple cannot drop it and it carries no worth of its own here — its price is the card's. Forced on the server so
  // a hand-made request cannot turn a card line into a refundable one.
  input = {
    ...input,
    items: input.items.map((item) =>
      item.vendorServiceId
        ? { ...item, is_required: true, is_default_included: true, replacement_value_centavos: 0, options: [] }
        : item,
    ),
  };

  // 🎁 THE GIFT ROW. One of: no gift · the Setnayan gift · one of the shop's own packs (lib/package-gift.ts).
  const giftCols = packageGiftColumns(input.gift);
  if (!giftCols) {
    return { status: 'error', message: 'That gift can’t go on a bundle. Pick another from the Gift list.' };
  }

  if (input.packageId) {
    // Held once: `input` is re-assigned below (a booked bundle keeps its stored price), which drops TS's narrowing.
    const packageId: string = input.packageId;
    const read = await loadPackageDraft(supabase, vendorProfileId, packageId);
    if (!read.ok) {
      if (read.reason === 'not_found') return { status: 'not_found' };
      // A FAILED READ IS NOT AN EMPTY PACKAGE. Everything below deletes the
      // package's item rows and writes back whatever the draft holds, so
      // continuing on a read we could not perform is the destructive-save shape
      // documented in lib/package-draft-loader.ts. Refuse instead.
      return {
        status: 'error',
        message: `Could not read the package to save it, so nothing was changed: ${read.message}`,
      };
    }
    const stored = read.loaded.draft;

    const bookings = await countActiveBookings(supabase, packageId);
    if (bookings === null) {
      // Same rule as above, one level out: an unreadable booking count read as
      // zero would unfreeze a BOOKED package and unlock the branch that deletes
      // every item row underneath a live contract.
      return {
        status: 'error',
        message:
          'Could not check whether this package has bookings, so nothing was changed.',
      };
    }

    const scope = editScopeForPackage(bookings);
    if (scope === 'metadata_only' && isBundle) {
      // 🔒 A BOOKED BUNDLE KEEPS ITS PRICE (owner 9 Nov: "If you booked it prior, your bundle must not be affected").
      // The total was re-computed above from today's card prices; a booked bundle never takes it — it keeps what is
      // stored, so a rename is never refused because a card was re-priced since.
      input = { ...input, total_price_centavos: stored.total_price_centavos, extra_discount_centavos: stored.extra_discount_centavos ?? 0 };
    }
    if (scope === 'metadata_only') {
      const changed = structuralChanges(stored, input);
      if (changed.length > 0) return { status: 'frozen', changed };
    }

    if ((stored.gift ?? '') !== (input.gift ?? '')) {
      const short = await giftStockRefusal(supabase, vendorProfileId, input.gift);
      if (short) return { status: 'error', message: short };
    }

    const draft = input;
    const saveRow = () =>
      supabase
        .from('vendor_packages')
        .update({
          package_name: draft.package_name.trim(),
          total_price_centavos: draft.total_price_centavos,
          consumable_budget_centavos: draft.consumable_budget_centavos,
          is_consumable_flexible: draft.is_consumable_flexible,
          ...giftCols,
          ...bundleCols(draft, isBundle),
          updated_at: new Date().toISOString(),
        })
        .eq('package_id', packageId)
        .eq('vendor_profile_id', vendorProfileId);

    if (scope === 'full') {
      // The old items go last, once the new ones and the row are saved (options cascade from their item).
      const refusal = await swapPackageItems<SavePackageResult>(supabase, packageId, {
        writeNew: (wrote) => writeItems(supabase, packageId, draft, wrote),
        saveRow,
        refused: { nothing: shopRefusal, some: someRefused },
      });
      if (refusal) return refusal;
    } else {
      const { error: upErr } = await saveRow();
      if (upErr) return { status: 'error', message: shopRefusal('savePackage', upErr) };
    }

    revalidateShopPage(vendorProfileId);
    revalidatePath('/vendor-dashboard/packages');
    return { status: 'ok', packageId: packageId };
  }

  // ---- CREATE ----
  {
    const short = await giftStockRefusal(supabase, vendorProfileId, input.gift);
    if (short) return { status: 'error', message: short };
  }

  const { data: created, error: insErr } = await supabase
    .from('vendor_packages')
    .insert({
      vendor_profile_id: vendorProfileId,
      package_name: input.package_name.trim(),
      total_price_centavos: input.total_price_centavos,
      consumable_budget_centavos: input.consumable_budget_centavos,
      is_consumable_flexible: input.is_consumable_flexible,
      ...giftCols,
      ...bundleCols(input, isBundle),
      primary_canonical_service:
        input.primary_canonical_service ?? input.items[0]?.canonical_service ?? null,
      // The card this package was minted for, or NULL for a standalone one.
      // Ownership is enforced in the database, not here.
      vendor_service_id: input.vendorServiceId ?? null,
      // A new package starts UNLISTED. The vendor publishes it deliberately —
      // a half-built package must never appear on a live card mid-edit.
      is_active: false,
    })
    .select('package_id')
    .single();
  if (insErr || !created) {
    return { status: 'error', message: shopRefusal('savePackage', insErr) };
  }

  const wrote = await writeItems(supabase, created.package_id, input);
  if (wrote) {
    // Roll back rather than leave a package with no inclusions — the couple
    // side would render an empty configurator.
    await supabase.from('vendor_packages').delete().eq('package_id', created.package_id);
    return wrote;
  }

  revalidatePath('/vendor-dashboard/packages');
  return { status: 'ok', packageId: created.package_id };
}

/** The two bundle-only columns (migration 20271336630678) — written only for a bundle, so every other caller's SQL is unchanged. */
function bundleCols(input: DraftPackage, isBundle: boolean): Record<string, unknown> {
  if (!isBundle) return {};
  return { extra_discount_centavos: input.extra_discount_centavos ?? 0, payment_schedule_json: input.plan ?? null };
}

/**
 * 🧺 THE BUNDLE'S PRICE, COMPUTED ON THE SERVER — the lock, the honest card read, the sums, the plan. Returns the draft
 * with the computed total (and the gift dropped), or the result that refuses it. Every read that fails REFUSES.
 */
async function priceTheBundle(
  supabase: SupabaseClient,
  vendorProfileId: string,
  input: DraftPackage,
): Promise<{ draft: DraftPackage } | SavePackageResult> {
  // 🔒 THE SHARED LOCK (lib/locks.ts `bundleMaker`, opens: verified) — the row and this gate ask the same question.
  const shop = await readLockShop(supabase, vendorProfileId);
  if (!shop) return { status: 'error', message: 'Couldn’t check your shop’s plan right now, so nothing was saved. Try again.' };
  if (!canUse('bundleMaker', shop).ok) return { status: 'locked' };

  const cards = await readBundleCards(supabase, vendorProfileId);
  if (!cards) return { status: 'error', message: 'Couldn’t read your service cards and their prices right now, so nothing was saved. Try again.' };
  const byId = new Map(cards.map((c) => [c.id, c]));
  const picked = [];
  for (const line of input.items) {
    if (!line.vendorServiceId) continue;
    const card = byId.get(line.vendorServiceId);
    if (!card) return { status: 'error', message: `“${line.service_description}” is not one of your service cards any more. Take it out and save again.` };
    picked.push(card);
  }

  const extraPhp = Math.max(0, Math.round((input.extra_discount_centavos ?? 0) / 100));
  const sums = bundleSums(picked, extraPhp, new Date());
  const drafts: BundlePlanDrafts = input.plan ? (sanitizeScheduleDrafts(input.plan) ?? planDraftsOrDefault(null)) : planDraftsOrDefault(null);
  const plan = resolveBundlePlan(drafts, sums.newTotalPhp);
  const problems = bundleProblems(sums, plan, formatPhpRounded);
  if (problems.length > 0) return { status: 'invalid', problems };

  return {
    draft: {
      ...input,
      total_price_centavos: totalCentavos(sums),
      extra_discount_centavos: sums.extraPhp * 100,
      // Stored only when the supplier adjusted it; untouched = NULL = "a copy of the default".
      plan: input.plan ? drafts : null,
      // 🎁 GIFTS LIVE ONLY IN OFFERS (owner 9 Nov: "offer has a gift, bundle maker has a gift?") — a bundle carries none.
      gift: '',
    },
  };
}

/**
 * 🎁 "BUY FIRST" ON A BUNDLE (DECISION_LOG 2026-11-04: a shop's gifts are offered ONLY while in stock). A shop pack
 * can go on a bundle only when the shop's free stock of that kind covers one pack — the same test the quote menu draws
 * (`addGiftMenu`). The Setnayan gift and "no gift" need no stock. A stock or catalogue read that fails REFUSES the save
 * with words, never reads as "enough" (the 20 Aug disease: a failure that looks like success).
 *
 * Run only when the gift CHANGES, so re-saving a bundle whose stock has since run down never blocks an unrelated edit.
 */
async function giftStockRefusal(
  supabase: SupabaseClient,
  vendorProfileId: string,
  gift: string | undefined,
): Promise<string | null> {
  if (!gift || gift === PACKAGE_GIFT_SETNAYAN) return null;
  const [packs, stock] = await Promise.all([
    // 🔒 The catalogue's gift price is withheld from a session (G6): the packs are read with the service role.
    fetchShopGiftPacks(createAdminClient()),
    fetchShopGiftStock(supabase, vendorProfileId),
  ]);
  if (!packs || !stock) return 'Couldn’t read your gift stock right now, so nothing was saved. Try again.';
  const pack = packs.find((p) => p.code === gift);
  if (!pack) return 'That gift is not on sale right now. Pick another from the Gift list.';
  const free = freeByKind(stock);
  // 🔢 Papic is counted in packs (2026-11-14): one of THIS pack must be free, not just enough credits.
  if (!free || (freeOfPack(free, pack) ?? 0) < 1) {
    return 'Not enough of that gift in your stock — buy it first on Shop › Promote › Your gifts.';
  }
  return null;
}

/**
 * Insert items + their options. Returns an error result, or null on success.
 *
 * ── WHY THIS IS NOT ONE INSERT ANY MORE ─────────────────────────────────────
 * A follow-up line stores `parent_option_id`, an OPTION id — and this function
 * mints every option id fresh on every save, because `savePackage` replaces a
 * package's rows wholesale rather than diffing them. So a follow-up cannot be
 * written until its parent's options exist and their new ids have been read
 * back. `planItemInsertOrder` groups the draft into levels for exactly that:
 *
 *     level 0 items → level 0 options → level 1 items → level 1 options → …
 *
 * Sorting the array by depth and issuing ONE insert would not be enough, for a
 * second and less obvious reason: a BEFORE-ROW trigger sees the statement's own
 * snapshot, so rows inserted earlier in the same multi-row INSERT are invisible
 * to it. The database's cycle guard would look for the parent, not find it, and
 * raise `package_followup_parent_missing` on a perfectly ordered array.
 *
 * `display_order` stays the item's index in the ORIGINAL draft array, not its
 * index within a level, so the vendor's authored order survives the regrouping
 * and remains the key that maps inserted rows back to draft refs.
 */
async function writeItems(
  supabase: SupabaseClient,
  packageId: string,
  draft: DraftPackage,
  /** Filled with the id of each item written, so a save that stops part way can take them back. */
  wrote: string[] = [],
): Promise<SavePackageResult | null> {
  if (draft.items.length === 0) return null;

  const plan = planItemInsertOrder(draft.items);
  if (!plan.ok) {
    // A parentRef that names nothing, or an item inside a cycle. FAIL — the
    // alternative is inserting it with a NULL parent, which PROMOTES a
    // follow-up into a line every couple sees on every booking.
    // `validatePackageDraft` already refuses both shapes; this is the backstop
    // for a payload that never went through it.
    return {
      status: 'invalid',
      problems: plan.unresolvedRefs.map((ref) => ({
        code: 'followup_parent_unknown' as const,
        itemRef: ref,
        message:
          'This follow-up points at a choice that is not in the package. Re-attach it or delete it.',
      })),
    };
  }

  const orderOfRef = new Map(draft.items.map((i, idx) => [i.ref, idx]));
  /** draft optionRef → the option id this save just minted for it. */
  const optionIdByRef = new Map<string, string>();

  for (const level of plan.levels) {
    const itemRows = level.map((i) => {
      const parentOptionId = i.parentRef
        ? optionIdByRef.get(i.parentRef.optionRef)
        : undefined;
      return {
        package_id: packageId,
        canonical_service: i.canonical_service,
        service_description: i.service_description.trim(),
        is_default_included: i.is_default_included,
        is_required: i.is_required,
        replacement_value_centavos: i.replacement_value_centavos,
        display_order: orderOfRef.get(i.ref) ?? 0,
        // The branching columns are written ONLY when the vendor set them, so a
        // package with no branching produces byte-identical SQL to before this
        // change — and cannot 400 on a deployment where the migration has not
        // landed yet. NULL is the column default in every one of these cases.
        ...(parentOptionId ? { parent_option_id: parentOptionId } : {}),
        ...(i.pickMin != null && i.pickMax != null
          ? { pick_min: i.pickMin, pick_max: i.pickMax }
          : {}),
        ...(i.maxExtraHours != null ? { max_extra_hours: i.maxExtraHours } : {}),
        // 🔒 A card line names its card; the database refuses another shop's (trg_vendor_package_item_service_same_owner).
        ...(i.vendorServiceId ? { vendor_service_id: i.vendorServiceId } : {}),
      };
    });

    // Unreachable via the plan, which only places an item once its parent's
    // level is done — but a missing id here would silently write a top-level
    // line, so it is checked rather than assumed.
    const orphan = level.find(
      (i) => i.parentRef && !optionIdByRef.has(i.parentRef.optionRef),
    );
    if (orphan) {
      return {
        status: 'error',
        message: `Could not resolve the parent choice for "${orphan.service_description}".`,
      };
    }

    const { data: inserted, error: itemErr } = await supabase
      .from('vendor_package_items')
      .insert(itemRows)
      .select('item_id, display_order');
    if (itemErr || !inserted) {
      return { status: 'error', message: shopRefusal('savePackage.items', itemErr) };
    }
    wrote.push(...inserted.map((r) => r.item_id as string));

    // Re-key by display_order — the insert preserves it, and it is the only
    // link back to the draft's client-side refs.
    const itemIdByOrder = new Map(inserted.map((r) => [r.display_order, r.item_id]));

    // Typed as the real row so a mis-named column is a compile error, not a
    // PostgREST 400 at runtime — writing `label` here (the column is
    // `option_label`) silently saved every choice line with no options at all.
    const optionRows: ReadonlyArray<
      Omit<VendorPackageItemOptionRow, 'option_id'> & { __ref: string }
    > = level.flatMap((i) => {
      const itemId = itemIdByOrder.get(orderOfRef.get(i.ref) ?? -1);
      if (!itemId) return [];
      return i.options.map((o, oIdx) => ({
        item_id: itemId,
        option_label: o.label.trim(),
        price_delta_centavos: o.price_delta_centavos,
        is_default: o.is_default,
        is_available: o.is_available,
        display_order: oIdx,
        __ref: o.ref,
      }));
    });

    if (optionRows.length === 0) continue;

    const { data: insertedOptions, error: optErr } = await supabase
      .from('vendor_package_item_options')
      .insert(optionRows.map(({ __ref, ...row }) => row))
      .select('option_id, item_id, display_order');
    if (optErr || !insertedOptions) {
      return { status: 'error', message: shopRefusal('savePackage.options', optErr) };
    }

    // (item_id, display_order) is unique within one save, so it is a safe key
    // back to the draft ref that produced the row.
    const refByKey = new Map(
      optionRows.map((r) => [`${r.item_id}:${r.display_order}`, r.__ref]),
    );
    for (const row of insertedOptions) {
      const ref = refByKey.get(`${row.item_id}:${row.display_order}`);
      if (ref) optionIdByRef.set(ref, row.option_id);
    }
  }

  return null;
}

/**
 * Publish / unpublish — the bundle card's Online/Offline switch. Going online is allowed at any scope; going OFFLINE
 * waits for every open booking (2026-11-11, the service card row rule).
 */
async function setPackageActive(
  packageId: string,
  isActive: boolean,
): Promise<SavePackageResult> {
  if (!packageAuthoringEnabled()) return { status: 'disabled' };
  const { supabase, profile } = await ensureProfile();

  // 🔒 OFFLINE WAITS FOR EVERY OPEN BOOKING (owner 11 Nov: a bundle card follows the service card row — "off/delete
  // refused while any booking of it is open"). An unread count is NOT zero: it refuses with words, never goes offline.
  if (!isActive) {
    const open = await countActiveBookings(supabase, packageId);
    if (open === null) return { status: 'error', message: 'Couldn’t check this bundle’s bookings, so it stays online. Try again in a moment.' };
    if (open > 0) return { status: 'frozen', changed: ['has_open_bookings'] };
  }

  // Refuse to publish a package that would not validate — otherwise a draft
  // saved before a rule tightened could go live broken.
  if (isActive) {
    const read = await loadPackageDraft(
      supabase,
      profile.vendor_profile_id as string,
      packageId,
    );
    if (!read.ok) {
      if (read.reason === 'not_found') return { status: 'not_found' };
      // Publishing on a failed read would put a package live having validated
      // an empty draft — `validatePackageDraft` objects to zero items, but only
      // AFTER the empty list has already been mistaken for the real one.
      return {
        status: 'error',
        message: `Could not read the package to publish it: ${read.message}`,
      };
    }
    const problems = validatePackageDraft(read.loaded.draft);
    if (problems.length > 0) return { status: 'invalid', problems };
  }

  const { error } = await supabase
    .from('vendor_packages')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('package_id', packageId)
    .eq('vendor_profile_id', profile.vendor_profile_id as string);
  if (error) return { status: 'error', message: shopRefusal('setPackageActive', error) };

  revalidateShopPage(profile.vendor_profile_id);
  revalidatePath('/vendor-dashboard/packages');
  return { status: 'ok', packageId };
}

/**
 * Delete a package outright. Only when nothing has ever booked it — otherwise
 * `event_vendors.package_item_id` would go NULL under a live booking and the
 * couple would lose the record of what they bought. A booked package is
 * unlisted, never deleted.
 */
async function deletePackage(packageId: string): Promise<SavePackageResult> {
  if (!packageAuthoringEnabled()) return { status: 'disabled' };
  const { supabase, profile } = await ensureProfile();

  const { data: owned } = await supabase
    .from('vendor_packages')
    .select('package_id')
    .eq('package_id', packageId)
    .eq('vendor_profile_id', profile.vendor_profile_id as string)
    .maybeSingle();
  if (!owned) return { status: 'not_found' };

  // Any booking at all, including released ones — a released booking is still
  // the couple's record of a real transaction.
  const { count, error: countErr } = await supabase
    .from('event_vendor_packages')
    .select('booking_id', { count: 'exact', head: true })
    .eq('package_id', packageId);
  // An unread count is NOT zero — read as zero it would delete a booked bundle out from under its couple.
  if (countErr || count === null) return { status: 'error', message: 'Couldn’t check whether this bundle has bookings, so nothing was deleted.' };
  if (count > 0) return { status: 'frozen', changed: ['has_bookings'] };

  const { error } = await supabase
    .from('vendor_packages')
    .delete()
    .eq('package_id', packageId)
    .eq('vendor_profile_id', profile.vendor_profile_id as string);
  if (error) return { status: 'error', message: shopRefusal('deletePackage', error) };

  revalidateShopPage(profile.vendor_profile_id);
  revalidatePath('/vendor-dashboard/packages');
  return { status: 'ok', packageId };
}

/**
 * 🧺 THE BUNDLE CARD ROW'S ONE SERVER DOOR — Online · Offline · Delete (Build 6 · Lane D; owner 11 Nov: a bundle card
 * wears the service card row). ONE export for the three switches, not three: every exported server action is a Vercel
 * route, and the budget is held by `scripts/lint-server-action-budget.mjs`. Each op is the shipped function above —
 * Offline and Delete both wait for every open booking, and an unread count refuses.
 */
export async function bundleCardRow(packageId: string, op: 'online' | 'offline' | 'delete'): Promise<SavePackageResult> {
  if (op === 'delete') return deletePackage(packageId);
  return setPackageActive(packageId, op === 'online');
}
