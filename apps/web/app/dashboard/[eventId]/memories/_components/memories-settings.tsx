import Link from 'next/link';
import { ChevronRight, HardDrive } from 'lucide-react';
import { PRICE_UNREAD } from '@/lib/php';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { eventEntitlementClient } from '@/lib/event-entitlement-client.server';
import { eventSkuActive } from '@/lib/entitlements';
import { fetchPlatformSettings } from '@/lib/platform-settings';
import { formatPhp } from '@/lib/orders';
import { InfoTip } from '@/app/_components/info-tip';
import { InlineCheckoutDrawer } from '@/app/dashboard/[eventId]/_components/inline-checkout-drawer';
import { LiveWallCard } from '@/app/dashboard/[eventId]/studio/papic/_components/live-wall-card';
import { PoolGalleryCard } from '@/app/dashboard/[eventId]/studio/papic/_components/pool-gallery-card';
import { DriveCopyCard, type DriveGrant } from '@/app/dashboard/[eventId]/studio/papic/_components/drive-copy-card';
import { getDriveOAuthConfig } from '@/lib/papic-drive';
import type { MemoriesManagerRole } from '@/lib/memories-rules';
import { resolveAddOnState } from '@/lib/add-on-state';
import { isStoreShellRequest } from '@/lib/request-platform';
import { memoriesMoreDoors } from '@/lib/memories-more-doors';
import { readOriginalsKeptMonths } from '@/lib/papic-originals-kept.server';
import { originalsKeptWords } from '@/lib/papic-originals-kept';

/**
 * ⚙ GALLERY SETTINGS — the sheet behind Memories' gear (owner 2026-10-23, verbatim: *"Gallery holds: follow moments in
 * order, photowall, thank you, guest see photos, google drive, keep full res"*; approved
 * `prototypes/papic_controller_one_page_2026-10-23.html`, `gallerySettings`). "Follow the moments in order" is drawn
 * by the gallery itself (a way of looking, remembered on the device); the other five are the SHIPPED controls that
 * stood on the Papic page, moved — never a second copy:
 *
 *   Photo wall              `LiveWallCard variant="row"` (copy link · screen codes · on guests' phones · count · layout)
 *   Thank-You Video         MOVED OUT (owner 2026-10-31, "Build both") — its door is the keepsake row's Thank You
 *                           button now (`memories-keepsake-row.tsx`), ONE home; the ⚙ no longer draws it.
 *   Who sees what           `PoolGalleryCard variant="row"` (`pool_gallery_open`) — was "Guests see all photos"
 *   Google Drive            `DriveCopyCard` (connect / connected / "Coming soon" while Google's review runs)
 *   Keep full resolution    the HIGH_RES_ARCHIVE line, priced from the catalogue (web only — Apple does not sell it)
 *
 * 👁 WHO SEES WHAT FIRST (owner 2026-10-30, DECISION_LOG "MEMORIES ⚙ HOLDS THE MEMORIES RULES — HOSTS + COORDINATORS
 * MANAGE THEM; DEFAULT "ONLY TAGGED""): the "Guests see all photos" switch is now the rule **Who sees what** — Only
 * tagged (default) · Share all memories — the SAME column (`pool_gallery_open`), drawn by the same `PoolGalleryCard`.
 * 🚪 MORE FROM YOUR DAY (Phase 8 · Host 2, owner question 27, 8 Dec): the old Galleries page's three extra doors, as rows
 * at the end of the sheet, each only when it has something to open — the Live Watch recording (when the event holds
 * Live Watch, never in the iPhone app), Photo delivery and Guest Stories. ONE list with Galleries: `memoriesMoreDoors`.
 * 👥 `role`: the hosts (the couple + every co-host) get the whole sheet; the event's COORDINATOR gets the rules only
 * (Who sees what) — the photo wall, Google Drive and Keep full resolution are purchases and
 * the hosts' own accounts, not Memories rules. The server action is the authority either way (`memoriesManagerRole`).
 */
