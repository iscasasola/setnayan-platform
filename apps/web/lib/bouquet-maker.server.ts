import 'server-only';
/**
 * 💐 THE BOUQUET MAKER — the reads and writes (rules in ./bouquet-maker.ts and ./bouquet-config.ts). Specs
 * BOUQUET_MAKER_PLAN_2026-12-22 phase B2; the Bag Maker's server file (./bag-maker.server.ts) is the pattern.
 *
 * Every read here is HONEST: a refused read is `{ status: 'unread' }`, never an empty Bouquet Maker. The florist's
 * library is read SERVER-SIDE for a bride, with the admin client scoped to the shop of her own chat (the caller proves
 * the thread first, on her own session). Nothing here trusts the browser's word for a shop, a flower or a price.
 *
 * 🔒 The gate is the makers' one door (`readShopMakerOpen`, lib/makers.server.ts) for `bouquet`. On sale since B3
 *    (owner 23 Dec 2026, "Put Bouquet on sale"; `tool: 'bouquet_tool'` in lib/makers.ts): it answers true only while
 *    the shop holds the Toolkit's Bouquet Maker — otherwise no ＋ tile, no invite, no send.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sanitizeRolePalette } from '@/lib/mood-board';
import { nearestColorName } from '@/lib/color-names';
import { readShopMakerOpen } from '@/lib/makers.server';
import type { Read } from '@/lib/cake-maker.server';
import { fullBouquetOffer, sanitizeBouquetConfig, sanitizeBouquetCounts, type BouquetConfig } from '@/lib/bouquet-config';
import { bouquetOfferOf, sanitizeBouquetShopOptions, type BouquetCounts, type BouquetShopOptions } from '@/lib/bouquet-maker';

export type { Read };

/** The florist's library. `none` = never set up; a stored row that no longer reads is `unread`. */
export async function readShopBouquetMaker(client: SupabaseClient, vendorProfileId: string): Promise<Read<BouquetShopOptions>> {
  const { data, error } = await client.from('vendor_bouquet_makers').select('options').eq('vendor_profile_id', vendorProfileId).maybeSingle();
  if (error) {
    logQueryError('readShopBouquetMaker', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const checked = sanitizeBouquetShopOptions((data as { options: unknown }).options);
  if (!checked.ok) {
    logQueryError('readShopBouquetMaker.shape', { message: checked.problem }, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: checked.options };
}

/** The Bouquet Maker's gate — the makers' one door (`readShopMakerOpen`, lib/makers.server.ts) for `bouquet`. */
export function readShopBouquetToolOpen(admin: SupabaseClient, vendorProfileId: string, eventId: string | null = null): Promise<Read<boolean>> {
  return readShopMakerOpen(admin, vendorProfileId, 'bouquet', eventId);
}

/** Is "Design a bouquet" offered in a chat with this florist? Its library is set up AND the shop holds the maker now. */
export async function readBouquetMakerOn(admin: SupabaseClient, vendorProfileId: string): Promise<Read<boolean>> {
  const [options, allowed] = await Promise.all([readShopBouquetMaker(admin, vendorProfileId), readShopBouquetToolOpen(admin, vendorProfileId)]);
  if (options.status === 'unread' || allowed.status === 'unread') return { status: 'unread' };
  return { status: 'ok', data: options.status === 'ok' && allowed.status === 'ok' && allowed.data };
}

/** Saves the florist's library (service role, after the caller checked the shop and the maker). False = not saved. */
export async function saveShopBouquetMaker(admin: SupabaseClient, args: { vendorProfileId: string; options: BouquetShopOptions; userId: string }): Promise<boolean> {
  const { error } = await admin
    .from('vendor_bouquet_makers')
    .upsert({ vendor_profile_id: args.vendorProfileId, options: args.options, updated_by: args.userId, updated_at: new Date().toISOString() }, { onConflict: 'vendor_profile_id' });
  if (error) {
    logQueryError('saveShopBouquetMaker', error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
    return false;
  }
  return true;
}

/** A Mood Board colour offered first on the Flowers step. `slot` names where it came from on her board. */
export type MoodBouquetColour = { hex: string; name: string; slot: string };
const MAIN = ['Dominant', 'Supporting', 'Accent', 'Neutral', 'Accent 2'];
const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * The couple's own Mood Board colours, on their session: the Bridal bouquet part first when they set it (the Mood
 * Board's own bouquet colour, 6 Oct 2026), then the five main colours — read the way the Bag and Cake makers read them.
 */
export async function readMoodBouquetColours(supabase: SupabaseClient, eventId: string): Promise<Read<MoodBouquetColour[]>> {
  const { data, error } = await supabase.from('events').select('role_palette').eq('event_id', eventId).maybeSingle();
  if (error) {
    logQueryError('readMoodBouquetColours', error, { event_id: eventId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const palette = sanitizeRolePalette((data as { role_palette: unknown }).role_palette);
  const seen = new Set<string>();
  const out: MoodBouquetColour[] = [];
  const add = (h: string, slot: string) => {
    if (!HEX.test(h)) return;
    const hex = h.toUpperCase();
    if (seen.has(hex)) return;
    seen.add(hex);
    out.push({ hex, name: nearestColorName(h.toLowerCase()) ?? 'Colour', slot });
  };
  const own = palette.room_dressing?.bridal_bouquet;
  if (own) add(own, 'Bridal bouquet');
  (palette.reception ?? []).slice(0, 5).forEach((h, i) => add(h, MAIN[i] ?? 'Colour'));
  return { status: 'ok', data: out };
}

/**
 * A design the browser sent, re-checked on the server against the florist's OWN library (sanitizeBouquetConfig against
 * bouquetOfferOf) and the makers' gate. Refused — never thinned — when any of that fails; the caller says so.
 */
export async function buildBouquetDesign(
  admin: SupabaseClient,
  args: { vendorProfileId: string; eventId: string; config: unknown; counts: unknown },
): Promise<{ ok: true; config: BouquetConfig; counts: BouquetCounts; options: BouquetShopOptions } | { ok: false; reason: 'unread' | 'off' | string }> {
  const [options, allowed] = await Promise.all([readShopBouquetMaker(admin, args.vendorProfileId), readShopBouquetToolOpen(admin, args.vendorProfileId, args.eventId)]);
  if (options.status === 'unread' || allowed.status === 'unread') return { ok: false, reason: 'unread' };
  if (options.status !== 'ok' || allowed.status !== 'ok' || !allowed.data) return { ok: false, reason: 'off' };
  const checked = sanitizeBouquetConfig(args.config, bouquetOfferOf(options.data));
  if (!checked.ok) return { ok: false, reason: checked.problem };
  return { ok: true, config: checked.config, counts: sanitizeBouquetCounts(args.counts, checked.config), options: options.data };
}

/** Stores a checked design once (service role — no browser writes). No cost is ever stored: the bride reads this row. */
export async function storeBouquetDesign(admin: SupabaseClient, args: { threadId: string; config: BouquetConfig; counts: BouquetCounts; userId: string | null }): Promise<string | null> {
  const { data, error } = await admin.from('bouquet_designs').insert({ thread_id: args.threadId, config: args.config, counts: args.counts, created_by: args.userId }).select('design_id').single();
  if (error || !data) {
    if (error) logQueryError('storeBouquetDesign', error, { thread_id: args.threadId }, 'graceful_degrade');
    return null;
  }
  return (data as { design_id: string }).design_id;
}

/** Removes a stored design whose message never posted. Best effort. */
export async function dropBouquetDesign(admin: SupabaseClient, designId: string): Promise<void> {
  const { error } = await admin.from('bouquet_designs').delete().eq('design_id', designId);
  if (error) logQueryError('dropBouquetDesign', error, { design_id: designId }, 'graceful_degrade');
}

export type StoredBouquetDesign = { designId: string; config: BouquetConfig; counts: BouquetCounts; createdAt: string };

/**
 * One stored design, on the reader's own session (RLS: thread members). The shape is re-checked against the whole
 * catalogue (the send checked it against the florist). A row that does not read is `unread`, never an empty bouquet.
 */
export async function readStoredBouquetDesign(supabase: SupabaseClient, args: { threadId: string; designId: string }): Promise<Read<StoredBouquetDesign>> {
  const { data, error } = await supabase.from('bouquet_designs').select('design_id, config, counts, created_at').eq('design_id', args.designId).eq('thread_id', args.threadId).maybeSingle();
  if (error) {
    logQueryError('readStoredBouquetDesign', error, { design_id: args.designId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const row = data as { design_id: string; config: unknown; counts: unknown; created_at: string };
  const checked = sanitizeBouquetConfig(row.config, { ...fullBouquetOffer(), copies: { max: Number.MAX_SAFE_INTEGER, nameRequired: false } });
  if (!checked.ok) {
    logQueryError('readStoredBouquetDesign.shape', { message: checked.problem }, { design_id: args.designId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: { designId: row.design_id, config: checked.config, counts: sanitizeBouquetCounts(row.counts, checked.config), createdAt: row.created_at } };
}
