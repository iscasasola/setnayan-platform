import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { BOOTH_TOOL, readBoothToolOpen } from '@/lib/booth-tool.server';
import { formatLongDate } from '@/lib/format-date';
import { resolveEventMonogramSvg } from '@/lib/monogram-svg-safe';
import { publicEventPath } from '@/lib/public-event-url';
import { shopPath } from '@/lib/shop-address';
import { fetchShopWalletBalance } from '@/lib/shop-wallet.server';
import { siteOrigin } from '@/lib/site-origin';
import { scanRefusalWords } from '@/lib/supplier-scan';
import { scanRefusalFor } from '@/lib/scan-refusal.server';
import type { ShotLook, ShotPhotoReply, ShotPhotoRow } from '@/lib/supplier-shot-photos';
import { displayLogoUrl, displayUrlForStoredAsset } from '@/lib/uploads';

/**
 * 📸 A SHOT'S PHOTOS, SERVER SIDE — ops of the ONE `supplierScan` action (no action of its own; lib/supplier-shot-photos.ts
 * says the shapes). Both run as the person holding the scanner: the database functions ask the scanner's own booking
 * check (`supplier_scan_shop_for`) before anything is read or made.
 */
const TRY_AGAIN = 'Couldn’t load the photos just now. Try again.';

type Setup = Extract<ShotPhotoReply, { op: 'shot_setup' }>['result'];
type Photos = Extract<ShotPhotoReply, { op: 'shot_photos' }>['result'];

export async function readShotSetup(eventId: string, coverageId: number): Promise<Setup> {
  if (!Number.isSafeInteger(coverageId) || coverageId <= 0) return { ok: false, error: scanRefusalWords('') };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: 'Please sign in again.' };

  // The booking check first, and whose shop this is — before the tool is asked, and before any camera is made.
  const { data: tally, error: shopError } = await supabase.rpc('supplier_scan_tally', { p_event_id: eventId, p_coverage_id: coverageId });
  const vendorProfileId = (tally as { vendor_profile_id?: string } | null)?.vendor_profile_id;
  if (shopError || !vendorProfileId) {
    if (shopError) logQueryError('shotSetup.shop', shopError, { eventId, coverageId });
    return { ok: false, error: await scanRefusalFor({ userId: auth.user.id, eventId, coverageId }, shopError) };
  }

  const admin = createAdminClient();
  const [open, look] = await Promise.all([
    readBoothToolOpen(admin, { vendorProfileId, userId: auth.user.id, eventId }),
    readShotLook(admin, eventId, vendorProfileId),
  ]);
  if (open.status !== 'ok' || !look) return { ok: false, error: TRY_AGAIN };
  // A shop without the tool gets no camera at the event: nothing is written for it.
  if (!open.data) return { ok: true, setup: { access: 'locked', seatToken: null, ownerTag: null, credits: null, creditsLowAt: null, look } };

  const [camera, credits, creditsLowAt] = await Promise.all([
    supabase.rpc('supplier_shot_camera', { p_event_id: eventId, p_coverage_id: coverageId }),
    fetchShopWalletBalance(admin, vendorProfileId),
    readCreditsLowAt(admin),
  ]);
  const token = (camera.data as { token?: string } | null)?.token ?? null;
  if (camera.error || !token) {
    if (camera.error) logQueryError('shotSetup.camera', camera.error, { eventId, coverageId });
    return { ok: false, error: TRY_AGAIN };
  }
  return { ok: true, setup: { access: 'open', seatToken: token, ownerTag: token, credits, creditsLowAt, look } };
}

/** A tenth of what a paid month of the tool brings (`included_papic_credits`, set on its price row). */
async function readCreditsLowAt(admin: SupabaseClient): Promise<number | null> {
  const { data, error } = await admin.from('vendor_billing_catalog').select('included_papic_credits').eq('sku_code', `vendor_tool_${BOOTH_TOOL}`).maybeSingle();
  if (error) logQueryError('shotSetup.creditsLowAt', error, {}, 'graceful_degrade');
  const n = (data as { included_papic_credits: number | null } | null)?.included_papic_credits;
  return typeof n === 'number' ? Math.floor(n / 10) : null;
}

/** What the frame prints. Null = the event or the shop could not be read (never a frame with a missing name). */
async function readShotLook(admin: SupabaseClient, eventId: string, vendorProfileId: string): Promise<ShotLook | null> {
  const [ev, shop] = await Promise.all([
    admin
      .from('events')
      .select('display_name, event_date, event_date_precision, slug, monogram_custom_svg, monogram_uploaded_svg, logo_wanted')
      .eq('event_id', eventId)
      .maybeSingle(),
    admin.from('vendor_profiles').select('business_name, business_slug, logo_url').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
  ]);
  if (ev.error) logQueryError('shotSetup.event', ev.error, { eventId });
  if (shop.error) logQueryError('shotSetup.shopLook', shop.error, { vendorProfileId });
  if (!ev.data || !shop.data) return null;
  const e = ev.data as {
    display_name: string | null;
    event_date: string | null;
    event_date_precision: string | null;
    slug: string | null;
    monogram_custom_svg: string | null;
    monogram_uploaded_svg: string | null;
    logo_wanted: boolean | null;
  };
  const s = shop.data as { business_name: string | null; business_slug: string | null; logo_url: string | null };
  const origin = siteOrigin();
  return {
    names: e.display_name?.trim() ?? '',
    dateLabel: e.event_date && e.event_date_precision === 'day' ? formatLongDate(e.event_date) : '',
    shopName: s.business_name?.trim() ?? '',
    shopLogoUrl: await displayLogoUrl({ logo_url: s.logo_url }).catch(() => null),
    shopUrl: s.business_slug ? `${origin}${shopPath(s.business_slug)}` : origin,
    storyUrl: e.slug ? `${origin}${publicEventPath(e.slug)}` : null,
    monogramSvg: resolveEventMonogramSvg(e),
  };
}

export async function readShotPhotos(eventId: string, coverageId: number, number: number): Promise<Photos> {
  if (![coverageId, number].every((n) => Number.isSafeInteger(n) && n > 0)) return { ok: false, error: scanRefusalWords('') };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('supplier_shot_photo_list', { p_event_id: eventId, p_coverage_id: coverageId, p_number: number });
  if (error) {
    logQueryError('shotPhotos', error, { eventId, coverageId });
    const { data: auth } = await supabase.auth.getUser();
    return { ok: false, error: auth.user ? await scanRefusalFor({ userId: auth.user.id, eventId, coverageId }, error) : 'Please sign in again.' };
  }
  const rows = (data ?? []) as { photo_id: string; image_ref: string | null; sent: number; seen: number }[];
  const photos: ShotPhotoRow[] = await Promise.all(
    rows.map(async (r) => ({
      photoId: r.photo_id,
      url: r.image_ref ? await displayUrlForStoredAsset(r.image_ref).catch(() => null) : null,
      sent: r.sent,
      seen: r.seen,
    })),
  );
  return { ok: true, photos };
}
