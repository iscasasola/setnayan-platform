'use server';

import { shopSaveRefused } from '@/lib/shop-save-refused';
import { resolveShopPageEditor, writeShopPage } from '@/lib/shop-page-edit.server';
import { fileCorrectionRequest } from '@/lib/correction-request.server';
import { commitPortfolio } from '@/lib/shop-portfolio-commit.server';
import { CORRECTIONS_ARE_ASKED_BY, DRAWN_FOR_SHOP, SHOP_PAGE_NOT_YOURS } from '@/lib/shop-page-editor';
import { parseVenueSize } from '@/lib/venue-size';
import { shopPath } from '@/lib/shop-address';
import { DEFAULT_LOGO_FRAME, formCarriesLogoFrame, logoFrameColumns, logoNeedsQrScan, readLogoFrameFromForm } from '@/lib/open-shop-logo';
import { keepOnlyNoticedAlbumRefs } from '@/lib/put-photo-on-my-page';
import { vendorPaywallApplies } from '@/lib/vendor-feature-gate';
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { parseClientRef, vendorOwnedMediaPolicy } from '@/lib/r2-client-ref';
import { findVendorTextViolation } from '@/lib/service-text-integrity';
import { after } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { hashAndScanVendorImages } from '@/lib/vendor-image-repost-watch';
import { vendorQrGuardRejects } from '@/lib/vendor-qr-media-guard';
import { VENDOR_QR_MEDIA_ERROR } from '@/lib/vendor-qr-guard-shared';
import { VENDOR_CATEGORIES } from '@/lib/vendors';
import {
  tierCaps,
  asVendorTier,
} from '@/lib/vendor-tier-caps';
import { vendorExperienceEnabled } from '@/lib/vendor-experience';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { resolveOwnedActiveShop } from '@/lib/active-shop';
import {
  fetchIdentityLock,
  identityLockRefusal,
  isLockedIdentityFieldKey,
} from '@/lib/vendor-corrections';
import { geocodeNominatim } from '@/lib/geo';
import { parseVideoLink } from '@/lib/video-embed';
import { videoTitlesFor } from '@/lib/video-link-titles';
import { getTaxonomy } from '@/lib/taxonomy-db';
import {
  MICROSITE_ABOUT_MAX,
  MICROSITE_FEATURED_EDITORIALS_MAX,
  MICROSITE_FEATURED_SERVICES_MAX,
  MICROSITE_TOGGLEABLE_SECTIONS,
  MICROSITE_VIDEOS_MAX,
  isValidAccentKey,
  micrositeCan,
  parseVideoRef,
  serializeVideoRef,
} from '@/lib/vendor-microsite';
import { findSlugConflict, SLUG_CONFLICT_MESSAGE } from '@/lib/slug-availability';
import {
  ITS_MY_BUSINESS_NOTE,
  SHOP_NAME_HELD_MESSAGE,
  SHOP_NAME_UNVERIFIED_MESSAGE,
  checkShopNameHold,
} from '@/lib/shop-name-hold';
import { parseCoordPair } from '@/lib/parse-coord';
import { parsePhPhone } from '@/lib/ph-phone';
import { SINCE_FLOOR, parseInBusinessSince } from '@/lib/in-business-since';
import { OPEN_SHOP_ERRORS } from '@/lib/open-shop-validation';
import { SHOP_NAME_MAX, SHOP_NAME_TOO_LONG, shopNameTooLong } from '@/lib/business-slug';
import { fairPresentationRefusal } from '@/lib/fair-presentation.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { ensureBusinessAlaga } from '@/lib/business-alaga-ensure';
import { revalidateShopPage } from '@/lib/shop-page-cache';
import { runPortfolioSelect, type PortfolioPickedAnswer } from '@/lib/portfolio-select.server';
import { cleanPortfolioOrder } from '@/lib/portfolio-section-order';

function nullIfBlank(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim();
  return t.length > 0 ? t : null;
}

function nonBlank(raw: FormDataEntryValue | null, max = 128): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, max);
}

const CANONICAL_SERVICE_SET: ReadonlySet<string> = new Set(VENDOR_CATEGORIES);

/**
 * Resolves the EXTRA canonical leaf keys the services picker is allowed to
 * store verbatim in vendor_profiles.services[] — beyond the 30 coarse
 * VENDOR_CATEGORIES. These are the tradition / specialty leaves (e.g. the
 * Chinese specialist set: date_fengshui_consultant, chinese_lauriat_caterer,
 * tea_set_styling, angpao_betrothal_supplier, lion_dance_troupe) that the
 * /explore marketplace tiles + the date-specialist CTA match against, but that
 * no vendor could self-list under before this change.
 *
 * The set is DB-driven and MUST mirror the picker's selection rule in
 * app/vendor-dashboard/profile/page.tsx so the two never disagree: every
 * marketplace-VISIBLE `tradition` leaf with a real tile that either carries a
 * faith tag (genuine cultural specialists) OR is the de-faith'd Chinese
 * banquet caterer (food rows are never faith-tagged per the 2026-06-11
 * de-faith lock, so it's admitted by explicit key allowlist). getTaxonomy() is
 * itself fallback-safe (lib/taxonomy.ts constant when the DB is unseeded), and
 * the whole resolution is wrapped so a hiccup yields an EMPTY set — which makes
 * Save behave exactly as before (any leaf falls through to the custom path /
 * gets dropped), never widening acceptance on a failed read.
 */
const DEFAULT_FOOD_TRADITION_LEAVES: ReadonlySet<string> = new Set([
  'chinese_lauriat_caterer',
]);

async function resolveExtraCanonicalSet(): Promise<ReadonlySet<string>> {
  try {
    const tax = await getTaxonomy();
    const out = new Set<string>();
    for (const [key, meta] of Object.entries(tax.map)) {
      if (meta.tradition !== true) continue;
      if (meta.marketplaceHidden) continue;
      if (!meta.tile) continue;
      if (meta.faith != null || DEFAULT_FOOD_TRADITION_LEAVES.has(key)) {
        out.add(key);
      }
    }
    return out;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[/vendor-dashboard] extra-canonical resolution failed', err);
    return new Set<string>();
  }
}

// Iteration 0043 — wedding-type compatibility tags.
//
// The vocabulary and the parse MOVED to `lib/vendor-compatibility.ts` on
// 2026-08-05; the last consumer in THIS file went with `saveVendorProfile` on
// 2026-08-09 (see the tombstone below). The vendor-side allowlist now lives
// with its only writer, `shop/venue-match-actions.ts` — the card that actually
// renders the checkboxes, where "absent" honestly means "the vendor unticked
// it" instead of "this form never asked". `lib/venue-settings.test.ts` asserts
// the import THERE, so the list still cannot go back to being hand-typed.

/**
 * Parses the repeated hidden inputs the <FileUpload> widget emits for the
 * portfolio gallery into a clean `r2://bucket/key` array.
 *
 * <FileUpload name="portfolio_r2_keys" multiple/> renders one hidden input
 * per uploaded ref, so `formData.getAll('portfolio_r2_keys')` returns all
 * of them. We accept only well-formed `r2://` refs (cheap defense against a
 * client posting arbitrary strings). The COUNT is not a limit any more: past the
 * free room, each photo is paid from the shop wallet by `shop_portfolio_commit`.
 */
function parsePortfolioRefs(
  raw: FormDataEntryValue[],
  vendorProfileId: string,
): string[] {
  // ── 🔴 SEC-1: EVERY ref is pinned to THIS vendor's own folder ──────────────
  //
  // The `startsWith('r2://')` check below used to be the only validation, and it
  // was not enough by a wide margin. `/v/[slug]` — the PUBLIC vendor page —
  // resolves this column through `resolvePortfolioUrls` → `displayUrlForStoredAsset`,
  // which is precisely the function `lib/r2-client-ref.ts` documents as signing
  // "any r2:// ref for any of the five buckets with no tenancy check whatsoever".
  //
  // So a vendor could put `r2://setnayan-vendor-verification/vendors/{someone
  // else}/verification/dti.pdf` into their OWN portfolio array and their own
  // public profile would publish it — another vendor's DTI / BIR 2303 / Mayor's
  // Permit, i.e. government ID documents, served to the open internet. Worse than
  // the paperwork lane (#3902), which at least required a signed-in host.
  //
  // `vendorOwnedMediaPolicy` pins both halves: the PUBLIC media bucket (never a
  // private one) and the `vendors/{thisVendor}/` prefix. A ref that fails is
  // DROPPED rather than throwing — a portfolio is a list, and one bad entry must
  // not fail an otherwise valid profile save — but it can never be stored, so the
  // publish path has nothing to sign.
  const policy = vendorOwnedMediaPolicy(vendorProfileId);
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (trimmed.length === 0) continue;
    if (!trimmed.startsWith('r2://')) continue;
    if (out.includes(trimmed)) continue;
    if (!parseClientRef(trimmed, policy)) continue; // not this vendor's own media
    out.push(trimmed);
    // The photo COUNT is not decided here — the free room, then the shop wallet
    // (`shop_portfolio_commit`, 2026-10-23); stored photos are always kept.
  }
  return out;
}

