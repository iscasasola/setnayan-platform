'use server';

/**
 * Server actions for the vendor-side Moodboard Library — the supplier surface
 * for putting their own photographs in front of couples.
 *
 * ── WHAT MB11 CHANGED (2026-09-04) AND WHY ──────────────────────────────────
 * This page shipped in May 2026 and HAS NEVER BEEN USED. Three locks kept it
 * shut, and all three are opened here, each with the safeguard that was never
 * optional:
 *
 *  1. THE TRADE GATE was `services.includes('reception_decor')` — one service
 *     key, which excluded gown designers, florists, cake makers and rental
 *     houses, i.e. the exact trades whose photographs a couple wants. It now
 *     derives from MB10's slot→trade map (lib/moodboard-gallery.ts).
 *
 *  2. THE PAGE AND THIS FILE DISAGREED ABOUT WHO MAY BE HERE. The page asked
 *     "do you own a shop"; `requireVendor` asked `users.account_type`. The page
 *     rendered and the save threw. One predicate now —
 *     `resolveMoodboardLibraryAccess` — imported by both.
 *
 *  3. THE PUBLIC BUCKET HAD NO SAFEGUARDS AT ALL. Every upload through this
 *     action now, in this order:
 *       · captures a RIGHTS WARRANTY (rights_warranted_at +
 *         rights_warranty_version — MB10 landed the columns for this);
 *       · is WATERMARKED ON THE SERVER (lib/watermark-server.ts). It used to
 *         be watermarked in the browser only, which is a request, not a rule;
 *       · is SCREENED for a QR code, the shop's own contact details and the
 *         shop's own logo, and is REFUSED with a message naming what was found
 *         (lib/moodboard-gallery-screen.server.ts);
 *       · is fed to the CROSS-VENDOR THEFT SCAN (hashAndScanVendorImages) —
 *         this was the one publicly-readable bucket without one;
 *       · counts against a per-tier BACK-CATALOGUE QUOTA, which never counts a
 *         photo from a celebration the shop was actually booked on.
 *
 * ⚠ THE ORDER IS LOAD-BEARING. The screen runs on the ORIGINAL bytes (a QR
 * still decodes after watermarking, but the model reads the un-marked picture
 * more reliably) and the hash is taken from the WATERMARKED bytes — the ones
 * actually stored, so the theft scan is comparing what the public can see.
 *
 * What vendors still cannot do here (admin-only): approve their own uploads,
 * or touch another shop's rows. Auth is enforced at TWO layers — this action's
 * precondition, and RLS on moodboard_library_assets + storage.objects.
 */

import { stylistAssetObjectKey } from '@/lib/moodboard-library-key';
import { revalidatePath } from 'next/cache';
import { randomUUID } from 'node:crypto';
import { createClient } from '@/lib/supabase/server';
import { CREW_DAY_NOT_GIVEN } from '@/lib/crew-days';
import { onlyMyCrewDays } from '@/lib/crew-days.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { parseStoredAsset } from '@/lib/uploads';
import { R2_BUCKETS, r2GetBytes } from '@/lib/r2';
import { hashAndScanVendorImages } from '@/lib/vendor-image-repost-watch';
import {
  getEditorialEligibility,
  type ImportableEditorialRow,
} from '@/lib/editorial-vendor-media';
import { tierCaps } from '@/lib/vendor-tier-caps';
import { watermarkImageBytes, markVariantForSource } from '@/lib/watermark-server';
import { shopLogoMarkPng } from '@/lib/photo-mark-server';
import { shopMarkFacts } from '@/lib/supplier-mark-spec.server';
import { screenGalleryImage } from '@/lib/moodboard-gallery-screen.server';
import {
  resolveMoodboardLibraryAccess,
  MOODBOARD_LIBRARY_DENIAL,
} from '@/lib/moodboard-library-access';
import {
  backCatalogueQuotaVerdict,
  slotUploadVerdict,
  libraryUploadVerdict,
  libraryPartLabel,
  RIGHTS_WARRANTY_VERSION,
  type GalleryUploadMode,
} from '@/lib/moodboard-gallery-upload';
import { SUPPLIER_GALLERY_ASSET_TYPE } from '@/lib/moodboard-gallery';
import { getInspirationParts } from '@/lib/inspiration-parts-db';
import type { VendorProfileRow } from '@/lib/vendor-profile';
import type { ColorRangeMap } from '@/app/admin/moodboard-library/_components/color-range-manipulator';
import { logQueryError } from '@/lib/supabase/error-detect';
import { fetchShopLogoBytes, readShopOwnPhotoBytes } from '@/lib/shop-own-photos.server';
import { autoColourRanges } from '@/lib/extract-palette.server';
import { cardLabel, readShopCards, verifyCardForPart } from '@/lib/inspiration-card-link.server';
import { isFromAlbumPageRef } from '@/lib/put-photo-on-my-page';
import { safeFetchImageBytes } from '@/lib/safe-image-fetch';
import { bucketForPrefix } from '@/lib/bucket-routing';

const BUCKET = 'moodboard-library';

/** The three Setnayan-template asset types the stylist surface has always had,
 *  plus MB10's supplier-gallery type. */
const LEGACY_ASSET_TYPES = ['venue_scene', 'figure_attire', 'florals'] as const;

/**
 * ONE gate, shared with the page. Throws with the same sentence the page would
 * have shown, so an account that somehow reaches the action without the page
 * gets a reason rather than "vendor only".
 */
async function requireLibraryAccess(): Promise<{
  userId: string;
  profile: VendorProfileRow;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const access = await resolveMoodboardLibraryAccess(supabase, user?.id);
  if (!access.allowed) throw new Error(MOODBOARD_LIBRARY_DENIAL[access.reason]);
  return { userId: user!.id, profile: access.profile };
}

/** The shop's tier, read straight off its own row. Unknown → the free ladder. */
async function fetchShopTier(
  admin: ReturnType<typeof createAdminClient>,
  vendorProfileId: string,
): Promise<string | null> {
  const { data } = await admin
    .from('vendor_profiles')
    .select('tier_state')
    .eq('vendor_profile_id', vendorProfileId)
    .maybeSingle();
  return (data as { tier_state?: string | null } | null)?.tier_state ?? null;
}