export async function MemoriesSettings({
  eventId,
  loginEmail,
  appleIap,
  role = 'host',
}: {
  eventId: string;
  loginEmail: string | null;
  appleIap: boolean;
  /** Who is looking (`memoriesManagerRole`): a coordinator sees the Memories rules only. */
  role?: MemoriesManagerRole;
}) {
  if (role === 'coordinator') return <PoolGalleryCard eventId={eventId} variant="row" />;
  const supabase = await createClient();
  const admin = createAdminClient();
  const ent = await eventEntitlementClient(eventId);
  const [grantRes, driveConfig, owns, priceRes, platform, liveWatch, storeShell, keptMonths] = await Promise.all([
    supabase
      .from('oauth_grants')
      .select('grant_id, external_account_display, granted_at, connection_health, metadata')
      .eq('event_id', eventId)
      .eq('provider', 'drive')
      .is('revoked_at', null)
      .maybeSingle(),
    getDriveOAuthConfig(),
    eventSkuActive(ent, eventId, 'HIGH_RES_ARCHIVE'),
    admin.from('platform_retail_catalog_v2').select('retail_price_php, is_active').eq('service_code', 'HIGH_RES_ARCHIVE').maybeSingle(),
    fetchPlatformSettings(supabase),
    // The Galleries page's own read (`live-studio-roam` is the live LIVE_STUDIO SKU); a failed read hides the row.
    resolveAddOnState(ent, eventId, 'live-studio-roam', 'couple').catch(() => null),
    isStoreShellRequest(),
    // 📸 How long THIS event's originals are kept, from the sweep's own term (owner question 30); null = unread.
    readOriginalsKeptMonths(eventId),
  ]);
  const kept = originalsKeptWords(keptMonths);
  const doors = memoriesMoreDoors(eventId, { ownsLiveWatch: liveWatch?.state === 'launch', storeShell });
  const price = priceRes.data?.is_active ? Number(priceRes.data.retail_price_php) : null;
  // M-02 (final check): a failed catalogue read is never drawn as "not on sale" (a bare icon, no door).
  const priceUnread = Boolean(priceRes.error);

  return (
    <>
      <PoolGalleryCard eventId={eventId} variant="row" />
      <LiveWallCard eventId={eventId} appleIap={appleIap} variant="row" />
      <div className="py-3" data-memories-setting="drive">
        <DriveCopyCard
          eventId={eventId}
          driveOAuthReady={driveConfig.ready}
          driveGrant={(grantRes.data ?? null) as DriveGrant | null}
          loginEmail={loginEmail}
        />
      </div>
      {/* 📦 DOWNLOAD ALL — beside the Drive copy, the photo rule's other way to keep originals (owner 2026-11-03: "Copy
          to Google Drive (free) or Download all"): zips by chapter in ~2 GB parts, on their own page. Hosts only — the
          zip routes check the couple membership. */}
      <section className="flex items-center justify-between gap-3 py-3" data-memories-setting="download-all">
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-ink">Download all</span>
          <span className="block text-[12.5px] text-ink/70">Zips by chapter, with each size shown first</span>
        </span>
        <Link
          href={`/dashboard/${eventId}/memories/download-all`}
          className="ab ab-neutral shrink-0"
        >
          Open
        </Link>
      </section>
      {appleIap ? null : (
        <section className="flex items-center justify-between gap-3 py-3" data-memories-setting="keep-full-res">
          <span className="min-w-0">
            <InfoTip label="Keep full resolution" labelAs="h3" labelClassName="text-[15px] font-semibold text-ink" align="start">
              Your Memories are kept for life.{' '}
              {keptMonths === null
                ? 'We couldn’t read how long this event’s originals are kept just now; reload to see it.'
                : `Originals are kept until ${kept} after the event’s last day; then we keep the 720p copy.`} Keep full resolution keeps every original too. A yearly service, priced from the
              catalogue.
            </InfoTip>
            <span className="block text-[12.5px] text-ink/70">
              {owns
                ? 'Active · every original kept'
                : keptMonths === null
                  ? 'Off · couldn’t read how long originals are kept'
                  : `Off · ${kept} after the event we keep the 720p copy`}
            </span>
          </span>
          {owns ? (
            <span className="shrink-0 text-[13px] font-medium text-success-800">Active</span>
          ) : price && platform ? (
            <InlineCheckoutDrawer
              eventId={eventId}
              serviceKey="HIGH_RES_ARCHIVE"
              displayName="Keep Full-Res"
              originalPriceCentavos={String(Math.round(price * 100))}
              settings={platform}
              triggerLabel={`Turn on · ${formatPhp(price)}/yr`}
              triggerClassName="inline-flex shrink-0 items-center justify-center gap-2 rounded-full border border-terracotta/40 px-3.5 py-2 text-[13px] font-medium text-terracotta hover:bg-terracotta/5"
            />
          ) : priceUnread ? (
            <span role="status" className="shrink-0 text-sn-sm text-ink/70">
              {PRICE_UNREAD}
            </span>
          ) : (
            <HardDrive aria-hidden className="h-4 w-4 shrink-0 text-ink/70" strokeWidth={1.75} />
          )}
        </section>
      )}
      {/* 🚪 MORE FROM YOUR DAY — each a row that opens its page (question 27). */}
      <nav aria-label="More from your day" className="py-1" data-memories-setting="more">
        {doors.map((d) => (
          <Link key={d.key} href={d.href} className="flex min-h-14 items-center justify-between gap-3 py-2" data-memories-more={d.key}>
            <span className="min-w-0">
              <span className="block text-sn-lg font-semibold text-ink">{d.name}</span>
              <span className="block text-sn-sm text-ink/70">{d.line}</span>
            </span>
            <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-ink/50" strokeWidth={2} />
          </Link>
        ))}
      </nav>
    </>
  );
}