/**
 * Parses the repeated `gallery_video_links` inputs from the Featured-videos
 * editor into a clean array of external video URLs. Each value is validated
 * through `parseVideoLink` (drops non-URLs, non-http(s) schemes like
 * `javascript:`, and unrecognised junk) and stored as the normalised full URL.
 * Deduped and capped at 10 to match the DB `cardinality <= 10` CHECK, so a
 * hostile client can't balloon the column past the constraint.
 */
function parseVideoLinks(raw: FormDataEntryValue[], max = 10): string[] {
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const parsed = parseVideoLink(item);
    if (!parsed) continue;
    if (out.includes(parsed.originalUrl)) continue;
    out.push(parsed.originalUrl);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * The logo column accepts either an r2:// ref (from the new <FileUpload>)
 * or a legacy http(s) URL (backwards compat — vendors who already pasted
 * an external image URL keep working). We reject anything else so the
 * column doesn't accumulate junk strings.
 */
function parseLogoValue(raw: FormDataEntryValue | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.startsWith('r2://')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function parseServices(
  raw: FormDataEntryValue | null,
  // Extra canonical leaf keys (tradition / specialty leaves) accepted VERBATIM
  // in addition to the 30 coarse VENDOR_CATEGORIES. Defaults to empty so any
  // submission WITHOUT an extra canonical is parsed byte-identically to before.
  extraCanonical: ReadonlySet<string> = new Set<string>(),
): string[] {
  if (typeof raw !== 'string') return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of parsed) {
    if (typeof item !== 'string') continue;
    // Canonical entries — keep the key verbatim. Either a coarse
    // VENDOR_CATEGORIES enum key OR a real, currently-offered canonical leaf
    // (tradition / specialty). Both are validated against a known set — never
    // an arbitrary string — so this stays a tight allowlist.
    if (CANONICAL_SERVICE_SET.has(item) || extraCanonical.has(item)) {
      if (seen.has(item)) continue;
      seen.add(item);
      out.push(item);
      continue;
    }
    // Custom entry — trim, length-check, dedupe case-insensitively.
    const trimmed = item.trim().slice(0, 48);
    if (trimmed.length === 0) continue;
    const lc = trimmed.toLowerCase();
    if (seen.has(lc)) continue;
    seen.add(lc);
    out.push(trimmed);
    if (out.length >= 24) break;
  }
  return out;
}

/**
 * ── `saveVendorProfile` — DELETED 2026-08-09. Do not bring it back. ─────────
 *
 * It was the server action behind the full `/vendor-dashboard/profile` form,
 * retired 2026-07-05. The route became a redirect stub to My Shop; the action
 * outlived it by five weeks with NO CALLER, still exported from a `'use server'`
 * module whose other exports are wired to client components.
 *
 * WHY DELETED RATHER THAN PATCHED. It built a FULL payload from FormData and
 * `UPDATE`d the whole thing, so every column it named was written from whatever
 * the submission happened to carry — and absence is not emptiness:
 *
 *   • THREE blind booleans, `<key> = formData.get('<key>') === 'on'`, where a
 *     submission that never carried the checkbox writes FALSE:
 *       - `is_published`         → unpublishes the shop
 *       - `social_feature_opt_out` → silently opts the shop OUT of the
 *         verification celebration post
 *       - `same_day_available`   → drops the shop from the couple's Day-of
 *         "Get help" shortlist
 *     There is no `name="is_published"` control anywhere in the VENDOR UI (the
 *     app's only one is the ADMIN page, app/admin/vendors/[id]/edit/page.tsx),
 *     and none at all for the other two. So EVERY possible caller was a caller
 *     that would have written all three to false.
 *   • TWELVE more columns nulled by absence — tagline, website, contact_email,
 *     contact_phone, location_city, hq_address, logo_url, services,
 *     business_owner_name, in_business_since_year, portfolio_r2_keys,
 *     gallery_video_links.
 *   • It bypassed the per-field validators that replaced it: a submission with
 *     no `business_name` wrote `''`, which `updateVendorProfileField` refuses
 *     outright ("Shop name is required") precisely because the publish gate
 *     depends on that field being non-blank.
 *
 * The compatibility pair was already fenced off in 2026-08-05 under a comment
 * headed "COMPATIBILITY: ABSENT ≠ EMPTY" — the same class of bug, found twice,
 * fixed for two of fifteen columns. Fencing the remaining thirteen one key at a
 * time would have left a full-form escape hatch nobody calls and everybody has
 * to keep re-auditing. Deleting the function closes all fifteen at once.
 *
 * NOTHING WAS LOST that a vendor can still reach: the identity + gallery fields
 * live on `updateVendorProfileField`; `business_slug` + microsite on
 * `updateVendorWebsiteField`; venue/ceremony fit on
 * `shop/venue-match-actions.ts`; the founding date on `updateBusinessStartDate`.
 * ⚠ Four columns it named have NO live writer and did not gain one here —
 * `tagline`, `website`, `social_feature_opt_out`, `same_day_available`. They
 * had none before this deletion either (the action had no caller), so this is a
 * PRE-EXISTING gap being recorded, not one being created.
 *
 * The `is_published` half of this is locked by `lib/vendor-publish-guard.test.ts`,
 * which fails on any formData-derived write to that column from a vendor-scoped
 * action. Publishing is an ADMIN decision (/admin/verify writes
 * `public_visibility` + `verification_state`, the live marketplace gate).
 */

/**
 * The inline single-field patch behind the My Shop → Business Profile editor
 * (2026-07-02). Each checklist row edits ONE field in place instead of deep-
 * linking to the full /profile form.
 *
 * WHY a separate action (not saveVendorProfile): `saveVendorProfile` WAS a
 * FULL-FORM action — it read every column from FormData and wrote a complete
 * payload, so submitting a single field would null the other eight. That is why
 * this one was built, and ultimately why the other was deleted on 2026-08-09
 * (see the tombstone above). This action writes ONLY the one target column
 * (+ updated_at), and re-runs ONLY that field's side-effects, which mirrored
 * `saveVendorProfile` EXACTLY and nothing more:
 *   - maps_pin (hq_address) → best-effort Nominatim geocode of hq_latitude/longitude,
 *     UNLESS the form posts a vendor-pinned hq_latitude/hq_longitude (the My Shop
 *     map picker) — those save directly and the server geocode is skipped
 *   - in_business_since_year → clear DTI experience-verification if the year
 *     actually changed, flag-gated (same as the full form)
 *   - services → write services[] ONLY. Deliberately does NOT touch event_types
 *     (coverage-owned, owner-locked 2026-07-02 — the full form doesn't sync it
 *     here either).
 *   - logo → NO repost-hash: the repost-watch scope excludes logos (only
 *     portfolio + service covers are hashed, per the 2026-07-01 lock), and the
 *     full form doesn't hash the logo either.
 * It never sets `is_published`, so it can't accidentally publish/unpublish —
 * the property the full form did NOT have, and the reason that one is gone
 * (`lib/vendor-publish-guard.test.ts` now enforces it for every vendor-scoped
 * action, this one included). It returns a VALUE (never redirects) so the
 * client toasts + collapses in place.
 *
 * Signature is `(prevState, formData)` for `useActionState`. `field` + the value
 * arrive as form inputs; value input names match the /profile form so the exact
 * same parse helpers apply.
 */
/** What a portfolio save added. No charge since 2026-11-23 (owner: the portfolio cap is dropped — storage only). */
export type PortfolioSaved = { added: number; /** Left out by somebody who takes no photos away: still there. */ kept: number; /** Taken away by somebody else meanwhile: not put back. */ gone: number; /** Added by somebody else meanwhile. */ others: number };
export type FieldSaveResult =
  | {
      ok: true;
      portfolio?: PortfolioSaved;
      /** ✋ A Portfolio select press (`portfolio_select`): what really changed, counted (`lib/portfolio-select.server.ts`). */
      picked?: PortfolioPickedAnswer;
    }
  | {
      ok: false;
      error: string;
      /** The shop name was refused because its CORE is held (owner 2026-11-06) — the row offers "It's my business". */
      heldName?: string;
    };

const PORTFOLIO_SAVE_FAILED = 'Couldn’t save your portfolio right now. Nothing was changed — try again.';

const INLINE_PROFILE_FIELDS = new Set([
  'logo',
  'business_name',
  'business_owner_name',
  'maps_pin',
  'contact_phone',
  'contact_email',
  'services',
  'in_business_since_year',
  // Gallery & media (relocated from the retired /profile page to My Shop →
  // Website · 2026-07-05). NOT locked-identity fields, so they stay editable
  // post-verification — the verified-lock guard below allowlists them.
  'portfolio',
  'gallery_videos',
  // VENUE SIZE + CAPACITY (owner 2026-08-07: "allowing vendors to set the sizes
  // of their venues so customers can fillup the space").
  //
  // One field key carrying four numbers, because they are one answer about one
  // room and a couple's plan cannot use half of it. `capacity_min`/`capacity_max`
  // already existed with NO WRITER anywhere — same screen, same audience, so
  // they are picked up here rather than left as one more setting nobody can set.
  'venue_size',
  // 🖼 PORTFOLIO › REORDER (ruling 5940): the supplier's section order, `portfolio_section_order` (migration
  // 20271347719658). Not identity — like the gallery fields it stays editable on a verified shop (`NOT_IDENTITY`).
  'portfolio_order',
  // ✋ PORTFOLIO › LONG-PRESS SELECT (owner 3 Dec 2026): Move to group · Delete on many photos, folded in here — no new
  // server action. Every photo re-checked by `runPortfolioSelect` under this shop's own id.
  'portfolio_select',
]);

/**
 * The Gallery & media fields (portfolio photos + featured video links) that
 * stay editable even after a shop is VERIFIED (identity-locked). These are not
 * among the 8 locked identity fields, so a verified vendor can still curate
 * their gallery — the verified-lock guard skips them.
 */
const GALLERY_MEDIA_FIELDS = new Set(['portfolio', 'gallery_videos', 'portfolio_select']);

/** Fields that are not identity at all — the verified-lock never applies (the Portfolio's own section order). */
const NOT_IDENTITY_FIELDS = new Set(['portfolio_order']);

/** The Portfolio — its photos, its order and its video links: saved by whoever edits the shop's page, not by its owner alone. */
const PAGE_PROFILE_FIELDS = new Set(['portfolio', 'portfolio_select', 'portfolio_order', 'gallery_videos']);

const badSinceYear = () => `Enter a year from ${SINCE_FLOOR} to ${new Date().getFullYear()}.`;

export async function updateVendorProfileField(
  _prevState: FieldSaveResult | null,
  formData: FormData,
): Promise<FieldSaveResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // Do NOT redirect — the panel must stay mounted so the client can toast.
  if (!user) return { ok: false, error: 'Please sign in again.' };
  const field = String(formData.get('field') ?? '');
  if (!INLINE_PROFILE_FIELDS.has(field)) {
    return { ok: false, error: 'That field can’t be edited here.' };
  }
  // 🔀 THE SHOP IS THE ACTIVE ONE (lib/active-shop.ts) — never "the shop whose owner I am": an account that
  // switched shops in the avatar sheet must save to the shop on screen. Owner-only, as the write policy is; the
  // Portfolio's order and its video links are the page's own (`lib/shop-page-edit.server.ts`).
  const pageEditor = PAGE_PROFILE_FIELDS.has(field)
    ? await resolveShopPageEditor(supabase, user.id, formData.get(DRAWN_FOR_SHOP))
    : null;
  const shopAuth = pageEditor ?? (await resolveOwnedActiveShop(supabase, user.id));
  if (!shopAuth.ok) return { ok: false, error: shopAuth.error };
  const shopId = shopAuth.vendorProfileId;

  // Verified-lock (owner 2026-07-02): the 8 IDENTITY inline fields can't be
  // patched by a verified shop — corrections go through
  // requestProfileCorrection → /admin/corrections. The Gallery & media fields
  // (portfolio / featured videos) are NOT locked identity, so they stay
  // editable post-verification (matches the retired /profile full-form, whose
  // verified-lock strip never touched portfolio_r2_keys / gallery_video_links).
  //
  // 🏷 …and a shop SETNAYAN SET UP (owner 2026-10-29) may fill a blank name or
  // address but not overwrite one — that goes through the same request door.
  // ONE read, ONE rule (`identityLockOf`): the verified refusal is unchanged.
  if (!GALLERY_MEDIA_FIELDS.has(field) && !NOT_IDENTITY_FIELDS.has(field)) {
    const refusal = identityLockRefusal(await fetchIdentityLock(supabase, shopId), field);
    if (refusal) return { ok: false, error: refusal };
  }

  // Build a SINGLE-column patch. `geocodeAddress` / `yearChanged` capture the
  // per-field side-effects to run after the base write.
  let patch: Record<string, unknown> = {};
  let geocodeAddress: string | null = null;
  let newYear: number | null = null;
  let runYearExperienceReset = false;
  // The portfolio save's own answer (the free room, then the wallet) — handed back so the uploader can say it.
  let portfolioSaved: PortfolioSaved | null = null;
  // ✋ A select press's own answer (`portfolio_select`).
  let pickedAnswer: PortfolioPickedAnswer | null = null;

  switch (field) {
    case 'logo': {
      const logoRef = parseLogoValue(formData.get('logo_url'));
      // QR-in-media guard (owner 2026-07-03): the logo renders on the public
      // vendor page — it may not embed the vendor's invite/lock QR.
      // 🔎 …scanned once per PICTURE, not once per frame move (`logoNeedsQrScan`): the stored logo, read here — never
      // a form flag — says whether this save only moved the frame. A failed read scans.
      let storedLogo: string | null | undefined;
      if (logoRef) {
        const { data: stored, error: storedError } = await supabase
          .from('vendor_profiles')
          .select('logo_url')
          .eq('vendor_profile_id', shopId)
          .maybeSingle();
        if (storedError) {
          // The reason is recorded; `undefined` keeps failing toward a SCAN (never skips the QR guard on a blind read).
          console.error('[supabase-error] app/vendor-dashboard/actions.ts · from:vendor_profiles.select (logo_url, QR re-scan)', storedError);
          storedLogo = undefined;
        } else {
          storedLogo = stored ? ((stored.logo_url as string | null) ?? null) : undefined;
        }
      }
      // An upload of this shop, or the logo it already has (an older one may live elsewhere).
      if (logoRef && logoRef !== storedLogo && !parseClientRef(logoRef, vendorOwnedMediaPolicy(shopId))) {
        return { ok: false, error: 'That logo could not be kept. Upload it again.' };
      }
      if (logoNeedsQrScan(logoRef, storedLogo) && (await vendorQrGuardRejects([logoRef]))) {
        return { ok: false, error: VENDOR_QR_MEDIA_ERROR };
      }
      patch = { logo_url: logoRef };
      // 🖼 The logo's frame (owner 7 Nov, prototype v21, A3 — drag + pinch, the shared `PictureFrameControl`: x / y
      // 0–100, zoom 100–300), stored beside it so moving the frame never needs a re-upload. Only when the form
      // carries the control: an older client that posts the logo alone keeps the frame it had. A removed logo takes
      // its frame with it.
      if (formCarriesLogoFrame(formData) || !logoRef) {
        patch = {
          ...patch,
          ...logoFrameColumns(logoRef ? readLogoFrameFromForm(formData) : DEFAULT_LOGO_FRAME),
        };
      }
      break;
    }
    case 'business_name': {
      // 📏 50 AT MOST (owner 2026-11-06) — refused, never clipped: read the whole box first.
      if (shopNameTooLong(nonBlank(formData.get('business_name'), Number.MAX_SAFE_INTEGER))) {
        return { ok: false, error: SHOP_NAME_TOO_LONG };
      }
      const v = nonBlank(formData.get('business_name'), SHOP_NAME_MAX);
      // Required field — never let an inline edit blank it (the publish gate
      // depends on it). Reject rather than write ''.
      if (!v) return { ok: false, error: 'Shop name is required.' };
      // 🚫 FAIR PRESENTATION (owner 2026-11-08) — the name's live note kept the save off; this is the same check
      // again, so a save that skipped the page is refused with the same sentence (`lib/fair-presentation.server.ts`).
      {
        const fair = await fairPresentationRefusal({ vendorProfileId: shopId, texts: [{ field: 'shop_name', value: v }] });
        if (fair) return { ok: false, error: fair };
      }
      // ── A HELD NAME HOLDS ITS CORE (owner 2026-11-06) ────────────────────
      // A rename is a name write like opening a shop, so it asks the same one question (`lib/shop-name-hold.ts`).
      // This shop's own rows, and a core an admin approved for it, never hold against it. Fails closed.
      const hold = await checkShopNameHold(createAdminClient(), v, { vendorProfileId: shopId });
      if (hold.state === 'unverified') return { ok: false, error: SHOP_NAME_UNVERIFIED_MESSAGE };
      if (hold.state === 'held') return { ok: false, error: SHOP_NAME_HELD_MESSAGE, heldName: v };
      patch = { business_name: v };
      break;
    }
    case 'business_owner_name': {
      // ── ONE NAME, TWO ROWS, KEPT IDENTICAL (owner-locked 2026-08-10) ───────
      // "vendor's name is their account name."
      //
      // 🔑 THE OBVIOUS READING OF THAT RULE WOULD HAVE BEEN A DEAD END. Locking
      // this box and pointing at the account profile is what "not editable"
      // sounds like — but a vendor CANNOT REACH that page:
      // `/vendor-dashboard/profile` permanently redirects to My Shop, and the
      // couple-side profile lives under a layout that bounces anyone with a
      // shop back to the vendor tree. Locking here would have left the name
      // uneditable everywhere, by anyone, forever.
      //
      // So this box IS the account name editor for a vendor — the one surface
      // they can actually reach. Editing it writes both rows, so the two can
      // never drift into disagreeing about the same person, which is the whole
      // point of the rule.
      const nextName = nonBlank(formData.get('business_owner_name'), 256) || null;
      patch = { business_owner_name: nextName };
      // Best-effort on the account row: a failure here must not cost the vendor
      // the edit they just made. Worst case the two disagree until the next
      // save, which is where they started.
      if (nextName) {
        await supabase.from('users').update({ display_name: nextName }).eq('user_id', user.id);
      }
      break;
    }
    case 'maps_pin': {
      const v = nullIfBlank(formData.get('hq_address'));
      patch = { hq_address: v };
      // The city travels WITH the address rather than as its own row, for two
      // reasons. It is the same fact — a street and the city it is in — and
      // splitting them invites the two to disagree. And a new checklist row
      // would flip every existing vendor's Business Profile from complete to
      // incomplete overnight for a field they were never asked for.
      //
      // `nullIfBlank`, not a blank-guard: clearing the city is a real edit here,
      // unlike the signup wizard where an absent field means "not asked".
      if (formData.has('location_city')) {
        patch = { ...patch, location_city: nullIfBlank(formData.get('location_city')) };
      }
      // Vendor-placed map pin (My Shop's inline editor posts hidden
      // hq_latitude/hq_longitude when the vendor dragged the pin, clicked the
      // map, or accepted a client-side geocode of THIS text): more precise than
      // any server re-geocode of the address — save it directly and skip the
      // Nominatim round-trip. Absent/malformed coords fall through to today's
      // geocode path unchanged.
      // This copy was already CORRECT — it string-checked before coercing. It
      // moves to the shared helper anyway: three hand-written copies of one
      // rule, two right and one wrong, is exactly how the wizard shipped the
      // Null Island bug while this screen was fine.
      const pin = parseCoordPair(formData.get('hq_latitude'), formData.get('hq_longitude'));
      if (v && pin) {
        patch = { ...patch, hq_latitude: pin.lat, hq_longitude: pin.lng };
      } else {
        geocodeAddress = v; // best-effort geocode below, same as the full form
      }
      break;
    }
    case 'contact_phone': {
      // ── THE SAME RULE AS SIGNUP, BECAUSE IT IS THE SAME NUMBER ─────────────
      // Owner-locked 2026-08-10: the contact number must be a real Philippine
      // one. Validating it only where a shop is CREATED would have meant a
      // vendor could pass the rule on day one and then replace the number with
      // anything the next day, on this screen — which is the more likely path,
      // since this is where a number actually gets changed.
      //
      // Validated here for the same reason the email beneath it is: the inline
      // editor submits with noValidate, so nothing in the browser is checking.
      const rawPhone = nullIfBlank(formData.get('contact_phone'));
      if (rawPhone) {
        const parsed = parsePhPhone(rawPhone);
        if (!parsed.ok) return { ok: false, error: OPEN_SHOP_ERRORS.contactPhoneNotPh };
        // Stored canonically, so the same number typed four ways is one value
        // here and at signup rather than two spellings of the same shop.
        patch = { contact_phone: parsed.e164 };
      } else {
        patch = { contact_phone: null };
      }
      break;
    }
    case 'contact_email': {
      const email = nullIfBlank(formData.get('contact_email'));
      // The inline editor submits with noValidate (so the on-collapse
      // requestSubmit always reaches the server), so the browser's type="email"
      // check no longer guards this — validate the format here instead.
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { ok: false, error: 'Enter a valid email address.' };
      }
      patch = { contact_email: email };
      break;
    }
    case 'services': {
      const extraCanonicalSet = await resolveExtraCanonicalSet();
      patch = { services: parseServices(formData.get('services'), extraCanonicalSet) };
      break;
    }
    case 'in_business_since_year': {
      const raw = formData.get('in_business_since_year');
      if (typeof raw === 'string' && raw.trim()) {
        // One range, everywhere (`parseInBusinessSince`): 1950 to this year — never a year still to come.
        const y = parseInBusinessSince(raw, new Date().getFullYear());
        if (y === null) return { ok: false, error: badSinceYear() };
        newYear = y;
      }
      patch = { in_business_since_year: newYear };
      runYearExperienceReset = true;
      break;
    }
    case 'venue_size': {
      // Both dimensions or neither — the DB CHECK enforces the same pair. Clearing the room (both blank) is
      // legitimate here: a vendor who stops offering a fixed room should be able to say so. The ONE parse is
      // shared with the open-shop door (`lib/venue-size.ts`).
      const room = parseVenueSize((k) => formData.get(k));
      if (!room.ok) return { ok: false, error: room.error };
      patch = { ...room.value };
      break;
    }
    case 'portfolio': {
      // Portfolio photos (relocated to My Shop → Website · 2026-07-05). Same parse (SEC-1 pin) + QR guard +
      // repost-hash as the retired /profile full-form.
      const { data: tierRow } = await supabase
        .from('vendor_profiles')
        .select('portfolio_r2_keys, vendor_profile_id')
        .eq('vendor_profile_id', shopId)
        .maybeSingle();
      const tr = tierRow as
        | {
            portfolio_r2_keys?: string[] | null;
            vendor_profile_id?: string;
          }
        | null;
      // Without the row there is no list to keep: an unread page is never written.
      if (!tr?.vendor_profile_id) return { ok: false, error: PORTFOLIO_SAVE_FAILED };
      // SEC-1: same pinning as the full-profile save. Same fail-closed reasoning —
      // `vendor_profile_id` is the PK of this user's own row, so a missing id pins nothing.
      // ⏳ An event-album photo reaches the page ONLY through the guests' 7-day notice (owner 2026-10-03) — a save
      // keeps one already there, never adds one (`keepOnlyNoticedAlbumRefs`).
      const refs = keepOnlyNoticedAlbumRefs(
        parsePortfolioRefs(formData.getAll('portfolio_r2_keys'), tr?.vendor_profile_id ?? ''),
        tr?.portfolio_r2_keys ?? [],
      );
      // QR-in-media guard (owner 2026-07-03): only scan refs NOT already stored
      // (an unchanged re-save costs nothing). Fails OPEN on scanner trouble.
      const stored = new Set((tr?.portfolio_r2_keys ?? []).filter(Boolean));
      const toScan = refs.filter((r) => !stored.has(r));
      if (toScan.length > 0 && (await vendorQrGuardRejects(toScan))) {
        return { ok: false, error: VENDOR_QR_MEDIA_ERROR };
      }
      // 📸 ONE STEP, NO CHARGE: `shop_portfolio_commit` writes `portfolio_r2_keys` (under the shop row's
      // lock). Since 2026-11-23 there is no free room and no wallet charge — the portfolio cap is dropped and storage is
      // the only limit (owner: *"Yes, drop it"*); `/api/upload` checked the storage before the bytes moved.
      // 👀 What the page showed goes with it (`lib/shop-portfolio-commit.server.ts`).
      const seen = formData.get('portfolio_seen_sent') === '1' ? formData.getAll('portfolio_seen').map(String).filter(Boolean) : null;
      const answer = await commitPortfolio(supabase, shopId, refs, `portfolio:${randomUUID()}`, seen);
      if (!answer.status) {
        console.error('[supabase-error] app/vendor-dashboard/actions.ts · rpc:shop_portfolio_commit', answer.error);
        return { ok: false, error: PORTFOLIO_SAVE_FAILED };
      }
      if (answer.status === 'not_owner') {
        return { ok: false, error: SHOP_PAGE_NOT_YOURS };
      }
      if (answer.status !== 'ok' && answer.status !== 'duplicate') {
        return { ok: false, error: PORTFOLIO_SAVE_FAILED };
      }
      // One this page already showed isn't new: somebody took it away meanwhile (`gone`).
      const shown = new Set(seen ?? []);
      portfolioSaved = { added: toScan.filter((r) => !shown.has(r)).length, kept: answer.kept, gone: answer.gone, others: answer.others };
      // The commit already wrote the column; the shared update below only stamps `updated_at`.
      patch = {};
      // Repost-watch: hash the gallery post-write (cron-free, self-swallowing).
      if (refs.length > 0 && tr?.vendor_profile_id) {
        const vendorProfileId = tr.vendor_profile_id;
        after(() =>
          hashAndScanVendorImages({
            vendorProfileId,
            refs,
            surface: 'portfolio',
          }),
        );
      }
      break;
    }
    case 'portfolio_select': {
      // ✋ MOVE TO GROUP · DELETE ON MANY PORTFOLIO PHOTOS (owner 3 Dec 2026; DECISION_LOG "OWNER — PORTFOLIO DELETE /
      // MOVE RULE"). The gate ran first; Delete is the owner's and a Shop Manager's. The picked list is a wish:
      // `runPortfolioSelect` reads what THIS shop holds, keeps every photo filed into a client's event files, and
      // writes through the gallery's and the card maker's own paths.
      const r = await runPortfolioSelect(supabase, shopId, formData, { mayDelete: pageEditor?.ok === true && pageEditor.manages });
      if (!r.ok) return { ok: false, error: r.error };
      pickedAnswer = r.picked;
      // The writes are done; the shared update below only stamps `updated_at`.
      patch = {};
      break;
    }
    case 'gallery_videos': {
      // Featured videos (relocated · 2026-07-05). External URLs validated +
      // deduped + capped at 10 to match the DB cardinality CHECK — identical to
      // saveVendorProfile's gallery_video_links parse.
      const links = parseVideoLinks(formData.getAll('gallery_video_links'));
      patch = { gallery_video_links: links };
      // 🎬 Each link's optional Title (≤ 80, migration 20271334860034), POSTED paired with its link in the same order.
      // Keyed by the link as STORED (the parsed URL), so it can never land on another video. Only when the editor read
      // the titles (`gallery_video_titles_sent`): an editor that never saw them leaves them exactly as they are.
      if (formData.get('gallery_video_titles_sent') === '1') {
        const rawLinks = formData.getAll('gallery_video_links');
        const rawTitles = formData.getAll('gallery_video_title');
        const pairs: (readonly [string, string])[] = [];
        rawLinks.forEach((raw, i) => {
          const parsed = typeof raw === 'string' ? parseVideoLink(raw) : null;
          const t = rawTitles[i];
          if (parsed && typeof t === 'string') pairs.push([parsed.originalUrl, t]);
        });
        patch = { ...patch, gallery_video_titles: videoTitlesFor(links, pairs) };
      }
      break;
    }
    case 'portfolio_order': {
      // The section keys in the supplier's order, one form value each. Unknown words are dropped, never refused;
      // an empty list = the shipped order back (`lib/portfolio-section-order.ts`).
      patch = { portfolio_section_order: cleanPortfolioOrder(formData.getAll('section')) };
      break;
    }
    default:
      return { ok: false, error: 'That field can’t be edited here.' };
  }

  // Year change invalidates any admin DTI experience-verification — clear it in
  // the SAME patch when the value actually changed (flag-gated, mirrors
  // saveVendorProfile's experienceFields logic).
  if (runYearExperienceReset && vendorExperienceEnabled()) {
    const { data: prior } = await supabase
      .from('vendor_profiles')
      .select('in_business_since_year')
      .eq('vendor_profile_id', shopId)
      .maybeSingle();
    const priorYear =
      (prior as { in_business_since_year?: number | null } | null)?.in_business_since_year ?? null;
    if (priorYear !== newYear) {
      patch = { ...patch, experience_verified_at: null, experience_verified_by: null };
    }
  }

  // The shop's name is written by the server, once both questions above were asked (`resolveOwnedActiveShop` proved the
  // owner). Everything else goes through the owner's own session.
  const writer = field === 'business_name' ? createAdminClient() : supabase;
  const { error } = pageEditor?.ok
    ? await writeShopPage(supabase, pageEditor, patch)
    : await writer
        .from('vendor_profiles')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('vendor_profile_id', shopId);
  if (error) return { ok: false, error: shopSaveRefused(`updateVendorProfileField · ${field}`, error) };

  // ── A RENAMED SHOP RENAMES ITS BUSINESS ALAGA — OR IS NAMED INTO ONE ────────
  // Opening a shop wrote the business a `dependents` row named after the shop
  // as it was THEN; without this the event picker's "For ▾" and People keep the
  // old name forever. And a vendor sign-up's trigger opens an EMPTY shop that is
  // first named HERE — `ensureBusinessAlaga` writes that shop its record the
  // moment it has a name (2026-10-22), and renames an existing one. Best-effort
  // (never throws) — the rename above already succeeded and nothing here can
  // undo it. Owner = the authenticated caller, the same `user_id` the update was
  // keyed on.
  if (field === 'business_name') {
    const admin = createAdminClient();
    const { data: shopRow } = await admin
      .from('vendor_profiles')
      .select('vendor_profile_id')
      .eq('vendor_profile_id', shopId)
      .maybeSingle();
    await ensureBusinessAlaga(admin, {
      ownerUserId: user.id,
      vendorProfileId: (shopRow as { vendor_profile_id?: string | null } | null)?.vendor_profile_id,
      shopName: patch.business_name as string,
    });
  }

  // Best-effort geocode for a changed address (async, non-fatal — same contract
  // as saveVendorProfile). Admin-supplied coords aren't clobbered on a miss.
  if (geocodeAddress) {
    const geo = await geocodeNominatim(geocodeAddress);
    if (geo) {
      const admin = createAdminClient();
      await admin
        .from('vendor_profiles')
        .update({ hq_latitude: geo.latitude, hq_longitude: geo.longitude })
        .eq('vendor_profile_id', shopId);
    }
  }

  revalidateShopPage(shopId);
  revalidatePath('/vendor-dashboard/shop');
  // Your details · Your page · Your collections draw the same columns (step 5).
  revalidatePath('/vendor-dashboard/profile');
  revalidatePath('/vendor-dashboard/website');
  revalidatePath('/vendor-dashboard/collections');
  revalidatePath('/vendor-dashboard/profile');
  // 📂 Today's hero has an Upload door that saves Portfolio through here (Build 3 · integration): its hero re-reads
  // with this one render, never a second `router.refresh()` from the door.
  if (field === 'portfolio' || field === 'portfolio_select') revalidatePath('/vendor-dashboard');
  // A card's photos changed too: its maker and the shop's cards re-read with this render.
  if (field === 'portfolio_select') revalidatePath('/vendor-dashboard/services');
  // Gallery & media edits (portfolio / featured videos) also change the PUBLIC
  // microsite, so revalidate /v/[slug] + its bare-root alias — mirrors what the
  // full-form saveVendorProfile relied on via its /vendor-dashboard revalidate.
  if (GALLERY_MEDIA_FIELDS.has(field)) {
    const { data: slugRow } = await supabase
      .from('vendor_profiles')
      .select('business_slug')
      .eq('vendor_profile_id', shopId)
      .maybeSingle();
    const slug = (slugRow as { business_slug?: string | null } | null)?.business_slug;
    if (slug) {
      revalidatePath(`${shopPath(slug)}`);
      revalidatePath(`/${slug}`);
    }
  }
  if (pickedAnswer) return { ok: true, picked: pickedAnswer };
  return portfolioSaved ? { ok: true, portfolio: portfolioSaved } : { ok: true };
}

