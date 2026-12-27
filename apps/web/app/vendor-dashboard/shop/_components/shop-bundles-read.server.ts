import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LockNeed } from '@/app/_components/lock/locked-feature';
import { readLockShop } from '@/lib/bundle-cards.server';
import { gatherInclusions } from '@/lib/bundle-sums';
import { canUse, papersProgress } from '@/lib/locks';
import { countActiveBookings } from '@/lib/package-draft-loader';
import { packageAuthoringEnabled } from '@/lib/package-authoring-flag';
import { interleaveServicePhotos } from '@/lib/service-cover-show';
import { createAdminClient } from '@/lib/supabase/admin';
import { logQueryError } from '@/lib/supabase/error-detect';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { countCompleteRequiredSlots, fetchLatestApplication, REQUIRED_DOC_COUNT, type DocUploadMap } from '@/lib/vendor-verification';
import { VENDOR_PACKAGE_SELECT } from '@/lib/vendor-packages';
import type { ShopBundle } from './shop-bundles';

/**
 * 📦 THE BUNDLES READ — what `<ShopBundles>` draws, in one round (five-tab supplier dashboard, owner 1 Dec 2026). It
 * MOVED here, unchanged, out of the old Shop page when the bundles left the Shop face for the Services tab (brief § 4.3
 * "Remove from face: services list · bundles"). Whatever page lists the shop's bundles mounts
 * `<ShopBundles bundles={…} lock={…} cards={…} />` with this — one reader, never a second copy.
 *
 * `bundles`: null = unread; [] while the flag (NEXT_PUBLIC_PACKAGE_AUTHORING) is off. `lock`: the Bundle Maker's lock —
 * the same `canUse` the save asks (lib/locks.ts); unread → no lock row, the save still refuses on the server.
 * 🔒 shop/bundle-cards-wear-the-card-row.test.ts
 */
export async function readShopBundles(supabase: SupabaseClient, vendorId: string): Promise<{ bundles: ShopBundle[] | null; lock: LockNeed | null }> {
  if (!packageAuthoringEnabled()) return { bundles: [], lock: null };
  const verifyAppRead = fetchLatestApplication(supabase, vendorId).catch((err: unknown) => {
    logQueryError('ShopBundles.latestApplication', err, { vendorId }, 'graceful_degrade');
    return null;
  });
  // 🔒 The Bundle Maker's lock facts, started now and awaited with the bundles (one round of reads, never one after another).
  const lockRead = readLockShop(supabase, vendorId);
  const bundlesRead: Promise<ShopBundle[] | null> = (async () => {
    try {
      const { data, error } = await supabase
        .from('vendor_packages')
        .select(`${VENDOR_PACKAGE_SELECT}, vendor_package_items(vendor_service_id, display_order, vendor_services(title, starting_price_php, primary_photo_r2_key, showcase_photo_r2_keys, vendor_service_inclusions(label, sort_order)))`)
        .eq('vendor_profile_id', vendorId)
        .order('updated_at', { ascending: false });
      if (error) {
        logQueryError('ShopBundles.bundles', error, { vendorId }, 'graceful_degrade');
        return null;
      }
      type Line = { vendor_service_id: string | null; display_order: number | null; vendor_services: { title: string | null; starting_price_php: number | string | null; primary_photo_r2_key?: string | null; showcase_photo_r2_keys?: string[] | null; vendor_service_inclusions?: { label: string; sort_order: number | null }[] | null } | null };
      const rows = (data ?? []) as unknown as Array<{ package_id: string; package_name: string | null; total_price_centavos: number | null; is_active: boolean | null; vendor_package_items?: Line[] | null }>;
      // 🔒 Open bookings per bundle — the card row refuses Offline and Delete while any is open (11 Nov). One count
      // each (bundles are few); an unread count stays null and the row says so, never reads as "none".
      const admin = createAdminClient();
      const open = await Promise.all(rows.map((p) => countActiveBookings(supabase, admin, vendorId, p.package_id, 'online')));
      // 🎞 A bundle's cover plays its services' photos (owner 12 Nov) — each card's cover + showcase, resolved the way
      // this page resolves every photo, all at once; one bad ref only drops that photo.
      const photosOf = await Promise.all(
        rows.map((p) =>
          Promise.all(
            (p.vendor_package_items ?? [])
              .filter((l) => l.vendor_service_id)
              .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0))
              .map(async (l) => ({
                name: l.vendor_services?.title?.trim() || 'Service card',
                urls: await Promise.all(
                  [l.vendor_services?.primary_photo_r2_key ?? null, ...(l.vendor_services?.showcase_photo_r2_keys ?? []).slice(0, 5)].map((k) =>
                    k
                      ? displayUrlForStoredAsset(k).catch((err) => {
                          // One photo that will not resolve drops out of the bundle's slideshow; the rest still play.
                          logQueryError('ShopBundles.bundlePhoto', err, { vendorId, packageId: p.package_id }, 'graceful_degrade');
                          return null;
                        })
                      : Promise.resolve(null),
                  ),
                ),
              })),
          ),
        ),
      );
      return rows.map((p, i) => {
        const cardLines = (p.vendor_package_items ?? []).filter((l) => l.vendor_service_id).sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
        const prices = cardLines.map((l) => (l.vendor_services?.starting_price_php == null ? null : Number(l.vendor_services.starting_price_php)));
        return {
          id: p.package_id,
          name: p.package_name?.trim() || 'Untitled bundle',
          priceCentavos: p.total_price_centavos ?? null,
          live: p.is_active === true,
          cardNames: cardLines.map((l) => l.vendor_services?.title?.trim() || 'Service card'),
          // What the couple gets, as the Bundle Maker gathers it: every card's inclusions, merged (lib/bundle-sums.ts).
          includes: gatherInclusions(
            cardLines.map((l) => ({
              id: l.vendor_service_id ?? '',
              name: l.vendor_services?.title?.trim() || 'Service card',
              pricePhp: null,
              discounts: [],
              inclusions: [...(l.vendor_services?.vendor_service_inclusions ?? [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((i) => ({ label: i.label })),
            })),
          ).map((g) => g.label),
          cardsAlonePhp: prices.length > 0 && prices.every((x) => x != null && Number.isFinite(x)) ? prices.reduce((a: number, x) => a + (x as number), 0) : null,
          openBookings: open[i] ?? null,
          photos: interleaveServicePhotos(photosOf[i] ?? []),
        };
      });
    } catch (err) {
      logQueryError('ShopBundles.bundles', err, { vendorId });
      return null;
    }
  })();
  const [bundles, lockShop, verifyApp] = await Promise.all([bundlesRead, lockRead, verifyAppRead]);
  const lock: LockNeed | null =
    lockShop && !canUse('bundleMaker', lockShop).ok
      ? { kind: 'verify', progress: papersProgress(verifyApp ? { done: countCompleteRequiredSlots((verifyApp.doc_uploads ?? {}) as DocUploadMap), of: REQUIRED_DOC_COUNT } : null) }
      : null;
  return { bundles, lock };
}