/**
 * How many BACK-CATALOGUE gallery photos this shop already holds IN ONE
 * CATEGORY (MB19 — the quota is per category, not per account).
 *
 * 🔑 THREE PREDICATES NARROW THIS QUERY, EACH LOAD-BEARING ON ITS OWN:
 *   · `source_event_id IS NULL` — a photo delivered on a celebration the shop
 *     was booked on carries the event id and is not in this count at any
 *     tier or category — see lib/moodboard-gallery-upload.ts for why
 *     rationing that would be the wrong shape of gate.
 *   · `retired_at IS NULL` — retired rows are excluded so retiring one
 *     genuinely frees a slot.
 *   · `asset_subtype = slot` — the category itself. Drop this filter and the
 *     quota silently reverts to account-wide, which is the exact regression
 *     this session exists to fix.
 */
/*
 * 🛑 RETURNS `null` WHEN THE COUNT COULD NOT BE READ — it used to return 0.
 *
 * This is not a display value. It is the USED side of a quota gate, and 0 means
 * "this supplier has used none of their cap". So a failed read did not show a
 * wrong number; it silently RAISED THE CAP and let the upload through. The
 * query did not even destructure `error`, so nothing could tell.
 *
 * ⚠ A gate is the one place a soft failure must fail CLOSED. Everywhere else
 * today the honest answer was to decline to say; here the honest answer is to
 * decline to allow — an upload refused with a reason costs the supplier a
 * retry, and a cap silently lifted costs whatever the cap exists to protect.
 */
async function countBackCatalogue(
  admin: ReturnType<typeof createAdminClient>,
  vendorProfileId: string,
  slot: string,
): Promise<number | null> {
  const { count, error } = await admin
    .from('moodboard_library_assets')
    .select('asset_id', { count: 'exact', head: true })
    .eq('vendor_profile_id', vendorProfileId)
    .eq('asset_type', SUPPLIER_GALLERY_ASSET_TYPE)
    .eq('asset_subtype', slot)
    .is('source_event_id', null)
    .is('retired_at', null);
  if (error) {
    logQueryError('moodboardLibrary.countBackCatalogue', error, {
      vendorProfileId,
      slot,
    });
    return null;
  }
  return count ?? 0;
}

/**
 * 🔗🖼 POOL PHOTOS OFFERED FROM A MOOD BOARD SUGGESTION, in one category (owner 2026-10-30, "CONNECTED FOUR WAYS").
 *
 * A suggestion's pool copy carries the event it was suggested on (`source_event_id`) — so `countBackCatalogue`,
 * correctly, does not see it. But the photo itself is the shop's OWN archive photo (a file off its phone or a photo
 * off its own page / cards — never an event-album photo, see `importSuggestionToGallery`), offered on an event; it was
 * not delivered there. Left uncounted, every suggestion would be a door around the per-category quota. So the quota
 * is back-catalogue + these, and a failed read is `null` (fail CLOSED), exactly as above.
 */
async function countSuggestionPool(
  admin: ReturnType<typeof createAdminClient>,
  vendorProfileId: string,
  slot: string,
): Promise<number | null> {
  const { count, error } = await admin
    .from('moodboard_library_assets')
    .select('asset_id', { count: 'exact', head: true })
    .eq('vendor_profile_id', vendorProfileId)
    .eq('asset_type', SUPPLIER_GALLERY_ASSET_TYPE)
    .eq('asset_subtype', slot)
    .not('source_suggestion_id', 'is', null)
    .is('retired_at', null);
  if (error) {
    logQueryError('moodboardLibrary.countSuggestionPool', error, { vendorProfileId, slot });
    return null;
  }
  return count ?? 0;
}

/** The quota's USED side: back-catalogue + suggestion pool copies. `null` when either could not be read. */
async function countQuotaUsed(
  admin: ReturnType<typeof createAdminClient>,
  vendorProfileId: string,
  slot: string,
): Promise<number | null> {
  const [backCatalogue, fromSuggestions] = await Promise.all([
    countBackCatalogue(admin, vendorProfileId, slot),
    countSuggestionPool(admin, vendorProfileId, slot),
  ]);
  return backCatalogue === null || fromSuggestions === null ? null : backCatalogue + fromSuggestions;
}

/**
 * Watermark → screen → store → hash. The single place bytes become a library
 * asset, shared by the file upload and the editorial import so neither can
 * skip a step the other runs.
 *
 * Throws (with a vendor-readable sentence) when the screen refuses. Cleans up
 * the stored object if the row insert then fails.
 */