/**
 * Request-a-correction for a VERIFIED (identity-locked) shop (owner
 * 2026-07-02). Instead of editing one of the 8 locked identity fields, the
 * vendor files a vendor_correction_requests row ("change <field> from
 * <current> to <requested>"); an admin applies or declines it on
 * /admin/corrections. `(prevState, formData)` signature for useActionState —
 * returns a VALUE, never redirects, so the panel can toast in place.
 *
 * Defensive: a pre-migration database (missing table) returns a friendly
 * error instead of crashing.
 */
export type CorrectionRequestResult = { ok: true } | { ok: false; error: string };

export async function requestProfileCorrection(
  _prevState: CorrectionRequestResult | null,
  formData: FormData,
): Promise<CorrectionRequestResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };
  // 🔀 THE SHOP IS THE ACTIVE ONE (lib/active-shop.ts) — never "the shop whose owner I am": an account that
  // switched shops in the avatar sheet must save to the shop on screen. The owner and a Shop Manager ask; Marketing,
  // who edits the page, does not.
  const by = await resolveShopPageEditor(supabase, user.id);
  if (!by.ok) return { ok: false, error: by.error === SHOP_PAGE_NOT_YOURS ? CORRECTIONS_ARE_ASKED_BY : by.error };
  if (!by.manages) return { ok: false, error: CORRECTIONS_ARE_ASKED_BY };
  const shopId = by.vendorProfileId;

  const fieldKey = formData.get('field_key');
  if (!isLockedIdentityFieldKey(fieldKey)) {
    return { ok: false, error: 'That field can’t be corrected here.' };
  }
  const typed = nullIfBlank(formData.get('requested_value'));
  const note = nullIfBlank(formData.get('note'));
  // ✍️ A typed value that could never be applied is said here, while the box still holds it — not weeks later as a
  // declined request. The same three rules the inline boxes keep.
  let requestedValue = typed;
  if (typed && fieldKey === 'contact_phone') {
    const phone = parsePhPhone(typed);
    if (!phone.ok) return { ok: false, error: OPEN_SHOP_ERRORS.contactPhoneNotPh };
    requestedValue = phone.e164;
  }
  if (typed && fieldKey === 'contact_email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) {
    return { ok: false, error: 'Enter a valid email address.' };
  }
  if (typed && fieldKey === 'in_business_since_year' && parseInBusinessSince(typed, new Date().getFullYear()) === null) {
    return { ok: false, error: badSinceYear() };
  }
  if (!requestedValue && !note) {
    return { ok: false, error: 'Tell us what the value should be.' };
  }
  // 📏 A rename asked for past 50 could never be applied (owner 2026-11-06) — say so now, not after review.
  if (fieldKey === 'business_name' && shopNameTooLong(requestedValue)) {
    return { ok: false, error: SHOP_NAME_TOO_LONG };
  }
  // 🚫 …nor could a name carrying a claim word or an emoji (owner 2026-11-08) — refused now, not after review.
  if (fieldKey === 'business_name' && requestedValue) {
    const fair = await fairPresentationRefusal({ vendorProfileId: shopId, texts: [{ field: 'shop_name', value: requestedValue }] });
    if (fair) return { ok: false, error: fair };
  }

  // Own profile + a display snapshot of the current value for the admin queue.
  // The owner's own view opens for the owner alone; for a Shop Manager the server reads the gate's shop.
  const { data: profRow, error: profErr } = await (by.owned ? supabase : createAdminClient())
    // `vendor_profiles_self` (migration 20271217955839), never the table: the
    // projection below names `business_owner_name`, which is off
    // `authenticated`'s column allowlist, and PostgREST refuses the WHOLE query
    // over one denied column — so on the table every correction request would
    // fail with "Vendor profile not found".
    .from(by.owned ? 'vendor_profiles_self' : 'vendor_profiles')
    // ⚠ EVERY KEY IN `LOCKED_IDENTITY_FIELD_KEYS` MUST BE IN THIS SELECT. The
    // snapshot below reads `prof[fieldKey]`, so a key that is missing here
    // silently records `current_value = null` — the admin then reviews "change
    // <field> from (blank) to X" and cannot tell a genuinely empty field from
    // one this query forgot to fetch. `location_city` was missing from the day
    // it was added to the key list.
    .select(
      'vendor_profile_id,business_name,business_owner_name,hq_address,contact_phone,contact_email,services,in_business_since_year,logo_url,location_city,business_slug',
    )
    .eq('vendor_profile_id', shopId)
    .maybeSingle();
  if (profErr || !profRow) {
    return { ok: false, error: 'Supplier profile not found.' };
  }
  const prof = profRow as Record<string, unknown> & { vendor_profile_id: string };
  const rawCurrent = prof[fieldKey];
  const currentValue = Array.isArray(rawCurrent)
    ? rawCurrent.join(', ')
    : rawCurrent == null
      ? null
      : String(rawCurrent);

  // ── A HELD NAME ASKED FOR THROUGH A CORRECTION (owner 2026-11-06) ────────
  // Two doors land here: a verified shop's ordinary rename request, and "It's my business" on a refused My Shop
  // rename (`held-name-claim.tsx` — this action, not a second export: the server-action budget is full). Either way
  // an admin decides, so nothing is refused — but the admin must SEE that the name is held, so the request carries
  // the "It's my business" marker (and /admin/corrections shows the holder). A check we could not run adds nothing:
  // the admin queue asks again when it renders.
  let filedNote = note;
  if (fieldKey === 'business_name' && requestedValue) {
    const hold = await checkShopNameHold(createAdminClient(), requestedValue, { vendorProfileId: shopId });
    if (hold.state === 'held') filedNote = note ? `${ITS_MY_BUSINESS_NOTE}\n\n${note}` : ITS_MY_BUSINESS_NOTE;
  }

  const filed = await fileCorrectionRequest(supabase, by, {
    fieldKey,
    currentValue,
    requestedValue: requestedValue ? requestedValue.slice(0, 2000) : null,
    note: filedNote ? filedNote.slice(0, 1000) : null,
  });
  if (!filed) {
    // Pre-migration table-missing lands here too — friendly, non-technical.
    return {
      ok: false,
      error:
        'Your correction request couldn’t be filed right now — please try again shortly.',
    };
  }

  revalidatePath('/vendor-dashboard/shop');
  // Your details · Your page · Your collections draw the same columns (step 5).
  revalidatePath('/vendor-dashboard/profile');
  revalidatePath('/vendor-dashboard/website');
  revalidatePath('/vendor-dashboard/collections');
  revalidatePath('/vendor-dashboard/profile');
  return { ok: true };
}

