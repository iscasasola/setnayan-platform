import { Lock } from 'lucide-react';
import { isPaidSize } from '@/lib/vendor-tier-caps';
import type { ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { r2SignedGet, R2_BUCKETS } from '@/lib/r2';
import { parseR2Ref } from '@/lib/nsfw-screen';
import { visiblePortfolioPhotos, portfolioAlbumSummary } from '@/lib/vendor-papic-portfolio-album';
import { PortfolioImportForm } from './portfolio-import-form';
import { AlbumShareSwitch } from './album-share-switch';
import { STORAGE_UPGRADE_HREF } from '@/lib/supplier-storage';
import { PutOnMyPageButton } from '@/app/vendor-dashboard/collections/_components/put-on-my-page-button';
import { InfoTip } from '@/app/_components/info-tip';
import { PartCard, setTwo } from '@/app/vendor-dashboard/_components/set-two/parts';
import { SUPPLIER_PAGE_NOTICE_DAYS, supplierPageNoticeState, type SupplierPageNoticeRow, type SupplierPageNoticeState } from '@/lib/supplier-page-notice';
import { readShopDrive, readShopEventsCopied } from '@/lib/supplier-drive-copy.server';
import type { ShopDriveReach } from '@/lib/supplier-drive-copy';
import { CopyEventToDrive } from '@/app/vendor-dashboard/_components/copy-event-to-drive';

/**
 * "Your private portfolio" — a supplier's OWN imported work for THIS booked
 * event, spent out of their Papic credits. Deliberately its own section,
 * visibly separate from "What you've shot" (own-captures-strip.tsx) just
 * above it: that strip is the couple's gallery reflected back at the vendor
 * (their captures of somebody else's wedding, which the couple can also see
 * and take down); this album is never shown to the couple at all, lives under
 * its own storage prefix, and does not shrink when the couple moderates
 * anything of theirs.
 *
 * Read with the vendor's OWN client, never the admin one — same reasoning as
 * OwnCapturesStrip: the RLS policy (vendor_papic_portfolio_photos_vendor_read)
 * is the boundary, and a service-role read here would quietly replace it with
 * our own idea of one.
 */
export async function PortfolioAlbumSection({
  supabase,
  eventId,
  creditsLeft,
  canPutOnPage = false,
  canBuyCredits = true,
  vendorProfileId,
  eventEnded = false,
  coupleName = 'the hosts',
  driveReach = 'look',
}: {
  supabase: SupabaseClient;
  eventId: string;
  /** null = unlimited (Unli tier); a number is what's left to spend. */
  creditsLeft: number | null;
  /** Owners and admins only — the page is an owner room, and `putAlbumPhotoOnMyPage` refuses everyone else. */
  canPutOnPage?: boolean;
  /** The credit packs are drawn above for this person. */
  canBuyCredits?: boolean;
  /** The shop this album belongs to — its plan and its share switch are read for it (owner 2026-11-13). */
  vendorProfileId?: string;
  /** The event's day has passed — an Ultra that never answered is asked once to share. */
  eventEnded?: boolean;
  /** What this person may do with the shop's Drive (`shopDriveReach`). */
  driveReach?: ShopDriveReach;
  /** Whose story the album would join ("Share your album to <couple>'s story?"). */
  coupleName?: string;
}) {
  const { data, error } = await supabase
    .from('vendor_papic_portfolio_photos')
    .select('photo_id, event_id, r2_object_key, credits_spent, created_at, hidden_at, nsfw_checked, media_kind')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) console.error('[supabase-error] app/vendor-dashboard/on-the-day/live/[eventId]/_components/portfolio-album-section.tsx · from:vendor_papic_portfolio_photos.select', error);

  // A read failure must not read as "you've imported nothing" — same posture
  // as own-captures-strip.tsx.
  if (error) return <PortfolioAlbumView unread eventId={eventId} />;

  const photos = visiblePortfolioPhotos(data ?? []);

  // 🎬 The share switch (owner 2026-11-13): the shop's plan and this event's share row, under the shop's OWN session
  // (`vendor_event_album_shares_vendor_read`). A failed read shows no switch rather than a wrong one — "Off" on a
  // shared album would be a lie about who can see it.
  let share: { ready: boolean; isUltra: boolean; shared: boolean; asked: boolean } = { ready: false, isUltra: false, shared: false, asked: false };
  if (vendorProfileId) {
    const [planRead, shareRead] = await Promise.all([
      supabase.from('vendor_profiles').select('tier_state').eq('vendor_profile_id', vendorProfileId).maybeSingle(),
      supabase.from('vendor_event_album_shares').select('shared, asked_at').eq('vendor_profile_id', vendorProfileId).eq('event_id', eventId).maybeSingle(),
    ]);
    if (planRead.error) console.error('[supabase-error] portfolio-album-section.tsx · from:vendor_profiles.select', planRead.error);
    if (shareRead.error) console.error('[supabase-error] portfolio-album-section.tsx · from:vendor_event_album_shares.select', shareRead.error);
    if (!planRead.error && planRead.data && !shareRead.error) {
      const row = shareRead.data as { shared: boolean; asked_at: string | null } | null;
      share = {
        ready: true,
        isUltra: isPaidSize((planRead.data as { tier_state: string | null }).tier_state), // every paid size since 2026-11-22
        shared: row?.shared === true,
        asked: Boolean(row?.asked_at),
      };
    }
  }

  // ⏳ Where each photo stands on the way to the page (the 7-day guest notice, owner 2026-10-03) — read under the
  // supplier's OWN session (`supplier_page_photo_notices_vendor_read`). A failed read offers the button again, and a
  // second tap is answered from the notice that exists (never a second one), so it can never re-start a window.
  const noticeByPhoto = new Map<string, { state: SupplierPageNoticeState; publicFrom: string }>();
  if (canPutOnPage && photos.length > 0) {
    const { data: notices, error: noticeErr } = await supabase
      .from('supplier_page_photo_notices')
      .select('photo_id, public_from, published_at, removed_at, removed_by, notice_id')
      .in('photo_id', photos.map((p) => p.photoId));
    if (noticeErr) console.error('[supabase-error] app/vendor-dashboard/on-the-day/live/[eventId]/_components/portfolio-album-section.tsx · from:supplier_page_photo_notices.select', noticeErr);
    for (const n of (notices ?? []) as (SupplierPageNoticeRow & { photo_id: string })[]) {
      noticeByPhoto.set(n.photo_id, { state: supplierPageNoticeState(n), publicFrom: n.public_from });
    }
  }

  // Same ref-vs-key trap as own-captures-strip.tsx: r2_object_key is a stored
  // `r2://bucket/key` reference, not a bare key, and must be parsed before
  // signing or every tile 404s in the browser with green CI.
  const tiles = await Promise.all(
    photos.map(async (p) => {
      const { key } = parseR2Ref(p.r2Key);
      return {
        photo: p,
        url: await r2SignedGet({ bucket: R2_BUCKETS.media, key, expiresIn: 3600 }).catch(() => null),
      };
    }),
  );

  // ☁️ "Copy to Google Drive" for this event (owner 2026-11-22) — the shop's own Drive and what it already holds of it.
  // Read for the shop this page already proved; never counted, never a gate.
  const [drive, copied] = vendorProfileId
    ? await Promise.all([readShopDrive(vendorProfileId), readShopEventsCopied(vendorProfileId, [eventId])])
    : [null, null];

  return (
    <PortfolioAlbumView
      eventId={eventId}
      drive={
        drive ? (
          <CopyEventToDrive
            eventId={eventId}
            eventName={coupleName}
            drive={drive}
            copied={copied === null ? null : (copied[eventId] ?? { total: 0, copied: 0 })}
            back={`/vendor-dashboard/on-the-day/live/${eventId}/papic#portfolio`}
            reach={driveReach}
          />
        ) : null
      }
      summary={portfolioAlbumSummary(photos)}
      share={share}
      canPutOnPage={canPutOnPage}
      canBuyCredits={canBuyCredits}
      eventEnded={eventEnded}
      coupleName={coupleName}
      creditsLeft={creditsLeft}
      vendorProfileId={vendorProfileId ?? null}
      tiles={tiles}
      noticeByPhoto={noticeByPhoto}
    />
  );
}

