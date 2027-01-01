import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnVendorProfile } from '@/lib/vendor-profile';
import { readShopPageSeat } from '@/lib/shop-page-edit.server';
import { GalleryMedia } from '../shop/_components/gallery-media';
import { loadCollectionsData } from './collections-data';
import { PortfolioView } from './_components/portfolio-view';
import { isMusicToolCategory, readVendorSongs } from '@/lib/songs';
import { createAdminClient } from '@/lib/supabase/admin';
import { readShareTargets } from '@/lib/service-share-targets.server';
import { offerServiceInterest } from '../messages/[threadId]/actions';
import { shopPageLock } from '@/app/vendor-dashboard/_components/shop-page-lock';

export const metadata = { title: 'Portfolio' };

// Map the Instagram OAuth-callback error codes to friendly one-line copy for the
// IG card. Mirrors the retired /profile page's IG_ERROR_COPY (2026-07-05); moved here from My Shop with the
// Instagram card (step 5, 2026-10-14) — the OAuth callback now lands on this page.
const IG_ERROR_COPY: Record<string, string> = {
  denied: 'Instagram connection was cancelled.',
  user_denied: 'Instagram connection was cancelled.',
  missing_code_or_state: 'Instagram connection could not be completed. Try again.',
  state_not_found: 'That connection link expired. Try connecting again.',
  state_expired: 'That connection link expired. Try connecting again.',
  signed_out: 'You were signed out on the way. Press Connect again.',
  someone_else: 'Somebody else started this connection. Press Connect to start it yourself.',
  not_the_owner: 'Only the shop’s owner can connect Instagram.',
  not_configured: 'Instagram connect is not available yet.',
  exchange_failed: 'Instagram could not confirm the connection. Try again.',
  profile_fetch_failed:
    'We couldn’t read your Instagram profile. Make sure it’s a Business or Creator account, then try again.',
  encryption_unavailable:
    'Instagram connect is temporarily unavailable. Please try again later.',
  persist_failed: 'Could not save your Instagram connection. Try again.',
};

/**
 * /vendor-dashboard/collections — YOUR COLLECTIONS (simpler supplier dashboard step 5, 2026-10-14; prototype
 * moment 8). Every photo and video the supplier owns, one list — profile picture › Your collections, or Shop › Page ›
 * Photos › Pick from your collections. NEW ROUTE, NO NEW TABLE: each row is a store that already exists, counted
 * where it lives (`collections-data.ts`, `lib/supplier-collections.ts`).
 *
 * "Add photos" is the shipped gallery editors (portfolio photos · featured videos · Instagram), moved here from My
 * Shop's Website tile — `#gallery-media`, which is also where Instagram's OAuth callback lands with its result.
 */
