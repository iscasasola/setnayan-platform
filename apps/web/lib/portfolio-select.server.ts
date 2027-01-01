import 'server-only';

import { commitPortfolio } from '@/lib/shop-portfolio-commit.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PHOTOS_ARE_DELETED_BY } from '@/lib/shop-page-editor';
import { randomUUID } from 'node:crypto';
import { after } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { cardPhotoFields, cardPhotoOrder } from '@/lib/card-photos';
import { checkCardPhotos } from '@/lib/card-photo-check.server';
import { cardPhotoLine, photoBlocks } from '@/lib/service-card-checks';
import { parseClientRef, vendorOwnedMediaPolicy } from '@/lib/r2-client-ref';
import { vendorQrGuardRejects } from '@/lib/vendor-qr-media-guard';
import { VENDOR_QR_MEDIA_ERROR } from '@/lib/vendor-qr-guard-shared';
import { hashAndScanVendorImages, releaseCardPhotos } from '@/lib/vendor-image-repost-watch';
import { isR2Configured } from '@/lib/r2';
import { executeCleanupDelete } from '@/lib/cleanup-delete';
import {
  planCleanupDelete,
  vendorPhotoCleanCopyScope,
  vendorPortfolioAlbumScope,
  vendorPortfolioPhotoScope,
  type CleanupScope,
} from '@/lib/cleanup-delete-scope';
import { deleteSupplierPageCopy } from '@/lib/supplier-page-notice.server';
import {
  ALBUM_GROUP,
  PAGE_GROUP,
  cardIdOf,
  isOwnGroup,
  parsePicks,
  planAlbumDelete,
  planPortfolioDelete,
  planPortfolioMove,
  portfolioFilesToDelete,
  type AlbumRow,
  type Pick,
  type PortfolioPlan,
  type ShopPhotos,
  type StillNamed,
} from '@/lib/portfolio-select';

/**
 * lib/portfolio-select.server.ts — ✋ THE PORTFOLIO'S MANY-PHOTO PRESS, ON THE SERVER (owner 3 Dec 2026, long-press
 * select; DECISION_LOG "OWNER — PORTFOLIO DELETE / MOVE RULE"). NOT a server action: it runs INSIDE the shipped
 * `updateVendorProfileField` (field `portfolio_select`), whose sign-in and owner-only active-shop gate run first — the
 * server-action ceiling is not raised.
 *
 * 🔒 NEVER TRUSTS THE PHONE. The picked list is a wish. This reads what THIS shop holds, every read and write under
 * `.eq('vendor_profile_id', shopId)`:
 *   · the page list (`vendor_profiles.portfolio_r2_keys`), its cards' photos (`vendor_services`), and which of the
 *     picked photos are filed into a client's event files (`event_supplier_files`, grp 'linked', `portfolio_ref`);
 *   · then plans with the pure rules (`lib/portfolio-select.ts`): a photo not the shop's, or not where the phone said, is
 *     `missing`; a filed photo is `kept` — it is never deleted or moved.
 *
 * 🗑 DELETE IS FOR GOOD (owner 3 Dec 2026, DECISION_LOG "PORTFOLIO DELETE IS FOR GOOD"; it runs only after the
 * confirmation sheet's "Delete for good", and only for the owner and a Shop Manager). In this order:
 *   1 · a page photo leaves `portfolio_r2_keys` through `shop_portfolio_commit` (the page gallery's own save); a card
 *       photo leaves the card through the card maker's own list rule (`cardPhotoFields`) and its hashes let go
 *       (`releaseCardPhotos`);
 *   2 · then its view counts go (`shop_portfolio_forget_views`, owner and Shop Manager; it re-checks the photo is really gone);
 *   3 · an event-album photo is HIDDEN by `shop_album_photos_remove` (owner and Shop Manager, never a hard delete: its
 *       `credits_spent` stays — the import credit is not returned), which also pulls its page copy off the page;
 *   4 · then each stored file that NO row still names (`portfolioFilesToDelete`: page, any card, a filed event file, a
 *       page notice, another album row) is deleted through the pinned path only — `planCleanupDelete` with the row's
 *       own scope, then `executeCleanupDelete`, which also gives the room back on the storage meter. A delete that
 *       fails leaves an orphan, never an error to the supplier (the house contract of lib/cleanup-delete.ts).
 *   A photo filed into a client's event files is never deleted: not from the page, a card, an album, or storage.
 *
 * Every write is checked by the rows it returns; a photo counts as done only when every write it needed landed.
 */

