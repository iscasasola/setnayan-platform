import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { resolveActiveShop, SHOP_UNREADABLE } from '@/lib/active-shop';
import { SHOP_PAGE_NOT_YOURS, SHOP_PAGE_OTHER_SHOP, SHOP_PAGE_ROLE_UNREAD, SHOP_WORK_IS_SET_BY, type ShopPageSeat } from '@/lib/shop-page-editor';
import { shopWriter } from '@/lib/shop-words.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { dutyMay } from '@/lib/vendor-duties';
import { canManageVendor, readVendorStanding } from '@/lib/vendor-role';

/**
 * WHO EDITS THE SHOP'S PAGE, AND WHAT THAT WRITES (the six roles, owner 19 Nov 2026: Marketing "Can: edit the shop page,
 * cards, photos, promos, ads"; a Shop Manager everything that is not the owner's own).
 *
 * The owner writes through their own session, as before. A Shop Manager or Marketing is asked for here, and the server
 * writes for them: so the columns are named below, and a save that carries any other column writes nothing. The shop is
 * always the gate's own; a form may only say which shop its page was drawn for, and a different one is refused.
 */
export const SHOP_PAGE_COLUMNS: ReadonlySet<string> = new Set([
  'tagline',
  'microsite_about',
  'microsite_sections',
  'microsite_featured_service_ids',
  'microsite_hero_photo_key',
  'microsite_accent',
  'microsite_pinned_review_id',
  'microsite_featured_editorial_ids',
  'microsite_video_ids',
  'portfolio_section_order',
  'gallery_video_links',
  'gallery_video_titles',
  'updated_at',
]);

export type ShopPageEditor = {
  ok: true;
  vendorProfileId: string;
  userId: string;
  /** This login owns the shop. */
  owned: boolean;
  /** The owner or a Shop Manager. */
  manages: boolean;
};

export async function resolveShopPageEditor(
  supabase: SupabaseClient,
  userId: string,
  drawnFor: FormDataEntryValue | null = null,
): Promise<ShopPageEditor | { ok: false; error: string }> {
  const active = await resolveActiveShop(supabase, userId).catch(() => 'unread' as const);
  if (active === 'unread') return { ok: false, error: SHOP_UNREADABLE };
  if (!active) return { ok: false, error: 'Supplier profile not found.' };
  const shop = active.vendorProfileId;
  if (typeof drawnFor === 'string' && drawnFor && drawnFor !== shop) return { ok: false, error: SHOP_PAGE_OTHER_SHOP };
  if (active.owned) return { ok: true, vendorProfileId: shop, userId, owned: true, manages: true };
  const standing = await readVendorStanding(supabase, userId, shop).catch(() => 'unread' as const);
  if (standing === 'unread') return { ok: false, error: SHOP_PAGE_ROLE_UNREAD };
  if (!standing || !dutyMay(standing.duty, 'shop_page')) return { ok: false, error: SHOP_PAGE_NOT_YOURS };
  return { ok: true, vendorProfileId: shop, userId, owned: false, manages: canManageVendor(standing.role) };
}

/** The same answer for a screen: which pens it draws, and what it says in place of the others. */
export async function readShopPageSeat(supabase: SupabaseClient, userId: string): Promise<ShopPageSeat> {
  const answer = await resolveShopPageEditor(supabase, userId);
  return answer.ok
    ? { page: true, manages: answer.manages, owned: answer.owned, why: null }
    : { page: false, manages: false, owned: false, why: answer.error };
}

/** The one write of the shop's page. `error` is the database's own, or a refusal when a column is not the page's. */
export async function writeShopPage(
  session: SupabaseClient,
  editor: ShopPageEditor,
  patch: Record<string, unknown>,
  server: () => SupabaseClient = createAdminClient,
): Promise<{ error: { code?: string; message: string } | null }> {
  const other = Object.keys(patch).filter((column) => !SHOP_PAGE_COLUMNS.has(column));
  if (other.length > 0) {
    const error = { code: '42501', message: 'a column that is not the page’s' };
    logQueryError('writeShopPage', error, { vendor_profile_id: editor.vendorProfileId });
    return { error };
  }
  const row = { ...patch, updated_at: new Date().toISOString() };
  const write = (editor.owned ? shopWriter(session, patch, server) : server())
    .from('vendor_profiles')
    .update(row)
    .eq('vendor_profile_id', editor.vendorProfileId);
  return editor.owned ? await write.eq('user_id', editor.userId) : await write;
}

/** What the shop takes on: a Shop Manager's to set, as the shop's days are. The social pages' consent is the owner's and is
 *  left out on purpose: a save for somebody else can't carry it. */
export const SHOP_WORK_COLUMNS: ReadonlySet<string> = new Set([
  'inner_radius_km',
  'outer_radius_km',
  'compatible_venue_settings',
  'compatible_ceremony_types',
  'venue_type',
  'same_day_available',
  'updated_at',
]);
const OWNERS_CONSENT = 'social_feature_opt_out';

/** The owner or a Shop Manager of the shop this login is standing in; a role that couldn't be read writes nothing. */
export async function resolveShopWorkEditor(supabase: SupabaseClient, userId: string): Promise<ShopPageEditor | { ok: false; error: string }> {
  const editor = await resolveShopPageEditor(supabase, userId);
  if (!editor.ok) return editor.error === SHOP_PAGE_NOT_YOURS ? { ok: false, error: SHOP_WORK_IS_SET_BY } : editor;
  return editor.manages ? editor : { ok: false, error: SHOP_WORK_IS_SET_BY };
}

/** The one write of those settings. `data` is the rows it reached: none means that nothing was saved. */
export async function writeShopWork(
  session: SupabaseClient,
  editor: ShopPageEditor,
  patch: Record<string, unknown>,
  server: () => SupabaseClient = createAdminClient,
): Promise<{ data: unknown[] | null; error: { code?: string; message: string } | null }> {
  const other = Object.keys(patch).filter((c) => !SHOP_WORK_COLUMNS.has(c) && !(editor.owned && c === OWNERS_CONSENT));
  if (other.length > 0 || !editor.manages) {
    const error = { code: '42501', message: 'a column or a person that is not this save’s' };
    logQueryError('writeShopWork', error, { vendor_profile_id: editor.vendorProfileId });
    return { data: null, error };
  }
  const write = (editor.owned ? session : server())
    .from('vendor_profiles')
    .update(patch)
    .eq('vendor_profile_id', editor.vendorProfileId);
  return await (editor.owned ? write.eq('user_id', editor.userId) : write).select('vendor_profile_id');
}