async function storeScreenedAsset(args: {
  admin: ReturnType<typeof createAdminClient>;
  userId: string;
  profile: VendorProfileRow;
  bytes: Uint8Array;
  contentType: string | null;
  row: {
    asset_type: string;
    asset_subtype: string | null;
    label: string;
    source: string;
    source_event_id: string | null;
    /** 🔗 The shop's own service card this photo belongs to — ALREADY checked by `verifyCardForPart`. */
    vendor_service_id?: string | null;
    /** 🔗 The Mood Board suggestion this pool copy was offered from (`importSuggestionToGallery` only). */
    source_suggestion_id?: string | null;
    /** 🏷 The Files photo this tag was made from (`importEventFileToGallery` only — migration 20271345380761). */
    event_file_id?: string | null;
  };
}): Promise<{ assetId: string; textScreen: 'ran' | 'unavailable'; colorRanges: ColorRangeMap }> {
  // ⚠ THE SHOP IS STAMPED ON GALLERY ROWS ONLY, AND THAT IS NOT AN OVERSIGHT.
  // MB10's shape CHECK REQUIRES `vendor_profile_id` on a 'supplier_gallery'
  // row — it is the credit the couple reads. The three Setnayan-template types
  // (venue_scene / figure_attire / florals) have carried NULL since May 2026,
  // and stamping the shop onto them would silently change a DELETE: that FK is
  // ON DELETE CASCADE, so a shop closing its account would take its
  // shared-library photos with it, and `event_inspiration_assets
  // .library_asset_id` cascades in turn — deleting the tile off every couple's
  // board that had picked it. That is a real behaviour change to a path MB11
  // was not asked to touch, so it is left alone.

  const { admin, userId, profile } = args;
  const isGalleryRow = args.row.asset_type === SUPPLIER_GALLERY_ASSET_TYPE;

  // 1 · SCREEN THE ORIGINAL. A QR code, the shop's own contact details, or the
  //     shop's own logo REFUSES the upload — and the message names what was
  //     found so the vendor can fix it and resubmit in a minute. Never a silent
  //     drop, never a ban.
  const logoBytes = await fetchLogoBytes(profile.logo_url);
  const screen = await screenGalleryImage({
    bytes: args.bytes,
    profile: {
      business_name: profile.business_name,
      contact_phone: profile.contact_phone,
      contact_email: profile.contact_email,
      website: profile.website,
    },
    logoBytes,
  });
  if (screen.blocked) throw new Error(screen.message);

  // 2 · WATERMARK, on the server, on the authoritative bytes.
  //
  // ⚠ ONE MODULE, SHARED WITH MB9. The mood-board render pool and this supplier
  // upload are the two publicly-readable pools, and both marks now come from
  // lib/watermark-server.ts. It normalises to JPEG deliberately (its docblock
  // says why: one format out means one extension, one content type and one set
  // of bytes to assert on), so `args.contentType` decides nothing here — a PNG
  // or WebP upload lands as a marked JPEG like everything else.
  //
  // 🔑 WHICH MARK IS DECIDED BY THE ROW, NOT BY THE ENTRY POINT (MB20). A file
  // off the shop's own machine has no celebration behind it and gets the
  // `WWW.SETNAYAN.COM` stamp; a photo imported from a celebration Setnayan
  // actually ran carries `source_event_id` and gets the discreet seal instead.
  // Reading the COLUMN rather than branching on the caller is what keeps the
  // two upload routes from drifting apart — the same predicate that decides
  // the back-catalogue quota decides the mark.
  //
  // 🔏 2026-11-04 — the shop's OWN mark (Seal and plate) replaces the stamp on
  // its uploads: Setnayan only, or Setnayan Verified + shop + address + logo
  // coin, read from the shop's row here on the server, never from the client.
  // The service role inline: the renewal date that decides Verified is not readable by a signed-in session.
  const shopMark = await shopMarkFacts(createAdminClient(), profile.vendor_profile_id);
  const ghost = shopMark.spec.hasLogo && logoBytes ? await shopLogoMarkPng(logoBytes, shopMark.logoRef) : null;
  const supplierMark = { spec: { ...shopMark.spec, hasLogo: ghost !== null }, logoPng: ghost };
  const marked = await watermarkImageBytes(
    args.bytes,
    markVariantForSource(args.row.source_event_id),
    supplierMark,
  );
  const ext = 'jpg';

  // Vendor uploads land under their own user-id prefix so the storage RLS
  // policy can scope writes by `name LIKE auth.uid()::text || '/%'`.
  const objectKey = `${userId}/${randomUUID()}.${ext}`;
  const storagePath = `${BUCKET}/${objectKey}`;

  const { error: upErr } = await admin.storage
    .from(BUCKET)
    .upload(objectKey, marked.bytes, {
      contentType: marked.contentType,
      upsert: false,
    });
  if (upErr) throw new Error(`upload failed: ${upErr.message}`);

  const { data: row, error: insErr } = await admin
    .from('moodboard_library_assets')
    .insert({
      ...args.row,
      storage_path: storagePath,
      uploaded_by: userId,
      vendor_profile_id: isGalleryRow ? profile.vendor_profile_id : null,
      rights_warranted_at: new Date().toISOString(),
      rights_warranty_version: RIGHTS_WARRANTY_VERSION,
      // 🔑 MB21 — THE FLAG IS WRITTEN IN THE SAME STATEMENT AS THE ROW. A
      // second UPDATE after the insert is a second thing that can fail, and
      // its failure mode is the worst one available here: a questionable photo
      // sitting in the admin queue looking spotless. NULL when the screen was
      // clean, so `screen_findings IS NOT NULL` IS the queue.
      screen_findings: screen.findings,
    })
    .select('asset_id')
    .single();

  if (insErr) {
    await admin.storage.from(BUCKET).remove([objectKey]);
    throw new Error(`db insert failed: ${insErr.message}`);
  }

  // 2b · 🌱🖼 THE PHOTO'S OWN COLOURS, TAGGED FOR IT (2026-10-19). The couple's gallery needs sampled colours to
  //     save a photo onto a board, and suppliers do not tag them — an approved photo with none was invisible. Read
  //     from the ORIGINAL pixels (the mark is not the photo's colour) by the shipped extractor's own bucketing,
  //     labelled "Auto" so a person adjusting them in the tagger can tell. Best-effort: a failed read or write leaves
  //     the photo untagged, which the gallery still shows (`shapeGalleryPage`) and the pick reads at save time.
  let colorRanges: ColorRangeMap = {};
  if (isGalleryRow) {
    colorRanges = await autoColourRanges(args.bytes);
    const rangeRows = Object.values(colorRanges).map((r) => ({
      asset_id: row.asset_id as string,
      slot_id: r.slotId,
      sampled_hex: r.sampledHex,
      tolerance_de: r.toleranceDe,
      region_label: r.regionLabel ?? null,
    }));
    if (rangeRows.length > 0) {
      const { error: rangeErr } = await admin.from('moodboard_asset_color_ranges').insert(rangeRows);
      if (rangeErr) {
        logQueryError('moodboardLibrary.autoColourRanges', rangeErr, { assetId: row.asset_id }, 'graceful_degrade');
        colorRanges = {};
      }
    }
  }

  // 3 · THE THEFT SCAN, on the bytes we actually stored. Best-effort by
  //     contract (it swallows its own failures) — an un-hashed image is
  //     re-attempted by the admin "Rescan all" backfill, and a hashing hiccup
  //     must never lose a vendor's upload.
  await hashAndScanVendorImages({
    vendorProfileId: profile.vendor_profile_id,
    refs: [storagePath],
    surface: 'moodboard_library',
    bytesByRef: { [storagePath]: marked.bytes },
  });

  return { assetId: row.asset_id as string, textScreen: screen.textScreen, colorRanges };
}

/** The shop's own logo bytes, or null when it has no logo on file (`fetchShopLogoBytes`, shared with event suggestions). */
async function fetchLogoBytes(logoUrl: string | null): Promise<Uint8Array | null> {
  return fetchShopLogoBytes(logoUrl);
}

/**
 * The bytes of one of the shop's OWN photos (its page gallery or a service card), for the library's "From your
 * shop's photos". 🛑 The ref must be in the list `shopOwnPhotoRefs` reads NOW, under the supplier's own session — a
 * ref the browser made up (another shop's key, any URL) is refused before anything is fetched. A list that could not
 * be read refuses too: we cannot prove the photo is theirs.
 */
async function readShopOwnPhoto(
  profile: VendorProfileRow,
  ref: string,
): Promise<{ bytes: Uint8Array; contentType: string | null }> {
  return readShopOwnPhotoBytes(await createClient(), profile, ref);
}

/**
 * The upload's answer. 🔑 A REFUSAL IS RETURNED, NEVER THROWN (2026-11-05).
 * A server action that throws has its message REPLACED in a production build
 * ("An error occurred in the Server Components render…"), so every sentence
 * below written for the supplier — wrong trade, quota full, confirm the rights,
 * the screen's own reason — reached them in dev and never in production.
 */