/* ─── My Shop → Website editor ──────────────────────────────────────────── */

/**
 * The FREE microsite controls a vendor can edit inline in My Shop → Website.
 * (Pro controls — slug / hero photo / accent / featured editorials / pinned
 * review — are gated on tierCaps.premiumPage and land in a follow-up PR.)
 */
const INLINE_WEBSITE_FIELDS = new Set([
  'microsite_about',
  'microsite_sections',
  'microsite_featured_services',
  // PRO controls (gated on tierCaps.premiumPage — split from customWebsiteName 2026-11-04).
  // ⛔ 'business_slug' lived here until 2026-08-10. The shop address is chosen
  //    once at /open-shop and is PERMANENT on every tier (owner, twice).
  //    🔑 IT IS REFUSED HERE, AT THE ALLOWLIST — NOT AT THE TIER GATE BELOW.
  //    Removing it from PRO_WEBSITE_FIELDS alone would have handed the rename
  //    to Free, Verified and Solo instead of taking it away: this Set decides
  //    what may be edited at all, that one only decides who pays. The real
  //    boundary is the database trigger vendor_profiles_business_slug_immutable
  //    (20271124956492) — RLS lets a vendor PATCH this column directly.
  'microsite_hero_photo',
  'microsite_accent',
  'microsite_pinned_review',
  'microsite_featured_editorials',
  // ENTERPRISE control (gated on micrositeCan().isEnterprise).
  'microsite_videos',
]);

