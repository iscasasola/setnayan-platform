import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolveMoodboardLibraryAccess } from '@/lib/moodboard-library-access';
import { tierCaps } from '@/lib/vendor-tier-caps';
import {
  StylistLibraryEditor,
  type StylistAsset,
} from './_components/stylist-library-editor';
import {
  listImportableEditorialMedia,
  type ImportableEditorialPhoto,
} from './actions';
import type { ColorRangeMap } from '@/app/admin/moodboard-library/_components/color-range-manipulator';
import { listShopOwnPhotos } from '@/lib/shop-own-photos.server';
import { shopCardChoices } from '@/lib/inspiration-card-link.server';
import { getInspirationParts } from '@/lib/inspiration-parts-db';
import { settledValue } from '@/lib/settled-read';

import { InfoTip } from '@/app/_components/info-tip';
import { formatCount } from '@/lib/format-number';
import { ToolPin } from '../_components/tool-page';
import { shopPageLock } from '@/app/vendor-dashboard/_components/shop-page-lock';

export const metadata = { title: 'Moodboard Library · My Designs' };
export const dynamic = 'force-dynamic';

const BUCKET = 'moodboard-library';

export default async function StylistMoodboardLibraryPage() {
  const shut = await shopPageLock('Moodboard library');
  if (shut) return shut;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // 🔑 ONE PREDICATE, SHARED WITH actions.ts. The page used to ask "do you own
  // a shop AND is `reception_decor` among your services"; the save asked
  // `users.account_type === 'vendor'`. Two predicates for one question is a bug
  // with a UI — the page rendered and the upload threw. See
  // lib/moodboard-library-access.ts for the whole story, including why the
  // trade gate is now DERIVED from MB10's slot→trade map rather than pinned to
  // one service key that excluded every gown designer, florist and cake maker.
  const access = await resolveMoodboardLibraryAccess(supabase, user.id);
  if (!access.allowed) {
    if (access.reason === 'no_shop') redirect('/vendor-dashboard');
    redirect('/vendor-dashboard/shop');
  }
  const { profile, slots, ownSlot } = access;

  const admin = createAdminClient();
  const { data: rows, error: rowsError } = await admin
    .from('moodboard_library_assets')
    .select(
      // MB21 · `rejected_at` + `rejection_reason` are what turn "draft
      // (pending review)" forever into a sentence the supplier can act on.
      // `screen_findings` is deliberately NOT read here: it holds the screen's
      // internals and the reviewer's raw transcript, which is an admin's view
      // of a supplier's photo, not the supplier's.
      'asset_id, asset_type, asset_subtype, label, storage_path, approved_at, retired_at, created_at, source_event_id, source_suggestion_id, rejected_at, rejection_reason',
    )
    .eq('uploaded_by', user.id)
    .order('created_at', { ascending: false });
  // 🔒 A REFUSED READ IS NOT "NO UPLOADS YET". Read as empty, a supplier with a
  // shelf of photos is told they have none and may upload them all again.
  // Throw to the dashboard's error screen, which says to try again.
  if (rowsError) {
    throw new Error(`moodboard-library: could not read your uploads (${rowsError.message})`);
  }

  const assetIds = (rows ?? []).map((r) => r.asset_id);

  // ⏱ ONE ROUND TRIP for every read below: each asks only of this shop (and the uploads above), none of another. They
  // start after the uploads read on purpose — an unreadable shelf still throws first, as before. SETTLED, not
  // Promise.all: the importable list, the shop's photos and the card choices can throw, and each failure is still met
  // where it always was — the importable one caught into `importableFailed`, the other two at their old `await`.
  const [rangesRead, tierRead, importableRead, shopRead] = await Promise.allSettled([
    assetIds.length > 0
      ? admin
          .from('moodboard_asset_color_ranges')
          .select('asset_id, slot_id, sampled_hex, tolerance_de, region_label')
          .in('asset_id', assetIds)
      : null,
    admin.from('vendor_profiles').select('tier_state').eq('vendor_profile_id', profile.vendor_profile_id).maybeSingle(),
    listImportableEditorialMedia(),
    Promise.all([
      listShopOwnPhotos(supabase, profile),
      getInspirationParts().then((parts) =>
        shopCardChoices(admin, profile.vendor_profile_id, slots.map((s) => s.key), parts),
      ),
    ]),
  ]);

  const colorRangesByAsset = new Map<string, ColorRangeMap>();
  const rangesRes = settledValue(rangesRead);
  if (rangesRes) {
    const { data: ranges, error: rangesError } = rangesRes;
    // A refused read of the tagged colour regions is not "nothing tagged": the editor would offer to tag them again.
    if (rangesError) throw new Error(`moodboard-library: could not read your colour tags (${rangesError.message})`);
    for (const r of ranges ?? []) {
      const existing = colorRangesByAsset.get(r.asset_id) ?? {};
      existing[r.slot_id] = {
        slotId: r.slot_id,
        sampledHex: r.sampled_hex,
        toleranceDe: Number(r.tolerance_de),
        regionLabel: r.region_label ?? undefined,
      };
      colorRangesByAsset.set(r.asset_id, existing);
    }
  }

  const assets: StylistAsset[] = (rows ?? []).map((r) => {
    const key = r.storage_path.replace(`${BUCKET}/`, '');
    const { data: pub } = admin.storage.from(BUCKET).getPublicUrl(key);
    return {
      asset_id: r.asset_id,
      asset_type: r.asset_type as StylistAsset['asset_type'],
      asset_subtype: r.asset_subtype,
      label: r.label,
      storage_path: r.storage_path,
      approved_at: r.approved_at,
      retired_at: r.retired_at,
      rejected_at: r.rejected_at ?? null,
      rejection_reason: r.rejection_reason ?? null,
      created_at: r.created_at,
      source_event_id: r.source_event_id ?? null,
      from_suggestion: Boolean((r as { source_suggestion_id?: string | null }).source_suggestion_id),
      public_url: pub.publicUrl,
      color_ranges: colorRangesByAsset.get(r.asset_id) ?? {},
    };
  });

  // The quota's own ceiling, computed the same way the server action computes
  // it, so the screen states the true cap rather than a guess. MB19: the cap
  // is PER CATEGORY now, and the per-category USED count is derived in the
  // editor from `assets` below — it already carries asset_subtype,
  // source_event_id and retired_at, so a second account-wide query here would
  // only compute a number the per-category quota no longer uses.
  const { data: tierRow, error: tierError } = settledValue(tierRead);
  // A refused plan read would state the Free cap to a paying shop — the dashboard's error screen says try again instead.
  if (tierError) throw new Error(`moodboard-library: could not read your plan (${tierError.message})`);
  const cap = tierCaps(
    (tierRow as { tier_state?: string | null } | null)?.tier_state ?? null,
  ).galleryBackCatalogPhotosPerCategory;

  // 🔑 A FAILED READ MUST NOT RENDER AS AN ABSENCE. `.catch(() => [])` here
  // would tell a supplier who worked six weddings that they have no day-of
  // photos to add — byte-identical to the honest empty state, and the exact
  // defect `app/vendor-dashboard/reads-are-honest.test.ts` exists for. The
  // error is bound and the difference reaches the render.
  let importable: ImportableEditorialPhoto[] = [];
  let importableFailed = false;
  if (importableRead.status === 'fulfilled') importable = importableRead.value;
  else importableFailed = true;

  // 🌱🖼 THE SHOP'S OWN PHOTOS (owner 2026-10-19: "add from the shop's own gallery photos as well as upload") — its
  // page gallery and service cards, read under the supplier's own session. A failed read is said in the picker's
  // place (`shopPhotosFailed`), never drawn as "no photos".
  // 🔗 "Which of your services is this?" (owner 2026-10-30) — per part this shop may fill, its live cards whose Service
  // links that part. Read on the service role, scoped by the shop the access gate resolved; null = unreadable (said).
  const [shopPhotos, cardsByPart] = settledValue(shopRead);

  return (
    <div className="mx-auto w-full tab:max-w-3xl px-4 pb-16 sm:px-6" data-tool-page="moodboard-library">
      {/* The redraw (v3, 21 Nov 2026): the pinned row's ‹ goes to Portfolio (the library lights Portfolio's tab — THE ONE
          BUILD, 8 Nov), so the "‹ Back to Portfolio" link above the title is gone; both intro paragraphs live in the ⓘ. */}
      <ToolPin
        route="/vendor-dashboard/moodboard-library"
        title="Moodboard library"
        right={assets.length > 0 ? `${formatCount(assets.length)} ${assets.length === 1 ? 'upload' : 'uploads'}` : undefined}
        sub={
          <InfoTip label="Your real work, credited, on clients’ mood boards." align="start">
            Upload photos of your real work, tag the color regions, and Setnayan will review them for the shared
            inspiration library. Once approved, clients browsing that part of their mood board see your photo with your
            shop credited underneath — and can walk straight from it to you. Every photo is watermarked with SETNAYAN on
            our side before it is stored, and screened for QR codes, web addresses, social handles, email addresses and
            your own contact details — those would take clients around Setnayan rather than through it, and your shop is
            already named under every photo. Names on a backdrop or a welcome sign are fine; we just look at those
            ourselves before they go live.
          </InfoTip>
        }
      />

      <StylistLibraryEditor
        initialAssets={assets}
        gallerySlots={slots}
        startSlot={ownSlot}
        shopPhotos={shopPhotos.photos}
        shopPhotosFailed={shopPhotos.failed}
        backCatalogueCap={cap}
        importableEditorial={importable}
        importableEditorialFailed={importableFailed}
        cardsByPart={cardsByPart}
      />
    </div>
  );
}