export type PortfolioPickedAnswer = {
  done: string[];
  /** Filed into a client's event files — stayed. */
  kept: number;
  /** Not this shop's photo, or not where the phone said. */
  missing: number;
  /** Move: no room on the card, or not allowed on a card. */
  full: number;
  /** A write that did not land. */
  failed: number;
};

export type PortfolioSelectResult = { ok: true; picked: PortfolioPickedAnswer } | { ok: false; error: string };

const NOTHING_CHANGED = 'We couldn’t change those photos just now. Nothing changed — try again.';

/**
 * Every place the shop holds its own photos, read under its own id. Null = a read failed (fail closed). `albumRefs` =
 * the refs picked from the event albums: their rows are read here (not hidden), so a pick is the shop's only when found.
 */
async function readShopPhotos(
  supabase: SupabaseClient,
  shopId: string,
  refs: readonly string[],
  albumRefs: readonly string[],
): Promise<{ shop: ShopPhotos; filed: Set<string>; albums: AlbumRow[] } | null> {
  const [prof, cards, files, albums] = await Promise.all([
    supabase.from('vendor_profiles').select('portfolio_r2_keys').eq('vendor_profile_id', shopId).maybeSingle(),
    supabase.from('vendor_services').select('vendor_service_id, primary_photo_r2_key, showcase_photo_r2_keys').eq('vendor_profile_id', shopId),
    refs.length
      ? // The server asks, under the gate's shop: Marketing doesn't read a client's files, and would see none as filed.
        createAdminClient().from('event_supplier_files').select('portfolio_ref').eq('vendor_profile_id', shopId).eq('grp', 'linked').in('portfolio_ref', [...refs])
      : Promise.resolve({ data: [], error: null }),
    albumRefs.length
      ? supabase.from('vendor_papic_portfolio_photos').select('photo_id, r2_object_key').eq('vendor_profile_id', shopId).is('hidden_at', null).in('r2_object_key', [...albumRefs])
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const [site, r] of [['page', prof], ['cards', cards], ['filed', files], ['albums', albums]] as const) {
    if (r.error) {
      logQueryError(`portfolioSelect.read.${site}`, r.error, { vendor_profile_id: shopId });
      return null;
    }
  }
  if (!prof.data) return null;
  const rows = (cards.data ?? []) as { vendor_service_id: string; primary_photo_r2_key: string | null; showcase_photo_r2_keys: string[] | null }[];
  return {
    shop: {
      page: ((prof.data as { portfolio_r2_keys: string[] | null }).portfolio_r2_keys ?? []).filter(Boolean),
      cards: rows.map((c) => ({ id: c.vendor_service_id, order: cardPhotoOrder(c.primary_photo_r2_key, c.showcase_photo_r2_keys) })),
    },
    filed: new Set(((files.data ?? []) as { portfolio_ref: string | null }[]).map((f) => f.portfolio_ref).filter((r): r is string => Boolean(r))),
    albums: ((albums.data ?? []) as { photo_id: string; r2_object_key: string }[]).map((a) => ({ photoId: a.photo_id, ref: a.r2_object_key })),
  };
}

/** An album photo `shop_album_photos_remove` hid: its keys and its page copy, for the file delete. */
type RemovedAlbumPhoto = { photo_id: string; event_id: string; key: string | null; video: string | null; page_ref: string | null };

/** 🗑 Hide the picked album photos (owner and Shop Manager; credits_spent untouched). Null = the call failed — nothing was hidden. */
async function removeAlbumPhotos(supabase: SupabaseClient, shopId: string, photoIds: string[]): Promise<RemovedAlbumPhoto[] | null> {
  const { data, error } = await supabase.rpc('shop_album_photos_remove', { p_vendor_profile_id: shopId, p_photo_ids: photoIds });
  const out = data as { status?: string; removed?: RemovedAlbumPhoto[] } | null;
  if (error || out?.status !== 'ok') {
    logQueryError('portfolioSelect.albumRemove', error ?? { message: `status ${out?.status ?? 'none'}` }, { vendor_profile_id: shopId });
    return null;
  }
  return Array.isArray(out.removed) ? out.removed : [];
}

/** The view counts of photos that are gone (owner and Shop Manager; it re-checks each is off the page, every card, and not filed). */
async function forgetViews(supabase: SupabaseClient, shopId: string, refs: string[]): Promise<void> {
  const { data, error } = await supabase.rpc('shop_portfolio_forget_views', { p_vendor_profile_id: shopId, p_refs: refs });
  const status = (data as { status?: string } | null)?.status;
  // Best-effort: the photo is already gone; a count left behind names a photo no page draws.
  if (error || status !== 'ok') logQueryError('portfolioSelect.forgetViews', error ?? { message: `status ${status ?? 'none'}` }, { vendor_profile_id: shopId });
}

/** Every row that may still name one of `refs`, read AFTER the writes, under the shop's own id. Null = a read failed. */
async function readStillNamed(supabase: SupabaseClient, shopId: string, refs: string[]): Promise<StillNamed | null> {
  const [prof, cards, files, notices, stills, videos] = await Promise.all([
    supabase.from('vendor_profiles').select('portfolio_r2_keys').eq('vendor_profile_id', shopId).maybeSingle(),
    supabase.from('vendor_services').select('primary_photo_r2_key, showcase_photo_r2_keys').eq('vendor_profile_id', shopId),
    supabase.from('event_supplier_files').select('portfolio_ref').eq('vendor_profile_id', shopId).eq('grp', 'linked').in('portfolio_ref', refs),
    supabase.from('supplier_page_photo_notices').select('photo_id, page_ref').eq('vendor_profile_id', shopId).in('page_ref', refs),
    supabase.from('vendor_papic_portfolio_photos').select('photo_id, r2_object_key, video_r2_key').eq('vendor_profile_id', shopId).in('r2_object_key', refs),
    supabase.from('vendor_papic_portfolio_photos').select('photo_id, r2_object_key, video_r2_key').eq('vendor_profile_id', shopId).in('video_r2_key', refs),
  ]);
  for (const [site, r] of [['page', prof], ['cards', cards], ['filed', files], ['notices', notices], ['albums', stills], ['videos', videos]] as const) {
    if (r.error) {
      logQueryError(`portfolioSelect.stillNamed.${site}`, r.error, { vendor_profile_id: shopId });
      return null;
    }
  }
  if (!prof.data) return null;
  type Album = { photo_id: string; r2_object_key: string | null; video_r2_key: string | null };
  const cardRows = (cards.data ?? []) as { primary_photo_r2_key: string | null; showcase_photo_r2_keys: string[] | null }[];
  return {
    page: ((prof.data as { portfolio_r2_keys: string[] | null }).portfolio_r2_keys ?? []).filter(Boolean),
    cards: cardRows.flatMap((c) => cardPhotoOrder(c.primary_photo_r2_key, c.showcase_photo_r2_keys)),
    filed: ((files.data ?? []) as { portfolio_ref: string | null }[]).map((f) => f.portfolio_ref).filter((r): r is string => Boolean(r)),
    notices: ((notices.data ?? []) as { photo_id: string; page_ref: string }[]).map((n) => ({ photoId: n.photo_id, ref: n.page_ref })),
    albums: [...((stills.data ?? []) as Album[]), ...((videos.data ?? []) as Album[])].map((a) => ({
      photoId: a.photo_id,
      refs: [a.r2_object_key, a.video_r2_key].filter((r): r is string => Boolean(r)),
    })),
  };
}

/** One stored file the press may delete, with the scope of the row it came from. */
type Doomed = { ref: string; scope: CleanupScope; kind: 'shop' | 'album' | 'page_copy' };

/** Delete one file through the pinned path. Never throws: a failure leaves an orphan, never an error to the supplier. */
async function deleteOne(ref: string, scope: CleanupScope): Promise<boolean> {
  const plan = planCleanupDelete(ref, scope);
  if (!plan.ok) {
    console.error('[portfolio-select] refused to delete a file outside its scope', plan.reason, scope.label);
    return false;
  }
  try {
    await executeCleanupDelete(plan.target);
    return true;
  } catch (err) {
    console.error('[portfolio-select] could not delete a stored file — left as an orphan', scope.label, err instanceof Error ? err.message : err);
    return false;
  }
}

/**
 * 🗑 THE STORED FILES — deleted only when no row still names them (`portfolioFilesToDelete`), only through the pinned path.
 *   · a page or card photo (`vendorPortfolioPhotoScope`): its pairing row (`supplier_photo_originals`) goes first, so
 *     the re-mark job can never write it back, then the marked file, then its private clean copy
 *     (`vendorPhotoCleanCopyScope`) when no other pairing row names that copy;
 *   · an album photo (`vendorPortfolioAlbumScope`, its own event folder): the still and the video;
 *   · the page copy the album photo's hide pulled off the page: the shipped `deleteSupplierPageCopy` (its own scope).
 */
async function deleteStoredFiles(supabase: SupabaseClient, shopId: string, goneRefs: string[], removed: RemovedAlbumPhoto[]): Promise<void> {
  const doomed: Doomed[] = [
    ...goneRefs.map((ref) => ({ ref, scope: vendorPortfolioPhotoScope(shopId), kind: 'shop' as const })),
    ...removed.flatMap((r) =>
      [r.key, r.video].filter((k): k is string => Boolean(k)).map((ref) => ({ ref, scope: vendorPortfolioAlbumScope(shopId, r.event_id), kind: 'album' as const })),
    ),
    ...removed.filter((r) => r.page_ref).map((r) => ({ ref: r.page_ref!, scope: vendorPortfolioPhotoScope(shopId), kind: 'page_copy' as const })),
  ];
  if (doomed.length === 0 || !isR2Configured()) return;
  const named = await readStillNamed(supabase, shopId, [...new Set(doomed.map((d) => d.ref))]);
  if (!named) return; // Unread → nothing is deleted (fail closed, toward keeping the file).
  const go = portfolioFilesToDelete(doomed, named, new Set(removed.map((r) => r.photo_id)));
  await Promise.all(
    go.map(async (d) => {
      if (d.kind === 'page_copy') return deleteSupplierPageCopy(shopId, d.ref);
      if (d.kind === 'album') return void (await deleteOne(d.ref, d.scope));
      const pair = await supabase.from('supplier_photo_originals').delete().eq('vendor_profile_id', shopId).eq('public_ref', d.ref).select('original_ref');
      if (pair.error) {
        // The pairing could not be let go: keep the file (the re-mark job would otherwise name a file that is gone).
        logQueryError('portfolioSelect.pairing', pair.error, { vendor_profile_id: shopId });
        return;
      }
      await deleteOne(d.ref, d.scope);
      for (const { original_ref } of (pair.data ?? []) as { original_ref: string }[]) {
        const other = await supabase.from('supplier_photo_originals').select('public_ref').eq('vendor_profile_id', shopId).eq('original_ref', original_ref).limit(1);
        if (other.error) {
          // Unread: keep the clean copy (an orphan in the shop's private folder, never a copy another photo still needs).
          logQueryError('portfolioSelect.cleanCopyShared', other.error, { vendor_profile_id: shopId });
          continue;
        }
        if ((other.data ?? []).length > 0) continue;
        await deleteOne(original_ref, vendorPhotoCleanCopyScope(shopId));
      }
    }),
  );
}

/** The page list written through the gallery's own one step (under the shop row's lock). */
async function writePage(supabase: SupabaseClient, shopId: string, refs: string[], seen: readonly string[]): Promise<boolean> {
  // `seen` = the page as this press read it: a photo added or taken away since then is neither dropped nor put back.
  const r = await commitPortfolio(supabase, shopId, refs, `portfolio:select:${randomUUID()}`, seen);
  if (r.status !== 'ok' && r.status !== 'duplicate') {
    logQueryError('portfolioSelect.page', (r.error as { message?: string } | null) ?? { message: `status ${r.status ?? 'none'}` }, { vendor_profile_id: shopId });
    return false;
  }
  // A photo that should have left the page is still on it: this press didn't do what it says.
  if (r.kept > 0) {
    logQueryError('portfolioSelect.page', { message: 'photos stayed on the page' }, { vendor_profile_id: shopId, kept: r.kept });
    return false;
  }
  if (refs.length > 0) after(() => hashAndScanVendorImages({ vendorProfileId: shopId, refs, surface: 'portfolio' }));
  return true;
}

/** One card's photos, written through the card maker's own list rule; the hashes follow it, as the maker's save does. */
async function writeCard(supabase: SupabaseClient, shopId: string, serviceId: string, order: string[]): Promise<boolean> {
  const fields = cardPhotoFields(order[0] ?? null, order.slice(1));
  const { data, error } = await supabase
    .from('vendor_services')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('vendor_service_id', serviceId)
    .eq('vendor_profile_id', shopId)
    .select('vendor_service_id');
  if (error || (data ?? []).length !== 1) {
    if (error) logQueryError('portfolioSelect.card', error, { vendor_profile_id: shopId, vendor_service_id: serviceId });
    return false;
  }
  const keepRefs = [...(fields.primary_photo_r2_key ? [fields.primary_photo_r2_key] : []), ...fields.showcase_photo_r2_keys];
  after(async () => {
    if (fields.primary_photo_r2_key) await hashAndScanVendorImages({ vendorProfileId: shopId, refs: [fields.primary_photo_r2_key], surface: 'service_primary', vendorServiceId: serviceId });
    if (fields.showcase_photo_r2_keys.length) await hashAndScanVendorImages({ vendorProfileId: shopId, refs: fields.showcase_photo_r2_keys, surface: 'service_showcase', vendorServiceId: serviceId });
    await releaseCardPhotos({ vendorProfileId: shopId, vendorServiceId: serviceId, keepRefs });
  });
  return true;
}

const answer = (plan: PortfolioPlan, done: string[], failed: number, extraFull: string[] = []): PortfolioSelectResult => ({
  ok: true,
  picked: { done, kept: plan.kept.length, missing: plan.missing.length, full: plan.full.length + extraFull.length, failed },
});

/** The refs each pick's photo needs written, by place — a pick is done only when all of them landed. */
function failedIds(picks: readonly Pick[], plan: PortfolioPlan, pageOk: boolean, cardOk: ReadonlyMap<string, boolean>, op: 'delete' | 'move', to: string): Set<string> {
  const bad = new Set<string>();
  const done = new Set(plan.done);
  for (const p of picks) {
    if (!done.has(p.id) || p.group === to) continue;
    const touched: string[] = [];
    if (op === 'delete') {
      if (plan.page) touched.push(PAGE_GROUP);
      for (const id of plan.cards.keys()) touched.push(`card:${id}`);
    } else touched.push(to, p.group);
    for (const g of touched) {
      const id = cardIdOf(g);
      if (g === PAGE_GROUP ? plan.page !== null && !pageOk : id !== null && plan.cards.has(id) && cardOk.get(id) === false) bad.add(p.id);
    }
  }
  return bad;
}

/** `updateVendorProfileField`'s `portfolio_select` field: `op` delete | move, `picks` (JSON), `to` (move). */
export async function runPortfolioSelect(supabase: SupabaseClient, shopId: string, fd: FormData, may: { mayDelete: boolean }): Promise<PortfolioSelectResult> {
  const op = String(fd.get('op') ?? '');
  if (op !== 'delete' && op !== 'move') return { ok: false, error: NOTHING_CHANGED };
  if (op === 'delete' && !may.mayDelete) return { ok: false, error: PHOTOS_ARE_DELETED_BY };
  const picks = parsePicks(fd.get('picks'));
  if (picks.length === 0) return { ok: false, error: 'Pick a photo first.' };
  const to = String(fd.get('to') ?? '');
  if (op === 'move' && to !== PAGE_GROUP && cardIdOf(to) === null) return { ok: false, error: 'Pick a group to move them to.' };

  const read = await readShopPhotos(
    supabase,
    shopId,
    [...new Set(picks.map((p) => p.ref))],
    op === 'delete' ? [...new Set(picks.filter((p) => p.group === ALBUM_GROUP).map((p) => p.ref))] : [],
  );
  if (!read) return { ok: false, error: NOTHING_CHANGED };
  const { shop, filed } = read;

  if (op === 'delete') {
    // The page and the cards first (the shop's own groups), then the event albums.
    const ownPicks = picks.filter((p) => isOwnGroup(p.group));
    const albumPicks = picks.filter((p) => p.group === ALBUM_GROUP);
    const plan = planPortfolioDelete(shop, ownPicks, filed);
    const albumPlan = planAlbumDelete(read.albums, albumPicks, filed);
    let pageOk = true;
    const cardOk = new Map<string, boolean>();
    if (plan.done.length > 0) {
      pageOk = plan.page === null ? true : await writePage(supabase, shopId, plan.page, shop.page);
      for (const [id, order] of plan.cards) cardOk.set(id, await writeCard(supabase, shopId, id, order));
    }
    const bad = failedIds(ownPicks, plan, pageOk, cardOk, 'delete', '');
    const ownDone = plan.done.filter((id) => !bad.has(id));
    const doneIds = new Set(ownDone);
    const goneRefs = [...new Set(ownPicks.filter((p) => doneIds.has(p.id)).map((p) => p.ref))];

    const removed = albumPlan.photoIds.length > 0 ? await removeAlbumPhotos(supabase, shopId, albumPlan.photoIds) : [];
    const removedIds = new Set((removed ?? []).map((r) => r.photo_id));
    const albumIdByRef = new Map(read.albums.map((a) => [a.ref, a.photoId] as const));
    const albumDone = albumPlan.done.filter((id) => {
      const p = albumPicks.find((x) => x.id === id);
      return p ? removedIds.has(albumIdByRef.get(p.ref) ?? '') : false;
    });
    // A row the function left alone (filed through its page copy, or already gone) stayed; a refused call failed.
    const albumKept = removed === null ? 0 : albumPlan.done.length - albumDone.length;
    const albumFailed = removed === null ? albumPlan.done.length : 0;

    // The view counts of every photo that is really gone — the page photos, and the page copies the albums pulled.
    const pageCopies = (removed ?? []).map((r) => r.page_ref).filter((r): r is string => Boolean(r));
    if (goneRefs.length + pageCopies.length > 0) await forgetViews(supabase, shopId, [...goneRefs, ...pageCopies]);

    await deleteStoredFiles(supabase, shopId, goneRefs, removed ?? []);
    return {
      ok: true,
      picked: {
        done: [...ownDone, ...albumDone],
        kept: plan.kept.length + albumPlan.kept.length + albumKept,
        missing: plan.missing.length + albumPlan.missing.length,
        full: 0,
        failed: bad.size + albumFailed,
      },
    };
  }

  // MOVE — the photo lands in its new group FIRST, then leaves its old one: a failure never loses a photo.
  let plan = planPortfolioMove(shop, picks, to, filed);
  const extraFull: string[] = [];
  const targetCard = cardIdOf(to);
  const fresh = (() => {
    if (targetCard) return (plan.cards.get(targetCard) ?? []).filter((r) => !(shop.cards.find((c) => c.id === targetCard)?.order ?? []).includes(r));
    return (plan.page ?? []).filter((r) => !shop.page.includes(r));
  })();
  if (to === PAGE_GROUP && fresh.some((r) => !parseClientRef(r, vendorOwnedMediaPolicy(shopId)))) {
    // A card photo that is not in this shop's own media folder can never be published from the page (SEC-1's pin).
    const out = new Set(fresh.filter((r) => !parseClientRef(r, vendorOwnedMediaPolicy(shopId))));
    const keep = picks.filter((p) => !out.has(p.ref));
    extraFull.push(...picks.filter((p) => out.has(p.ref)).map((p) => p.id));
    plan = planPortfolioMove(shop, keep, to, filed);
  }
  if (fresh.length > 0 && (await vendorQrGuardRejects(fresh))) return { ok: false, error: VENDOR_QR_MEDIA_ERROR };
  if (targetCard && plan.cards.has(targetCard)) {
    // One photo, one card — the maker's own photo check on the card as it would be. A photo moving OFF another of this
    // shop's cards is leaving it, so that card's claim does not count against the move.
    const order = plan.cards.get(targetCard)!;
    const fields = cardPhotoFields(order[0] ?? null, order.slice(1));
    const verdicts = await checkCardPhotos({ vendorProfileId: shopId, serviceId: targetCard, cover: fields.primary_photo_r2_key, showcase: fields.showcase_photo_r2_keys });
    const fromCards = new Set(picks.filter((p) => cardIdOf(p.group) !== null && p.group !== to).map((p) => p.ref));
    const blocked = verdicts.filter((v) => photoBlocks(v) && !(v.verdict === 'this_shop' && fromCards.has(v.ref)));
    const blockedFresh = blocked.filter((v) => fresh.includes(v.ref));
    if (blocked.length > blockedFresh.length) return { ok: false, error: cardPhotoLine(blocked.find((v) => !fresh.includes(v.ref))!) ?? NOTHING_CHANGED };
    if (blockedFresh.length) {
      const out = new Set(blockedFresh.map((v) => v.ref));
      extraFull.push(...picks.filter((p) => out.has(p.ref) && !extraFull.includes(p.id)).map((p) => p.id));
      plan = planPortfolioMove(shop, picks.filter((p) => !out.has(p.ref) && !extraFull.includes(p.id)), to, filed);
    }
  }
  if (plan.done.length === 0) return answer(plan, [], 0, extraFull);

  const cardOk = new Map<string, boolean>();
  let pageOk = true;
  if (to === PAGE_GROUP) {
    if (plan.page) pageOk = await writePage(supabase, shopId, plan.page, shop.page);
    if (!pageOk) return { ok: false, error: NOTHING_CHANGED };
    for (const [id, order] of plan.cards) cardOk.set(id, await writeCard(supabase, shopId, id, order));
  } else {
    const intoOk = plan.cards.has(targetCard!) ? await writeCard(supabase, shopId, targetCard!, plan.cards.get(targetCard!)!) : true;
    if (!intoOk) return { ok: false, error: NOTHING_CHANGED };
    cardOk.set(targetCard!, true);
    for (const [id, order] of plan.cards) if (id !== targetCard) cardOk.set(id, await writeCard(supabase, shopId, id, order));
    if (plan.page) pageOk = await writePage(supabase, shopId, plan.page, shop.page);
  }
  const bad = failedIds(picks, plan, pageOk, cardOk, 'move', to);
  return answer(plan, plan.done.filter((id) => !bad.has(id)), bad.size, extraFull);
}