/** SOLO+-gated website fields — personalizing the page (tier ladder 2026-07-03).
 *  Free/Verified get the auto-composed page; Solo unlocks these. */
const SOLO_WEBSITE_FIELDS = new Set([
  'microsite_about',
  'microsite_sections',
  'microsite_featured_services',
  'microsite_accent',
]);

/** PRO-gated website fields — the premium PAGE controls. Until 2026-08-10 the
 *  custom slug was gated here too; the address is now permanent on every tier,
 *  so this cap no longer has anything to do with the website's NAME. */
const PRO_WEBSITE_FIELDS = new Set([
  'microsite_hero_photo',
  'microsite_pinned_review',
  'microsite_featured_editorials',
]);

/** ENTERPRISE-gated website fields — the "Flagship" 4th-tier differentiators
 *  (owner 2026-07-03). The video portfolio is Enterprise-only. */
const ENTERPRISE_WEBSITE_FIELDS = new Set(['microsite_videos']);

/**
 * Save one FREE microsite field from the My Shop → Website editor. Mirrors
 * updateVendorProfileField (no redirect — the panel stays mounted so the client
 * can toast), and additionally revalidates the public microsite so the change
 * shows immediately on /v/[slug] (and its bare-root alias).
 */
/**
 * ONE PAGE PART → its column patch, behind its plan gate. Shared by the one-field save
 * (`updateVendorWebsiteField`) and the one Apply (`applyVendorPageDraft`, step 5) so the two can never disagree about
 * what a part may hold or who may save it. Moved out of `updateVendorWebsiteField` unchanged (2026-10-14).
 */
