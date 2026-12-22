import 'server-only';
/**
 * 👟 THE SHOE MAKER — the reads and writes (rules in ./shoe-maker.ts, ./shoe-shop.ts and ./shoe-config.ts). Owner, 21
 * Dec 2026: *"make ring maker and other makers live"* (specs SHOE_MAKER_PLAN_2026-12-12 S3, S4).
 *
 * Every read is HONEST, as the Cake and Gown Makers' are (`lib/cake-maker.server.ts`, `lib/gown-maker.server.ts`): a
 * refused read is `{ status: 'unread' }`, never "off" and never "on"; a stored value that no longer checks out is
 * `unread` too, never an empty library. The gate is the one maker door, `readShopMakerOpen` (lib/makers.server.ts).
 * Writes go through the service role after the caller checked the shop, the role and the plan; the tables
 * (migration 20271387876315) grant `authenticated` SELECT alone.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { readShopMakerOpen } from '@/lib/makers.server';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { Read } from '@/lib/cake-maker.server';
import { sanitizeShoeConfig, type ShoeConfig } from '@/lib/shoe-config';
import { sanitizeShoeShopOptions, type ShoeShopOptions } from '@/lib/shoe-shop';
import type { ShoeDesign, ShoeDesignRow } from '@/lib/shoe-maker';
import { sanitizeShoeFeet, sanitizeShoeFit, type ShoeFeet, type ShoeFit } from '@/lib/shoe-fit';
import { shoeGownMatchOf } from '@/lib/shoe-gown-read';
import type { ShoeGownMatch } from '@/lib/shoe-gown';

/** The Shoe Maker's gate — the one answer (held in the Toolkit AND on Pro or Ultra) for `shoe_tool`. */
export function readShopShoeToolOpen(admin: SupabaseClient, vendorProfileId: string, eventId: string | null = null): Promise<Read<boolean>> {
  return readShopMakerOpen(admin, vendorProfileId, 'shoe', eventId);
}

