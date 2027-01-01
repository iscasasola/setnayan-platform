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

import { NOTHING_CHANGED, notLanded, shopRefusal } from '@/lib/shop-refusal';
import { packageItemsForSave } from '@/lib/package-save-items';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { packageAuthoringEnabled } from '@/lib/package-authoring-flag';
import {
  validatePackageDraft,
  editScopeForPackage,
  structuralChanges,
  type DraftPackage,
  type DraftProblem,
} from '@/lib/package-authoring';
import {
  loadPackageDraft,
  countActiveBookings,
} from '@/lib/package-draft-loader';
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
import { BOOKINGS_UNCHECKED } from '@/lib/bundle-card-row';
import { formatPhpRounded } from '@/lib/php';

export type SavePackageResult =
  | { status: 'ok'; packageId: string; version?: string }
  /** Saved in another tab since this page opened it. Nothing was written. */
  | { status: 'changed_since' }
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
 * Items and options are REPLACED wholesale rather than diffed, in one step in the database (`writePackage`). Only at
 * `full` scope: once a booking exists the database refuses it, whatever this file counted before.
 */
export async function savePackage(
  input: DraftPackage & {
    packageId?: string;
    /** The saved version this page opened (`LoadedPackage.version`). */
    openedVersion?: string;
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

    const bookings = await countActiveBookings(supabase, createAdminClient(), vendorProfileId, packageId);
    if (bookings === null) {
      // Same rule as above, one level out: an unreadable booking count read as
      // zero would unfreeze a BOOKED package and unlock the branch that deletes
      // every item row underneath a live contract.
      return {
        status: 'error',
        message: BOOKINGS_UNCHECKED,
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

    // A booked package saves its name; an open one its lines too, all of it in one step.
    const saved = await writePackage(supabase, vendorProfileId, packageId, { ...packageRow(input, isBundle), ...giftCols, ...(input.openedVersion ? { opened_version: input.openedVersion } : {}) }, scope === 'full' ? input : null);
    if (saved.status !== 'ok') return saved;

    revalidateShopPage(vendorProfileId);
    revalidatePath('/vendor-dashboard/packages');
    return saved;
  }

  // ---- CREATE ----
  {
    const short = await giftStockRefusal(supabase, vendorProfileId, input.gift);
    if (short) return { status: 'error', message: short };
  }

  // A new package starts UNLISTED (the database writes it so): a half-built package must never appear on a live card.
  // The card this package was minted for, or NULL for a standalone one. Ownership is enforced in the database.
  const saved = await writePackage(
    supabase,
    vendorProfileId,
    null,
    {
      ...packageRow(input, isBundle),
      ...giftCols,
      primary_canonical_service: input.primary_canonical_service ?? input.items[0]?.canonical_service ?? null,
      vendor_service_id: input.vendorServiceId ?? null,
    },
    input,
  );
  if (saved.status !== 'ok') return saved;

  revalidatePath('/vendor-dashboard/packages');
  return saved;
}

/** The package's own row, as a save writes it. */
function packageRow(draft: DraftPackage, isBundle: boolean): Record<string, unknown> {
  return {
    package_name: draft.package_name.trim(),
    total_price_centavos: draft.total_price_centavos,
    consumable_budget_centavos: draft.consumable_budget_centavos,
    is_consumable_flexible: draft.is_consumable_flexible,
    ...bundleCols(draft, isBundle),
  };
}

/**
 * The one write of a package: its row, its lines and their choices together, or nothing (`save_vendor_package`, as the
 * shop's own session). `draft` null = the row only. The database counts the bookings again while it holds the package,
 * so a couple who booked it since this page opened keeps what they booked.
 */
async function writePackage(
  supabase: SupabaseClient,
  vendorProfileId: string,
  packageId: string | null,
  row: Record<string, unknown>,
  draft: DraftPackage | null,
): Promise<SavePackageResult> {
  const lines = draft ? packageItemsForSave(draft) : null;
  if (lines && !lines.ok) return { status: 'invalid', problems: lines.problems };
  const { data, error } = await supabase.rpc('save_vendor_package', {
    p_vendor_profile_id: vendorProfileId,
    p_package_id: packageId,
    p_package: row,
    p_items: lines ? lines.items : null,
  });
  const said = (data ?? {}) as { status?: string; package_id?: string; version?: string };
  if (!error && said.status === 'ok' && said.package_id) return { status: 'ok', packageId: said.package_id, version: said.version };
  if (!error && said.status === 'changed_since') return { status: 'changed_since' };
  if (!error && said.status === 'booked') return { status: 'frozen', changed: ['has_open_bookings'] };
  if (!error && said.status === 'not_found') return { status: 'not_found' };
  return { status: 'error', message: shopRefusal('savePackage', error ?? { message: `save_vendor_package answered ${said.status}` }, NOTHING_CHANGED) };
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
    const open = await countActiveBookings(supabase, createAdminClient(), profile.vendor_profile_id as string, packageId, 'online');
    if (open === null) return { status: 'error', message: BOOKINGS_UNCHECKED };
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

  const no = notLanded(
    'setPackageActive',
    await supabase
      .from('vendor_packages')
      .update({ is_active: isActive, updated_at: new Date().toISOString() })
      .eq('package_id', packageId)
      .eq('vendor_profile_id', profile.vendor_profile_id as string)
      .select('package_id'),
  );
  if (no) return { status: 'error', message: no };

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
  const count = await countActiveBookings(supabase, createAdminClient(), profile.vendor_profile_id as string, packageId, 'ever');
  // An unread count is NOT zero — read as zero it would delete a booked bundle out from under its couple.
  if (count === null) return { status: 'error', message: BOOKINGS_UNCHECKED };
  if (count > 0) return { status: 'frozen', changed: ['has_bookings'] };

  const no = notLanded(
    'deletePackage',
    await supabase.from('vendor_packages').delete().eq('package_id', packageId).eq('vendor_profile_id', profile.vendor_profile_id as string).select('package_id'),
  );
  if (no) return { status: 'error', message: no };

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