type AlbumTile = { photo: ReturnType<typeof visiblePortfolioPhotos>[number]; url: string | null };
type AlbumShare = { ready: boolean; isUltra: boolean; shared: boolean; asked: boolean };

/**
 * The album DRAWN — no reads (`PortfolioAlbumSection` above reads and signs; the lab hands fixtures). The November look
 * (supplier pages set two, page 8, 21 Nov 2026): a card, its name in sentence case with the count at the right, and the
 * private line as a lock note — no mono capitals, no rule above it.
 */
export function PortfolioAlbumView(
  props:
    | { unread: true; eventId: string }
    | {
        unread?: false;
        eventId: string;
        summary: string;
        share: AlbumShare;
        canPutOnPage: boolean;
        canBuyCredits?: boolean;
        eventEnded: boolean;
        coupleName: string;
        creditsLeft: number | null;
        vendorProfileId: string | null;
        tiles: readonly AlbumTile[];
        noticeByPhoto: ReadonlyMap<string, { state: SupplierPageNoticeState; publicFrom: string }>;
        /** ☁️ "Copy to Google Drive" for this event (`CopyEventToDrive`), drawn under the share switch. */
        drive?: ReactNode;
      },
) {
  if (props.unread) {
    return (
      <PartCard className="scroll-mt-24">
        <section id="portfolio" aria-label="Your private portfolio">
          <h2 className={setTwo.cardHead}>Your private portfolio</h2>
          <p role="alert" className={setTwo.cardLine}>
            Couldn&rsquo;t load your portfolio just now. Your photos are safe — this is only the view.
          </p>
        </section>
      </PartCard>
    );
  }
  const { eventId, summary, share, canPutOnPage, canBuyCredits = true, eventEnded, coupleName, creditsLeft, vendorProfileId, tiles, noticeByPhoto, drive = null } = props;
  const canImport = creditsLeft == null || creditsLeft >= 1;

  return (
    <PartCard className="scroll-mt-24">
      <section id="portfolio" aria-label="Your private portfolio">
        <h2 className={setTwo.cardHead}>
          Your private portfolio
          <span className={setTwo.cardHeadEnd}>{summary}</span>
        </h2>
        <div className={`${setTwo.note} ${setTwo.noteAccent}`} style={{ marginLeft: 0, marginRight: 0 }}>
          <Lock aria-hidden strokeWidth={1.75} />
          <div className={setTwo.noteBody}>
            {/* Title + one short line; the rest in the ⓘ (house rule). The old line said "never their guests" — no longer
                true of a photo you put on your page: the event's guests are shown it first (owner 2026-10-03). */}
            <InfoTip
              label={
                share.isUltra && share.shared
                  ? 'Shared to this event’s story. Switch it off to keep it private.'
                  : 'Only you see this album. A photo you put on your page goes up after the guests’ notice.'
              }
              labelClassName="text-[13px]"
              align="start"
            >
              Each photo you import spends one Papic credit. When you put one on your page, everyone at this event is told
              on their guests’ page and has {SUPPLIER_PAGE_NOTICE_DAYS} days to remove it. If nobody does, it goes up on
              your page by itself. A guest can still remove it later, and a photo taken down at a guest&rsquo;s request
              comes off your page too.
            </InfoTip>
          </div>
        </div>

        {share.ready ? (
          <AlbumShareSwitch
            eventId={eventId}
            shared={share.shared}
            isUltra={share.isUltra}
            canManage={canPutOnPage}
            askNow={eventEnded && share.isUltra && !share.asked && !share.shared}
            coupleName={coupleName}
            returnPath={`/vendor-dashboard/on-the-day/live/${eventId}/papic`}
            upgradeHref={STORAGE_UPGRADE_HREF}
          />
        ) : null}

        {/* ☁️ Copy to Google Drive — already inside the card, so no frame of its own; -mx-3 lines the row's title up with
            the note's text edge (Fable design, 22 Nov 2026). */}
        {drive ? <div className="-mx-3 mt-2">{drive}</div> : null}

        <PortfolioImportForm
          eventId={eventId}
          canImport={canImport}
          creditsLeft={creditsLeft}
          canBuy={canBuyCredits}
          // 🎬 Videos go into the album a Supplier Ultra can share (owner 2026-11-13); other plans import photos.
          vendorProfileId={share.ready && share.isUltra ? vendorProfileId : null}
        />

        {tiles.length > 0 ? (
          <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {tiles.map(({ photo, url }) => (
              <li key={photo.photoId} className="flex flex-col gap-1">
                <div className="relative aspect-square overflow-hidden rounded-lg bg-ink/10">
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : null}
                  {photo.isVideo ? <span aria-label="Video" className="absolute bottom-1.5 left-1.5 rounded-full bg-ink/70 px-1.5 text-xs text-cream">▶</span> : null}
                </div>
                {/* One tap puts THIS photo on your page (owner 2026-10-15, "SIX OWNER ANSWERS" (3)) — after the guests'
                    7-day notice (owner 2026-10-03); a copy in your page's gallery, the album keeps its private one. */}
                {canPutOnPage ? <PutOnMyPageButton photoId={photo.photoId} notice={noticeByPhoto.get(photo.photoId) ?? null} /> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </PartCard>
  );
}