export type UploadStylistAssetResult =
  | { ok: true; assetId: string; textScreen: 'ran' | 'unavailable'; colorRanges: ColorRangeMap }
  | { ok: false; error: string };

/** Internal storage/DB faults are not the supplier's to read; every gate's own sentence is. */
const UPLOAD_FAULT_PREFIXES = ['upload failed:', 'db insert failed:'];
function uploadRefusal(err: unknown): { ok: false; error: string } {
  const message = err instanceof Error ? err.message : '';
  if (!message || UPLOAD_FAULT_PREFIXES.some((p) => message.startsWith(p))) {
    console.error('[moodboard-library] uploadStylistAsset failed', err);
    return { ok: false, error: 'We couldn’t save that photo just now — please try again in a moment.' };
  }
  return { ok: false, error: message };
}

export async function uploadStylistAsset(formData: FormData): Promise<UploadStylistAssetResult> {
  try {
    return { ok: true, ...(await uploadStylistAssetOrThrow(formData)) };
  } catch (err) {
    return uploadRefusal(err);
  }
}

/**
 * 🧰 THE NAME OF AN UNLABELLED INSPIRATION PHOTO (cut 4, owner-approved 2026-11-14: "Label optional, filled from the
 * linked service card"). The linked card's name as couples see it (`cardLabel`); with no card, or an unreadable one,
 * the part's own name; never empty. Not a pure helper: it reads the shop's own cards (the same read the card check uses).
 */
async function inspirationLabelFallback(
  admin: ReturnType<typeof createAdminClient>,
  vendorProfileId: string,
  vendorServiceId: string | null,
  partLabel: string | null,
): Promise<string> {
  if (vendorServiceId) {
    const card = (await readShopCards(admin, vendorProfileId))?.find((c) => c.vendor_service_id === vendorServiceId);
    if (card) return cardLabel(card);
  }
  return partLabel ?? 'Inspiration';
}

/** The upload itself — every gate THROWS its sentence; `uploadStylistAsset` above turns that into a result. */
async function uploadStylistAssetOrThrow(
  formData: FormData,
): Promise<{ assetId: string; textScreen: 'ran' | 'unavailable'; colorRanges: ColorRangeMap }> {
  const { userId, profile } = await requireLibraryAccess();
  const admin = createAdminClient();

  const picked = formData.get('file');
  const file = picked instanceof File && picked.size > 0 ? picked : null;
  // 🌱🖼 OR ONE OF THE SHOP'S OWN PHOTOS (owner 2026-10-19, "add from the shop's own gallery photos as well as
  // upload"): the same form, the same gates below, only the bytes come from the shop's page / service cards instead
  // of the supplier's machine. The ref is checked against the shop's OWN list, read here — never trusted as sent.
  const shopPhotoRef = String(formData.get('shopPhotoRef') ?? '').trim() || null;
  // 🧰 OPTIONAL on an inspiration photo (cut 4, owner-approved 2026-11-14): left empty, it is named after the linked
  // service card (else the part) once the card is verified below. Still required on the other asset types.
  let label = String(formData.get('label') ?? '').trim();
  const assetType = String(formData.get('assetType') ?? '');
  const assetSubtype = String(formData.get('assetSubtype') ?? '').trim() || null;
  const rightsWarranted = String(formData.get('rightsWarranted') ?? '') === '1';
  // 🔗 "Which of your services is this?" (owner 2026-10-30) — optional; re-checked against the shop's OWN cards below.
  const requestedCard = String(formData.get('vendorServiceId') ?? '').trim() || null;

  if (!file && !shopPhotoRef) throw new Error('Pick a photo — a file, or one from your shop.');
  if (file && shopPhotoRef) throw new Error('Pick one photo at a time.');
  if (!label && assetType !== SUPPLIER_GALLERY_ASSET_TYPE) throw new Error('label required');
  if (shopPhotoRef && assetType !== SUPPLIER_GALLERY_ASSET_TYPE) {
    throw new Error('Photos from your shop go to the clients’ inspiration library.');
  }

  const isGallery = assetType === SUPPLIER_GALLERY_ASSET_TYPE;
  if (!isGallery && !(LEGACY_ASSET_TYPES as readonly string[]).includes(assetType)) {
    throw new Error(
      `asset_type must be ${LEGACY_ASSET_TYPES.join(', ')} or ${SUPPLIER_GALLERY_ASSET_TYPE}`,
    );
  }

  // 🛑 THE WARRANTY IS NOT OPTIONAL AND IT IS NOT A DEFAULT. MB10's CHECK
  // refuses a supplier-gallery row that reaches `approved_at` without one; this
  // refuses it at the door, so the vendor learns at upload rather than
  // discovering their photo silently never went live.
  if (!rightsWarranted) {
    throw new Error(
      'Please confirm you hold the rights to publish this photo before uploading.',
    );
  }

  let vendorServiceId: string | null = null;
  if (isGallery) {
    const parts = await getInspirationParts();
    const slot = libraryUploadVerdict(assetSubtype ?? '', profile.services, parts);
    if (!slot.allowed) throw new Error(slot.message);

    // 🔗 THE CARD MUST BE ONE OF THIS SHOP'S LIVE CARDS WHOSE SERVICE LINKS THIS PART — read here, never trusted.
    const card = await verifyCardForPart(admin, {
      vendorProfileId: profile.vendor_profile_id,
      slotKey: slot.slotKey,
      requested: requestedCard,
      parts,
    });
    if (!card.ok) throw new Error(card.message);
    vendorServiceId = card.vendorServiceId;
    if (!label) label = await inspirationLabelFallback(admin, profile.vendor_profile_id, vendorServiceId, libraryPartLabel(slot.slotKey, parts));

    const tier = await fetchShopTier(admin, profile.vendor_profile_id);
    const mode: GalleryUploadMode = 'back_catalogue';
    const used = await countQuotaUsed(admin, profile.vendor_profile_id, slot.slotKey);
    if (used === null) {
      // Fail CLOSED: we cannot prove this upload is inside the cap, so we do not
      // allow it. Passing 0 here would have read as "none used" and lifted the
      // cap entirely.
      throw new Error(
        "We couldn't check your Inspiration allowance just now — please try that upload again in a moment.",
      );
    }
    const quota = backCatalogueQuotaVerdict({
      mode,
      cap: tierCaps(tier).galleryBackCatalogPhotosPerCategory,
      backCatalogueUsed: used,
      categoryLabel: libraryPartLabel(slot.slotKey, parts) ?? 'that category',
    });
    if (!quota.allowed) throw new Error(quota.message);
  }

  const photo = file
    ? { bytes: new Uint8Array(await file.arrayBuffer()), contentType: file.type || null }
    : await readShopOwnPhoto(profile, shopPhotoRef!);
  const result = await storeScreenedAsset({
    admin,
    userId,
    profile,
    bytes: photo.bytes,
    contentType: photo.contentType,
    row: {
      asset_type: assetType,
      asset_subtype: assetSubtype,
      label,
      source: 'stylist_upload',
      // A file picked off the shop's own machine — or a photo off its own page
      // or service cards — is BACK-CATALOGUE by definition: there is no
      // celebration attached to it. The event-linked
      // route is `importEditorialMediaToGallery` below, which can prove the
      // link instead of taking the vendor's word for it.
      source_event_id: null,
      vendor_service_id: vendorServiceId,
    },
  });

  revalidatePath('/vendor-dashboard/moodboard-library');
  return result;
}