function websiteFieldPatch(
  field: string,
  formData: FormData,
  ctx: {
    rowTyped: { tier_state?: string | null } | null;
    caps: ReturnType<typeof tierCaps>;
    currentServices: string[];
    portfolioKeys: string[];
  },
): { ok: true; patch: Record<string, unknown> } | { ok: false; error: string } {
  const { rowTyped, caps, currentServices, portfolioKeys } = ctx;
  // SOLO gate — personalizing the page (About / sections / featured services)
  // is a Solo+ benefit. Free/Verified are auto-composed. Server-side backstop.
  // 💳 Every plan gate below is asked through the ONE flag-aware question
  // (lib/vendor-feature-gate.ts): while VENDOR_TIER_FEATURE_GATE is off the
  // save goes through for every plan; while on, THIS is the final action where
  // the editor (try-first — every control renders) asks for the plan.
  if (
    SOLO_WEBSITE_FIELDS.has(field) &&
    vendorPaywallApplies(micrositeCan(rowTyped?.tier_state).canPersonalize)
  ) {
    return {
      ok: false,
      error: 'Personalizing your page is part of Supplier Plus. Pick a plan on the Plans page to save it.',
    };
  }

  // PRO gate — the premium customization controls reuse the same cap as the
  // custom slug (Pro/Enterprise). The UI hides them for lower tiers; this is
  // the server-side backstop.
  if (PRO_WEBSITE_FIELDS.has(field) && vendorPaywallApplies(caps.premiumPage)) {
    return { ok: false, error: 'This is part of every paid plan. Pick a plan on the Plans page to save it.' };
  }

  // ENTERPRISE gate — the video portfolio is a Flagship differentiator. UI hides
  // it below Enterprise; server-side backstop.
  if (
    ENTERPRISE_WEBSITE_FIELDS.has(field) &&
    vendorPaywallApplies(micrositeCan(rowTyped?.tier_state).isEnterprise)
  ) {
    return {
      ok: false,
      error: 'Video portfolio is part of every paid plan. Pick a plan on the Plans page to add films.',
    };
  }

  // Slug edits change the public path — revalidate BOTH the old and the new.

  let patch: Record<string, unknown> = {};
  switch (field) {
    case 'microsite_about': {
      const raw = nullIfBlank(formData.get('microsite_about'));
      patch = { microsite_about: raw ? raw.slice(0, MICROSITE_ABOUT_MAX) : null };
      break;
    }
    case 'microsite_sections': {
      // Only the toggleable keys are honored. A present checkbox = visible;
      // absent = hidden. Reviews are intentionally not toggleable.
      const sections: Record<string, boolean> = {};
      for (const s of MICROSITE_TOGGLEABLE_SECTIONS) {
        sections[s.key] = formData.get(`section_${s.key}`) === 'on';
      }
      patch = { microsite_sections: sections };
      break;
    }
    case 'microsite_featured_services': {
      const allowed = new Set(currentServices);
      const featured = formData
        .getAll('microsite_featured_services')
        .map(String)
        .filter((s) => allowed.has(s))
        .slice(0, MICROSITE_FEATURED_SERVICES_MAX);
      patch = { microsite_featured_service_ids: featured };
      break;
    }
    // ⛔ case 'business_slug' was removed 2026-08-10 — the address is chosen
    //    once and is permanent. Its careful four-namespace conflict check did
    //    not go to waste: the same `findSlugConflict` now runs on the
    //    /open-shop path, which is the only place an address is ever set.
    case 'microsite_hero_photo': {
      // Must be one of the vendor's own portfolio photos, or cleared.
      const raw = nullIfBlank(formData.get('microsite_hero_photo'));
      if (raw && !portfolioKeys.includes(raw)) {
        return { ok: false, error: 'Pick a photo from your portfolio.' };
      }
      patch = { microsite_hero_photo_key: raw };
      break;
    }
    case 'microsite_accent': {
      const raw = nullIfBlank(formData.get('microsite_accent'));
      if (raw && !isValidAccentKey(raw)) {
        return { ok: false, error: 'Pick an accent from the palette.' };
      }
      patch = { microsite_accent: raw };
      break;
    }
    case 'microsite_pinned_review': {
      // Store the chosen review_id (or clear). Both saves ask that it is one of this shop's reviews
      // (`pinnedReviewRefusal`), and the public render only pins one it fetched for this shop.
      const raw = nullIfBlank(formData.get('microsite_pinned_review'));
      patch = { microsite_pinned_review_id: raw ? raw.slice(0, 64) : null };
      break;
    }
    case 'microsite_featured_editorials': {
      // Up to 3 story event_ids to feature first in the public Editorials
      // section. The public render only surfaces ids that match one of THIS
      // vendor's published stories, so a stale/foreign id simply no-ops.
      const featured = formData
        .getAll('microsite_featured_editorials')
        .map(String)
        .filter(Boolean)
        .slice(0, MICROSITE_FEATURED_EDITORIALS_MAX);
      patch = { microsite_featured_editorial_ids: featured };
      break;
    }
    case 'microsite_videos': {
      // Enterprise "Films" portfolio — normalize each submitted value to a
      // canonical YouTube/Vimeo ref (owner-locked providers; Drive rejected),
      // serialize provider-prefixed, drop unrecognizable + cross-provider dupes,
      // cap the combined rack.
      const seen = new Set<string>();
      const stored: string[] = [];
      for (const v of formData.getAll('microsite_videos').map(String)) {
        const ref = parseVideoRef(v);
        if (!ref) continue;
        const key = serializeVideoRef(ref);
        if (seen.has(key)) continue;
        seen.add(key);
        stored.push(key);
        if (stored.length >= MICROSITE_VIDEOS_MAX) break;
      }
      patch = { microsite_video_ids: stored };
      break;
    }
    default:
      return { ok: false, error: 'That field can’t be edited here.' };
  }

  // E2 (2026-09-11) — the card-text integrity gate (owner 2026-07-23 chat;
  // 2026-07-27 card text: "no placing of contact information or anything to
  // bypass our app") already runs on chat and on service-card text; it never
  // ran on the shop's own About paragraph. Wired here with the same
  // wording/refusal UX `findVendorTextViolation` already gives
  // services/packages. Scoped to `microsite_about` only — this action also
  // saves sections, featured picks, accent, hero photo and video refs, none
  // of which are free-text a vendor could hide a phone number in.
  if (field === 'microsite_about') {
    const viol = findVendorTextViolation([
      { field: 'About', value: (patch as { microsite_about?: string | null }).microsite_about },
    ]);
    if (viol) return { ok: false, error: viol };
  }

  return { ok: true, patch };
}

