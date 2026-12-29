import type { ReactNode } from 'react';
import { hostWayBackWords } from '@/lib/oauth-way-back-words';
import { eventRowOnce } from '@/lib/event-row-once';
import { getCurrentUser } from '@/lib/auth';
import { eventEntitlementClient, viewerHostsThisEvent } from '@/lib/event-entitlement-client.server';
import Link from 'next/link';
import { studioHubHref } from '@/lib/studio-hub';
import { notFound, redirect } from 'next/navigation';
import { AlertCircle, ArrowLeft, CheckCircle2, LockOpen, MonitorPlay, Unlink2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { logQueryError } from '@/lib/supabase/error-detect';
import { formatPhp } from '@/lib/orders';
import { AddOnStateCta, statusPillForState } from '@/app/_components/app-store/state-cta';
import { LockCard } from '@/app/_components/lock/lock-card';
import { firstPackHolding, singleForServiceCode } from '@/lib/event-services';
import { EVENT_PLAN_NAMES } from '@/lib/event-plans';
import { YoutubeDisconnect } from '@/app/_components/live-studio/youtube-disconnect';
import { ReadRefusedNotice } from '@/app/dashboard/[eventId]/_components/read-refused-notice';
import { resolveAddOnState } from '@/lib/add-on-state';
import { fetchPlatformSettings } from '@/lib/platform-settings';
import { readV2Sku } from '@/lib/v2/sku-catalog-v2';
import { PLAN_UNREAD } from '@/lib/plan-unread';
import { TryAgain } from '@/app/_components/states/try-again';
import { limitedHelperRefusal } from '@/lib/host-gate';
import { eventMemberTypeOnce } from '@/lib/event-membership-once';
import { LIMITED_HELPER_CHECK_FAILED } from '@/lib/limited-helper-gate';
import { liveStudioRoamEnabled } from '@/lib/live-studio-roam';
import { liveStudioControlPath, LIVE_STUDIO_HOSTED_CHANNEL_SKU } from '@/lib/live-studio-control';
import { eventSkuActive } from '@/lib/entitlements';
import { poolOnlyConnectNotice } from '@/lib/live-studio-pool-only';
import {
  ENCODER_BUY_NOTICE,
  LEAD_TIME_NOTICE,
  MUSIC_RIGHTS_NOTICE,
  YOUTUBE_READY_NOTICE,
} from '@/lib/live-studio-readiness';
import { setYoutubeLiveReadyAck } from './actions';

import { ActionButton } from '@/components/action-button';
import { routes } from '@/lib/routes';
import { isStoreShellRequest } from '@/lib/request-platform';
// UNIFIED Live Studio — one switching-based product that merges Cast (the directed
// single feed) + Roam (guests pick their view) into a directed Main Stage plus
// switchable guest cameras (owner 2026-07-25; Live_Studio_Unified_Spec_2026-07-25.md).
// App Store-style detail surface, built on the Roam substrate:
//
//   • PAID capability (no free tier — the single-camera livestream stays free).
//     serviceKey LIVE_STUDIO, priced LIVE from the admin catalog via formatV2Sku —
//     never hardcoded. The buy reuses AddOnStateCta / InlineCheckoutDrawer; the
//     checkout's serviceKey is LIVE_STUDIO so submitOrderAction re-resolves the price
//     from platform_retail_catalog_v2 (billing_period='one_time' — LS6, 2026-09-02:
//     one unlock, unlimited streams, for the life of the event, never quote the
//     figure here — read the table) and rides the QR rail → /admin/payments.
//   • Once OWNED, the CTA flips to "Open controller" → ./setup (the unified switching
//     controller: name cameras, cut them onto the Main Stage, set the default view).
//
// FLAG-GATED (NEXT_PUBLIC_LIVE_STUDIO_ROAM_ENABLED): the Studio tile that links here is
// already flag-gated (add-ons-catalog.ts); this page notFound()s when the flag is off as
// defense-in-depth. Live YouTube streaming is a further, separate owner-OAuth gate (pool
// channel — see ./setup) — configuring + buying Live Studio needs none of it.
//
// NOTE the route/feature key stays `live-studio-roam` (internal), the same way "Live
// Studio Cast" keeps the internal `panood` name — renaming the route is a separate,
// churny effort. Everything the customer sees says "Live Studio".

export const metadata = { title: 'Live Watch' };

type Props = {
  params: Promise<{ eventId: string }>;
  // The OAuth routes (api/oauth/youtube/{callback,disconnect}) bounce the host back
  // with one of these. They used to land on the retired Cast page; that page now
  // forwards them here, so this is where they have to be acknowledged.
  searchParams?: Promise<{
    youtube_connected?: string;
    youtube_disconnected?: string;
    youtube_error?: string;
  }>;
};

type YoutubeGrant = {
  external_account_id: string | null;
  external_account_display: string | null;
  granted_at: string;
};

const LIVE_STUDIO_SKU_CODE = 'LIVE_STUDIO';
const FEATURE_KEY = 'live-studio-roam';

export default async function LiveStudioPage({ params, searchParams }: Props) {
  if (!liveStudioRoamEnabled()) notFound();

  const { eventId } = await params;
  const sp = searchParams ? await searchParams : {};

  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  // 🚪 A non-host gets the layout's own answer, never a crash (`viewerHostsThisEvent`, lib/event-entitlement-client.server.ts).
  if (!(await viewerHostsThisEvent(eventId))) notFound();

  const { data: event } = await eventRowOnce(supabase, eventId, 'event_id', () =>
      supabase
    .from('events')
    .select('event_id')
    .eq('event_id', eventId)
    .maybeSingle());
  if (!event) notFound();

  // ✅ HAS THIS PERSON ALREADY CONFIRMED THEIR YOUTUBE CHANNEL IS LIVE-READY?
  //
  // Per-USER, deliberately — a channel belongs to the person, not to one celebration
  // (owner ruling 2026-09-02: "if they have accepted at least once, then the next
  // time they purchase, no more tick box"). Read here rather than inside the sheet so
  // the sheet stays a dumb client component with no data access of its own.
  //
  // A REFUSED READ MUST NOT SILENTLY DROP THE GATE. `.select()` returning an error
  // leaves `data` null, which is indistinguishable from "never acknowledged" — and
  // that is the SAFE direction here: the buyer is asked once more. The opposite
  // default (assume acknowledged) would remove the warning from someone who had never
  // seen it, on the one screen where seeing it matters.
  const { data: ackRow, error: ackError } = await supabase
    .from('users')
    .select('youtube_live_ready_ack_at')
    .eq('user_id', user.id)
    .maybeSingle();
  if (ackError) console.error('[live-studio] youtube ack read refused', ackError);
  const youtubeLiveReadyAcked = !!ackRow?.youtube_live_ready_ack_at;

  // ⭐ THE REVOKE CONTROL'S NEW HOME (2026-08-06).
  //
  // Until this page carried it, the ONLY way a host could disconnect their Google
  // account was a `<form action="/api/oauth/youtube/disconnect">` on the LEGACY Cast
  // setup screen — a page reached through a tile for a SKU that has been
  // is_active=false since 2026-07-26. The unified controller
  // (/panood/control/[eventId]) connects but never disconnects, and
  // /admin/live-studio-channels revokes SETNAYAN's own pool channels, not a couple's.
  // /privacy states, to the public, that this control exists.
  //
  // So it lives here now: the surface the SURVIVING Live Studio tile opens, which
  // cannot be retired without retiring the product. RLS scopes oauth_grants by
  // event_id IN current_event_ids(), so the user-session client is the right reader.
  const grantRead = supabase
    .from('oauth_grants')
    .select('external_account_id, external_account_display, granted_at')
    .eq('event_id', eventId)
    .eq('provider', 'youtube')
    .is('revoked_at', null)
    .maybeSingle();

  // ⭐ WAVE 8: the controller moved out of /dashboard (chrome-less, § 4g) — resolve
  // it through the shared helper so this doorway can never point at the old URL.
  const controllerHref = liveStudioControlPath(eventId);

  // 🔑 A PURCHASE UNLOCKS THE EVENT (owner 2026-10-02). Ownership is read through
  // the one host-facing resolver — the service client, handed out only to a host
  // of THIS event — so a co-host who did not place the order sees exactly what
  // the server gate (checkoutPoolChannel → eventHoldsHostedChannel) decides.
  const ent = await eventEntitlementClient(eventId);

  const [{ data: grantRaw, error: grantRawError }, stateCtx, settings, skuRead, ownsHostedChannel] = await Promise.all([
    grantRead,
    resolveAddOnState(ent, eventId, FEATURE_KEY, 'couple', controllerHref),
    fetchPlatformSettings(supabase),
    readV2Sku(LIVE_STUDIO_SKU_CODE).catch(() => ({ record: null, readFailed: true })),
    // ⭐ Does this event own the OPTIONAL hosted-channel add-on (owner ruling 2026-09-02)? Read directly via
    // eventSkuActive, NOT via ADD_ON_SKU_MAP / resolveAddOnState, which drive whether the MULTICAM controller
    // unlocks. It decides which words the `pool_only` landing notice says, nothing else. The add-on itself is sold
    // in the control room's channel step now (Phase 8, owner Q35).
    eventSkuActive(ent, eventId, LIVE_STUDIO_HOSTED_CHANNEL_SKU),
  ]);
  if (grantRawError) {
    logQueryError('LiveStudioControlPage.grantRaw', grantRawError, { event_id: eventId }, 'graceful_degrade');
  }
  const youtubeGrant = (grantRaw ?? null) as YoutubeGrant | null;
  // L-08 (final check): a refused grant read is not "not connected" — it says it could not check.
  const grantUnread = Boolean(grantRawError);

  // Live catalog price (display only; the charge is re-resolved server-side from
  // LIVE_STUDIO_SKU_CODE in submitOrderAction, so a catalog miss only blanks the label).
  const sku = skuRead.record;
  const centavos = sku?.price_centavos ?? 0;
  const priceLabel = sku ? formatPhp(sku.price_php) : 'Couldn’t read';

  // 🃏 THE 16 NOV CARD (Phase 8, board 6 · owner Q35, 8 Dec 2026): ONE filled button, "Unlock Live Watch", with the
  // catalogue price beside it. The free single-camera go-live stays as a quiet line under it (the price page promises
  // it), and the channel controls moved into the control room's channel step. The one choose-plan sheet below is the
  // store-shell way to buy; on the web the button opens Event services with Live Watch ticked (one place to buy).
  const planRow = {
    name: 'Live Watch',
    scope:
      'Everything unlocks for one event. Name multiple cameras across your angles, rooms, and venues; cut whichever one you want onto your directed Main Stage with a tap, and let remote guests pick their own view and switch live. Cameras join as phones via the event QR (no install, no per-camera fee).',
    price: priceLabel,
    unit: '',
    badge: 'Per event',
  };
  const storeShell = await isStoreShellRequest();
  const priceUnread = !sku;
  const goLiveFree = (
    <>
      <Link href={controllerHref} className="underline underline-offset-2 hover:text-ink" data-live-go-free="">
        Go live with one camera
      </Link>{' '}
      — included
    </>
  );

  /** Could they buy it? The two questions the order asks (checkout/actions): a seat of its own is refused, and so is
   *  anybody who is not a host. Three answers: yes, no, and not answered, which offers a buy no more than a price that
   *  was not read, and names nobody. */
  const [buyRefusal, member] =
    stateCtx.state === 'add' ? await Promise.all([limitedHelperRefusal(eventId, null), eventMemberTypeOnce(supabase, eventId, user.id)]) : [null, null];
  const buyUnread = buyRefusal === LIMITED_HELPER_CHECK_FAILED || Boolean(member?.error);
  const hostsUnlock = !buyUnread && (buyRefusal !== null || (member !== null && member.data?.member_type !== 'couple'));

  // The one action, and the quiet lines under it, by state. Every non-buy state is the shipped control.
  let action: ReactNode;
  let cardPrice: ReactNode = null;
  let fine: ReactNode[] = [];
  if (hostsUnlock) {
    // Somebody who could not place the order: no price and no buy, only who can, and the room they can open.
    action = <ActionButton tone="brand" main filled icon={<MonitorPlay aria-hidden strokeWidth={1.9} />} label="Open control room" href={controllerHref} />;
    fine = [<span key="who" role="status">The hosts can unlock Live Watch for this event.</span>];
  } else if (stateCtx.state === 'add' && (stateCtx.ordersUnread || priceUnread || buyUnread)) {
    // L-08 (owner ruling, final check Add 45): a refused orders read, or a price we could not read, offers no buy:
    // the one button is Try again and the price cell says so. Never ₱0, never a guess.
    action = <TryAgain main />;
    cardPrice = 'Couldn’t read';
    fine = [
      <span key="unread" role="status" data-plan-unread="">
        {stateCtx.ordersUnread ? PLAN_UNREAD : buyUnread ? LIMITED_HELPER_CHECK_FAILED : 'We couldn’t read the price, try again.'} You have not been charged.
      </span>,
      goLiveFree,
    ];
  } else if (stateCtx.state === 'add' && !storeShell) {
    // 🎟 Q38 (owner 8 Dec 2026, decision E6 of 6 Dec): "Included in" and the ONE plan, read from the plan map, never
    // typed. Web only, like every plan word (the store shell never names a plan it cannot sell).
    const liveSingle = singleForServiceCode(LIVE_STUDIO_SKU_CODE);
    const includedPack = liveSingle ? firstPackHolding(liveSingle) : null;
    action = (
      <ActionButton
        tone="brand"
        main
        filled
        icon={<LockOpen aria-hidden strokeWidth={1.9} />}
        label="Unlock Live Watch"
        href={routes.dashboard.eventServices(eventId, 'live')}
      />
    );
    cardPrice = priceLabel;
    fine = [
      'one price per event',
      ...(includedPack
        ? [
            <span key="included" data-live-included-in={includedPack}>
              Included in {EVENT_PLAN_NAMES[includedPack]}
            </span>,
          ]
        : []),
      goLiveFree,
    ];
  } else {
    action = (
      <AddOnStateCta
        context={stateCtx}
        launchLabel="Open controller"
        choosePlan={{
          eventId,
          triggerLabel: 'Unlock Live Watch',
          priceFromLabel: priceLabel,
          // Single per-event SKU. serviceKey = LIVE_STUDIO_SKU_CODE so the drawer's order
          // re-resolves the price from the admin catalog; priceCentavos is the live catalog
          // price threaded through for the inline voucher math.
          plans: [
            {
              sku_code: LIVE_STUDIO_SKU_CODE,
              name: planRow.name,
              scope: planRow.scope,
              price: planRow.price,
              unit: planRow.unit,
              badge: planRow.badge,
              priceCentavos: String(centavos),
            },
          ],
          settings,
          introCopy:
            'Live Watch streams your event live for everyone who can’t be there. One directed Main Stage plus switchable guest cameras — different angles, rooms, even different venues. Cut the Main Stage between them with a tap, or let remote guests pick their own view. Buy one Live Watch per event; set up your cameras right after.',
          // ⏳ THE FOUR FACTS A BUYER CANNOT DISCOVER LATE, above the price, in the order they bite: our payment
          // SLA, YouTube's first-time activation wait (they run in PARALLEL, so two sentences, not one 3-day wait),
          // the laptop (the only one with no recovery), and the music match that fails DURING the ceremony.
          notice: [LEAD_TIME_NOTICE, YOUTUBE_READY_NOTICE, ENCODER_BUY_NOTICE, MUSIC_RIGHTS_NOTICE],
          // Shown ONLY until they have ticked it once, ever. Omitting the prop is how
          // "already accepted" is expressed — the sheet has no way to pre-tick a box,
          // which is what keeps this affirmative (see consent-is-affirmative.test.ts).
          acknowledgement: youtubeLiveReadyAcked
            ? undefined
            : {
                label:
                  'I understand, and I already have a YouTube account that is ready for live streaming.',
                onChange: setYoutubeLiveReadyAck,
              },
          footnote:
            'Apply-then-pay flow · we confirm price before payment. Cameras join as phones via the event QR — no per-camera fee. The single-camera livestream stays included.',
        }}
      />
    );
    if (stateCtx.state === 'add') {
      cardPrice = priceLabel;
      fine = ['one price per event', goLiveFree];
    } else if (stateCtx.state === 'request_sent') {
      fine = [
        `Order ${stateCtx.pendingOrderPublicId ?? ''} · we confirm it once your payment is in.`,
        goLiveFree,
      ];
    } else if (stateCtx.state === 'expired') {
      fine = [
        stateCtx.expiredAt === 'archived'
          ? 'This event has been archived.'
          : 'Your event ended. Past purchases stay available; new purchases are paused.',
      ];
    } else if (stateCtx.state === 'blocked') {
      fine = [stateCtx.blockReason ?? 'Not available for this account. Contact support.', goLiveFree];
    }
  }

  const youtubeError = sp.youtube_error;

  return (
    <div className="space-y-8">
      {sp.youtube_connected ? (
        <p
          role="status"
          className="inline-flex items-center gap-2 rounded-2xl border border-success-300/70 bg-success-50 px-4 py-3 text-sm text-success-900"
        >
          <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          YouTube connected
          {youtubeGrant?.external_account_display
            ? ` — ${youtubeGrant.external_account_display}`
            : ''}
          . Your broadcast will go live on this channel.
        </p>
      ) : null}

      {sp.youtube_disconnected ? (
        <p
          role="status"
          className="inline-flex items-center gap-2 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame px-4 py-3 text-sm text-ink/75"
        >
          <Unlink2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
          YouTube disconnected. Reconnect any time to re-enable the broadcast.
        </p>
      ) : null}

      {/* `pool_only` is NOT an error — Setnayan supplies the channel, so the couple
          reached a door that was never theirs to open. Nothing failed and retrying
          cannot help, so it renders as a STATUS, using the same shared constant the
          closed door and the controller use. Checked BEFORE the generic branch, or
          the couple reads "connection failed · contact support" about a non-event. */}
      {youtubeError === 'pool_only' ? (
        <p
          role="status"
          className="inline-flex items-start gap-2 bg-[rgb(var(--sn-frame-bg))] rounded-[var(--sn-frame-radius)] shadow-sn-frame px-4 py-3 text-sm text-ink/75"
        >
          <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4" strokeWidth={1.75} />
          <span>{poolOnlyConnectNotice(ownsHostedChannel)}</span>
        </p>
      ) : youtubeError ? (
        <p
          role="alert"
          className="inline-flex items-start gap-2 rounded-2xl border border-danger-300/70 bg-danger-50 px-4 py-3 text-sm text-danger-900"
        >
          <AlertCircle aria-hidden className="mt-0.5 h-4 w-4" strokeWidth={1.75} />
          {hostWayBackWords(youtubeError, 'YouTube') ? (
            <span>{hostWayBackWords(youtubeError, 'YouTube')}</span>
          ) : (
            <span>
              YouTube connection failed (
              <span className="font-mono text-xs">{youtubeError}</span>
              ). Try again, or contact support if this persists.
            </span>
          )}
        </p>
      ) : null}

      <Link href={studioHubHref(eventId)} className="inline-flex items-center gap-sn-1 text-sn-md text-ink/60 hover:text-ink">
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        Add-ons
      </Link>

      <LockCard
        data="live-watch"
        eyebrow="Live Watch"
        title="Stream it live — your way."
        line={hostsUnlock ? 'The single-camera livestream is included.' : 'One price, per event — the single-camera livestream stays included.'}
        action={action}
        price={cardPrice}
        // No pill before purchase: a build-version pill told a buyer the product was unfinished (owner, Phase 8 Q36, 8 Dec 2026).
        status={statusPillForState(stateCtx.state)}
        fine={fine}
        items={[
          { title: 'More than one camera', line: 'Phones join as cameras with a QR' },
          { title: 'A control room', line: 'Cut between cameras live' },
          { title: 'Your venue screens', line: 'Show the stream in the room' },
          { title: 'A link for everyone far away', line: 'Opens in any browser' },
        ]}
      />

      {grantUnread ? (
        <ReadRefusedNotice what="whether your YouTube channel is connected" />
      ) : youtubeGrant ? (
        <YoutubeConnected eventId={eventId} grant={youtubeGrant} />
      ) : null}
    </div>
  );
}

/**
 * "Your YouTube channel" — once connected, who it is and the way OUT. Connecting moved into the control room's channel
 * step (Phase 8, owner Q35, 8 Dec 2026): before purchase this page offers ONE button. The way out stays here because
 * /privacy tells the public "open the Live Watch page and click Disconnect YouTube".
 */
function YoutubeConnected({ eventId, grant }: { eventId: string; grant: YoutubeGrant }) {
  const grantedDate = new Date(grant.granted_at).toLocaleDateString('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
  return (
    <section aria-labelledby="live-studio-youtube-heading" className="sn-frame space-y-sn-3 p-sn-4">
      <p className="sn-eye">Your channel</p>
      <h2 id="live-studio-youtube-heading" className="flex items-center gap-sn-2 text-sn-xl font-semibold text-ink">
        <CheckCircle2 aria-hidden className="h-4 w-4 text-[rgb(var(--color-ok))]" strokeWidth={2} />
        Connected to YouTube: {grant.external_account_display ?? 'Connected channel'}
      </h2>
      <p className="text-sn-md text-ink/60">
        {grant.external_account_id ? `Channel id ${grant.external_account_id} · ` : ''}
        Connected {grantedDate}
      </p>
      <YoutubeDisconnect eventId={eventId} />
    </section>
  );
}