/* ══════════════════════════════════════════════════════════════════════════
   THE EVENT-LINKED ROUTE — editorial_vendor_media → the gallery pool
   ══════════════════════════════════════════════════════════════════════════

   `editorial_vendor_media` was built on 2026-06-16 for the couple's editorial
   ("From Your Vendors") and has stood at ZERO ROWS since. It already holds the
   thing the gallery needs most: photographs a supplier took of their own work
   on a celebration they were the couple's recommended pick for, screened for
   NSFW, and curated by the couple themselves.

   🔑 THE SELECTION_MATCH_RANK CHECK IS RE-RUN HERE, NOT INHERITED. Submission
   proved the vendor was the recommended pick THEN. A re-plan can change the
   pick, and the editorial render already re-checks it live for exactly that
   reason — a promotion into a PERMANENT, publicly-browsable gallery must not
   be the one path that trusts a stale gate.

   Three further conditions, each of which is somebody's consent:
     · moderation_state = 'clean'  — it passed the NSFW screen;
     · hidden_by_couple = FALSE    — the couple did not hide it on their own
       editorial, and a photo they hid from their own story must not resurface
       on a stranger's mood board;
     · the vendor ticks the same rights warranty as any other upload.
*/

export type ImportableEditorialPhoto = {
  mediaId: string;
  eventId: string;
  caption: string | null;
  createdAt: string;
  /** Already imported into the gallery — shown, but not importable twice. */
  alreadyImported: boolean;
};

/**
 * The vendor's own editorial photos that are eligible to become gallery
 * photos, with the recommended-pick gate re-checked per event.
 */
export async function listImportableEditorialMedia(): Promise<ImportableEditorialPhoto[]> {
  const { profile } = await requireLibraryAccess();
  const admin = createAdminClient();

  const { data } = await admin
    .from('editorial_vendor_media')
    .select('media_id, event_id, caption, created_at, media_type, moderation_state, hidden_by_couple')
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .eq('media_type', 'photo')
    .eq('moderation_state', 'clean')
    .eq('hidden_by_couple', false)
    .order('created_at', { ascending: false })
    .limit(60);

  const rows = (data ?? []) as Array<{
    media_id: string;
    event_id: string;
    caption: string | null;
    created_at: string;
  }>;
  if (rows.length === 0) return [];

  // Re-check the pick ONCE per event, not once per photo.
  const eventIds = await onlyMyCrewDays(await createClient(), profile.vendor_profile_id, rows.map((r) => r.event_id));
  const eligibleEvents = new Set<string>();
  for (const eventId of eventIds) {
    const e = await getEditorialEligibility(admin, eventId, profile.vendor_profile_id);
    if (e.eligible) eligibleEvents.add(eventId);
  }

  // ⚠ ADVISORY, NOT A GUARD. There is no media-id column on the library row, so
  // "already added" is inferred from (event, label). Two photos from ONE
  // celebration carrying the SAME caption would read as one — a cosmetic
  // double-add the vendor can delete, never a safeguard being bypassed. The
  // real gates (eligibility, moderation, the couple's hide, the content screen)
  // all re-run on the import itself.
  const { data: imported } = await admin
    .from('moodboard_library_assets')
    .select('label, source_event_id')
    .eq('vendor_profile_id', profile.vendor_profile_id)
    .eq('source', 'editorial_import');
  const importedKeys = new Set(
    ((imported ?? []) as Array<{ label: string; source_event_id: string | null }>).map(
      (r) => `${r.source_event_id ?? ''}::${r.label}`,
    ),
  );

  return rows
    .filter((r) => eligibleEvents.has(r.event_id))
    .map((r) => ({
      mediaId: r.media_id,
      eventId: r.event_id,
      caption: r.caption,
      createdAt: r.created_at,
      alreadyImported: importedKeys.has(
        `${r.event_id}::${importLabel(r.media_id, r.caption)}`,
      ),
    }));
}

/**
 * The label an imported photo carries. Derived from the media id so a re-import
 * of the same photo is recognisable without a second column — the caption is
 * the couple-facing wording and may be blank or edited.
 */
function importLabel(mediaId: string, caption: string | null): string {
  const trimmed = (caption ?? '').trim();
  return trimmed ? trimmed.slice(0, 80) : `Day-of photo ${mediaId.slice(0, 8)}`;
}

