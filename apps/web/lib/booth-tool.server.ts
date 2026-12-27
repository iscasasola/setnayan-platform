import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { isAdminProfile } from '@/lib/admin/admin-predicate';
import { logQueryError } from '@/lib/supabase/error-detect';
import type { Read } from '@/lib/cake-maker.server';

/**
 * 📸 MAY THIS PERSON TAKE PHOTOS FOR THIS SHOP'S SHOTS? The ONE answer: `shot_setup`, the record step and the scanner's
 * count all ask it. The Photobooth tool is NOT on sale (`BOOTH_TOOL_ON_SALE`), exactly as the Bouquet Maker stood
 * before its sale: closed to every shop, open to a Setnayan admin. On sale, a shop holds it the way it holds a maker
 * (`vendor_store_tool_open`: a paid month or year, on Pro or Ultra). A refused read is `unread`, never "open".
 */
export const BOOTH_TOOL = 'booth_tool';
export const BOOTH_TOOL_ON_SALE = false as boolean;

export async function readBoothToolOpen(
  admin: SupabaseClient,
  who: { vendorProfileId: string; userId: string; eventId: string },
): Promise<Read<boolean>> {
  try {
    // By id, never the session: a photo that lands in the background has none.
    const { data: person, error: personError } = await admin
      .from('users')
      .select('account_type, is_internal, is_team_member')
      .eq('user_id', who.userId)
      .maybeSingle();
    if (personError) {
      logQueryError('readBoothToolOpen.person', personError, { user_id: who.userId }, 'graceful_degrade');
      return { status: 'unread' };
    }
    const p = person as { account_type: string | null; is_internal: boolean | null; is_team_member: boolean | null } | null;
    if (isAdminProfile(p)) return { status: 'ok', data: true };
    if (!BOOTH_TOOL_ON_SALE) return { status: 'ok', data: false };

    const { data, error } = await admin.rpc('vendor_store_tool_open', {
      p_vendor_profile_id: who.vendorProfileId,
      p_tool: BOOTH_TOOL,
      p_event_id: who.eventId,
    });
    if (error) {
      logQueryError('readBoothToolOpen.shop', error, { vendor_profile_id: who.vendorProfileId }, 'graceful_degrade');
      return { status: 'unread' };
    }
    return { status: 'ok', data: data === true };
  } catch {
    return { status: 'unread' };
  }
}