/**
 * 🚫 FAIR PRESENTATION ON ABOUT (owner 2026-11-08 — "the same check on shop name, tagline, package names and About"):
 * the claim words (disguised forms too), rank forms, a claim of standing with Setnayan, and contact details. No emoji
 * check — the emoji ruling leaves About out. Asked by BOTH About doors (the one-field save and the page's Apply), after
 * the part's own patch and before the write. Only when the patch carries About text.
 */
async function aboutFairRefusal(shopId: string, patch: Record<string, unknown>): Promise<string | null> {
  const about = patch.microsite_about;
  if (typeof about !== 'string' || about.trim().length === 0) return null;
  return fairPresentationRefusal({ vendorProfileId: shopId, texts: [{ field: 'about', value: about }] });
}

/** The pinned review is one of the shop's own. Asked by both saves, only when the patch pins one. */
async function pinnedReviewRefusal(
  supabase: Awaited<ReturnType<typeof createClient>>,
  shopId: string,
  patch: Record<string, unknown>,
): Promise<string | null> {
  const id = patch.microsite_pinned_review_id;
  if (typeof id !== 'string') return null;
  const { data } = await supabase.from('vendor_reviews').select('review_id').eq('review_id', id).eq('vendor_profile_id', shopId).maybeSingle();
  return data ? null : 'Pick one of your own reviews.';
}