export async function importEditorialMediaToGallery(input: ImportToGalleryInput): Promise<{ assetId: string; textScreen: 'ran' | 'unavailable'; colorRanges: ColorRangeMap }> {
  // 🔗 THE OTHER EVENT-LINKED SOURCE (owner 2026-10-30): a Mood Board suggestion offered to the pool. Its own door,
  // with its own proofs — the editorial gates below are about editorial media and do not apply to it.
  if ('suggestionId' in input) return importSuggestionToGallery(input);
  // 🏷 A PHOTO FILED IN FILES, TAGGED TO AN INSPIRATION (DECISION_LOG 2026-11-14) — its own door, its own proofs.
  if ('eventFileId' in input) return importEventFileToGallery(input);
  const { userId, profile } = await requireLibraryAccess();
  const admin = createAdminClient();

  if (!input.rightsWarranted) {
    throw new Error(
      'Please confirm you hold the rights to publish this photo before adding it.',
    );
  }

  const parts = await getInspirationParts();
  const slot = libraryUploadVerdict(input.slotKey, profile.services, parts);
  if (!slot.allowed) throw new Error(slot.message);
  const card = await verifyCardForPart(admin, {
    vendorProfileId: profile.vendor_profile_id,
    slotKey: slot.slotKey,
    requested: input.vendorServiceId,
    parts,
  });
  if (!card.ok) throw new Error(card.message);

  const { data: media } = await admin
    .from('editorial_vendor_media')
    .select('media_id, event_id, vendor_profile_id, still_r2_key, caption, media_type, moderation_state, hidden_by_couple')
    .eq('media_id', input.mediaId)
    .maybeSingle();
  // ⚠ THE ROW SHAPE IS IMPORTED, NOT DECLARED HERE — see
  // ImportableEditorialRow's docblock. A `hidden_by_couple: boolean` annotation
  // in this file (which also `.insert(`s) makes gates-have-handles read the
  // column as WRITTEN, and it is not: nothing in the repo writes it.
  const row = media as ImportableEditorialRow | null;

  if (!row) throw new Error('That photo is no longer available.');
  if (row.vendor_profile_id !== profile.vendor_profile_id) {
    throw new Error('That photo belongs to another shop.');
  }
  if ((await onlyMyCrewDays(await createClient(), profile.vendor_profile_id, [row.event_id])).length === 0) throw new Error(CREW_DAY_NOT_GIVEN);
  if (row.media_type !== 'photo') throw new Error('Only photos can join Inspiration.');
  if (row.moderation_state !== 'clean') {
    throw new Error('That photo has not cleared review yet.');
  }
  if (row.hidden_by_couple) {
    throw new Error(
      'The hosts hid this photo on their own story, so it can’t go on other clients’ mood boards.',
    );
  }

  // THE RE-CHECK. Not inherited from submission — see the block comment above.
  const eligibility = await getEditorialEligibility(admin, row.event_id, profile.vendor_profile_id);
  if (!eligibility.eligible) {
    throw new Error(
      'You’re no longer the hosts’ recommended supplier on that event, so its photos can’t be added.',
    );
  }

  const parsed = parseStoredAsset(row.still_r2_key);
  if (!parsed || parsed.kind !== 'r2') {
    throw new Error('That photo could not be opened.');
  }
  const { bytes, contentType } = await r2GetBytes({
    bucket: parsed.bucket,
    key: parsed.key,
  });

  const result = await storeScreenedAsset({
    admin,
    userId,
    profile,
    bytes,
    contentType,
    row: {
      asset_type: SUPPLIER_GALLERY_ASSET_TYPE,
      asset_subtype: slot.slotKey,
      label: importLabel(row.media_id, row.caption),
      source: 'editorial_import',
      // EVENT-LINKED. This is what keeps it out of the back-catalogue quota —
      // and the DB CHECK `moodboard_library_assets_editorial_import_has_event`
      // refuses an import that arrives without it.
      source_event_id: row.event_id,
      vendor_service_id: card.vendorServiceId,
    },
  });

  revalidatePath('/vendor-dashboard/moodboard-library');
  return result;
}

/** The two event-linked sources: an editorial photo, or a Mood Board suggestion (2026-10-30). */
export type ImportToGalleryInput =
  | { mediaId: string; slotKey: string; rightsWarranted: boolean; vendorServiceId?: string | null }
  | {
      suggestionId: string;
      rightsWarranted: boolean;
      /** The card the supplier picked on the suggestion sheet; else the suggestion's own. */
      vendorServiceId?: string | null;
      /** The shop photo the suggestion was made from, when it was one (`shopPhotoRef`) — an album copy never travels. */
      sourceRef?: string | null;
    }
  | {
      /** 🏷 The Files photo (event_supplier_files) — filed under a service card of an event this shop works. */
      eventFileId: string;
      slotKey: string;
      rightsWarranted: boolean;
    };

/** The pool states a suggestion may be offered from: still waiting, or answered by the couple either way. */
const POOLABLE_SUGGESTION_STATES = ['waiting', 'kept', 'declined'] as const;

/* Not exported: a 'use server' file may export async functions only. */
const SUGGESTION_POOL_REFUSAL = {
  album:
    'Photos from an event album stay with that event — they aren’t offered to the inspiration library.',
  notBooked: 'You’re no longer booked on that event, so its suggestion can’t go to the inspiration library.',
  gone: 'That suggestion is no longer available.',
  already: 'That photo is already in your inspiration library.',
} as const;

/*
 * 🔗🖼 A MOOD BOARD SUGGESTION, OFFERED TO THE POOL (owner 2026-10-30, "CONNECTED FOUR WAYS" item 4: "A Mood Board
 * suggestion the couple DECLINED may still go to the pool (the supplier's own work; the couple only declined it for
 * their board)").
 *
 * Every proof is re-made here, on rows the server reads — never taken from the sheet:
 *   · the suggestion is THIS shop's (vendor_profile_id), and still has its booking (event_vendor_id — SET NULL when the
 *     booking is deleted): the supplier really was on the event;
 *   · it reached the couple (waiting / kept / declined) — so it passed the shipped content screen on the way;
 *   · 🛑 it is not an event-album photo (#7022, 2026-10-28 privacy rule). `shopOwnPhotoRefs` already keeps album copies
 *     out of the suggestion picker; this refuses one by its ref as well, so the rule holds at the door that matters;
 *   · its part is one this shop's trades fill (slotUploadVerdict), its card is the shop's own (verifyCardForPart);
 *   · the per-category quota (countQuotaUsed — suggestion copies count, see countSuggestionPool);
 *   · the bytes are the ones the COUPLE was shown, read back from where the suggestion stored them;
 * then the SAME storeScreenedAsset every upload takes: rights warranty · screen · watermark · store · theft scan. The
 * row lands with approved_at NULL — PENDING, for Setnayan's admin to approve as today. It joins the public pool only
 * after that approval (the public read policy is approved-and-not-retired).
 */
