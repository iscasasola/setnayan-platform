import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { logQueryError } from '@/lib/supabase/error-detect';
import { papersProgress } from '@/lib/locks';
import { blankOffer, offerStatus, type OfferWho } from '@/lib/offers';
import { collapseToPickerDays, phTodayIso } from '@/lib/vendor-day-picker';
import { fetchVendorRoomEventsDetailed } from '@/lib/vendor-room-access';
import { countCompleteRequiredSlots, fetchLatestApplication, REQUIRED_DOC_SLOT_KEYS, type DocUploadMap } from '@/lib/vendor-verification';
import { ShopMakers, type BookedDay, type OfferTileFacts } from './shop-makers';
import { shopFormsBody } from './shop-forms-body';
import { shopTemplatesBody } from './shop-templates-body';
import { readShopScannerLines } from '@/lib/supplier-scan.server';
import { WIDGETS_OPEN_OVER_SHOP, needsBookedDays } from '@/lib/supplier-store';

/**
 * 🧩 THE MAKERS, OVER SHOP (five tabs, 1 Dec 2026). The Templates row left the Shop face, but `?maker=offers`,
 * `?maker=forms` and `?maker=templates` are still the shipped makers' addresses (Service cards ⚙ → Offers · Card forms).
 * While the address names one, Shop mounts ONLY that maker over the face (`ShopMakers overOnly`); nothing else is read.
 * Closing clears the address and leaves the supplier on Shop. Its reads run only while a maker is asked for.
 * 🎟 `?maker=scanner` (B4, live walk 9 Dec 2026): Toolkit › Scanner › Open and Where it works › On its own land here —
 * the Scanner's lines, one per service (`ServiceScannerPick`), READ HERE on the server (`readShopScannerLines`; a
 * refused read is null and the panel says "Couldn't load"). Before this the only mount passed `scanners={null}`, so
 * no shop could switch its scanner on.
 * 📅 The widgets that run on booked events (`per_event`, `client_page`: Song Desk, Run of show, Production sheet, Seat
 * plan…) open here too (9 Dec 2026): their panel lists the shop's booked days still ahead, READ HERE with the same read
 * and the same one-row-per-day rule as On the day (`fetchVendorRoomEventsDetailed` → `collapseToPickerDays`). A read
 * that did not reach the end with nothing in it is null — the panel says "Couldn't load", never "no events".
 */
export const SHOP_MAKER_KEYS = ['forms', 'offers', 'templates', ...WIDGETS_OPEN_OVER_SHOP] as const;

export function shopMakerAsked(sp: Record<string, string | string[] | undefined>): boolean {
  return typeof sp.maker === 'string' && (SHOP_MAKER_KEYS as readonly string[]).includes(sp.maker);
}

export async function ShopMakerOver({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) return null;
  // The face's own profile read (the shop page already made it; this one streams in its own Suspense, never ahead of it).
  const profile = await fetchOwnVendorProfile(supabase, user.id).catch((err: unknown) => {
    logQueryError('VendorShopMakerOver.profile', err, {});
    return null;
  });
  if (!profile) return null;
  const vendorId = profile.vendor_profile_id;

  // ─── EVERY READ BELOW STARTS AT ONCE (only while a maker is asked for) ───
  const ownRead = (async () => {
    try {
      const { data, error } = await supabase
        .from('vendor_profiles')
        .select('verification_state, vendor_offers!vendor_offers_vendor_profile_id_fkey(is_on, until_date, who, first_n_cap, first_n_taken)')
        .eq('vendor_profile_id', vendorId)
        .maybeSingle();
      if (error) logQueryError('VendorShopMakerOver.ownRow', error, { vendorId }, 'graceful_degrade');
      return error ? null : ((data as OwnRow | null) ?? null);
    } catch (err) {
      logQueryError('VendorShopMakerOver.ownRow', err, { vendorId });
      return null;
    }
  })();
  // 🎟 The Scanner's lines — read only when the Scanner is the maker asked for.
  const scannersRead = sp.maker === 'scanner' ? readShopScannerLines(supabase, vendorId) : Promise.resolve(null);
  const appRead = fetchLatestApplication(supabase, vendorId).catch((err: unknown) => {
    logQueryError('VendorShopMakerOver.latestApplication', err, { vendorId });
    return 'unread' as const;
  });

  // 📅 The booked days still ahead — read only when a widget that runs on them is the one asked for.
  const bookedRead: Promise<BookedDay[] | null> = needsBookedDays(typeof sp.maker === 'string' ? sp.maker : null)
    ? (async () => {
        try {
          const { events, complete } = await fetchVendorRoomEventsDetailed(supabase, vendorId);
          if (!complete && events.length === 0) return null;
          return collapseToPickerDays(events, phTodayIso())
            .filter((b) => b.when !== 'past')
            .map((b) => ({ eventId: b.eventId, eventName: b.eventName, bookedDate: b.bookedDate }));
        } catch (err) {
          logQueryError('VendorShopMakerOver.bookedDays', err, { vendorId });
          return null;
        }
      })()
    : Promise.resolve(null);

  // ─── THE ONE WAIT ────────────────────────────────────────────────────────
  const [own, app, scanners, booked] = await Promise.all([ownRead, appRead, scannersRead, bookedRead]);

  const offers: OfferTileFacts | null =
    own === null
      ? null
      : {
          verified: own.verification_state === 'verified',
          total: Array.isArray(own.vendor_offers) ? own.vendor_offers.length : null,
          running: Array.isArray(own.vendor_offers)
            ? own.vendor_offers.filter(
                (o) =>
                  offerStatus(
                    { ...blankOffer(), isOn: o.is_on, untilDate: o.until_date, who: (o.who as OfferWho) ?? 'everyone', firstNCap: o.first_n_cap, firstNTaken: o.first_n_taken ?? 0 },
                    phTodayIso(),
                  ).k === 'run',
              ).length
            : null,
          papers: papersProgress(
            app === 'unread' ? null : { done: countCompleteRequiredSlots((app?.doc_uploads ?? {}) as DocUploadMap), of: REQUIRED_DOC_SLOT_KEYS.size },
          ),
        };

  return <ShopMakers overOnly scanners={scanners} booked={booked} formsBody={shopFormsBody(sp)} templatesBody={shopTemplatesBody(sp)} offers={offers} />;
}

type OwnRow = {
  verification_state?: string | null;
  vendor_offers?: { is_on: boolean; until_date: string | null; who: string; first_n_cap: number | null; first_n_taken: number | null }[] | null;
};