export async function updateVendorWebsiteField(
  _prevState: FieldSaveResult | null,
  formData: FormData,
): Promise<FieldSaveResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };
  // 🔀 The active shop, for its owner, a Shop Manager or Marketing (`lib/shop-page-edit.server.ts`).
  const editor = await resolveShopPageEditor(supabase, user.id, formData.get(DRAWN_FOR_SHOP));
  if (!editor.ok) return { ok: false, error: editor.error };
  const shopId = editor.vendorProfileId;

  const field = String(formData.get('field') ?? '');
  if (!INLINE_WEBSITE_FIELDS.has(field)) {
    return { ok: false, error: 'That field can’t be edited here.' };
  }

  // One read, reused below: current services (constrain featured picks to owned
  // leaves), portfolio keys (constrain hero photo), slug (revalidation), tier
  // (Pro gate).
  const { data: row, error: rowError } = await supabase
    .from('vendor_profiles')
    .select('vendor_profile_id, business_slug, services, portfolio_r2_keys, tier_state')
    .eq('vendor_profile_id', shopId)
    .maybeSingle();
  // ⚠ CHECK THIS ERROR — it now decides the self-exclusion below. Supabase
  // resolves `{ error }` rather than throwing, so an unchecked failure leaves
  // `vendor_profile_id` null and the availability probe then sees the vendor's
  // OWN row as somebody else's: a Pro vendor re-saving the address they already
  // hold is told it belongs to another business.
  if (rowError) {
    return { ok: false, error: 'We couldn’t load your shop just now. Please try again.' };
  }
  const rowTyped = row as
    | {
        vendor_profile_id?: string | null;
        business_slug?: string | null;
        services?: string[] | null;
        portfolio_r2_keys?: string[] | null;
        tier_state?: string | null;
      }
    | null;
  const currentServices = (rowTyped?.services ?? []) as string[];
  const currentSlug = rowTyped?.business_slug ?? null;
  const portfolioKeys = (rowTyped?.portfolio_r2_keys ?? []) as string[];
  const caps = tierCaps(asVendorTier(rowTyped?.tier_state));

  const part = websiteFieldPatch(field, formData, { rowTyped, caps, currentServices, portfolioKeys });
  if (!part.ok) return part;
  const patch = part.patch;
  {
    const fair = await aboutFairRefusal(shopId, patch);
    if (fair) return { ok: false, error: fair };
    const pin = await pinnedReviewRefusal(supabase, shopId, patch);
    if (pin) return { ok: false, error: pin };
  }

  const { error } = await writeShopPage(supabase, editor, patch);
  if (error) {
    // Surface the common slug-collision case with friendly copy.
    return { ok: false, error: shopSaveRefused(`updateVendorWebsiteField · ${field}`, error) };
  }

  revalidateShopPage(shopId);
  revalidatePath('/vendor-dashboard/shop');
  // Your details · Your page · Your collections draw the same columns (step 5).
  revalidatePath('/vendor-dashboard/profile');
  revalidatePath('/vendor-dashboard/website');
  revalidatePath('/vendor-dashboard/collections');
  // One public path now, not two: the address cannot move, so there is no old
  // one to also revalidate.
  if (currentSlug) {
    revalidatePath(`${shopPath(currentSlug)}`);
    revalidatePath(`/${currentSlug}`);
  }
  return { ok: true };
}

/**
 * YOUR PAGE › Apply — publish the supplier's whole page draft in ONE write (simpler supplier dashboard step 5,
 * 2026-10-14; `lib/supplier-page-draft.ts` builds the form).
 *
 * 🔑 THE SAME RULES AS THE ONE-FIELD SAVE, BY CONSTRUCTION. Each part goes through `websiteFieldPatch` — the
 * allowlist, the Solo / Pro / Enterprise asks, the owned-photo and owned-service checks, the About text gate — and
 * only then are the patches merged into ONE update. One read, one write, whatever the number of parts.
 *
 * 🔑 ALL OR NOTHING. If any part is refused (a plan the shop does not have, a photo that is not theirs), NOTHING is
 * applied and the refusal names that part — a page published half-way is a page nobody chose.
 */
export async function applyVendorPageDraft(
  _prevState: FieldSaveResult | null,
  formData: FormData,
): Promise<FieldSaveResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: 'Please sign in again.' };
  // 🔀 The active shop, for its owner, a Shop Manager or Marketing (`lib/shop-page-edit.server.ts`).
  const editor = await resolveShopPageEditor(supabase, user.id, formData.get(DRAWN_FOR_SHOP));
  if (!editor.ok) return { ok: false, error: editor.error };
  const shopId = editor.vendorProfileId;

  const fields = [...new Set(formData.getAll('field').map(String))];
  if (fields.length === 0) return { ok: false, error: 'Nothing to apply — your page already shows this.' };
  if (fields.length > INLINE_WEBSITE_FIELDS.size || fields.some((f) => !INLINE_WEBSITE_FIELDS.has(f))) {
    return { ok: false, error: 'That part can’t be changed here.' };
  }

  const { data: row, error: rowError } = await supabase
    .from('vendor_profiles')
    .select('vendor_profile_id, business_slug, services, portfolio_r2_keys, tier_state')
    .eq('vendor_profile_id', shopId)
    .maybeSingle();
  if (rowError || !row) {
    return { ok: false, error: 'We couldn’t load your shop just now. Nothing was changed — please try again.' };
  }
  const rowTyped = row as {
    vendor_profile_id?: string | null;
    business_slug?: string | null;
    services?: string[] | null;
    portfolio_r2_keys?: string[] | null;
    tier_state?: string | null;
  };
  const ctx = {
    rowTyped,
    caps: tierCaps(asVendorTier(rowTyped.tier_state)),
    currentServices: (rowTyped.services ?? []) as string[],
    portfolioKeys: (rowTyped.portfolio_r2_keys ?? []) as string[],
  };

  let patch: Record<string, unknown> = {};
  for (const field of fields) {
    const part = websiteFieldPatch(field, formData, ctx);
    if (!part.ok) return { ok: false, error: `Nothing was applied. ${part.error}` };
    patch = { ...patch, ...part.patch };
  }
  {
    const fair = await aboutFairRefusal(shopId, patch);
    if (fair) return { ok: false, error: `Nothing was applied. ${fair}` };
    const pin = await pinnedReviewRefusal(supabase, shopId, patch);
    if (pin) return { ok: false, error: `Nothing was applied. ${pin}` };
  }

  const { error } = await writeShopPage(supabase, editor, patch);
  if (error) return { ok: false, error: 'Your page could not be updated just now. Nothing was changed — please try again.' };

  revalidateShopPage(shopId);
  revalidatePath('/vendor-dashboard/website');
  revalidatePath('/vendor-dashboard/collections');
  revalidatePath('/vendor-dashboard/shop');
  if (rowTyped.business_slug) {
    revalidatePath(`${shopPath(rowTyped.business_slug)}`);
    revalidatePath(`/${rowTyped.business_slug}`);
  }
  return { ok: true };
}

const NOT_SAVED = 'That did not save. Nothing was changed. Please try again.';

/**
 * Save the shop's precise founding DATE (`in_business_since_date`, migration 20270805100000) — drives the exact
 * business monthsary/anniversary day. Blank clears it. It answers a refusal in words, which its form says in place; no
 * answer means it was saved.
 */
export async function updateBusinessStartDate(formData: FormData): Promise<void | { status: 'error'; message: string }> {
  const refuse = (message: string) => ({ status: 'error' as const, message });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return refuse('Please sign in again.');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  if (!profile) return refuse(NOT_SAVED);

  const raw = String(formData.get('in_business_since_date') ?? '').trim();
  // A full ISO date, or blank to clear.
  if (raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return refuse('Pick a full date, or leave it blank.');
  const value = raw || null;
  // A start date still to come is not one. (Tomorrow in UTC is allowed for: the shop's own today may be ahead of the
  // server's.)
  if (value && value > new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) return refuse('Pick today or an earlier date.');

  const where = { vendorProfileId: profile.vendor_profile_id, clearing: value === null };
  try {
    // The row comes back, so a write that matched nothing is not answered as saved.
    const { data, error } = await supabase
      .from('vendor_profiles')
      .update({ in_business_since_date: value })
      .eq('vendor_profile_id', profile.vendor_profile_id)
      .select('vendor_profile_id');
    if (error || !data?.length) {
      logQueryError('updateBusinessStartDate', error ?? new Error('no row was saved'), where);
      return refuse(NOT_SAVED);
    }
  } catch (err) {
    logQueryError('updateBusinessStartDate', err, where);
    return refuse(NOT_SAVED);
  }
  revalidateShopPage(profile.vendor_profile_id);
  revalidatePath('/vendor-dashboard/shop');
  // Your details · Your page · Your collections draw the same columns (step 5).
  revalidatePath('/vendor-dashboard/profile');
  revalidatePath('/vendor-dashboard/website');
  revalidatePath('/vendor-dashboard/collections');
  revalidatePath('/vendor-dashboard');
}