async function importSuggestionToGallery(
  input: Extract<ImportToGalleryInput, { suggestionId: string }>,
): Promise<{ assetId: string; textScreen: 'ran' | 'unavailable'; colorRanges: ColorRangeMap }> {
  const { userId, profile } = await requireLibraryAccess();
  const admin = createAdminClient();

  if (!input.rightsWarranted) {
    throw new Error(
      'Please confirm you hold the rights to publish this photo before adding it.',
    );
  }
  if (input.sourceRef && isFromAlbumPageRef(input.sourceRef)) {
    throw new Error(SUGGESTION_POOL_REFUSAL.album);
  }

  const { data: found, error: readErr } = await admin
    .from('event_inspiration_suggestions')
    .select('suggestion_id, event_id, event_vendor_id, vendor_profile_id, slot_key, state, image_url, r2_key, vendor_service_id')
    .eq('suggestion_id', input.suggestionId)
    .maybeSingle();
  if (readErr) {
    logQueryError('moodboardLibrary.importSuggestion.read', readErr, { suggestionId: input.suggestionId });
    throw new Error('We couldn’t read that suggestion just now — please try again in a moment.');
  }
  const sugg = found as {
    suggestion_id: string;
    event_id: string;
    event_vendor_id: string | null;
    vendor_profile_id: string | null;
    slot_key: string;
    state: string;
    image_url: string | null;
    r2_key: string | null;
    vendor_service_id: string | null;
  } | null;
  if (!sugg || !sugg.image_url) throw new Error(SUGGESTION_POOL_REFUSAL.gone);
  if (sugg.vendor_profile_id !== profile.vendor_profile_id) throw new Error('That photo belongs to another shop.');
  if ((await onlyMyCrewDays(await createClient(), profile.vendor_profile_id, [sugg.event_id])).length === 0) throw new Error(CREW_DAY_NOT_GIVEN);
  if (!(POOLABLE_SUGGESTION_STATES as readonly string[]).includes(sugg.state)) throw new Error(SUGGESTION_POOL_REFUSAL.gone);
  if (!sugg.event_vendor_id) throw new Error(SUGGESTION_POOL_REFUSAL.notBooked);

  const { count: already, error: dupErr } = await admin
    .from('moodboard_library_assets')
    .select('asset_id', { count: 'exact', head: true })
    .eq('source_suggestion_id', sugg.suggestion_id);
  if (dupErr) {
    logQueryError('moodboardLibrary.importSuggestion.dup', dupErr, { suggestionId: sugg.suggestion_id });
    throw new Error('We couldn’t check your inspiration library just now — please try again in a moment.');
  }
  if ((already ?? 0) > 0) throw new Error(SUGGESTION_POOL_REFUSAL.already);

  const parts = await getInspirationParts();
  const slot = slotUploadVerdict(sugg.slot_key, profile.services, parts);
  if (!slot.allowed) throw new Error(slot.message);
  const card = await verifyCardForPart(admin, {
    vendorProfileId: profile.vendor_profile_id,
    slotKey: slot.slotKey,
    requested: input.vendorServiceId ?? sugg.vendor_service_id,
    parts,
  });
  if (!card.ok) throw new Error(card.message);

  const used = await countQuotaUsed(admin, profile.vendor_profile_id, slot.slotKey);
  if (used === null) {
    throw new Error(
      "We couldn't check your Inspiration allowance just now — please try again in a moment.",
    );
  }
  const quota = backCatalogueQuotaVerdict({
    mode: 'back_catalogue',
    cap: tierCaps(await fetchShopTier(admin, profile.vendor_profile_id)).galleryBackCatalogPhotosPerCategory,
    backCatalogueUsed: used,
    categoryLabel: libraryPartLabel(slot.slotKey, parts) ?? 'that category',
  });
  if (!quota.allowed) throw new Error(quota.message);

  const photo = await readSuggestionBytes(sugg.r2_key, sugg.image_url);
  const result = await storeScreenedAsset({
    admin,
    userId,
    profile,
    bytes: photo,
    contentType: null,
    row: {
      asset_type: SUPPLIER_GALLERY_ASSET_TYPE,
      asset_subtype: slot.slotKey,
      label: `${libraryPartLabel(slot.slotKey, parts) ?? 'Inspiration'} · suggested to a client`,
      source: 'stylist_upload',
      // EVENT-LINKED: the event it was suggested on (the "event" of the four links). Never read by a couple —
      // source_event_id stays revoked from anon/authenticated (MB11).
      source_event_id: sugg.event_id,
      vendor_service_id: card.vendorServiceId,
      source_suggestion_id: sugg.suggestion_id,
    },
  });

  revalidatePath('/vendor-dashboard/moodboard-library');
  return result;
}

/**
 * 🏷 A FILES PHOTO TAGGED TO AN INSPIRATION (DECISION_LOG 2026-11-14, "A SUPPLIER TAGS ITS EVENT PHOTOS TO
 * INSPIRATIONS"). One part per call; the Files board's action loops its picks.
 *
 * Every proof is re-made here, on rows the server reads — never taken from the board:
 *   · the photo is THIS shop's, filed under a service card (grp 'service'), and a PHOTO (ruling 7);
 *   · the part is one that photo's own card offers (ruling 3: the card is live and its service is in
 *     `inspiration_part_services` for the part — `verifyCardForPart`), and one this shop's trades may fill;
 *   · one row per (photo, part): a live tag is refused as already there; an approved tag removed earlier stays out
 *     (retired — it may be on a couple's board) — the UNIQUE holds it either way;
 * then the SAME storeScreenedAsset every upload takes: rights warranty · screen · watermark (the event seal — the row
 * carries the event) · store · theft scan. The row lands with approved_at NULL (ruling 2), and the public read policy
 * shows it only while the photo shows on the shop (ruling 1, migration 20271345380761). No quota: a photo delivered
 * on a booked event is event-linked, never back-catalogue.
 */