export default async function YourCollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ ig_connected?: string; ig_error?: string }>;
}) {
  const shut = await shopPageLock('Portfolio');
  if (shut) return shut;

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const profile = await fetchOwnVendorProfile(supabase, user.id);
  // No shop resolved (or the read failed): back to the dashboard, whose layout tells the two apart — never to
  // /open-shop on a read that might simply have failed (`the-open-shop-redirect-is-a-proven-absence`).
  if (!profile) redirect('/vendor-dashboard');

  const services = (profile.services ?? []) as string[];
  // 🎵 Song bank — a Portfolio section for music categories only (Lane E; the shipped `isMusicToolCategory` rule).
  const songsRead = isMusicToolCategory(services)
    ? readVendorSongs(supabase, profile.vendor_profile_id)
        .then((r) => (r.failed ? null : { count: r.rows.length, withVideo: r.rows.filter((x) => x.performance_url).length }))
        .catch(() => null)
    : Promise.resolve('off' as const);
  // 💬 Send to a chat (ruling 5951): THE card share list's chats — accepted, not removed (`readShareTargets`). An unread
  // list reaches the panel as null, said as such; the post re-checks the chat on the server.
  const chatsRead = readShareTargets(supabase, createAdminClient(), profile.vendor_profile_id).catch(() => ({ status: 'unreadable' as const }));
  const [d, sp, songs, chatsAnswer, seat] = await Promise.all([loadCollectionsData(supabase, profile, user.id), searchParams, songsRead, chatsRead, readShopPageSeat(supabase, user.id)]);
  const igFlash: { kind: 'ok' | 'error'; message: string } | null = sp.ig_connected
    ? { kind: 'ok', message: 'Instagram connected. Press “Sync now” to pull your posts.' }
    : sp.ig_error
      ? { kind: 'error', message: IG_ERROR_COPY[sp.ig_error] ?? 'Instagram connection could not be completed. Try again.' }
      : null;

  const showAlbums = {
    page: { title: 'Photos on my page', urls: d.portfolioRefs.map((k) => d.portfolioDisplayMap[k]).filter((u): u is string => Boolean(u)) },
    ...(d.previews.cards ? { cards: { title: 'Service card photos', urls: d.previews.cards.urls } } : {}),
    ...(d.previews.instagram
      ? { instagram: { title: 'Instagram', urls: d.igMedia.map((m) => m.displayUrl).filter((u): u is string => Boolean(u)) } }
      : {}),
  };

  return (
    /* 🖥 The phone's column below 701; from 701 it takes the whole frame (`tab:max-w-none`), as Customers › Clients and
       the Hub do (owner v13, "always maximize the screen use") — the albums' row shows more albums, never a 48 rem strip. */
    <div className="mx-auto w-full max-w-3xl pb-32 tab:max-w-none" data-portfolio-tab="">
      <h1 className="sr-only">Portfolio</h1>
      <PortfolioView
        vendorId={d.vendorId}
        input={d.input}
        saved={d.saved}
        showAlbums={showAlbums}
        photos={d.portfolioRefs.length}
        // Instagram's OAuth answer: its presence opens "All albums", where the Instagram editor now lives.
        igFlash={igFlash ? <span hidden data-ig-flash={igFlash.kind} /> : null}
        groups={d.groups}
        allPhotos={[...showAlbums.page.urls].reverse()}
        libraryOpen={d.libraryOpen}
        videoLinkUrls={d.galleryVideoLinks}
        videoTitles={d.videoTitles}
        moodboard={d.input.moodboard && d.input.moodboard.allowed ? { looks: d.input.moodboard.looks, declined: d.input.moodboard.declined } : null}
        songs={songs}
        instagramPhotos={showAlbums.instagram?.urls ?? []}
        // 📂 The ONE uploader's facts, from the reads this page already made — an empty On my page's Upload opens the
        // device's picker in place (owner 11 Nov "c. yes"), priced exactly as the uploader below would.
        albumStats={d.albumStats}
        placesUnread={d.placesUnread}
        // ✋ Long-press select: each photo's stored ref, the photos filed into a client's files, the groups to move to.
        select={seat.page && d.select ? { ...d.select, shopId: d.vendorId, mayDelete: seat.manages } : null}
        chats={{ targets: chatsAnswer.status === 'ok' ? chatsAnswer.targets : null, share: offerServiceInterest }}
        uploadFacts={seat.page ? { vendorProfileId: d.vendorId, storedRefs: d.portfolioRefs } : null}
        photosBy={seat.why}
        counted={seat.manages}
        gallery={
          !seat.page ? (
            <p className="text-sn-base text-ink/70">{seat.why}</p>
          ) : (
          <GalleryMedia
            vendorProfileId={d.vendorId}
            portfolioRefs={d.portfolioRefs}
            portfolioDisplayMap={d.portfolioDisplayMap}
            // 🔓 No portfolio count on any plan (owner 2026-11-23) — storage is the only limit.
            portfolioMax={Infinity}
            galleryVideoLinks={d.galleryVideoLinks}
            videosHere={false}
            // Instagram is connected by the owner (`instagram-actions.ts`).
            igConfigured={seat.owned && d.igConfigured}
            igConnection={d.igConnection}
            igUnavailable={seat.owned && d.igUnavailable}
            igMedia={d.igMedia}
            igFlash={igFlash}
          />
          )
        }
      />
    </div>
  );
}
