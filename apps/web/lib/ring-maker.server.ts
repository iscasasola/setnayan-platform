import 'server-only';
/**
 * 💍 THE RING MAKER — the reads and writes (rules in ./ring-maker.ts and ./ring-config.ts).
 *
 * Every read is HONEST, as the Cake Maker's (`lib/cake-maker.server.ts`): a refused read is `{ status: 'unread' }`,
 * never an empty library and never a ring with fewer choices than the jeweller set.
 *
 * The jeweller's library is read SERVER-SIDE for a couple, with the admin client scoped to the shop of the couple's own
 * chat (the caller proves the thread first, on the couple's own session). Nothing here trusts the browser's word for a
 * shop, a price or a pick. The gate is the makers' one door (`readShopMakerOpen`, lib/makers.server.ts) for `jewellery`.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { readShopMakerOpen } from '@/lib/makers.server';
import type { Read } from '@/lib/cake-maker.server';
import { fullRingOffer, sanitizeRingConfig, type RingConfig, type RingConfigRefusal } from '@/lib/ring-config';
import { jewelOfferOf, piecesOf, ringDesignOf, ringOfferOf, sanitizeRingShopOptions, shopRingCardsOf, type RingDesign, type RingShopOptions, type ShopRingCard, type ShopRingCardRow } from '@/lib/ring-maker';
import { fullJewelOffer, kindOfDesign, sanitizeJewelConfig, type JewelConfig, type JewelConfigRefusal, type JewelKind } from '@/lib/jewel-config';
import { jewelDesignOf } from '@/lib/jewel-maker';
import { JEWEL_SET_MAX, orderSetParts } from '@/lib/jewel-set';

/** The jeweller's library. `none` = never set up; a stored row that no longer reads is `unread`. */
export async function readShopRingMaker(client: SupabaseClient, vendorProfileId: string): Promise<Read<RingShopOptions>> {
  const { data, error } = await client.from('vendor_ring_makers').select('options').eq('vendor_profile_id', vendorProfileId).maybeSingle();
  if (error) {
    logQueryError('readShopRingMaker', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const checked = sanitizeRingShopOptions((data as { options: unknown }).options);
  if (!checked.ok) {
    logQueryError('readShopRingMaker.shape', { message: checked.problem }, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: checked.options };
}

/** The Ring Maker's gate — the makers' one door for `jewellery`. */
export function readShopRingToolOpen(admin: SupabaseClient, vendorProfileId: string, eventId: string | null = null): Promise<Read<boolean>> {
  return readShopMakerOpen(admin, vendorProfileId, 'jewellery', eventId);
}

/** The shop's live jewellery cards (Make a quote opens with one picked when there is exactly one). */
export async function readShopRingCards(client: SupabaseClient, vendorProfileId: string): Promise<Read<ShopRingCard[]>> {
  const { data, error } = await client.from('vendor_services').select('vendor_service_id, title, category').eq('vendor_profile_id', vendorProfileId).eq('is_active', true).order('created_at', { ascending: true });
  if (error) {
    logQueryError('readShopRingCards', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: shopRingCardsOf((data ?? []) as ShopRingCardRow[]) };
}

export type BuiltRingDesign = { config: RingConfig | JewelConfig; design: RingDesign };

/**
 * A design the browser sent, re-checked on the server against the jeweller's OWN library and the shop's maker gate.
 * Refused — never thinned — when any of that fails; the caller says so and creates nothing.
 */
export async function buildRingDesign(admin: SupabaseClient, args: { vendorProfileId: string; eventId: string; config: unknown }): Promise<{ ok: true; built: BuiltRingDesign } | { ok: false; reason: RingConfigRefusal | 'unread' }> {
  const [options, allowed] = await Promise.all([readShopRingMaker(admin, args.vendorProfileId), readShopRingToolOpen(admin, args.vendorProfileId, args.eventId)]);
  if (options.status === 'unread' || allowed.status === 'unread') return { ok: false, reason: 'unread' };
  if (options.status !== 'ok' || allowed.status !== 'ok' || !allowed.data) return { ok: false, reason: 'not_offered' };
  const checked = sanitizeRingConfig(args.config, ringOfferOf(options.data));
  if (!checked.ok) return { ok: false, reason: checked.reason };
  return { ok: true, built: { config: checked.config, design: ringDesignOf(checked.config, options.data.sizeScale) } };
}

/**
 * 💎 A design for any other piece the jeweller makes (earrings, V2 — owner 22 Dec 2026, "keep building the next versions
 * of the makers"): the same gate and the same library as a ring, checked by `sanitizeJewelConfig` against what the shop
 * ticked it makes. Refused — never thinned — as a ring is.
 */
export async function buildJewelDesign(admin: SupabaseClient, args: { vendorProfileId: string; eventId: string; config: unknown }): Promise<{ ok: true; built: BuiltRingDesign } | { ok: false; reason: JewelConfigRefusal | 'unread' }> {
  const [options, allowed] = await Promise.all([readShopRingMaker(admin, args.vendorProfileId), readShopRingToolOpen(admin, args.vendorProfileId, args.eventId)]);
  if (options.status === 'unread' || allowed.status === 'unread') return { ok: false, reason: 'unread' };
  if (options.status !== 'ok' || allowed.status !== 'ok' || !allowed.data) return { ok: false, reason: 'not_offered' };
  const checked = sanitizeJewelConfig(args.config, jewelOfferOf(options.data));
  if (!checked.ok) return { ok: false, reason: checked.reason };
  return { ok: true, built: { config: checked.config, design: jewelDesignOf(checked.config) } };
}

/**
 * Stores a checked design once (service role — no browser writes). Its id, or null when the write failed. A ring is
 * written exactly as before (its `piece_kind` is the column's default, 'ring'); any other piece names its kind.
 */
export async function storeRingDesign(admin: SupabaseClient, args: { threadId: string; built: BuiltRingDesign; userId: string | null; setId?: string }): Promise<string | null> {
  const kind = kindOfDesign(args.built.config);
  // 💎 A piece of a Jewellery set (V2) carries the set's id; a piece sent on its own is written exactly as before.
  const row = { thread_id: args.threadId, config: args.built.config, design: args.built.design, created_by: args.userId, ...(kind === 'ring' ? {} : { piece_kind: kind }), ...(args.setId ? { set_id: args.setId } : {}) };
  const { data, error } = await admin.from('ring_designs').insert(row).select('design_id').single();
  if (error || !data) {
    if (error) logQueryError('storeRingDesign', error, { thread_id: args.threadId }, 'graceful_degrade');
    return null;
  }
  return (data as { design_id: string }).design_id;
}

/** 💎 Removes a set's stored pieces whose message never posted (or whose pieces did not all store). Best effort. */
export async function dropRingSet(admin: SupabaseClient, setId: string): Promise<void> {
  const { error } = await admin.from('ring_designs').delete().eq('set_id', setId);
  if (error) logQueryError('dropRingSet', error, { set_id: setId }, 'graceful_degrade');
}

/** Removes a stored design whose message never posted, so no design exists that nobody was sent. Best effort. */
export async function dropRingDesign(admin: SupabaseClient, designId: string): Promise<void> {
  const { error } = await admin.from('ring_designs').delete().eq('design_id', designId);
  if (error) logQueryError('dropRingDesign', error, { design_id: designId }, 'graceful_degrade');
}

export type StoredRingDesign = { designId: string; kind: JewelKind; config: RingConfig | JewelConfig; design: RingDesign; createdAt: string };

const isDesign = (v: unknown): v is RingDesign => {
  const d = v as Partial<RingDesign> | null;
  return !!d && typeof d === 'object' && typeof d.title === 'string' && Array.isArray(d.rows) && typeof d.sizeToConfirm === 'boolean';
};

/** One stored design, on the reader's own session (RLS: thread members). A row that does not read is `unread`. */
export async function readStoredRingDesign(supabase: SupabaseClient, args: { threadId: string; designId: string }): Promise<Read<StoredRingDesign>> {
  const { data, error } = await supabase.from('ring_designs').select('design_id, config, design, created_at').eq('design_id', args.designId).eq('thread_id', args.threadId).maybeSingle();
  if (error) {
    logQueryError('readStoredRingDesign', error, { design_id: args.designId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  return storedRowOf(data as StoredRow);
}

type StoredRow = { design_id: string; config: unknown; design: unknown; created_at: string };

function storedRowOf(row: StoredRow): Read<StoredRingDesign> {
  // Re-checked against the whole catalogue (the send checked it against the jeweller's library at the time). The
  // stored config says which piece it is (a ring's carries no kind), so this read never needs the newer column.
  const kind = kindOfDesign(row.config);
  const checked = kind === 'ring' ? sanitizeRingConfig(row.config, fullRingOffer()) : sanitizeJewelConfig(row.config, fullJewelOffer());
  if (!checked.ok || !isDesign(row.design)) {
    logQueryError('readStoredRingDesign.shape', { message: checked.ok ? 'design' : checked.reason }, { design_id: row.design_id }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: { designId: row.design_id, kind, config: checked.config, design: row.design, createdAt: row.created_at } };
}

/**
 * 💎 A Jewellery set's pieces (V2), on the reader's own session (RLS: thread members), in the maker's order. Any piece
 * that does not read makes the whole set `unread` — a set is never shown with a piece missing.
 */
export async function readStoredRingSet(supabase: SupabaseClient, args: { threadId: string; setId: string }): Promise<Read<StoredRingDesign[]>> {
  const { data, error } = await supabase.from('ring_designs').select('design_id, config, design, created_at').eq('set_id', args.setId).eq('thread_id', args.threadId).limit(JEWEL_SET_MAX + 1);
  if (error) {
    logQueryError('readStoredRingSet', error, { set_id: args.setId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  const rows = (data ?? []) as StoredRow[];
  if (!rows.length) return { status: 'none' };
  const parts: StoredRingDesign[] = [];
  for (const r of rows) {
    const one = storedRowOf(r);
    if (one.status !== 'ok') return { status: 'unread' };
    parts.push(one.data);
  }
  return { status: 'ok', data: orderSetParts(parts) };
}

/** Saves the jeweller's library (service role, after the caller checked the gate and the shop). False = not saved. */
export async function saveShopRingMaker(admin: SupabaseClient, args: { vendorProfileId: string; options: RingShopOptions; userId: string }): Promise<boolean> {
  const { error } = await admin
    .from('vendor_ring_makers')
    .upsert({ vendor_profile_id: args.vendorProfileId, options: args.options, updated_by: args.userId, updated_at: new Date().toISOString() }, { onConflict: 'vendor_profile_id' });
  if (error) {
    logQueryError('saveShopRingMaker', error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
    return false;
  }
  return true;
}

/**
 * 💍 Is "Design a ring" offered in a chat with this shop? Its library is set up AND the shop holds the maker. 💎 When
 * it is, the pieces the library makes come with it (V2), so the ＋ tile says "Design a ring" or "Design jewellery".
 * `null` = off.
 */
export async function readRingMakerOn(admin: SupabaseClient, vendorProfileId: string): Promise<Read<JewelKind[] | null>> {
  const [options, allowed] = await Promise.all([readShopRingMaker(admin, vendorProfileId), readShopRingToolOpen(admin, vendorProfileId)]);
  if (options.status === 'unread' || allowed.status === 'unread') return { status: 'unread' };
  return { status: 'ok', data: options.status === 'ok' && allowed.status === 'ok' && allowed.data ? piecesOf(options.data) : null };
}