async function importEventFileToGallery(
  input: Extract<ImportToGalleryInput, { eventFileId: string }>,
): Promise<{ assetId: string; textScreen: 'ran' | 'unavailable'; colorRanges: ColorRangeMap }> {
  const { userId, profile } = await requireLibraryAccess();
  const admin = createAdminClient();

  if (!input.rightsWarranted) {
    throw new Error('Please confirm you hold the rights to publish this photo before tagging it.');
  }

  const { data: found, error: readErr } = await admin
    .from('event_supplier_files')
    .select('file_id, event_id, vendor_profile_id, grp, kind, vendor_service_id, file_name, supplier_media ( r2_ref )')
    .eq('file_id', input.eventFileId)
    .maybeSingle();
  if (readErr) {
    logQueryError('moodboardLibrary.importEventFile.read', readErr, { eventFileId: input.eventFileId });
    throw new Error('We couldn’t read that photo just now — please try again in a moment.');
  }
  const file = found as {
    file_id: string;
    event_id: string;
    vendor_profile_id: string;
    grp: string;
    kind: string;
    vendor_service_id: string | null;
    file_name: string;
    supplier_media: { r2_ref: string } | { r2_ref: string }[] | null;
  } | null;
  if (!file) throw new Error('That photo is no longer in Files.');
  if (file.vendor_profile_id !== profile.vendor_profile_id) throw new Error('That photo belongs to another shop.');
  if ((await onlyMyCrewDays(await createClient(), profile.vendor_profile_id, [file.event_id])).length === 0) throw new Error(CREW_DAY_NOT_GIVEN);
  if (file.kind !== 'photo') throw new Error('Only photos can be tagged to an inspiration.');
  if (file.grp !== 'service' || !file.vendor_service_id) {
    throw new Error('File this photo under one of your service cards first — only a filed photo can be tagged.');
  }

  const parts = await getInspirationParts();
  const slot = libraryUploadVerdict(input.slotKey, profile.services, parts);
  if (!slot.allowed) throw new Error(slot.message);
  const card = await verifyCardForPart(admin, {
    vendorProfileId: profile.vendor_profile_id,
    slotKey: slot.slotKey,
    requested: file.vendor_service_id,
    parts,
  });
  if (!card.ok) throw new Error(card.message);

  const { data: had, error: hadErr } = await admin
    .from('moodboard_library_assets')
    .select('asset_id, retired_at')
    .eq('event_file_id', file.file_id)
    .eq('asset_subtype', slot.slotKey)
    .maybeSingle();
  if (hadErr) {
    logQueryError('moodboardLibrary.importEventFile.had', hadErr, { eventFileId: file.file_id });
    throw new Error('We couldn’t check this photo’s inspirations just now — please try again in a moment.');
  }
  const prior = had as { asset_id: string; retired_at: string | null } | null;
  if (prior && !prior.retired_at) throw new Error('This photo is already in that inspiration.');
  // A tag that was approved and later taken out is RETIRED (it may sit on a couple's board) and stays out: bringing it
  // back is Setnayan's call, never a supplier write to approval (a retire and a takedown look the same here).
  if (prior) throw new Error('This photo was taken out of that inspiration earlier, so it stays out. Pick another inspiration, or ask Setnayan.');

  const media = Array.isArray(file.supplier_media) ? file.supplier_media[0] : file.supplier_media;
  const at = parseStoredAsset(media?.r2_ref ?? null);
  if (!at || at.kind !== 'r2' || !at.key.startsWith(`supplier-files/${profile.vendor_profile_id}/`)) {
    throw new Error('That photo could not be opened. Upload it to Files again.');
  }
  let bytes: Uint8Array;
  try {
    bytes = (await r2GetBytes({ bucket: at.bucket, key: at.key })).bytes;
  } catch {
    throw new Error('That photo could not be opened just now — please try again in a moment.');
  }

  const result = await storeScreenedAsset({
    admin,
    userId,
    profile,
    bytes,
    contentType: null,
    row: {
      asset_type: SUPPLIER_GALLERY_ASSET_TYPE,
      asset_subtype: slot.slotKey,
      label: `${libraryPartLabel(slot.slotKey, parts) ?? 'Inspiration'} · from an event`,
      source: 'stylist_upload',
      // EVENT-LINKED: the event the photo was filed on (the trigger `inspiration_tag_follows_its_files_photo` copies it
      // from the Files photo as well). Never read by a couple — source_event_id stays revoked from anon/authenticated.
      source_event_id: file.event_id,
      vendor_service_id: card.vendorServiceId,
      event_file_id: file.file_id,
    },
  });

  revalidatePath('/vendor-dashboard/moodboard-library');
  return result;
}

/** The suggestion's stored bytes — R2 by key when it is there, else its public URL (the dev fallback store). */
async function readSuggestionBytes(r2Key: string | null, imageUrl: string): Promise<Uint8Array> {
  if (r2Key) {
    try {
      const { bytes } = await r2GetBytes({ bucket: R2_BUCKETS[bucketForPrefix(r2Key)], key: r2Key });
      return bytes;
    } catch {
      /* fall through to the public copy */
    }
  }
  const bytes = await safeFetchImageBytes(imageUrl);
  if (!bytes) throw new Error('That photo could not be opened.');
  return bytes;
}

/* ══════════════════════════════════════════════════════════════════════════
   TAGGING + REMOVAL — unchanged in behaviour, moved onto the shared gate
   ══════════════════════════════════════════════════════════════════════════ */

export async function saveStylistColorRanges(
  assetId: string,
  map: ColorRangeMap,
): Promise<void> {
  const { userId } = await requireLibraryAccess();
  const admin = createAdminClient();

  // Verify ownership: vendor can only save tags for assets they uploaded
  const { data: asset } = await admin
    .from('moodboard_library_assets')
    .select('uploaded_by')
    .eq('asset_id', assetId)
    .maybeSingle();
  if (!asset) throw new Error('asset not found');
  if (asset.uploaded_by !== userId) throw new Error('not the owner of this asset');

  const { error: delErr } = await admin
    .from('moodboard_asset_color_ranges')
    .delete()
    .eq('asset_id', assetId);
  if (delErr) throw new Error(`delete prior tags failed: ${delErr.message}`);

  const rows = Object.values(map).map((slot) => ({
    asset_id: assetId,
    slot_id: slot.slotId,
    sampled_hex: slot.sampledHex,
    tolerance_de: slot.toleranceDe,
    region_label: slot.regionLabel ?? null,
  }));

  if (rows.length > 0) {
    const { error: insErr } = await admin
      .from('moodboard_asset_color_ranges')
      .insert(rows);
    if (insErr) throw new Error(`insert tags failed: ${insErr.message}`);
  }

  revalidatePath('/vendor-dashboard/moodboard-library');
}

export async function deleteStylistAsset(assetId: string): Promise<void> {
  const { userId } = await requireLibraryAccess();
  const admin = createAdminClient();

  const { data: row } = await admin
    .from('moodboard_library_assets')
    .select('storage_path, uploaded_by')
    .eq('asset_id', assetId)
    .maybeSingle();
  if (!row) throw new Error('asset not found');
  if (row.uploaded_by !== userId) throw new Error('not the owner of this asset');

  const { error: delErr } = await admin
    .from('moodboard_library_assets')
    .delete()
    .eq('asset_id', assetId);
  if (delErr) throw new Error(`delete failed: ${delErr.message}`);

  if (row.storage_path) {
    // 🔒 Only an object in THIS stylist's own folder (2026-09-10). The row's
    // storage_path is a column its owner can PATCH, so reading it back verbatim
    // let one stylist delete another's image by deleting their own asset. A path
    // outside the uploader's folder is kept and logged. See lib/moodboard-library-key.ts.
    const key = stylistAssetObjectKey(row.storage_path, row.uploaded_by);
    if (key) {
      await admin.storage.from(BUCKET).remove([key]);
    } else {
      console.warn('[moodboard-library] REFUSED to remove an object outside the uploader’s own folder', { assetId });
    }
  }

  revalidatePath('/vendor-dashboard/moodboard-library');
}
