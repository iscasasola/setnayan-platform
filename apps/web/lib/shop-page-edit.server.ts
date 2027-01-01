import 'server-only';

import type { SupabaseClient } from '@supabase/supabase-js';

import { resolveActiveShop, SHOP_UNREADABLE } from '@/lib/active-shop';
import { SHOP_PAGE_NOT_YOURS, SHOP_PAGE_OTHER_SHOP, SHOP_PAGE_ROLE_UNREAD, type ShopPageSeat } from '@/lib/shop-page-editor';
import { shopWriter } from '@/lib/shop-words.server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { dutyMay } from '@/lib/vendor-duties';
import { fetchCorrectionRequests, type VendorCorrectionRequestRow } from '@/lib/vendor-corrections';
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

/**
 * The asks that are waiting on Setnayan ("change my number"). The list opens to the owner's own session; a Shop Manager,
 * who may ask too, gets this shop's rows from the server. Everybody else's session answers with nothing.
 */
export async function readOpenCorrections(
  supabase: SupabaseClient,
  seat: Promise<ShopPageSeat>,
  vendorProfileId: string,
): Promise<VendorCorrectionRequestRow[]> {
  const { manages, owned } = await seat;
  return fetchCorrectionRequests(manages && !owned ? createAdminClient() : supabase, { status: 'open', vendorProfileId });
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
