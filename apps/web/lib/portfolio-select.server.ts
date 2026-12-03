import 'server-only';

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
import {
  PAGE_GROUP,
  cardIdOf,
  parsePicks,
  planPortfolioDelete,
  planPortfolioMove,
  type Pick,
  type PortfolioPlan,
  type ShopPhotos,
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
 * 🗑 DELETE REMOVES WHAT THE SHIPPED SINGLE-PHOTO PATHS REMOVE, no more and no less:
 *   · a page photo leaves `portfolio_r2_keys` through `shop_portfolio_commit` — the page gallery's own save (Edit my page
 *     photos), which also stores nothing else;
 *   · a card photo leaves the card through the card maker's own list rule (`cardPhotoFields`: the next photo becomes the
 *     primary), and the card's photo hashes let go of it (`releaseCardPhotos`), as the card maker's save does.
 *   Neither shipped path deletes the stored file or the photo's view rows, and nothing in the app deletes
 *   `vendor_portfolio_photo_views` / `_view_days` (only their one writer and the service role may touch them), so this
 *   does not either — stated on the PR, never invented here.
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

/** Every place the shop holds its own photos, read under its own id. Null = a read failed (fail closed). */
async function readShopPhotos(supabase: SupabaseClient, shopId: string, refs: readonly string[]): Promise<{ shop: ShopPhotos; filed: Set<string> } | null> {
  const [prof, cards, files] = await Promise.all([
    supabase.from('vendor_profiles').select('portfolio_r2_keys').eq('vendor_profile_id', shopId).maybeSingle(),
    supabase.from('vendor_services').select('vendor_service_id, primary_photo_r2_key, showcase_photo_r2_keys').eq('vendor_profile_id', shopId),
    refs.length
      ? supabase.from('event_supplier_files').select('portfolio_ref').eq('vendor_profile_id', shopId).eq('grp', 'linked').in('portfolio_ref', [...refs])
      : Promise.resolve({ data: [], error: null }),
  ]);
  for (const [site, r] of [['page', prof], ['cards', cards], ['filed', files]] as const) {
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
  };
}

/** The page list written through the gallery's own one step (owner-only, under the shop row's lock). */
async function writePage(supabase: SupabaseClient, shopId: string, refs: string[]): Promise<boolean> {
  const commit = await supabase.rpc('shop_portfolio_commit', { p_vendor_profile_id: shopId, p_refs: refs, p_spend_ref: `portfolio:select:${randomUUID()}` });
  const status = (commit.data as { status?: string } | null)?.status;
  if (commit.error || (status !== 'ok' && status !== 'duplicate')) {
    logQueryError('portfolioSelect.page', commit.error ?? { message: `status ${status ?? 'none'}` }, { vendor_profile_id: shopId });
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
export async function runPortfolioSelect(supabase: SupabaseClient, shopId: string, fd: FormData): Promise<PortfolioSelectResult> {
  const op = String(fd.get('op') ?? '');
  if (op !== 'delete' && op !== 'move') return { ok: false, error: NOTHING_CHANGED };
  const picks = parsePicks(fd.get('picks'));
  if (picks.length === 0) return { ok: false, error: 'Pick a photo first.' };
  const to = String(fd.get('to') ?? '');
  if (op === 'move' && to !== PAGE_GROUP && cardIdOf(to) === null) return { ok: false, error: 'Pick a group to move them to.' };

  const read = await readShopPhotos(supabase, shopId, [...new Set(picks.map((p) => p.ref))]);
  if (!read) return { ok: false, error: NOTHING_CHANGED };
  const { shop, filed } = read;

  if (op === 'delete') {
    const plan = planPortfolioDelete(shop, picks, filed);
    if (plan.done.length === 0) return answer(plan, [], 0);
    const pageOk = plan.page === null ? true : await writePage(supabase, shopId, plan.page);
    const cardOk = new Map<string, boolean>();
    for (const [id, order] of plan.cards) cardOk.set(id, await writeCard(supabase, shopId, id, order));
    const bad = failedIds(picks, plan, pageOk, cardOk, 'delete', '');
    return answer(plan, plan.done.filter((id) => !bad.has(id)), bad.size);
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
    if (plan.page) pageOk = await writePage(supabase, shopId, plan.page);
    if (!pageOk) return { ok: false, error: NOTHING_CHANGED };
    for (const [id, order] of plan.cards) cardOk.set(id, await writeCard(supabase, shopId, id, order));
  } else {
    const intoOk = plan.cards.has(targetCard!) ? await writeCard(supabase, shopId, targetCard!, plan.cards.get(targetCard!)!) : true;
    if (!intoOk) return { ok: false, error: NOTHING_CHANGED };
    cardOk.set(targetCard!, true);
    for (const [id, order] of plan.cards) if (id !== targetCard) cardOk.set(id, await writeCard(supabase, shopId, id, order));
    if (plan.page) pageOk = await writePage(supabase, shopId, plan.page);
  }
  const bad = failedIds(picks, plan, pageOk, cardOk, 'move', to);
  return answer(plan, plan.done.filter((id) => !bad.has(id)), bad.size, extraFull);
}
