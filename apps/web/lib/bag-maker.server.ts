import 'server-only';
/**
 * 👜 THE BAG MAKER — the reads and writes (rules in ./bag-maker.ts and ./bag-config.ts).
 *
 * Every read here is HONEST: a refused read is `{ status: 'unread' }`, never an empty Bag Maker. The shop's library is
 * read SERVER-SIDE for a bride, with the admin client scoped to the shop of her own chat (the caller proves the thread
 * first, on her own session). Nothing here trusts the browser's word for a shop, a shape or a price.
 *
 * 🧵 Match my gown (plan §5, owner 12 Dec: yes): the bride's own gown design — sent in a chat of THIS event with any
 * gown shop — is read on HER session (the gown_designs read policy admits the event's hosts). Only its colour, the name
 * of its fabric card and its lace motif leave this file. Never her measurements, never the gown shop's prices.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { logQueryError } from '@/lib/supabase/error-detect';
import { sanitizeRolePalette } from '@/lib/mood-board';
import { nearestColorName } from '@/lib/color-names';
import { readShopMakerOpen } from '@/lib/makers.server';
import type { Read } from '@/lib/cake-maker.server';
import { GOWN_COLOURS, GOWN_LACES, GOWN_STOCK_FABRICS } from '@/lib/gown-config';
import { BAG_FABRICS, BAG_LACES, fullBagOffer, sanitizeBagConfig, type BagColour, type BagConfig, type BagFabric, type BagLace } from '@/lib/bag-config';
import { bagOfferOf, sanitizeBagShopOptions, type BagShopOptions } from '@/lib/bag-maker';

export type { Read };

/** The shop's library. `none` = never set up; a stored row that no longer reads is `unread`. */
export async function readShopBagMaker(client: SupabaseClient, vendorProfileId: string): Promise<Read<BagShopOptions>> {
  const { data, error } = await client.from('vendor_bag_makers').select('options').eq('vendor_profile_id', vendorProfileId).maybeSingle();
  if (error) {
    logQueryError('readShopBagMaker', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const checked = sanitizeBagShopOptions((data as { options: unknown }).options);
  if (!checked.ok) {
    logQueryError('readShopBagMaker.shape', { message: checked.problem }, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: checked.options };
}

/** The Bag Maker's gate — the makers' one door (`readShopMakerOpen`, lib/makers.server.ts) for `bag`. */
export function readShopBagToolOpen(admin: SupabaseClient, vendorProfileId: string, eventId: string | null = null): Promise<Read<boolean>> {
  return readShopMakerOpen(admin, vendorProfileId, 'bag', eventId);
}

/** Is "Design a bag" offered in a chat with this shop? Its library is set up AND the shop holds the maker now. */
export async function readBagMakerOn(admin: SupabaseClient, vendorProfileId: string): Promise<Read<boolean>> {
  const [options, allowed] = await Promise.all([readShopBagMaker(admin, vendorProfileId), readShopBagToolOpen(admin, vendorProfileId)]);
  if (options.status === 'unread' || allowed.status === 'unread') return { status: 'unread' };
  return { status: 'ok', data: options.status === 'ok' && allowed.status === 'ok' && allowed.data };
}

/** Saves the shop's library (service role, after the caller checked the shop and the maker). False = not saved. */
export async function saveShopBagMaker(admin: SupabaseClient, args: { vendorProfileId: string; options: BagShopOptions; userId: string }): Promise<boolean> {
  const { error } = await admin
    .from('vendor_bag_makers')
    .upsert({ vendor_profile_id: args.vendorProfileId, options: args.options, updated_by: args.userId, updated_at: new Date().toISOString() }, { onConflict: 'vendor_profile_id' });
  if (error) {
    logQueryError('saveShopBagMaker', error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
    return false;
  }
  return true;
}

export type MoodBagColour = BagColour & { slot: string };
const MAIN = ['Dominant', 'Supporting', 'Accent', 'Neutral', 'Accent 2'];
const HEX = /^#[0-9a-fA-F]{6}$/;

/** The couple's own Mood Board colours (the five main ones, read the way the cake maker reads them), on their session. */
export async function readMoodBagColours(supabase: SupabaseClient, eventId: string): Promise<Read<MoodBagColour[]>> {
  const { data, error } = await supabase.from('events').select('role_palette').eq('event_id', eventId).maybeSingle();
  if (error) {
    logQueryError('readMoodBagColours', error, { event_id: eventId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const palette = sanitizeRolePalette((data as { role_palette: unknown }).role_palette);
  const seen = new Set<string>();
  const out: MoodBagColour[] = [];
  (palette.reception ?? [])
    .filter((h) => HEX.test(h))
    .slice(0, 5)
    .forEach((h, i) => {
      const hex = h.toUpperCase();
      if (seen.has(hex)) return;
      seen.add(hex);
      out.push({ hex, name: nearestColorName(h.toLowerCase()) ?? 'Colour', slot: MAIN[i] ?? 'Colour' });
    });
  return { status: 'ok', data: out };
}

/** What "Match my gown" may know of her gown: its colour, its fabric card's name, its lace motif. Nothing else. */
export type BagGownMatch = { colour: BagColour; fabricName: string; fabric: BagFabric | null; laceName: string | null; lace: BagLace | null };

/** Only these three fields of a gown design are read — the rest of the row never leaves the database. */
export function gownMatchOf(config: unknown): BagGownMatch | null {
  const c = (config ?? {}) as Record<string, unknown>;
  const stock = GOWN_COLOURS.find((x) => x.id === c.colour);
  const hex = c.colour === 'custom' ? c.colourHex : stock?.hex;
  if (typeof hex !== 'string' || !HEX.test(hex)) return null;
  const name = c.colour === 'custom' ? (nearestColorName(hex.toLowerCase()) ?? 'Her gown’s colour') : (stock?.label ?? 'Her gown’s colour');
  const fabricId = typeof c.fabric === 'string' ? c.fabric : '';
  const fabricName = GOWN_STOCK_FABRICS.find((f) => f.id === fabricId)?.label ?? 'Her gown’s fabric';
  const fabric = BAG_FABRICS.some((f) => f.id === fabricId) ? (fabricId as BagFabric) : null;
  const laceId = typeof c.lace === 'string' && c.lace !== 'none' ? c.lace : null;
  const laceName = laceId ? (GOWN_LACES.find((l) => l.id === laceId)?.label ?? null) : null;
  const lace = laceId && BAG_LACES.some((l) => l.id === laceId) ? (laceId as BagLace) : null;
  return { colour: { hex: hex.toUpperCase(), name: `${name} (her gown)` }, fabricName, fabric, laceName, lace };
}

/** Her latest gown design in this event's chats, read on HER session (RLS), reduced to `BagGownMatch`. */
export async function readBagGownMatch(supabase: SupabaseClient, eventId: string): Promise<Read<BagGownMatch>> {
  const threads = await supabase.from('chat_threads').select('thread_id').eq('event_id', eventId);
  if (threads.error) {
    logQueryError('readBagGownMatch.threads', threads.error, { event_id: eventId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  const ids = ((threads.data ?? []) as { thread_id: string }[]).map((t) => t.thread_id);
  if (ids.length === 0) return { status: 'none' };
  const { data, error } = await supabase.from('gown_designs').select('config').in('thread_id', ids).order('created_at', { ascending: false }).limit(1);
  if (error) {
    logQueryError('readBagGownMatch', error, { event_id: eventId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  const row = ((data ?? []) as { config: unknown }[])[0];
  if (!row) return { status: 'none' };
  const match = gownMatchOf(row.config);
  return match ? { status: 'ok', data: match } : { status: 'none' };
}

/**
 * A design the browser sent, re-checked on the server against the shop's OWN library (sanitizeBagConfig against
 * bagOfferOf) and the makers' gate. Refused — never thinned — when any of that fails; the caller says so.
 */
export async function buildBagDesign(admin: SupabaseClient, args: { vendorProfileId: string; eventId: string; config: unknown }): Promise<{ ok: true; config: BagConfig; options: BagShopOptions } | { ok: false; reason: 'unread' | 'off' | string }> {
  const [options, allowed] = await Promise.all([readShopBagMaker(admin, args.vendorProfileId), readShopBagToolOpen(admin, args.vendorProfileId, args.eventId)]);
  if (options.status === 'unread' || allowed.status === 'unread') return { ok: false, reason: 'unread' };
  if (options.status !== 'ok' || allowed.status !== 'ok' || !allowed.data) return { ok: false, reason: 'off' };
  const checked = sanitizeBagConfig(args.config, bagOfferOf(options.data));
  if (!checked.ok) return { ok: false, reason: checked.problem };
  return { ok: true, config: checked.config, options: options.data };
}

/** Stores a checked design once (service role — no browser writes). No cost is ever stored: the bride reads this row. */
export async function storeBagDesign(admin: SupabaseClient, args: { threadId: string; config: BagConfig; userId: string | null }): Promise<string | null> {
  const { data, error } = await admin.from('bag_designs').insert({ thread_id: args.threadId, config: args.config, created_by: args.userId }).select('design_id').single();
  if (error || !data) {
    if (error) logQueryError('storeBagDesign', error, { thread_id: args.threadId }, 'graceful_degrade');
    return null;
  }
  return (data as { design_id: string }).design_id;
}

/** Removes a stored design whose message never posted. Best effort. */
export async function dropBagDesign(admin: SupabaseClient, designId: string): Promise<void> {
  const { error } = await admin.from('bag_designs').delete().eq('design_id', designId);
  if (error) logQueryError('dropBagDesign', error, { design_id: designId }, 'graceful_degrade');
}

export type StoredBagDesign = { designId: string; config: BagConfig; createdAt: string };

/**
 * One stored design, on the reader's own session (RLS: thread members). The shape is re-checked against the whole
 * catalog (the send checked it against the shop). A row that does not read is `unread`, never an empty bag.
 */
export async function readStoredBagDesign(supabase: SupabaseClient, args: { threadId: string; designId: string }): Promise<Read<StoredBagDesign>> {
  const { data, error } = await supabase.from('bag_designs').select('design_id, config, created_at').eq('design_id', args.designId).eq('thread_id', args.threadId).maybeSingle();
  if (error) {
    logQueryError('readStoredBagDesign', error, { design_id: args.designId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const row = data as { design_id: string; config: unknown; created_at: string };
  const checked = sanitizeBagConfig(row.config, fullBagOffer());
  if (!checked.ok) {
    logQueryError('readStoredBagDesign.shape', { message: checked.problem }, { design_id: args.designId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: { designId: row.design_id, config: checked.config, createdAt: row.created_at } };
}