/** The shop's library. `none` = never set up; a stored row that no longer reads is `unread`. */
export async function readShopShoeMaker(client: SupabaseClient, vendorProfileId: string): Promise<Read<ShoeShopOptions>> {
  const { data, error } = await client.from('vendor_shoe_makers').select('options').eq('vendor_profile_id', vendorProfileId).maybeSingle();
  if (error) {
    logQueryError('readShopShoeMaker', error, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const checked = sanitizeShoeShopOptions((data as { options: unknown }).options);
  if (!checked.ok) {
    logQueryError('readShopShoeMaker.shape', { message: checked.problem }, { vendor_profile_id: vendorProfileId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: checked.options };
}

/** Saves the shop's library (service role, after the caller checked the shop, the role and the plan). False = not saved. */
export async function saveShopShoeMaker(admin: SupabaseClient, args: { vendorProfileId: string; options: ShoeShopOptions; userId: string }): Promise<boolean> {
  const { error } = await admin
    .from('vendor_shoe_makers')
    .upsert({ vendor_profile_id: args.vendorProfileId, options: args.options, updated_by: args.userId, updated_at: new Date().toISOString() }, { onConflict: 'vendor_profile_id' });
  if (error) {
    logQueryError('saveShopShoeMaker', error, { vendor_profile_id: args.vendorProfileId }, 'graceful_degrade');
    return false;
  }
  return true;
}

/** Is "Design shoes" offered in a chat with this shop? Set up AND open now. `unread` → show nothing new. */
export async function readShoeMakerOn(admin: SupabaseClient, vendorProfileId: string): Promise<Read<boolean>> {
  const [options, allowed] = await Promise.all([readShopShoeMaker(admin, vendorProfileId), readShopShoeToolOpen(admin, vendorProfileId)]);
  if (options.status === 'unread' || allowed.status === 'unread') return { status: 'unread' };
  return { status: 'ok', data: options.status === 'ok' && allowed.status === 'ok' && allowed.data };
}

/** Stores a checked design once (service role). No price is stored: the shop quotes. */
export async function storeShoeDesign(
  admin: SupabaseClient,
  args: { threadId: string; vendorProfileId: string; config: ShoeConfig; design: ShoeDesign; feet: unknown | null; userId: string | null },
): Promise<string | null> {
  const { data, error } = await admin
    .from('shoe_designs')
    .insert({ thread_id: args.threadId, vendor_profile_id: args.vendorProfileId, config: args.config, design: args.design, feet: args.feet, created_by: args.userId })
    .select('design_id')
    .single();
  if (error || !data) {
    if (error) logQueryError('storeShoeDesign', error, { thread_id: args.threadId }, 'graceful_degrade');
    return null;
  }
  return (data as { design_id: string }).design_id;
}

/** Removes a stored design whose message never posted. Best effort. */
export async function dropShoeDesign(admin: SupabaseClient, designId: string): Promise<void> {
  const { error } = await admin.from('shoe_designs').delete().eq('design_id', designId);
  if (error) logQueryError('dropShoeDesign', error, { design_id: designId }, 'graceful_degrade');
}

export type StoredShoeDesign = { designId: string; vendorProfileId: string; config: ShoeConfig; design: ShoeDesign; feet: unknown | null; createdAt: string };

/** The stored words: a title and label/words rows, or null when they no longer read. */
export function shoeStoredDesignOf(v: unknown): ShoeDesign | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const d = v as { title?: unknown; rows?: unknown };
  if (typeof d.title !== 'string' || !Array.isArray(d.rows) || d.rows.length > 30) return null;
  const rows: ShoeDesignRow[] = [];
  for (const r of d.rows) {
    if (!r || typeof r !== 'object') return null;
    const { label, words } = r as { label?: unknown; words?: unknown };
    if (typeof label !== 'string' || typeof words !== 'string') return null;
    rows.push({ label, words });
  }
  return { title: d.title, rows };
}

/** One stored design, on the reader's own session (RLS: the chat's members and that shop). */
export async function readStoredShoeDesign(supabase: SupabaseClient, args: { threadId: string; designId: string }): Promise<Read<StoredShoeDesign>> {
  const { data, error } = await supabase
    .from('shoe_designs')
    .select('design_id, vendor_profile_id, config, design, feet, created_at')
    .eq('design_id', args.designId)
    .eq('thread_id', args.threadId)
    .maybeSingle();
  if (error) {
    logQueryError('readStoredShoeDesign', error, { design_id: args.designId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const r = data as { design_id: string; vendor_profile_id: string; config: unknown; design: unknown; feet: unknown; created_at: string };
  const config = sanitizeShoeConfig(r.config);
  const design = shoeStoredDesignOf(r.design);
  if (!config.ok || !design) {
    logQueryError('readStoredShoeDesign.shape', { message: 'shape' }, { design_id: args.designId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: { designId: r.design_id, vendorProfileId: r.vendor_profile_id, config: config.config, design, feet: r.feet ?? null, createdAt: r.created_at } };
}

// ── S5: the feet and the shoemaker's fit ──────────────────────────────────────────────────────────────────────────

/** The stored feet on a design: null is "sent without feet"; a value that no longer checks out is `unread`. */
export function shoeStoredFeetOf(v: unknown): Read<ShoeFeet> {
  if (v == null) return { status: 'none' };
  const f = sanitizeShoeFeet(v);
  return f.ok ? { status: 'ok', data: f.feet } : { status: 'unread' };
}

/** The shoemaker's fit for one design, on the reader's own session (RLS: the shop alone). */
export async function readShoeFitting(supabase: SupabaseClient, designId: string): Promise<Read<{ fit: ShoeFit; fitAt: string }>> {
  const { data, error } = await supabase.from('shoe_fittings').select('fit, fit_at').eq('design_id', designId).maybeSingle();
  if (error) {
    logQueryError('readShoeFitting', error, { design_id: designId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  const r = data as { fit: unknown; fit_at: string };
  const fit = sanitizeShoeFit(r.fit);
  if (!fit.ok) {
    logQueryError('readShoeFitting.shape', { message: fit.problem }, { design_id: designId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  return { status: 'ok', data: { fit: fit.fit, fitAt: r.fit_at } };
}

/** Saves the shoemaker's fit (service role, after the caller checked the design is its shop's). */
export async function saveShoeFitting(admin: SupabaseClient, args: { designId: string; fit: ShoeFit; userId: string }): Promise<boolean> {
  const { error } = await admin
    .from('shoe_fittings')
    .upsert({ design_id: args.designId, fit: args.fit, fit_at: new Date().toISOString(), updated_by: args.userId }, { onConflict: 'design_id' });
  if (error) {
    logQueryError('saveShoeFitting', error, { design_id: args.designId }, 'graceful_degrade');
    return false;
  }
  return true;
}

/** The person's own kept feet, on their own session (RLS: the person alone). */
export async function readKeptShoeFeet(supabase: SupabaseClient, userId: string): Promise<Read<ShoeFeet>> {
  const { data, error } = await supabase.from('shoe_client_feet').select('feet').eq('user_id', userId).maybeSingle();
  if (error) {
    logQueryError('readKeptShoeFeet', error, {}, 'graceful_degrade');
    return { status: 'unread' };
  }
  if (!data) return { status: 'none' };
  return shoeStoredFeetOf((data as { feet: unknown }).feet);
}

/** Keeps the person's feet on their record, only with their yes (service role; the caller is the person). */
export async function keepShoeFeet(admin: SupabaseClient, args: { userId: string; feet: ShoeFeet }): Promise<boolean> {
  const { error } = await admin.from('shoe_client_feet').upsert({ user_id: args.userId, feet: args.feet, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) {
    logQueryError('keepShoeFeet', error, {}, 'graceful_degrade');
    return false;
  }
  return true;
}

/** Forgets the person's kept feet. False = not forgotten (say so; never "forgotten" on a failed write). */
export async function forgetShoeFeet(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { error } = await admin.from('shoe_client_feet').delete().eq('user_id', userId);
  if (error) {
    logQueryError('forgetShoeFeet', error, {}, 'graceful_degrade');
    return false;
  }
  return true;
}

// ── v2: Match my gown ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Her latest gown design in this event's chats, read on HER session (RLS: `gown_designs_member_read` admits the event's
 * hosts), reduced to `ShoeGownMatch` — the Bag Maker's rule (`readBagGownMatch`). Only `config` is selected, and of it
 * only the colour, fabric and lace are read (lib/shoe-gown-read.ts). Never her measurements, never the gown shop's prices.
 */
export async function readShoeGownMatch(supabase: SupabaseClient, eventId: string): Promise<Read<ShoeGownMatch>> {
  const threads = await supabase.from('chat_threads').select('thread_id').eq('event_id', eventId);
  if (threads.error) {
    logQueryError('readShoeGownMatch.threads', threads.error, { event_id: eventId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  const ids = ((threads.data ?? []) as { thread_id: string }[]).map((t) => t.thread_id);
  if (ids.length === 0) return { status: 'none' };
  const { data, error } = await supabase.from('gown_designs').select('config').in('thread_id', ids).order('created_at', { ascending: false }).limit(1);
  if (error) {
    logQueryError('readShoeGownMatch', error, { event_id: eventId }, 'graceful_degrade');
    return { status: 'unread' };
  }
  const row = ((data ?? []) as { config: unknown }[])[0];
  if (!row) return { status: 'none' };
  const match = shoeGownMatchOf(row.config);
  return match ? { status: 'ok', data: match } : { status: 'none' };
}
