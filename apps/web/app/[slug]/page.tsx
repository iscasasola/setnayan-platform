import { readGuestSupplierPageNotices } from '@/lib/supplier-page-notice.server';
import { asDayMessageTo } from '@/lib/guest-day-message-rule';
import { logQueryError } from '@/lib/supabase/error-detect';
import { DemoOnlyMarker } from '@/app/_components/sample-marker';
import { readGuestChapterReplies, readGuestNotInvited, readRemovedChapterLabels } from '@/lib/invitation-chapters.server';
import { chaptersForGuest } from '@/lib/invitation-chapters';
import { readYourSchedule, type YourScheduleRead } from './_lib/your-schedule.server';
import { YourScheduleCard } from './_components/your-schedule-card';
import { ScheduleSavedMark } from '@/app/_components/offline-ready/schedule-saved-mark';
import { OfflineViewerScript } from '@/app/_components/offline-ready/offline-viewer-script';
import { QuietScheduleRefresh } from '@/app/_components/offline-ready/quiet-schedule-refresh';
import { HubSavedMark } from '@/app/_components/offline-ready/hub-saved-mark';
import { CopySeal } from '@/app/_components/offline-ready/copy-seal';
import { OFFLINE_COPY_UNREAD, copyVersionOf, guestCopyViewer } from '@/lib/offline-copies';
import { guestHubBase, guestMePath } from '@/lib/offline-copy-addresses';
import { guestsArriveTime } from '@/lib/guests-arrive';
import { loadGiftPage, type GiftPageEvent } from './pabuya/_lib/gift-page.server';
import { sampleBoardFor } from '@/lib/sample-board.server';
import { asksForHostCanvas, asksForEditorBridge, canvasOnlyScene, canvasStylePreview, canvasTriedTheme, previewWayBackHref } from './_lib/editor-canvas';
import type { InviteThemeId } from '@/lib/invite-themes';
import { PUBLIC_STAGE_LABELS } from '@/lib/public-site-stage-labels';
import { eventShortcutMetadata } from '@/lib/event-app-icon';
import { notFound, redirect } from 'next/navigation';
import AccountProfilePage from '@/app/u/[userSlug]/page';
import { headers } from 'next/headers';
import { invitationReentryHref, isLinkPreviewFetch, isUrlSecretShaped } from '@/lib/guest-pass-hop';
import { invitationLinkOn } from '@/lib/invitation-link';
import { after } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth';
import { invitationWaitsFor, waitingRequestOf } from '@/lib/waiting-request.server';
import { ServerTimer } from '@/lib/server-timing';
import { Suspense } from 'react';
import { resolveProfile, resolveRoleSetForEvent, surfaceEnabled } from '@/lib/event-type-profile';
import { eventWordsFor, eventWordsFromProfile, solemnAdjustedPhase } from './_lib/event-words';
import { replyFaceOf, replyRefusedWords, replyWindow } from '@/lib/reply-window';
import { resolveHero } from '@/lib/event-hero';
import { resolveMonogram } from '@/lib/monogram';
import { heroMarkSvg, logoSwitchedOff } from '@/lib/hero-monogram-data';
import { shareCardLookToken } from '@/lib/social/share-card-look';
import { venueNamesLine } from '@/lib/event-venues';
import { InvitationSkeleton } from './_components/invitation-skeleton';
import { heroArrivingForSkeleton, heroDesignForSkeleton } from './_lib/hero-design-of';
import { HERO_DESIGN_DEFAULT, type HeroDesignId } from '@/lib/hero-design';
import { RESERVED_SLUGS } from '@/lib/reserved-slugs';
import { isSetnayanHost, isLocalOrPreviewHost } from '@/lib/custom-domain-resolve';
import {
  isUserNestingCutoverEnabled,
  publicEventPath,
  eventPageForward,
  publicEventUrl,
  resolveEventOwnerSlug,
} from '@/lib/public-event-url';
import { ogCardUrlFor } from '@/lib/a-withdrawal-reaches-every-copy';
import { readStoryShareState } from '@/lib/a-withdrawal-reaches-every-copy.server';
import { linkPreviewFor } from '@/lib/who-sees-the-link-preview';
import { resolveRenamedPath } from '@/lib/slug-forwarding';
// Bare-root dispatch: a slug that isn't a renderable event may be a vendor
// (setnayan.com/{vendor-slug}). Reuse the vendor route's render + metadata.
import { renderVendorBySlug, vendorMetadataBySlug } from '@/app/v/[slug]/page';
import { readGuestPassStanding } from '@/lib/guest-session';
import { HeldPassLine } from './_components/held-pass-line';
import { WhosePage } from './_components/whose-page';
import { heldPassFirstNameFor } from './_lib/held-pass-name';
import { placesForViewer, venueForViewer, venueIsOpen, withheldPlaces, withheldVenue, type VenueViewer } from '@/lib/venue-disclosure';
import { eventSongRequestDoor } from '@/lib/guest-song-request';
import { findGuestSeatForUserMeasured } from '@/lib/guest-membership-session';
import { guestAccountState, guestAnswersRead, moreAnswersOf, resolveGuestViewer, rsvpGate } from '@/lib/guest-one-path';
import { isCoupleSeat, seatDisplayName } from '@/lib/seat-binding';
import { YourNumberCard } from './_components/your-number-card';
import { readGuestClaimStubs } from '@/lib/guest-claim-stubs.server';
import { STUB_YOUR_STUBS_ID, sortedStubViews, stubStrip } from '@/lib/claim-stubs';
import { SeatDoorLine } from './_components/seat-door-line';
import { readGuestsReply, resolveRsvpAsk } from '@/lib/rsvp-ask';
import { plusOneGate } from '@/lib/plus-one-welcome';
import { guestListIsClosed } from '@/lib/guest-list-closed';
import { inviteEnterPath, inviteReplyPath } from '@/lib/invite-arrival';
import { checklistShows, sanitizeTicks, type ChecklistKey } from '@/lib/guest-checklist';
import { manilaToday } from '@/lib/std-views';
import { readWhoMadeTheDay } from '@/lib/who-made-the-day.server';
import { isAfterTheDay } from '@/lib/who-made-the-day';
import { WhoMadeTheDay } from './_components/who-made-the-day';
import { PASS_ANCHOR, meLeadsWithReply, resolveArrivalAction } from '@/lib/arrival-action';
import { BLOCK_MARK_ATTR, readBlockLooks } from '@/lib/block-looks';
import { rsvpReplyOpen } from '@/lib/site-body-plan';
import { partsHiddenOn } from '@/lib/what-guests-see';
import { cookies } from 'next/headers';
import { RSVP_TERMS_COOKIE, rsvpTermsCarried } from '@/lib/terms-agreement';
import { yourGuestsFor } from './_lib/plus-one-seats.server';
import { GuestMe } from './_components/guest-me';
import { passCardEligibilityFor, plusOnePassCardIds } from '@/lib/pass-card.server';
import { GUEST_QR_ROUTE, PASS_CARD_ROUTE, passRouteForEvent, type PassCardEligibility } from '@/lib/pass-card';
import { appleWalletLink, appleWalletLinkFor } from '@/lib/wallet-pass';
import { hubUaFacts } from '@/lib/hub-view-key';
import { cachedHubViewer, onTheCachedHub } from '@/lib/hub-request';
import { appleWalletOffered } from '@/lib/wallet-pass-config.server';
import { isStoreShellRequest } from '@/lib/request-platform';
import { celebrantsForViewer } from '@/lib/event-celebrants.server';
import { peopleConnectionsEnabled } from '@/lib/people-connections';
import { addCelebrantFromEvent, setFollowByPublicId } from '@/app/dashboard/(account)/people/actions';
import { seatNameOfferFor } from '@/lib/seat-name-offer.server';
import { adoptSeatNameOnProfile } from '@/app/dashboard/(account)/profile/actions';
import { withdrawFaceConsent } from './actions';
import { loadPreviewPerson } from './_lib/preview-person.server';
import { readSeatHolder } from '@/lib/guest-one-path.server';
import { AdoptSeatSession } from './_components/adopt-seat-session';
import { loadChaptersOnThisDay } from '@/lib/chapters-on-this-day';
import { canViewSlugEvent, isInvitedAccount } from '@/lib/slug-access';
import { closedEventAdmits } from '@/lib/closed-event-admission';
import { loadVendorBooking, viewerIsBookedSupplier } from '@/lib/booked-supplier';
import { loadSupplierDesk } from './_lib/supplier-desk.server';
import type { DoorwayFacts } from './_lib/site-nav';
import {
  resolveEffectiveVisibility,
  isScheduledLaunchDue,
  publishSaveTheDate,
} from '@/lib/launch-save-the-date';
import { publicTicketUrl } from '@/lib/ticket-url';
import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import { getDayOfPhase, theDayWindow, type DayOfPhase } from '@/lib/day-of-mode';
import { eventCalled, leaveIsOffered, replyGoesTo } from '@/lib/leave-event';
import { LeaveThisEvent } from './_components/leave-this-event';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import { GuestHubBar, GuestMeSection } from './_components/guest-hub-bar';
import { CAMERA_ADDED_PARAM, addedShots, hubTabsOn } from './_lib/hub-tabs';
import { pageStageFor } from './_lib/stage-bar';
import { loadingOpensUnderAVeil, loadingScreenFor } from './_lib/loading-stage';
import { cinematicRevealPlays } from '@/lib/site-body-plan';
import { fetchRevealConfig } from '@/lib/reveal-config';
import { REVEAL_NONE, revealAllowedFor } from '@/lib/reveal-access';
import { coerceRevealTemplate } from './_lib/reveal-props';
import { INVITE_THEMES } from '@/lib/invite-themes';
import type { RsvpStatus } from '@/lib/guests';
import { resolveHubTheme } from './_lib/hub-look';
import { stdOpeningsActiveCached } from './_components/reveal/reveal-overlay-server';
import { resolveWeddingOnlyParts } from '@/lib/wedding-only-parts';
import { storedStdLead, type StdLead } from '@/lib/stage-scenes';
import { GuestTicket } from './_components/guest-ticket';
import { guestCalendarFile } from '@/lib/guest-calendar';
import { MeKeepInvitation } from './_components/me-keep-invitation';
import { SpatialBackdrop } from '@/app/_components/spatial-backdrop';
import {
  type LifecyclePhase,
  isWebsitePhasesEnabled,
  eventIsOver,
  getLifecyclePhase,
  manualLaunchPhase,
  replyAskedInStage,
  widgetByType,
  widgetShouldRender,
} from '@/lib/invitation-widgets';
import { eventNounOf } from './_lib/event-noun';
import {
  loadEventShell,
  loadGuestContext,
  loadHostMembership,
  loadCoupleMembership,
  loadLiveLayer,
  loadDoorwayFacts,
  loadMedia,
  loadWidgets,
  loadEntourage,
  loadParentNames,
  loadHostPreviewDraft,
  loadEventRoleNames,
  loadGuestMenu,
  guestLookFrom,
  type EventShellRow,
} from './_lib/loaders';
import { previewRoleOf } from '@/lib/preview-role';
import {
  HUB_DRAFT_LOOK_COLUMNS,
  overlayHubDraftEvent,
  overlayHubDraftWidgets,
  type HubDraft,
} from '@/lib/hub-draft';
import { holdDraftedRoleNames } from '@/lib/drafted-role-names';
import { PARENT_NAMES_KEY } from '@/lib/parent-names';
import { nameStyleOfPrintDetails } from '@/lib/name-style';
import { HostDraftLook } from './_components/host-draft-look';
import {
  anonymousIdentity,
  guestIdentity,
  resolveOwnerCapability,
  resolveVendorCapability,
  type AnonymousReason,
  type OwnerCapability,
} from './_lib/site-identity';
import { siteMenuEnabled } from './_lib/site-menu';
import { PublicPageActions } from '@/app/_components/public-page-actions';
import {
  buildSimulatedGuestIdentity,
  resolveSampleViewer,
  sampleTicketSrc,
  sampleTicketState,
  SIMULATED_GUEST_ID,
  SIMULATED_GUEST_INVITATION_TEXT,
} from '@/lib/simulated-guest-preview';
import { SampleViewerInert } from './_components/sample-viewer-inert';
import { PrivateLanding } from './_components/private-landing';
// The ONE body tree (OPEN-BROWSE PR3) — renders every identity tier; the
// retained PublicLanding/InvitationSite pair (the duplicated 3-way body)
// dissolved into it. See _components/site-body.tsx.
import { SiteBody } from './_components/site-body';
import { STORY_LATER } from './_lib/story-later';
import { DiscoverArrivalBack } from './_components/discover-arrival-back';
import { HubWayOutGate } from './_components/hub-way-out-gate';
import { envFlagEnabled } from '@/lib/env-flag';
import { startAhead } from '@/lib/start-ahead';
import { guestHubDesktopEnabled } from '@/lib/guest-hub-desktop-flag';
import { GUEST_HUB_DESKTOP_CSS } from '@/lib/guest-hub-desktop';
import { ReplyPanel } from './_components/reply-panel';
import { viewerIsInternal } from '@/lib/view-as-free.server';
import { isCoordinatorPrepReleaseEnabled } from '@/lib/coordinator-prep-release';
import { withGuestReadLimit, withGuestReadLimitQuiet } from '@/lib/read-limit';
import { hostAsksForCanvas, openSharedEventReads } from '@/lib/event-shared-reads';
import { readCheckedInEvents, readOwnFavoriteKeys } from '@/lib/favorites.server';

/* 🗄 THIS ROUTE IS THE LIVE RENDER — AND IT ALWAYS WAS (EV1, 2026-10-28).

   `export const revalidate = 60` stood here since Task #13 (2026-05-22), promising a CDN-cached page. It was DEAD:
   this page reads the viewer's cookies and the address's query, so Next rendered it on every request regardless —
   measured by the 2026-10-18 event-day load audit. The cache now lives in a sibling route,
   `app/[slug]/cached/[key]/page.tsx`, which renders this SAME page function for a viewer named in its address and
   reads nothing else from the request; the middleware sends a guest or a stranger there (`lib/hub-view-key.ts`). What
   still lands HERE is everyone the cache cannot answer — a signed-in account, a host's preview, a one-shot flash in
   the query, the native app — so this route says what it is: rendered per request. */
export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    invite?: string;
    /** 🔁 The redeem's 30-minute re-entry code (`REENTRY_PARAM`) — `invitationReentryHref`. */
    k?: string;
    invite_error?: string;
    /** 📖 `?story=later` — sent by `/{slug}/recap` (the live walk after #7596): the story was asked for; SiteBody says when it opens. */
    story?: string;
    phase?: string;
    // Unified Website Editor (PR-1) — `?editor=1` mounts the click-to-edit
    // bridge INSIDE the editor's preview iframe. Host-gated exactly like
    // `?phase=` below; ignored for guests/anonymous so their bytes never change.
    editor?: string;
    // 🖼 "Preview the whole stage" (the Maker's ▶ menu) — `?preview=draft`
    // plays the stage page-only, with the host's draft. Host-verified exactly
    // like `?editor=1`; see `_lib/editor-canvas.ts`.
    preview?: string;
    // 🖼 The Maker's "Guest bars" switch — `?bars=1` puts the GUEST header and
    // tab bar back into the canvas (never the host's). Canvas-only; inert
    // everywhere else.
    bars?: string;
    /** 🧭 The Maker Stages canvas asks for its tabs as pages (`stagesTabs`). */
    tabs?: string;
    // 🖼 The Maker's made-once Hero page — `?only=hero` draws one scene alone.
    // Canvas-only (host-verified); inert everywhere else.
    only?: string;
    // 🖼 A style's true miniature (the Stages panel's Style › Look) — `?style=<type>:<id>`
    // draws that one scene or part in that style. Canvas-only (host-verified,
    // `canvasStylePreview`); inert everywhere else.
    style?: string;
    // 🎨 A theme tile on the Maker's Details page — `?theme=<id>` draws the
    // couple's page in that theme, bridge-less. Canvas-only (host-verified,
    // `canvasTriedTheme`); inert everywhere else.
    theme?: string;
    /** 🎨 The sample tile's board (`sampleBoardFor`): `none`, or `board=<event>` — the sample row only. */
    palette?: string;
    board?: string;
    // ↩ The Maker's place, carried by "Preview the whole stage" so the preview's
    // "Back to the Maker" lands where the couple was (`previewWayBackHref`).
    // Read only for a verified host's `?preview=draft`; inert everywhere else.
    scene?: string;
    tool?: string;
    // PR4 P1 — per-visit preview of the auto-playing STD film while it bakes.
    film?: string;
    // Invite/Join v2 — guest "save a vendor" result flash (ok/needs_account/error).
    save?: string;
    rsvp?: string;
    // 📱 `?tab=<key>` — each menu tab is its own page with its own address
    // (owner 2026-09-30, `_lib/hub-tabs.ts`); SiteBody shows that tab first.
    tab?: string;
    // 📸 `?added=<n>` — back from the camera: the shots that landed (`cameraExitHref`).
    added?: string;
    // 🚪 `?from=landing` — "Open the invitation" on the guest's landing page,
    // before a reply: past the reply gate (lib/guest-landing.ts). Inert elsewhere.
    from?: string;
    // The one account press's outcome (`startAccountSaveAction`): `terms` when
    // it came back for the Terms tick. Nothing is emailed (owner 2026-09-29).
    keep?: string;
    // Editor RSVP'd tab (2026-07-26) — `?as=replied` previews the `rsvp` phase
    // as a guest who already answered "attending". Honoured ONLY for a viewer
    // holding a server-verified OwnerCapability; inert for everyone else, so a
    // guest's bytes are unchanged. See lib/simulated-guest-preview.ts.
    as?: string;
    /** 🎭 See as · Role ▾ — the wedding role the sample guest stands in (`lib/preview-role.ts`). Read only inside the
     *  `?as=` branch, i.e. for a verified host; inert for everyone else. */
    asrole?: string;
    /**
     * ⚠ NOT READ HERE — READ BY THE SHOP THIS ROUTE FALLS THROUGH TO.
     *
     * The bare root is the CANONICAL shop address, so an arrival tag
     * (`?src=editorial` from a Journal credit, `?src=explore`, …) lands on
     * THIS route and is forwarded, promise and all, to `renderVendorBySlug`,
     * which stamps the inquiry's origin server-side. It is declared here so
     * that whoever tightens this type can see the param travels: dropping it
     * would not throw and would not blank anything — the reader would simply
     * arrive untracked and the shop would be told they walked in off the
     * street.
     */
    src?: string;
  }>;
};

// The event-by-slug read (with its soft-404 rationale) lives in
// `_lib/loaders.ts` as `loadEventShell` (OPEN-BROWSE PR2) — still React.cache'd
// on the slug alone, so generateMetadata and the page body keep sharing one DB
// roundtrip exactly as before.

export async function generateMetadata(props: Props) {
  // ⏱ The same bounded wait — but the metadata is never the part that fails: a
  // lapse is recorded for the request, and the page says the honest words.
  return withGuestReadLimitQuiet('slug/metadata', () => invitationMetadata(props));
}

async function invitationMetadata({ params, searchParams }: Props) {
  const { slug } = await params;
  const search = await searchParams;
  if (!slug || RESERVED_SLUGS.has(slug)) notFound();

  const event = await loadEventShell(slug);
  // Bare-root dispatch (PR5): not a renderable event → use the vendor metadata
  // (vendorMetadataBySlug returns a generic title if it isn't a vendor either).
  if (!event) return vendorMetadataBySlug(slug);
  // 🗂 The same rule as the body below (`openSharedEventReads`).
  if (!hostAsksForCanvas(search)) openSharedEventReads(event.event_id);
  // Iteration 0053: the public couple website is the 'website' profile surface.
  // Generic (non-wedding) profiles don't enable it → fall through to vendor
  // metadata (config-driven; was a notFound() before PR5).
  if (!surfaceEnabled(await resolveProfile(event.event_type), 'website')) return vendorMetadataBySlug(slug);

  // Private by default (owner 2026-06-20): a wedding page is private until the
  // couple LAUNCHES their Save-the-Date (which flips this to 'public'). NULL /
  // legacy rows coalesce to 'private' so they fail safe, not open. A SCHEDULED
  // launch (owner 2026-06-28) reads as 'public' once its time has passed, so the
  // page is indexable from the scheduled instant — same resolver as the body.
  const visibility = resolveEffectiveVisibility(event);

  // Unlisted = reachable by link but not discoverable; private = lock screen
  // for strangers. Neither is in a search index. The couple's names and card go
  // into the metadata only where `linkPreviewFor` says so: a Public site, or —
  // owner ruling 2026-09-11 (NEEDS_THE_OWNER item 13 → A) — an Unlisted site
  // whose story is PUBLISHED, still noindex. The story's state is read only
  // when it can change the answer, and the read fails closed (not published).
  const shareState =
    visibility === 'public' || visibility === 'unlisted'
      ? await readStoryShareState(event.event_id)
      : { versionAt: null, published: false };
  const preview = linkPreviewFor(visibility, shareState.published);
  if (!preview.namesTheCouple) {
    return {
      // The event type's own word, capitalised — "Wedding invitation" on a
    // wedding (byte-identical), "Birthday invitation" on a birthday. Was a
    // two-way patch that flattened all 15 other types to "Event".
    title: `${(await eventWordsFor(event.event_type)).eventWord.replace(/^./, (c) => c.toUpperCase())} invitation`,
      robots: { index: false, follow: false },
    };
  }

  const siteUrl = (
    process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com'
  ).replace(/\/$/, '');
  // PR6 cutover: canonical + OG URL point at the nested /u/{owner}/{slug} once
  // the flag is ON (self-noops to the bare slug while OFF). Keeps the crawler's
  // canonical in lockstep with the redirect the page body issues for bare hits.
  const admin = createAdminClient();
  const ownerSlug = await resolveEventOwnerSlug(admin, event.event_id);
  const canonicalUrl = publicEventUrl(siteUrl, event.slug, ownerSlug);
  /* 🔗 A PERSONAL LINK'S PREVIEW KEEPS THE PERSONAL LINK (I4, 2026-10-04 —
     lib/guest-pass-hop.ts `isLinkPreviewFetch`). Only a link-preview fetcher
     ever reads this metadata on a tokened URL (a person is redirected to the
     redeem below), and the card a chat app draws OPENS og:url — which was the
     bare Event Hub, so tapping the card under a guest's link met "Get inside". */
  const personalLink = isUrlSecretShaped(search.invite?.trim())
    ? invitationLinkOn(canonicalUrl, search.invite!.trim())
    : null;

  /*
    ══ THE SHARE CARD'S ADDRESS CARRIES THE MOMENT THE STORY LAST CHANGED ═════

    🔴 A GUEST'S WITHDRAWAL COULD NOT REACH THE SHARE CARD, AND CALLING
    `revalidatePath` ON IT WOULD HAVE LOOKED LIKE A FIX AND DONE NOTHING.
    `/api/og/realstory-slug/{slug}` is a Route Handler whose response carries
    `Cache-Control: public, max-age=3600, stale-while-revalidate=86400` — a
    header honoured by the reader's browser, by the CDN and by every social
    platform that has already fetched it, none of which Next can invalidate. A
    cache keyed on a URL is busted by moving the URL, so the card's address now
    ends in the version the story is at.

    ⚠ AND IT STILL CANNOT REACH A POST SOMEBODY ALREADY SHARED — that post holds
    the old address. What changes is that every share from here on, and every
    platform that re-scrapes the page, gets the current card. Same shape of limit
    as the printed keepsake, and it must be described the same honest way.

    🔴 AND THIS READ USED TO BE INLINE AND UNGUARDED, under a comment of mine
    saying "a rejected read is an ABSENCE, not a throw". True of a REFUSED query;
    silent about a network failure or a client that cannot be constructed — and
    this runs inside `generateMetadata`, where a throw fails the WHOLE PAGE. **A
    version stamp could have taken down a couple's wedding page.** One guarded
    reader now owns it: a failed stamp costs the stamp, never the page.
  */
  /* 🖼 …AND THE MARK IT DRAWS (owner 2026-10-20, the cale-ice preview). The card now wears the couple's logo — the
     cover's own `heroMarkSvg(event)`, so the Logo switch decides it here exactly as on the cover — and a changed
     logo, or a flipped switch, must move the address too, or a crawler keeps the old face (lib/social/share-card-look.ts
     `shareCardLookToken`). */
  const ogCard = ogCardUrlFor(
    siteUrl,
    event.slug,
    shareState.versionAt,
    shareCardLookToken({
      markSvg: heroMarkSvg(event),
      monogramText: event.monogram_text ?? null,
      monogramColor: event.monogram_color ?? null,
    }),
  );
  const dateSaid = eventDateWords(event.event_date, event.event_date_precision);
  const description = `You're invited — ${event.display_name}${
    dateSaid ? `, ${dateSaid}` : ''
  }. RSVP on Setnayan.`;
  // 🖼 The Maker's "Preview the whole stage" tab names itself, so a couple with
  // three stages open can tell them apart. The display name is already the
  // page title; the stage label adds nothing private. Asking only — the body
  // still verifies the host before it honours the preview.
  const previewPhase = asksForHostCanvas(search) && search.preview === 'draft' ? search.phase : undefined;
  const previewTitle =
    previewPhase && previewPhase in PUBLIC_STAGE_LABELS
      ? `Preview · ${PUBLIC_STAGE_LABELS[previewPhase as keyof typeof PUBLIC_STAGE_LABELS]} · ${event.display_name}`
      : null;
  return {
    title: previewTitle ?? event.display_name,
    // ── THEIR WEDDING AS AN ICON (owner 2026-09-20 · lib/event-app-icon.ts).
    // The per-event manifest is what makes an installed tile open THIS
    // invitation with THEIR mark, instead of our app. iOS ignores manifest
    // icons entirely, so the apple-touch-icon is named separately, and
    // `appleWebApp.title` is the label under the icon — without it iOS writes
    // "Setnayan" under a couple's monogram.
    //
    // ⚠ BOTH ROUTES ASK THE VISIBILITY QUESTION THEMSELVES. Naming them here
    // for a private event would be harmless (they answer 404), but the reverse
    // — a public event whose metadata omits them — is the failure that leaves a
    // guest with a grey tile, so they are named on every shareable state.
    // ONE copy, shared with the thank-you's "Keep it handy" line (owner 2026-10-03).
    ...eventShortcutMetadata(slug, event.display_name),
    description,
    // An Unlisted site that shows its card is still kept out of search.
    ...(preview.indexable && !personalLink ? {} : { robots: { index: false, follow: false } }),
    alternates: { canonical: personalLink ?? canonicalUrl },
    openGraph: {
      type: 'website',
      url: personalLink ?? canonicalUrl,
      title: `${event.display_name} · Setnayan`,
      description,
      siteName: 'Setnayan',
      locale: 'en_PH',
      // Share card: the editorial card (couple's hero photo + scrim) once their
      // story is published, else the couple's monogram card (their mark + names +
      // date, mirroring the page hero) — so a shared link always previews as the
      // couple; only a missing event / render failure falls back to the brand
      // image. See app/api/og/realstory-slug/[slug]/route.ts.
      images: [
        {
          url: ogCard,
          width: 1200,
          height: 630,
          alt: `${event.display_name} · Setnayan`,
        },
      ],
    },
    twitter: { card: 'summary_large_image' as const },
  };
}

// (The reveal/STD helper functions — revealMonogram · revealWaxColor ·
// revealVeilColor · stdAccentColor · revealMarkSvg · stdLockupFor ·
// revealSealConfig · coerceRevealTemplate · displayNameOf — moved verbatim to
// _components/site-body.tsx with the body trees that consume them.)

/* ⏱ NO GUEST WAITS FOREVER FOR A READ (`lib/read-limit.ts`, 2026-10-12). Every
   read this page sends has a bounded wait, and if an ESSENTIAL one — the event,
   the scenes, the guest's own row — does not answer, the guest is shown the
   boundary's honest words instead of a "not found" or an empty page decided
   from a read that never came back. The page itself is the function below,
   unchanged. */
export default async function PublicInvitationPage(props: Props) {
  return withGuestReadLimit('slug', () => publicInvitationPage(props));
}

async function publicInvitationPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const search = await searchParams;
  const invite = (search.invite ?? '').trim();
  const inviteError = search.invite_error ?? null;

  if (!slug || RESERVED_SLUGS.has(slug)) notFound();

  // If an invite token is in the URL, hand off to the redeem route handler
  // which can write the session cookie (Server Components in Next 15 can't).
  //
  // 🔗 …EXCEPT for a link-preview fetcher (Messenger · Facebook · iMessage ·
  // WhatsApp — lib/guest-pass-hop.ts `isLinkPreviewFetch`, I4 2026-10-04).
  // Followed through the redeem it ENDED on the bare Event Hub (no cookie) or
  // the landing (with one) — and the preview card it drew opened THAT address,
  // with no token: "Get inside". It now gets a 200 HERE, so the address it
  // records is the personal link itself (og:url above), and it never redeems
  // the guest's link (no pass minted for a robot, no false "opened" scan).
  if (invite) {
    const redeemHref = `/${slug}/redeem?slug=${encodeURIComponent(slug)}&token=${encodeURIComponent(invite)}`;
    if (isLinkPreviewFetch((await headers()).get('user-agent'))) {
      return (
        <main className="px-4 py-10 text-center">
          <a href={redeemHref} className="underline underline-offset-4">
            Open your invitation
          </a>
        </main>
      );
    }
    redirect(redeemHref);
  }

  const admin = createAdminClient();

  const event = await loadEventShell(slug);

  // Bare-root dispatch (PR5): not a renderable event → it might be a renamed
  // event's prior slug, else a vendor at this slug.
  if (!event) {
    // Retired-address forwarding. A bare word matching no live event may be the
    // PRIOR address of one — or of a shop, or of a person — so send it to
    // wherever that page lives now.
    //
    // ⚠ THIS WAS GATED ON THE /u/ CUTOVER FLAG AND SO HAS NEVER RUN. The
    // address field has promised forwarding since the day it shipped, the
    // rename writes the ledger row, and the word is retired out of the pool to
    // protect a redirect that returned null on its first line. Ungated now: it
    // is a promise to whoever printed the old link, not part of the cutover.
    //
    // Only reached on the MISS path — a word that matched no live event — so it
    // adds no query to any page that renders.
    /*
      🔴 A COURTESY LOOKUP MUST NOT BE ABLE TO TURN "NOT FOUND" INTO A CRASH.
      This is the ONLY use of `admin` on the miss path, and it exists to be kind
      to whoever printed an old link. If it throws — a transient read failure, a
      client that could not be built — the honest answer for a word matching no
      event is still "we can't find that", not a 500.

      Measured on 2026-08-21: every unknown top-level address was returning a
      server error with an empty body earlier that day, and a correct 404 by
      evening, with nothing in between that touched this route. Whatever went
      wrong was transient; this makes the 404 not depend on it. Google reads a
      5xx as "the site is broken, come back later" and keeps the URL — it reads
      a 404 as "that page is gone".

      ⚠ NARROW ON PURPOSE. `redirect()` throws BY DESIGN in Next, so it stays
      OUTSIDE the try — catching it here would swallow every forward and silently
      strand the printed QR this block exists to rescue.
    */
    let renamedTo: string | null = null;
    try {
      renamedTo = await resolveRenamedPath(admin, slug);
    } catch {
      // fall through to the vendor check, which notFound()s — a real 404.
    }
    if (renamedTo) redirect(renamedTo);
    // 🔗 THE ADDRESS MOVE (owner 2026-11-15) — while the cutover is on:
    //   · asked as `/{username}/{word}` and `{word}` is no event → a plain not-found. Never a shop or a person
    //     drawn under somebody's name.
    //   · a bare `/{word}` that is a PERSON → their public page (`/{username}`): the same page `/u/{username}` is,
    //     with every gate it keeps (a hidden profile 404s; only public events and published stories show). One pool
    //     of names, so a person's word is never also a shop's — asked only on this miss path.
    if (isUserNestingCutoverEnabled() && !onTheCachedHub()) {
      const reqHeaders = await headers();
      if (reqHeaders.get('x-sn-u-nesting') === '1') notFound();
      const { data: person, error: personErr } = await admin
        .from('users')
        .select('user_id')
        .eq('slug', slug.toLowerCase())
        .maybeSingle();
      // A failed read is not "nobody has this name": never fall through to a not-found for a real person's page.
      if (personErr) throw new Error(`Could not read who holds /${slug}: ${personErr.message}`);
      if (person) return AccountProfilePage({ params: Promise.resolve({ userSlug: slug.toLowerCase() }) });
    }
    // Not a renamed event → try a vendor at this slug. renderVendorBySlug
    // notFound()s itself if there's no vendor either.
    return renderVendorBySlug({ slug, searchParams });
  }
  /* 🗂 WHAT EVERY VIEWER OF THIS EVENT SEES ALIKE IS REMEMBERED UNDER ITS STAMP
     (event-day load L3 · `lib/event-shared-reads.ts`). Opened here, before any
     body read, for a guest's or a stranger's view of THIS event only. A host's
     canvas or preview (`?editor=1`, `?preview=draft`, a theme tile, "See as" —
     any of `HOST_ONLY_PARAMS`) is never opened: every read of it goes to the
     database, as before. What is read about the viewer never qualifies. */
  if (!hostAsksForCanvas(search)) openSharedEventReads(event.event_id);
  // Iteration 0053: the whole public couple website is the 'website' profile
  // surface. Non-wedding (generic) profiles don't enable it → fall through to
  // the vendor check (config-driven; was a notFound() before PR5). The resolved
  // profile is reused for the phase engine below.
  const eventTypeProfile = await resolveProfile(event.event_type);
  if (!surfaceEnabled(eventTypeProfile, 'website')) return renderVendorBySlug({ slug, searchParams });
  // 🎴 Which hero design the loading screen draws — started now, awaited at the
  // boundary below, so it overlaps the canonicalisation work in between. Every
  // read inside is `cache()`d and the body makes the same ones, so the body
  // pays nothing for them again. See `skeletonHeroDesign`.
  const skeletonDesign = skeletonHeroDesign(admin, event.event_id, search);
  // 🎭 …and whether an opening would be mounted on it (`skeletonOpeningMounts`) — started now for the same reason;
  // the reads are the ones `RevealOverlayServer` makes, `cache()`d, so the body pays for them once.
  const skeletonOpening = skeletonOpeningMounts(event, search);

  // PR6 — three-tier URL cutover (slug-routing program), flag-gated (default
  // OFF). The canonical public URL for an event is now /{ownerSlug}/{slug} (no `/u/` since the address move,
  // 2026-11-15); a
  // hit on the legacy bare root (printed QRs, old shares) 307-redirects to the
  // nested URL. 307 (not 308) keeps the cutover REVERSIBLE — flipping the flag
  // back never leaves a permanently-cached redirect. Suppressed when:
  //   (a) the request already arrived via the /u/ middleware rewrite (the
  //       x-sn-u-nesting header) — that IS the nested render; redirecting it
  //       would loop /u/a/b → /b → /u/a/b forever;
  //   (b) the Host is a custom BYO domain — there the bare URL is canonical
  //       (sny.theirdomain.com/{slug}); bouncing to /u/ would be wrong.
  // 🗄 Never on the cached hub (the middleware does not send a request there while the cutover is on), so the
  // `headers()` read below is the live render's alone.
  if (isUserNestingCutoverEnabled() && !onTheCachedHub()) {
    const reqHeaders = await headers();
    const viaNesting = reqHeaders.get('x-sn-u-nesting') === '1';
    const host = (reqHeaders.get('host') ?? '').toLowerCase();
    const firstPartyHost =
      !host || isSetnayanHost(host) || isLocalOrPreviewHost(host);
    // 🔗 THE ADDRESS MOVE (owner 2026-11-15): asked under `/{username}/{event}` — but is `{username}` really this
    // event's creator? A wrong word, or the creator's OLD username after a rename, goes to the real address (old
    // links forward forever). The middleware names the word it was asked under (`x-sn-u-owner`).
    const askedOwner = viaNesting ? (reqHeaders.get('x-sn-u-owner') ?? '').toLowerCase() : null;
    if (firstPartyHost && (!viaNesting || askedOwner)) {
      const ownerSlug = await resolveEventOwnerSlug(admin, event.event_id);
      // `eventPageForward` (lib/public-event-url.ts): never forwards a page-word event's bare address to itself.
      const forwardTo = eventPageForward(event.slug, ownerSlug, viaNesting, askedOwner);
      if (forwardTo) {
        // Carry the incoming query through the canonicalization redirect — the
        // bare `/{slug}` URL is where server actions + the redeem route land
        // their one-shot params (?save=, ?invite_error=, ?phase=, ?film=) and
        // where inbound UTM/ref attribution arrives; dropping it would silently
        // kill save-confirmation flashes, invalid-invite messaging, host phase
        // previews, and analytics. (The `?invite=` redeem hand-off already fired
        // above, so it's never in this query.)
        const qs = new URLSearchParams();
        for (const [k, v] of Object.entries(search)) {
          if (typeof v === 'string') qs.set(k, v);
        }
        const q = qs.toString();
        redirect(`${forwardTo}${q ? `?${q}` : ''}`);
      }
    }
  }


  // ── THE BLANK WHITE SCREEN (2026-08-05) ───────────────────────────────────
  //
  // Everything above this line is a ROUTING decision — notFound(), the redeem
  // redirect, the /u/ canonicalisation, the vendor dispatch. Everything below
  // is body work: a dozen-plus sequential awaits, several of them R2 presign
  // round-trips.
  //
  // With no boundary anywhere under this route, the whole page WAS React's
  // shell, so not one byte flushed until the last await resolved. A guest
  // scanning the QR on a crowded venue network got a blank white screen — no
  // monogram, no couple's name, not even a spinner — for as long as the server
  // took. Most people tap again, or decide the link is broken.
  //
  // ⛔ THE FIX IS NOT A `loading.tsx`. One existed and was deliberately deleted
  // (04c03063d, "real 404s on unknown slugs"): a route-level loading file makes
  // the streaming shell commit HTTP 200 BEFORE the body runs, so every junk URL
  // became an indexable soft-404. A Suspense boundary placed AFTER the
  // notFound/redirect decisions keeps the real 404, because the status is
  // settled before the first flush.
  //
  // 🏷 THE FALLBACK KNOWS WHICH STAGE, WHEN THE MAKER ASKS. The Maker's canvas
  // iframe hits this route as `?phase=editorial&editor=1` and a couple in
  // there watching "Loading your invitation…" for their Post Event stage is
  // being told the wrong noun for as long as the render takes (Post Event
  // measured ~30s below). `search.phase` is already in hand here — no extra
  // await — so the fallback can say the stage's own word (`PUBLIC_STAGE_LABELS`,
  // the one place the owner's four names for the four stages live) instead of
  // the generic guest-link default. Scoped to `asksForHostCanvas` so the
  // ordinary guest fallback — the one this skeleton was built for — is
  // unchanged byte-for-byte.
  const skeletonPhaseLabel =
    asksForHostCanvas(search) && typeof search.phase === 'string' && search.phase in PUBLIC_STAGE_LABELS
      ? PUBLIC_STAGE_LABELS[search.phase as keyof typeof PUBLIC_STAGE_LABELS]
      : null;
  // 🪞 THE FALLBACK IS THE PAGE, LOADING (owner 2026-09-27: "before the actual
  // website runs, i see another website under"). Everything it is handed is
  // already in hand — the event row and the profile resolved for the surface
  // gate above — and every derivation is pure (`resolveHero` signs nothing), so
  // it wears the real masthead's words at no extra read. See the skeleton's
  // docblock.
  const skeletonHero = resolveHero(event);
  const skeletonHeroDesignId = await skeletonDesign;
  const skeletonArriving = await skeletonHeroArriving(admin, event.event_id, search);
  // 🤫 …AND IT IS NEVER ANOTHER STAGE'S PAGE (a guest's walk 2026-10-11: the
  // invitation's cover stood here, then the Save the Date film replaced it
  // whole). Every fact below is already in hand — the event row, the profile,
  // the address — except the couple's pick of film or photos, which is on the
  // widget rows the design above just read (`cache()`d: asked twice, paid
  // once). `_lib/loading-stage.ts` holds the rule and why.
  const askedPhase = typeof search.phase === 'string' ? search.phase.toLowerCase() : '';
  const venueTz = eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude);
  const loadingScreen = loadingScreenFor({
    hostCanvas: asksForHostCanvas(search),
    phasesEnabled: isWebsitePhasesEnabled() || surfaceEnabled(eventTypeProfile, 'website'),
    // The venue's own clock, as the body's own call below is handed (`venueTz`).
    clockPhase: getLifecyclePhase(event.event_date, venueTz, event.event_end_date ?? null, undefined, event.std_invitation_launch_date ?? null, null, event.event_date_precision),
    pinnedPhase: manualLaunchPhase(event.launch_mode, event.manual_phase),
    askedPhase:
      askedPhase === 'save_the_date' || askedPhase === 'rsvp' || askedPhase === 'event' || askedPhase === 'editorial'
        ? askedPhase
        : null,
    solemn: eventTypeProfile.terminology.register === 'solemn',
    mayShowStdFilm: resolveWeddingOnlyParts(eventTypeProfile).save_the_date_film ?? true,
    storedLead: await skeletonStdLead(admin, event.event_id),
    stdFilm: search.film !== '0',
  });
  // 🎭 BEHIND THE VEIL, NONE OF THE COVER'S WORDS SHOW (owner 2026-10-16) — nor on the loading frame before it.
  const skeletonPhasesEnabled = isWebsitePhasesEnabled() || surfaceEnabled(eventTypeProfile, 'website');
  const skeletonWeddingOnly = resolveWeddingOnlyParts(eventTypeProfile);
  const skeletonVeiled = loadingOpensUnderAVeil({
    makerCanvas: asksForEditorBridge(search),
    openingMounts: await skeletonOpening,
    revealPlaysOn: (lifecyclePhase) =>
      cinematicRevealPlays({
        phasesEnabled: skeletonPhasesEnabled,
        lifecyclePhase,
        weddingOnlyParts: skeletonWeddingOnly,
        revealStages: event.reveal_stages,
      }),
    clockPhase: getLifecyclePhase(event.event_date, venueTz, event.event_end_date ?? null, undefined, event.std_invitation_launch_date ?? null, null, event.event_date_precision),
    pinnedPhase: manualLaunchPhase(event.launch_mode, event.manual_phase),
    askedPhase:
      askedPhase === 'save_the_date' || askedPhase === 'rsvp' || askedPhase === 'event' || askedPhase === 'editorial'
        ? askedPhase
        : null,
    solemn: eventTypeProfile.terminology.register === 'solemn',
  });
  return (
    <>
      {/* ‹ Discover — drawn ONLY in the browser, ONLY for a visitor Discover's event card sent here (`?via=discover`);
          an invited guest never sees it (2026-11-12, DECISION_LOG "DISCOVER WITH SUPPLIERS — PROTOTYPE APPROVED",
          answer 3). The server draws nothing here, so the cached Event Hub is unchanged. */}
      <DiscoverArrivalBack />
      {/* ‹ SETNAYAN — the way out to the person's own Home, top-left on every page of the event, the cover included
          (owner 3 Dec 2026, DECISION_LOG "A WAY OUT OF THE EVENT HUB"). Only a signed-in member of this event gets it
          (`HubWayOutGate`); its own boundary, so the page never waits on it. Never on the cached hub. */}
      <Suspense fallback={null}>
        <HubWayOutGate eventId={event.event_id} canvas={asksForEditorBridge(search)} />
      </Suspense>
    <Suspense
      fallback={
        <InvitationSkeleton
          displayName={event.display_name}
          monogramText={event.monogram_text}
          phaseLabel={skeletonPhaseLabel}
          words={eventWordsFromProfile(eventTypeProfile)}
          eventDate={event.event_date}
          datePrecision={event.event_date_precision}
          heroMedia={skeletonHero.photoRef !== null || skeletonHero.guestVideoRef !== null}
          venueName={venueNamesLine(event)}
          design={skeletonHeroDesignId}
          arriving={skeletonArriving}
          veiled={skeletonVeiled}
          quiet={loadingScreen === 'quiet'}
          showHeader={!(asksForEditorBridge(search) && search.bars !== '1')}
          mark={
            // 🔘 The Logo switch OFF draws initials, so the skeleton does too.
            (event.monogram_custom_svg || event.monogram_uploaded_svg) && !logoSwitchedOff(event)
              ? null
              : { design: event, monogram: resolveMonogram(event) }
          }
        />
      }
    >
      <InvitationBody
        event={event}
        slug={slug}
        search={search}
        admin={admin}
        inviteError={inviteError}
        eventTypeProfile={eventTypeProfile}
      />
    </Suspense>
    </>
  );
}

/**
 * 💾 The host's draft the Maker canvas previews (`?editor=1`) — null for every
 * guest, always: only `asksForHostCanvas` looks, and `loadHostPreviewDraft`
 * answers null unless the viewer passes the host check. ONE gate, shared by the
 * body and the loading screen, so the skeleton can never preview a draft the
 * body would not. Every read inside is `cache()`d — asked twice, paid once.
 */
async function hostCanvasDraft(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  search: Awaited<Props['searchParams']>,
): Promise<HubDraft | null> {
  if (asksForHostCanvas(search)) {
    const previewer = await getCurrentUser();
    if (previewer) return loadHostPreviewDraft(admin, eventId, previewer.id);
  }
  return null;
}

/**
 * 🪪 The host's OWN guest row on this event — the groom, a co-host who is also a sponsor — the one id a host's page
 * may mark "You" (owner ruling 2026-10-19 (a)). Their own `event_members` row only; none → no mark. A failed read is
 * no mark (logged): marking nobody is recoverable, marking somebody else is the defect.
 */
async function hostOwnGuestRowFor(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  userId: string,
): Promise<string | null> {
  const { data, error } = await admin
    .from('event_members')
    .select('guest_id')
    .eq('event_id', eventId)
    .eq('user_id', userId)
    .not('guest_id', 'is', null)
    .limit(1);
  if (error) {
    console.error('[supabase-error] app/[slug]/page.tsx · from:event_members.select (host own row)', error);
    return null;
  }
  const id = (data?.[0] as { guest_id?: string | null } | undefined)?.guest_id;
  return typeof id === 'string' ? id : null;
}

/** The host's own row's reply status, when that row is live (`deleted_at is null`); null otherwise or unread. */
async function hostOwnRsvpFor(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  guestId: string,
): Promise<RsvpStatus | null> {
  const { data, error } = await admin
    .from('guests')
    .select('rsvp_status')
    .eq('event_id', eventId)
    .eq('guest_id', guestId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) {
    console.error('[supabase-error] app/[slug]/page.tsx · from:guests.select (host own reply)', error);
    return null;
  }
  if (!data) return null;
  const status = (data as { rsvp_status?: string | null }).rsvp_status;
  return status === 'attending' || status === 'declined' || status === 'maybe' ? status : 'pending';
}

/**
 * 🎴 THE LOADING SCREEN WEARS THE PAGE'S HERO DESIGN (owner: "loading skeleton =
 * the page"). It used to always draw Design 1 · The Card, so an Event Hub on
 * The Marquee, The Crest or The Letter loaded as the wrong design and jumped —
 * worst in the Maker, where the canvas reloads right after a design is picked.
 *
 * The rows are the body's own rows (`loadWidgets`, with the host's draft over
 * them in the Maker canvas) and the design comes through the SAME resolver the
 * body uses (`_lib/hero-design-of.ts`) — never a second one.
 *
 * Never throws: a skeleton that cannot learn its design draws The Card, and a
 * failed widget read still reaches `error.tsx` from the body, which awaits the
 * same cached read.
 */
async function skeletonHeroDesign(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  search: Awaited<Props['searchParams']>,
): Promise<HeroDesignId> {
  try {
    const [widgets, draft] = await Promise.all([
      loadWidgets(admin, eventId),
      hostCanvasDraft(admin, eventId, search),
    ]);
    return heroDesignForSkeleton(widgets, draft);
  } catch {
    return HERO_DESIGN_DEFAULT;
  }
}

/** 👻 The hero parts with a Build in of their own — undrawn on the loading screen for a moment (`heroArrivingForSkeleton`). Never throws. */
async function skeletonHeroArriving(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
  search: Awaited<Props['searchParams']>,
): Promise<string[]> {
  try {
    const [widgets, draft] = await Promise.all([loadWidgets(admin, eventId), hostCanvasDraft(admin, eventId, search)]);
    return heroArrivingForSkeleton(widgets, draft);
  } catch {
    return [];
  }
}

/**
 * 🎞 What the couple picked to lead their Save the Date — film or photos — read
 * off the same widget rows as the design above, for the loading screen
 * (`_lib/loading-stage.ts`). Never throws: a read that failed answers "never
 * chosen", the rule's own default, and the body — which awaits the same cached
 * read — is what reports the failure.
 */
/**
 * 🎭 Would the page mount an opening (the veil)? The SAME decision `RevealMount` makes — `revealAllowedFor` over the
 * admin's Reveal Studio config, the couple's own opening (else the theme's), and Event Pro ownership — through the
 * same `cache()`d reads (`fetchRevealConfig`, `stdOpeningsActiveCached`, `resolveHubTheme`). The host's draft preview
 * (`?preview=draft`) plays a drafted opening before Pro is bought (try then pay), so it counts as owned here. Never
 * throws: a failed read draws the loading screen as it always was.
 */
async function skeletonOpeningMounts(
  event: Parameters<typeof resolveHubTheme>[0] & { event_id: string; std_reveal_template?: unknown },
  search: Awaited<Props['searchParams']>,
): Promise<boolean> {
  try {
    const isStaffPreview = process.env.NEXT_PUBLIC_STD_REVEAL === '1';
    if (isStaffPreview) return true;
    const [config, look, owns] = await Promise.all([
      fetchRevealConfig(),
      resolveHubTheme(event),
      search.preview === 'draft' ? Promise.resolve(true) : stdOpeningsActiveCached(event.event_id),
    ]);
    const chosenTemplate =
      coerceRevealTemplate(event.std_reveal_template) ??
      (look.theme === 'house' ? null : coerceRevealTemplate(INVITE_THEMES[look.theme].opening));
    return (
      revealAllowedFor({ ownsPro: owns, chosenTemplate, adminDefault: config.defaultTemplate, isStaffPreview, allowed: config.templates }) !==
      REVEAL_NONE
    );
  } catch {
    return false;
  }
}

async function skeletonStdLead(
  admin: ReturnType<typeof createAdminClient>,
  eventId: string,
): Promise<StdLead | null> {
  try {
    return storedStdLead(await loadWidgets(admin, eventId));
  } catch {
    return null;
  }
}

/**
 * The invitation itself. Split out of the page component so a Suspense boundary
 * can sit between the routing decisions (which must settle the HTTP status) and
 * the body work (which is slow). Nothing here moved a line — it is the same
 * code, one function deeper.
 */
type InvitationBodyProps = {
  event: EventShellRow;
  slug: string;
  search: Awaited<Props['searchParams']>;
  admin: ReturnType<typeof createAdminClient>;
  inviteError: string | null;
  eventTypeProfile: Awaited<ReturnType<typeof resolveProfile>>;
};

/* ⏱ The body's reads carry the same bounded wait as the page's (`lib/read-limit.ts`);
   React calls this later than the page function, so it opens its own scope —
   one deadline per request all the same. The body is the function below, unchanged. */
async function InvitationBody(props: InvitationBodyProps) {
  return withGuestReadLimit('slug/invitation-body', () => invitationBody(props));
}

async function invitationBody({
  event: liveEvent,
  slug,
  search,
  admin,
  inviteError,
  eventTypeProfile,
}: InvitationBodyProps) {
  // Server-render timing (Maker phone-polish, 2026-09-26) — one structured
  // stdout line per render → log drain, the same instrument already proven
  // on `vendor-dashboard/layout.tsx`. This route's own docblock has said
  // "a dozen-plus sequential awaits" for months with no number attached; the
  // Post Event canvas (`?phase=editorial&editor=1`) is the slowest of the
  // four stages to open, so its route label carries the phase for filtering
  // in the log drain. See lib/server-timing.ts.
  const timer = new ServerTimer(
    `slug/invitation-body${typeof search.phase === 'string' ? `:${search.phase}` : ''}`,
  );

  /* 💾 THE HOST SEES THE DRAFT; GUESTS SEE LIVE (Event Hub Maker Phase 2).
     Only `?editor=1` looks, and `loadHostPreviewDraft` answers null unless the
     viewer passes the same host check the editor bridge uses. Without the param
     (every guest, always) `hostDraft` is null, both overlays return their input,
     and nothing below reads anything different. */
  // 🐢 → 🐇 (Maker phone-polish, 2026-09-26): this used a bare
  // `supabase.auth.getUser()` — its own network round-trip to the Auth
  // server — where FOUR other places lower in this same render made that
  // identical call again. `getCurrentUser()` (`lib/auth.ts`) is the
  // `cache()`-wrapped version already used to fix this exact shape on the
  // dashboard ("four sequential auth-server round-trips… now resolve to
  // the same Promise"); this route just never adopted it. All five now
  // share ONE auth round-trip per request instead of five in a row.
  // Every later `getCurrentUser()` in this render resolves to the same
  // memoized Promise for free. ⏱ Since the loading screen learned the hero
  // design (`skeletonHeroDesign`), the page asks this BEFORE the Suspense
  // boundary, so on the Maker canvas this 'auth' span mostly measures a cache
  // hit — the round trip itself now lands before the skeleton flushes.
  const hostDraft = await timer.track('auth', () => hostCanvasDraft(admin, liveEvent.event_id, search));
  // 🎨 A THEME TILE (`canvasTriedTheme`): only for a VERIFIED host, asked only
  // when the tile's param is present — React.cache'd, so it shares the
  // membership lookup `isEditorCanvas` makes below.
  // 🖼 …and THE SAMPLE, for anyone (owner 2026-09-28, "THE THEME GALLERY SHOWS
  // A CLEAN SAMPLE EVENT HUB"): the Details gallery shows the curated sample
  // event (`is_sample`, the one public showcase row) in each theme. Only that
  // row — a real couple's page still answers `theme=` to its own hosts alone.
  const sampleTile = liveEvent.is_sample === true;
  let triedTheme: InviteThemeId | null = null;
  if (search.theme && sampleTile) {
    triedTheme = canvasTriedTheme(search, sampleTile);
  } else if (search.theme && asksForHostCanvas(search)) {
    const previewer = await getCurrentUser();
    if (previewer) {
      triedTheme = canvasTriedTheme(search, await loadHostMembership(admin, liveEvent.event_id, previewer.id));
    }
  }
  /* The tile's theme is laid over the drafted row — the tile shows the couple's
     page as they are editing it, in the theme they are looking at. Nothing is
     written; `theme_try_on` lets the one theme gate paint a Pro theme the
     couple does not own yet (the fence still answers). */
  const draftedEvent = overlayHubDraftEvent(liveEvent, hostDraft);
  /* 🏷 The entourage's section headings named in the Wedding March's Edit (owner 2026-10-19) — drafted, so the host's
     canvas reads them through the guest tree's ONE reader of the couple's words (`lib/drafted-role-names.ts`). */
  if (hostDraft && 'role_names' in hostDraft.events) holdDraftedRoleNames(liveEvent.event_id, hostDraft.events.role_names);
  /* 💎 A THEME PICKED INTO THE DRAFT IS WORN ON THE HOST'S CANVAS, Pro or not
     (owner 2026-09-28: *"they can edit it with pro features. but need to
     upgrade to pro when clicked on apply"*). `hostDraft` is non-null only for a
     verified host on `?editor=1`, so a guest never reaches this; the wedding
     fence still answers; Apply holds the theme without Pro. */
  const triesDraftedTheme = hostDraft !== null && 'invite_theme' in hostDraft.events;
  /* 🎨 THE SAMPLE IN THE COUPLE'S COLOURS (owner 2026-10-05, "THE MOOD BOARD
     PALETTE IS THE PRIORITY"): the Details gallery asks the sample in each
     theme WITH the couple's board — never colours in the address, one of a
     fixed set read on the server (`sampleBoardFor`: `palette=none`, or
     `board=<event>` for its signed-in host). The sample row only, beside its
     tile's `theme=`. Absent or unknown = its own board. */
  const samplePalette = triedTheme && sampleTile ? await sampleBoardFor(search) : undefined;
  const event = triedTheme
    ? {
        ...draftedEvent,
        invite_theme: triedTheme,
        theme_try_on: true,
        ...(samplePalette !== undefined ? { role_palette: samplePalette } : {}),
      }
    : triesDraftedTheme
      ? { ...draftedEvent, theme_try_on: true }
      : draftedEvent;
  /* 🎨 THE DRAFTED COLOURS AND FACE — worn again, from the overlaid row, by
     `HostDraftLook` (the layout that wears them for guests cannot see the
     draft). Only when the host's draft holds a Colors-panel column; for every
     guest `hostDraft` is null and `wearDraft` returns its input untouched. */
  const draftLook =
    triedTheme || (hostDraft && HUB_DRAFT_LOOK_COLUMNS.some((c) => c in hostDraft.events))
      ? await resolveHubTheme(event)
          .then((hub) => guestLookFrom(event, hub, true))
          .catch(() => null)
      : null;
  /* (`wearDraft` — the host's draft look around the page — is made below, once the guest's desktop is decided.) */
  timer.mark('draft-look');

  /* ⏩ STARTED TOGETHER, AWAITED WHERE THEY ALWAYS WERE (`lib/start-ahead.ts`;
     production 2026-10-08: 1,150 ms of body, 270 ms of it inside a named phase —
     the rest was reads standing in single file). The media, the scene list, the
     guest's session and the signed-in account need nothing of each other, and
     every path below awaits all four. Each is still asked ONCE: these are the
     same `cache()`d reads the lines below await (the session's one database
     check is `cache()`d inside `readGuestSession`). */
  startAhead(loadWidgets(admin, event.event_id));
  const passStandingAhead = startAhead(readGuestPassStanding());
  startAhead(getCurrentUser());
  /* ⏩ …and one platform switch (2026-10-12). The live layer cannot ask for the
     schedule until it knows whether coordinator prep is released — one row, the
     same for every event, `cache()`d — so the schedule stood a whole round trip
     behind everything else for the sake of a flag. Asked here it has answered
     long before the schedule is wanted. */
  startAhead(isCoordinatorPrepReleaseEnabled());

  // Hero / photos / monogram / Save-the-Date media resolution — moved verbatim
  // to `loadMedia` (_lib/loaders.ts · OPEN-BROWSE PR2). Runs BEFORE the private
  // gate exactly as the inline block did (PrivateLanding consumes the monogram
  // quartet); destructured so every render branch below reads the same names.
  const {
    monogram,
    animatedMonogram,
    proWatermarkHidden,
    setnayanMark,
    hubParts,
    bespokeSvg,
    studioAnim,
    heroPhotoUrl,
    heroVideoUrl,
    bgMusicUrl,
    stdVideoUrl,
    stdVideoPosterUrl,
    stdVenues,
    eventVenues,
    ourPhotoUrls,
    ownsStdReveal,
  } = await timer.track('media', () => loadMedia(admin, event, hostDraft?.widgets.venue_map?.venue ?? null));
  // 🏛💒 The event WITH its ceremony + reception venues (lib/event-venues.ts).
  // Only the two SiteBody mounts below read it, and both go through
  // `withheldVenue` — which closes every venue's address and pin — unless this
  // viewer has replied. Never hand `venuedEvent` to a render un-withheld.
  const venuedEvent = { ...event, venues: eventVenues };

  // Per-event widget registry — moved verbatim to `loadWidgets`
  // (_lib/loaders.ts), which carries the registry's full doc block.
  const widgets = overlayHubDraftWidgets(
    await timer.track('widgets', () => loadWidgets(admin, event.event_id)),
    hostDraft,
  );

  // Read the guest-session cookie up-front so the private-gate below can
  // accept a session-cookie-bearing guest without re-fetching guests
  // unnecessarily. The same `session` reference is consumed by the
  // existing guest-vs-public branch a few lines down — no extra DB call.
  // 🪪 …asked AS THE ACCOUNT (owner bug 2026-10-19, lib/pass-account-rule.ts): signed in, a pass this browser holds
  // for somebody else's row is SET ASIDE — `session` is null for it, and `passStandingNow.setAside` keeps it for the
  // one line that says so ("This browser also holds <name>'s invitation. Viewing as you.").
  const passStandingNow = await passStandingAhead;
  const session = passStandingNow.session;
  timer.mark('guest-session');

  /* 🔁 THE PERSONAL LINK NOW OPENS HERE, CARRYING ITS 30-MINUTE CODE (`?k=`, owner 2026-10-19 — see
     `personalLinkLandingPath`). This browser holds no pass for THIS event (a chat app's "Open in Safari" opened the
     bare address bar): spend the code once at the redeem, which comes back to the bare `/{slug}`. BEFORE the private
     gate, so a guest holding a good code never meets the lock screen. A link-preview fetcher spends nothing — the
     redeem answers it in place. No code (the plain address) or this event's pass → nothing happens here. */
  const reentryHref = invitationReentryHref({
    slug: event.slug ?? slug,
    code: search.k,
    passEventId: session?.event_id ?? null,
    eventId: event.event_id,
  });
  if (reentryHref) redirect(reentryHref);

  // Private-mode gate (CLAUDE.md 2026-05-22 owner directive).
  //
  // 'public' + 'unlisted' render identically on this page — the difference
  // is search-engine indexing + future "browse weddings" surfaces (V1.1).
  // 'private' restricts the page to:
  //   (a) signed-in hosts in event_members / event_moderators, OR
  //   (b) signed-in guests with a valid guest-session cookie for this event.
  //
  // The `?invite=<token>` route fires above this block (redirects to the
  // redeem handler that writes the cookie), so a guest landing with their
  // personal link is automatically allowed even on a private event — they
  // come back through here without `?invite=` and the cookie matches.
  // Private by default (owner 2026-06-20): a wedding page is private until the
  // couple LAUNCHES their Save-the-Date (which flips this to 'public'). NULL /
  // legacy rows coalesce to 'private' so they fail safe, not open.
  //
  // SCHEDULED launch (owner 2026-06-28): if the couple set a future go-live and
  // that moment has passed, the page reads as 'public' right now — visibility is
  // exact at the scheduled instant. Cron-free (no timer flips the row): we
  // persist the flip AFTER the response, on this first load past the schedule.
  // Idempotent — once visibility is 'public' the branch never re-fires. No email
  // goes to guests (owner 2026-09-29 / 2026-10-02): the page and link are the
  // save-the-date.
  if (isScheduledLaunchDue(event)) {
    after(async () => {
      try {
        const published = await publishSaveTheDate(admin, event.event_id);
        if (published?.slug) revalidatePath(`/${published.slug}`);
      } catch {
        /* best-effort — the page already renders public this request */
      }
    });
  }
  const visibility = resolveEffectiveVisibility(event);

  // 🔴 'invited_accounts' TAKES THE SAME LOCKED PATH AS 'private' — deliberately.
  // It is the fourth audience (owner 2026-08-15): only somebody on this event's
  // guest list who is signed in, plus the hosts. A stranger AND a person merely
  // holding the link both get the identical PrivateLanding screen, because a
  // different message for the link-holder would confirm the address is real.
  // The one extra way in is Path D below.
  //
  // ⚠ IT MUST NOT BE FOLDED INTO `!== 'public'` OR ANY OTHER EXCLUSION TEST.
  // This file and `lib/slug-access.ts` are the two places that decide who reads
  // a celebration, and the exclusion spelling is exactly what made the sibling
  // helper treat a brand-new private setting as fully public across 31 callers.
  //
  // 🔑 THE RULE IS SHARED, THE FACTS ARE NOT. Which of the five claims below
  // admits somebody is decided by `closedEventAdmits`
  // (lib/closed-event-admission.ts) — the same function `canViewSlugEvent`
  // asks for the seven sub-routes. It was written twice before, and the copies
  // drifted: this page grew the booked-supplier arm and the shared gate did
  // not, so a supplier who got past this screen was bounced off every sub-page
  // of the celebration they were working. This file still resolves its own
  // FACTS — lazily, stopping at the first `true`, because the rule is an OR.
  if (visibility === 'private' || visibility === 'invited_accounts') {
    // Path A — guest cookie session for this exact event. Legitimate
    // invited guest already redeemed their personal link.
    const guestSessionMatches = session?.event_id === event.event_id;

    // Path B — signed-in host. event_members (V1 couple membership) OR
    // event_moderators (iteration 0048 multi-host invite path). The query pair
    // lives in `loadHostMembership` (_lib/loaders.ts) — React.cache'd, so the
    // `?phase=` preview gate below reuses this result instead of re-querying.
    // The cookie-scoped auth read stays HERE (never inside a cached loader).
    let isAuthedHost = false;
    // Path C — a signed-in person the couple PUT ON THIS GUEST LIST, who has
    // bound their account to that seat (`event_members.guest_id`).
    //
    // 🎟 WHY THIS PATH EXISTS. Guest identity here is the cookie above, and it
    // has a HARD 60-day life carrying exactly ONE event_id with no sliding
    // refresh. Save-the-dates go out 6–12 months ahead, so the ORDINARY invited
    // guest — one who scanned their invitation the day it arrived — had no live
    // session by the wedding day and met PrivateLanding: "Already invited? …scan
    // your invitation QR." We were telling somebody whose membership row we hold
    // to go and find a QR code. Anyone invited to two events could also only ever
    // be recognised on one of them at a time. Now visible on their own board
    // (2026-08-13), that dead end was one press away.
    //
    // 🔒 NOT A WIDENING. It is the SAME claim by a stronger key: the cookie says
    // "this browser once held guest X's QR", the membership row says "this
    // AUTHENTICATED ACCOUNT is bound to guest X" — and that binding was itself
    // established by holding the QR or clicking a link emailed to the address on
    // the seat. `findGuestSeatForUser` requires the caller's OWN row,
    // member_type='guest', a non-null guest_id, no `hidden_at` (their own Leave)
    // and no `guests.deleted_at` (the host's eviction) — so removing somebody
    // from the list closes this in the same instant.
    //
    // ⚠ It admits them to the PAGE. It does NOT hand them a guest session, so the
    // per-guest surfaces below still key on the cookie. Minting one here is
    // impossible (a render cannot write cookies) and minting it behind the board
    // card was a real defect — a `<Link>` prefetch executed it when a card merely
    // scrolled into view. See lib/guest-membership-session.ts.
    let isSeatHolder = false;
    // 🔌 The seat read was REFUSED (not "no seat"). Never admits — `isSeatHolder`
    // stays false — but it must not end on the lock screen either, whose words
    // ("ask your hosts to add you to the guest list") are a claim about a person
    // we did not measure. See the throw below the gate.
    let seatReadRefused = false;
    // Path E — a supplier this couple has BOOKED on this event.
    //
    // 🔴 THE BUG THIS CLOSES. The supplier doorway, its gate and its read have
    // all shipped since 2026-08-03, and the link they key on is stamped
    // automatically at lock. None of it could ever fire on a PRIVATE event,
    // because this gate refused the supplier ~200 lines before
    // `resolveVendorCapability` was called: a booked supplier is not a redeemed
    // guest, not a host, not a seat-holder and not an invited account, so they
    // met the lock screen telling them to "scan your invitation QR" — a QR
    // nobody ever sends a supplier. Measured 2026-08-27: 3 of the 5
    // production events are private.
    //
    // 🔒 IT ADMITS THEM TO THE PAGE AND NOTHING ELSE — the same boundary Path C
    // states for seat-holders. No guest session is minted (a render cannot write
    // cookies), so every per-guest surface below still keys on the cookie this
    // viewer does not have: they fall through to `renderAnonymous`, whose
    // identity is built by the key-pick firewall in _lib/site-identity.ts and is
    // structurally incapable of carrying a guest name, seat or RSVP.
    //
    // 🔒 BOOKED, NOT MERELY LISTED. The predicate is the row's STATUS, not the
    // presence of the link — `lib/reusable-bookings.server.ts` mints a linked
    // row at 'shortlisted' for a reuse offer the couple has yet to lock, and a
    // supplier the couple is still only considering has not been chosen to read
    // a private celebration. This is the same boundary PR-H draws on the vendor
    // brief: an ASKED supplier gets no venue address and no run-of-show.
    //
    // Same React.cache'd read the doorway itself uses further down, so this
    // costs no extra query for the viewer who turns out to be one.
    let isBookedSupplier = false;
    // Path D — 'invited_accounts' ONLY. A guest whose account is not bound to a
    // seat, but who owns a person the hosts put on the list (their email
    // resolved to a `people` row this account has claimed). They never redeemed
    // anything, which is exactly the case this setting exists for: "anyone on
    // the guest list who has an account".
    //
    // 🔒 NOT EXTENDED TO 'private'. That setting has always meant hosts plus a
    // redeemed invitation, and quietly widening it here would change a promise
    // the couple already made to themselves. The visibility check that enforces
    // it lives in the shared rule now, so this page and the sub-routes cannot
    // hold different opinions about it.
    //
    // ⚠ IT IS ITS OWN FLAG NOW. It used to be written back into `isSeatHolder`,
    // which made a person who had redeemed nothing indistinguishable from one
    // holding a seat — two different claims sharing one variable is how a later
    // edit hands the weaker one a surface built for the stronger.
    let isInvitedAccountViewer = false;
    if (!guestSessionMatches) {
      // Shares the one cached auth round-trip — see the comment above.
      const user = await getCurrentUser();
      if (user) {
        isAuthedHost = await loadHostMembership(admin, event.event_id, user.id);
        if (!isAuthedHost) {
          const seatRead = await findGuestSeatForUserMeasured(event.event_id, user.id);
          isSeatHolder = seatRead.seat !== null;
          seatReadRefused = !seatRead.measured;
          if (!isSeatHolder && visibility === 'invited_accounts') {
            isInvitedAccountViewer = await isInvitedAccount(event.event_id, user.id);
          }
          // Path E, resolved last — see the block comment above. Deliberately
          // its OWN flag and never folded into `isSeatHolder`: a supplier is
          // not a guest, and letting the two share a variable is how a later
          // edit reaches for "the guest one" and hands a supplier a guest
          // surface.
          //
          // 🔒 THE PREDICATE IS THE SHARED ONE (`viewerIsBookedSupplier`), not a
          // status test written here. Three surfaces asked this question and two
          // of them asked it of the LINK alone — which admits a 'shortlisted'
          // reuse row the couple has not locked.
          if (!isSeatHolder && !isInvitedAccountViewer) {
            isBookedSupplier = await viewerIsBookedSupplier(event.event_id, user.id);
          }
        }
      }
    }

    if (
      !closedEventAdmits(visibility, {
        holdsGuestPass: guestSessionMatches,
        isSignedInHost: isAuthedHost,
        isSeatHolder,
        isInvitedAccount: isInvitedAccountViewer,
        isBookedSupplier,
      })
    ) {
      timer.flush();
      // 🔌 A REFUSED SEAT READ IS NOT "NOT INVITED" (reads-are-honest, 2026-11-05).
      // Nothing admitted them, but one of the questions was never answered, so
      // the guest error page says "Your link is fine — try again" ([slug]/error.tsx)
      // instead of the lock screen telling a listed guest to ask to be added.
      if (seatReadRefused) {
        throw new Error(`EventPage: could not read the signed-in viewer's seat on ${event.event_id}`);
      }
      const asker = await getCurrentUser();
      const invited = asker ? await invitationWaitsFor(admin, event.event_id, asker) : false;
      return (
        <PrivateLanding
          event={event}
          monogram={monogram}
          animatedMonogram={animatedMonogram}
          bespokeSvg={bespokeSvg}
          proWatermarkHidden={proWatermarkHidden}
          setnayanMark={setnayanMark}
          invited={invited}
          waitingRequest={asker && !invited ? await waitingRequestOf(admin, event.event_id, asker) : null}
        />
      );
    }
    // Otherwise fall through — public / unlisted rendering path below
    // handles the rest of the page exactly as it would for a public event.
  }

  // Website lifecycle-phase engine. The 4-path lifecycle (save_the_date →
  // rsvp → event → editorial) ships ON for weddings — this whole surface is
  // wedding-only (non-weddings notFound() above), so the lifecycle is the
  // wedding website. The WEBSITE_PHASES_ENABLED env flag stays as an override
  // for any future non-wedding event types.
  const phasesEnabled = isWebsitePhasesEnabled() || surfaceEnabled(eventTypeProfile, 'website');

  // Date-driven phase by default. PREVIEW override: `?phase=rsvp|event|
  // editorial` shows any phase regardless of date (the live "event" phase is
  // otherwise only The Day — 06:00 on the day to 06:00 the morning after the
  // last day, the one clock — so it can't be previewed otherwise).
  // Honored for TWO viewers only:
  //   (a) demo events (slug `test-*` or `[TEST]` name) — anyone, for demos;
  //   (b) the event's own signed-in HOSTS (owner ask 2026-06-11 "can you
  //       always preview that?") — a couple/moderator can preview their
  //       on-the-day page and editorial ANY time; this also powers the
  //       site-editor's per-phase preview tabs.
  // A crafted link still can't force a phase on a real couple's wedding for
  // guests/anonymous visitors — the host check runs against the VIEWER's own
  // session. Host lookups fire only when a phase param is present, so the
  // normal guest path pays zero extra queries.
  const isDemoEvent =
    event.slug?.toLowerCase().startsWith('test-') === true ||
    (event.display_name ?? '').toUpperCase().includes('[TEST]');
  const phaseParam = typeof search.phase === 'string' ? search.phase.toLowerCase() : '';
  const isValidPhaseParam =
    phaseParam === 'save_the_date' ||
    phaseParam === 'rsvp' ||
    phaseParam === 'event' ||
    phaseParam === 'editorial';
  let phasePreviewAllowed = isDemoEvent;
  if (phasesEnabled && isValidPhaseParam && !phasePreviewAllowed) {
    // Shares the one cached auth round-trip — see the comment above.
    const user = await getCurrentUser();
    if (user) {
      // Same host-membership pair as the private gate above — served from the
      // React.cache'd `loadHostMembership`, so a host previewing a private
      // event's phases costs ONE pair of queries where it used to cost two.
      phasePreviewAllowed = await loadHostMembership(admin, event.event_id, user.id);
    }
  }
  const phaseOverride: LifecyclePhase | null =
    phasesEnabled && isValidPhaseParam && phasePreviewAllowed
      ? (phaseParam as LifecyclePhase)
      : null;

  // THE COUPLE'S PIN (DAY-33 · owner 2026-07-02 "a manual toggle to set it
  // automatic or manual launch … save the date, rsvp, event and editorial").
  // Set from the website editor's "Which version guests see" row. Unlike the
  // `?phase=` preview above it is not a per-viewer look: it is what EVERY
  // visitor gets until the couple switches back to Automatic. A host's own
  // `?phase=` preview still wins, so they can look at the other faces while
  // pinned. Only honoured where the lifecycle engine runs at all.
  const pinnedPhase: LifecyclePhase | null = phasesEnabled
    ? manualLaunchPhase(event.launch_mode, event.manual_phase)
    : null;
  const forcedPhase: LifecyclePhase | null = phaseOverride ?? pinnedPhase;

  // Unified Website Editor (PR-1) — `?editor=1` mounts the click-to-edit bridge
  // for the couple's own preview iframe. STRICTER than the phase override: real
  // host membership only (no demo-event shortcut), because the bridge posts
  // edit intents to a parent editor window. The lookup fires only when the param
  // is present, so the normal guest path pays zero extra queries — and with the
  // param absent (every guest, always) `editorMode` is false and the bridge is
  // never rendered, so guest HTML is unchanged byte-for-byte.
  //
  // 🖼 `isEditorCanvas` — THE ONE FLAG FOR "THIS RENDER IS THE MAKER'S CANVAS"
  // (owner 2026-09-25: *"editing should only be the page"*). SiteBody hides
  // every piece of app and host chrome with it — the Host controls bar, the
  // bottom tab bar, the Live hub pill, the floating music button, the site
  // header, Share/Report — so the canvas shows the sections and nothing else.
  // It is the param AND a verified host, never the param alone; it only ever
  // HIDES chrome, so a crafted `?editor=1` from a stranger changes nothing.
  // 🔴 WHY IT MATTERS BEYOND LOOKS: that chrome is made of LINKS into the
  // dashboard ("Edit this site", "Manage"). Inside the Maker's canvas a tap on
  // one navigated the iframe into the Maker itself — the owner saw his editor
  // embedded inside his editor (2026-09-25).
  let isEditorCanvas = false;
  if (asksForHostCanvas(search)) {
    // Shares the one cached auth round-trip — see the comment above.
    const user = await getCurrentUser();
    if (user) {
      // React.cache'd — shares the lookup with the private gate / phase preview.
      isEditorCanvas = await loadHostMembership(admin, event.event_id, user.id);
    }
  }
  /* 🖥 …the guest's desktop: never in the Maker's canvas (the Maker draws its own desktop preview); for the flag, or an
     internal viewer. */
  /* Asked here and answered where the page is handed back (`wearDraft`): the one small read runs beside everything
     below, never in front of it — and only a signed-in viewer's asks the database at all (`viewerIsInternal`). */
  const guestDeskP = isEditorCanvas ? Promise.resolve(false) : viewerIsInternal().then((internal) => guestHubDesktopEnabled({ internal })).catch(() => guestHubDesktopEnabled({ internal: false }));
  /* …and only a guest page the flag lets in writes its `<style>` (`lib/guest-hub-desktop.ts`) — every other page is the
     same bytes as before. */
  // 🧪 (DEMO ONLY) — a demo event (`events.is_sample`) shows publicly beside real ones, marked (owner, DECISION_LOG
  // 2026-11-06 "DEMO SHOPS + DEMO EVENTS": *"these demo events, and demo suppliers will show on with the rest … but has
  // a marking of (DEMO ONLY)"*). Drawn ONCE, here, above every render path of the page (anonymous, guest, host). Not on
  // a theme-gallery tile (`triedTheme` — the Details gallery paints this sample in each theme; a chip on every tile is
  // chrome, not the page), and not in the Maker's canvas.
  const demoEventMarker =
    liveEvent.is_sample === true && triedTheme === null && !asksForHostCanvas(search) ? (
      <div className="flex justify-center px-4 pt-3" data-demo-event-marker="">
        <DemoOnlyMarker kind="event" align="center" />
      </div>
    ) : null;
  const wearDraft = async (page: React.ReactNode) => {
    const node = demoEventMarker ? (
      <>
        {demoEventMarker}
        {page}
      </>
    ) : (
      page
    );
    const worn = draftLook ? <HostDraftLook look={draftLook}>{node}</HostDraftLook> : node;
    const guestDesk = await guestDeskP;
    return guestDesk ? (
      <>
        {worn}
        <style data-guest-desk="">{GUEST_HUB_DESKTOP_CSS}</style>
        {/* 🖥 …and its Reply opens the one reply page in the 440-px side panel (DECISION_LOG 2026-10-19 "FIVE
            CONTROLLER RECOMMENDATIONS APPROVED" (3), `reply-panel.tsx`) — behind the same gate, so a page without the
            desk keeps the plain link. */}
        <ReplyPanel replyPath={inviteReplyPath(event.slug ?? slug)} thanksPath={inviteEnterPath(event.slug ?? slug)} />
      </>
    ) : (
      worn
    );
  };
  // 🧱 THE DIGITAL PASS'S OWN LOOK (`lib/block-looks.ts`). The ticket is mounted HERE (`meSlotFor`, and the sample
  // guest's below), so its hidden mark is made here and handed to the ticket, which puts it right before its root
  // when it draws one. The same rule as every block's mark in `site-body.tsx`: on the Maker's canvas always; for a
  // guest ONLY when a look is kept for the pass — a page with none is the same bytes as before. The rules themselves
  // are in the one `<style data-block-looks>` SiteBody draws on this same page.
  const passBlockMark =
    isEditorCanvas || readBlockLooks((event as { style_preferences?: unknown }).style_preferences).pass ? <span hidden {...{ [BLOCK_MARK_ATTR]: 'pass' }} /> : null;

  /*
    🚨 TWO LINES APART, TWO CLOCKS — until 2026-08-21.

    `getDayOfPhase` below was already told the venue's timezone; the
    `getLifecyclePhase` call fifteen lines under it was not, so it asked a
    Vercel server in UTC what time it was at a wedding in Manila. Eight hours
    apart, deciding which page a guest opens. The zone is now resolved ONCE,
    here, and both are handed the same answer.
  */
  const venueTz = eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude);

  /** 📅 The day the hosts chose. With a month or a year there is none: The Day, the story and the address never open by a stand-in. */
  const knownDay = knownEventDay(event.event_date, event.event_date_precision);
  /** 🏁 Is it past? With only a month: once the whole month is (`eventOverMs`). */
  const eventOver = eventIsOver(event, venueTz);

  // Task #13 — day-of phase (drives the live badge + pinned schedule). Real,
  // unless the demo override forces a phase (event→live so the day-of UI shows).
  const dayOfPhase: DayOfPhase = forcedPhase
    ? forcedPhase === 'event'
      ? 'live'
      : forcedPhase === 'editorial'
        ? 'post'
        : 'pre'
    : knownDay
      ? getDayOfPhase(knownDay, venueTz, undefined, event.event_end_date ?? null)
      : 'inactive';

  // `lifecyclePhase` is only consumed when `phasesEnabled`; threads into
  // SiteBody like heroPhotoUrl. The solemn adjustment runs AFTER the preview
  // override on purpose: a host previewing their funeral's phases must also
  // never meet the wedding-shaped save-the-date film or the joyful recap —
  // the preview exists to show what guests get, and guests never get those.
  const lifecyclePhase: LifecyclePhase = solemnAdjustedPhase(
    phaseOverride ??
      pinnedPhase ??
      getLifecyclePhase(
        event.event_date,
        venueTz,
        // ⚠ THIS USED TO BE A CAST OVER A COLUMN THE SELECT NEVER NAMED, so it
        // resolved `undefined` on every render and the multi-day arm below it
        // has never run. The column is selected now (see `_lib/types.ts`).
        event.event_end_date ?? null,
        undefined,
        // 📬 The ONE date the Invitation opens — the film says the same one (owner 2026-10-14).
        event.std_invitation_launch_date ?? null,
        null,
        event.event_date_precision,
      ),
    eventTypeProfile.terminology.register === 'solemn',
  );
  /* 📬 THE REPLY WINDOW (owner 2026-10-14, DECISION_LOG 📬; `lib/reply-window.ts`) — the couple's
     "Replies open / Replies close", read from the row this page already holds (no new request), on the
     venue's clock. It reads the GUESTS' face (the pin, else the clock), never a host's ?phase= preview:
     the Reply card says what a guest would be told. */
  const repliesNow = replyWindow(event, Date.now(), venueTz, replyFaceOf(eventTypeProfile));

  // PR4 P1 — flag-gate the auto-playing Save-the-Date "film". The bare film is
  // the free base (the static STD view is the fallback); the cinematic openings
  // (RevealOverlay) layer ON TOP and become the ₱999 premium (P5 gate). Env
  // for a global rollout, ?film=1 for a per-visit preview while it bakes.
  // Film is on by default for the STD phase; ?film=0 disables it for a
  // plain-countdown fallback (useful for testing the static path).
  const stdFilm = search.film !== '0';

  // (Note: guest-session cookie was already read above for the private-gate
  // check — reuse the same `session` reference rather than re-fetching.)

  // Day-of layer — public schedule + RSVP-era backdrop + live-window Watch-Live
  // / Live Photo Wall + the anonymous event-day chrome. Moved verbatim to
  // `loadLiveLayer` (_lib/loaders.ts), branching on the same dayOfPhase.
  timer.mark('gates');
  /* ⏩ …and these two, beside the day-of layer and the "who is looking" checks:
     the doorway facts and the entourage are read for every viewer who got this
     far, from the event alone. (The drafted name style and march are the host
     canvas's only — computed once here so both lines hand the loader the SAME
     arguments and its `cache()` answers the second call.) */
  const draftedNameStyle =
    hostDraft && 'print_details' in hostDraft.events ? nameStyleOfPrintDetails(hostDraft.events.print_details) : undefined;
  const draftedParentNames = hostDraft && 'print_details' in hostDraft.events && PARENT_NAMES_KEY in ((hostDraft.events.print_details as object | null) ?? {}) ? hostDraft.events.print_details : undefined;
  const draftedMarch = hostDraft?.march?.flat();
  startAhead(loadDoorwayFacts(admin, event.event_id, event.event_type ?? null));
  startAhead(loadEntourage(admin, event.event_id, draftedNameStyle, draftedMarch));
  /* ⏩ …and an INVITED GUEST'S OWN READS (2026-10-12). `loadGuestContext` needs
     the guest id a verified cookie for THIS event already carries, and — from
     the day-of layer — only the schedule, for one line at its very end. It used
     to wait for the whole layer; it now leaves beside it and is awaited where
     it always was, with the same arguments (`cache()` answers that call with
     this one). Only when every path below reads it: a cookie that names another
     event is anonymous here, and a host looking at a sample guest (`?as=…` —
     any `as` at all keeps this from starting early) is shown the sample, not
     their own row. Its two early returns — a guest who is
     gone, a plus-one not yet named — still cost the one read they did. */
  const liveLayerAhead = startAhead(loadLiveLayer(admin, event, dayOfPhase));
  const scheduleBlocksAhead = startAhead(liveLayerAhead.then((layer) => layer.scheduleBlocks));
  if (session && session.event_id === event.event_id && search.as === undefined) {
    startAhead(loadGuestContext(admin, event, session, dayOfPhase, slug, scheduleBlocksAhead));
  }
  const {
    scheduleBlocks,
    scheduleUnreadable,
    invitationChapters,
    backdropConfig,
    liveWall,
    liveWallUnreadable,
    watchLive,
    watchLiveUnreadable,
    broadcastPlanned,
    publicCandidCameraActive,
    hostCameraOpen,
    publicAlbumHref,
  } = await loadLiveLayer(admin, event, dayOfPhase);
  timer.mark('live-layer');
  // The loader returns the parsed CONFIG; the JSX wrap stays here (same
  // truthiness guard the inline block applied).
  const backdrop: React.ReactNode = backdropConfig ? (
    <SpatialBackdrop config={backdropConfig} />
  ) : null;

  // ONE viewer-account read for the whole request — now genuinely one: this
  // used its own `createClient().auth.getUser()`, a fifth Auth-server round
  // trip on top of the four earlier in this same render (host-draft overlay,
  // private-event gate, `?phase=` preview, `?editor=1` canvas). `getCurrentUser()`
  // is `cache()`-wrapped, so every one of those five calls now resolves to the
  // SAME Promise — one round trip, not five, on the exact render (the Maker's
  // `editor=1&phase=editorial` canvas) that hits every branch that asks. Auth /
  // cookie reads stay OUT of the React.cache'd loaders (loaders.ts hard rule);
  // `getCurrentUser()` isn't a loader, it's `lib/auth.ts`'s own cached auth
  // helper — the same one that already fixed this shape on the dashboard.
  const viewerAccount = await getCurrentUser();
  /* ⏩ "Is this their own event?" and "are they a booked supplier here?" are two
     questions about the same signed-in id; the second no longer waits for the first. */
  const vendorCapabilityAhead = startAhead(
    resolveVendorCapability({
      eventId: event.event_id,
      viewerUserId: viewerAccount?.id ?? null,
      checkVendorBooking: (userId) => loadVendorBooking(event.event_id, userId),
    }),
  );

  // ── OWNER LAYER · FOUNDATION ONLY (owner-locked 2026-07-26) ──────────────
  // The event owner opens `/[slug]` like a guest and gets owner controls
  // unlocked on top of it. This resolves WHETHER this viewer holds that
  // capability; NOTHING consumes it yet, so this render is byte-identical to
  // the pre-PR page for every visitor including the owner. A later PR mounts
  // the controls on it.
  //
  // The gate is the DATABASE, not the UI: `loadHostMembership` — the same
  // React.cache'd event_members + event_moderators pair that already gates the
  // private-event view, `?phase=` preview and `?editor=1` above, so a host who
  // hits any of those pays ONE query pair for all of them. No query param,
  // header or cookie can shortcut it, and a guest-session cookie is not an
  // account (viewerAccount is null for a cookie-only guest → no capability).
  const ownerCapability: OwnerCapability | null = await resolveOwnerCapability({
    eventId: event.event_id,
    viewerUserId: viewerAccount?.id ?? null,
    checkHostMembership: (userId) => loadHostMembership(admin, event.event_id, userId),
    // The stricter second question, asked only of somebody the first already
    // admitted: are they one of the COUPLE? (It decided which door the owner
    // ribbon offered — the ribbon went on 2026-10-15, owner: "Remove it" — and
    // `maySiteEdit` stays on the capability as the editor's own column.) Same
    // column, same value the editor itself checks.
    checkSiteEditing: (userId) => loadCoupleMembership(admin, event.event_id, userId),
  });

  // The supplier doorway's grant. Same shape and same discipline as the owner
  // capability above: one query, answered by the DB, bound to this event and
  // this auth user. A cookie-only guest has no account, so no capability.
  const vendorCapability = await vendorCapabilityAhead;
  timer.mark('capabilities');

  /*
    ── THE SUPPLIER'S DESK, AND WHY IT IS RESOLVED HERE ─────────────────────

    Owner 2026-08-27: *"on the day. is the integration of the vendors to the
    event's event hub."* The doorway strip above stops being a link out and
    becomes the supplier's own desk, in place. There is no new route: this is
    the same `/{slug}` every guest opens.

    ⏳ AND IT IS NO LONGER ONLY ON THE DAY. S3 shipped a room that lived about
    thirty hours; the binding design's own strongest sentence is against it —
    *"a day-only room recreates the midnight-door mistake this product has
    already paid once to learn"* — because the venue's address and the call time
    are wanted in the weeks BEFORE, and confirming a shot landed happens the
    morning AFTER. So the loader is asked on every day of the booking's life and
    it decides which of four states to build: the call sheet, the day, the week
    of looking back, and one quiet line long after.

    🔒 TWO GATES, IN THIS ORDER, AND NEITHER IS OPTIONAL.
      1. `vendorCapability` — the database confirmed a COMMITTED booking for
         this signed-in account. A cookie-only guest has no account and no
         capability, so nothing below runs for a visitor, ever. It is still the
         OUTER gate: widening the window moved the second gate, never the first.
      2. The stage, decided inside the loader by `supplierDeskStage` from the
         four fields handed to it here. That rule asks `getMenuLifecyclePhase`,
         the SAME rule the organiser's own day-of desk uses, so the two cannot
         drift: 06:00 the morning after (a reception runs past midnight), the
         LAST day of a range rather than the first, and closed once the organiser
         clears the celebration out. A celebration with no date at all yields no
         stage and no desk — the strip stays the link it has always been.

    🚨 AND THE READ IS DELIBERATELY NOT MADE WITH `admin`, WHICH IS IN SCOPE ON
    THIS LINE. This page renders with the service role; every RLS rule keeping a
    supplier out of the guest list and the organiser's private cues is inert
    here. `loadSupplierDesk` opens its own cookie-scoped client and asks the
    same policies the supplier's own dashboard asks. Authorization may be
    answered the admin way (the capability above already was, scoped by a
    session-proved id); event CONTENT never is.
  */
  const supplierDesk = vendorCapability
    ? await loadSupplierDesk(vendorCapability, {
        eventDate: knownDay,
        eventEndDate: event.event_end_date ?? null,
        clearedAt: event.cleared_at ?? null,
        tz: venueTz,
      })
    : null;
  // ── THE PEOPLE OF THIS CELEBRATION ───────────────────────────────────────
  //
  // Owner 2026-08-20: a chapter can be shared with "all in that event only".
  // This is the question that answer depends on, and it is NOT "did they open
  // the page": two of six production events are public, so a passer-by opens
  // this page as an ordinary visitor. Anyone who is genuinely OF this day is
  // one of four things, and three of them are already resolved above:
  //
  //   • the host                     → ownerCapability
  //   • a booked supplier            → vendorCapability
  //   • a guest carrying their pass  → the guest session below
  //   • a signed-in guest holding a seat WITHOUT a current pass
  //
  // 🪤 THE FOURTH IS THE ONE THAT WOULD HAVE BEEN MISSED, and it is the most
  // ordinary person in the list. The guest pass is a cookie with a hard 60-day
  // life carrying ONE event, while save-the-dates go out 6–12 months ahead — so
  // the invited cousin is very often a signed-in account with a seat and no
  // cookie. The seat lookup already exists; it just only ran inside the
  // private-event gate, which never runs on a public event at all.
  // 🔌 MEASURED (2026-11-05): a refused read is `measured: false`, never "no
  // seat" — so the stranger's door below cannot tell a LISTED guest "You're not
  // on the guest list for this event yet" (or offer "Join as a guest") on a blip.
  const viewerSeatRead =
    viewerAccount?.id && !ownerCapability
      ? await findGuestSeatForUserMeasured(event.event_id, viewerAccount.id)
      : { seat: null, measured: true };
  const viewerSeat = viewerSeatRead.seat;
  const viewerHoldsASeat = viewerSeat !== null;
  const viewerSeatUnread = !viewerSeatRead.measured;
  timer.mark('supplier-desk+seat');

  // ── WHO IS THIS GUEST, ON THIS EVENT (owner 2026-09-25) ──────────────────
  // The cookie when it names this event; otherwise the seat this SIGNED-IN
  // account is bound to. Until now a signed-in guest on a new phone — or anyone
  // invited to two events — met the anonymous page: no reply form, no QR, while
  // we held their membership row. See lib/guest-one-path.ts.
  const guestViewer = resolveGuestViewer({
    eventId: event.event_id,
    cookie: session,
    seat: viewerSeat,
  });

  // ── THE TWO DOORS, BEFORE THE DAY. ───────────────────────────────────────
  //
  // The 3D walk-through of the reception and the money-gift page already have
  // cards — on the day-of hub. But the hub's own link only surfaces once the
  // wedding is LIVE or OVER, so the 3D card's copy ("Look around the reception
  // before you arrive") sat on a surface nobody could reach until they had
  // arrived. The same two cards mount on THIS page, which every guest already
  // has, in every phase.
  //
  // The facts each door needs are read the way the DESTINATION reads them —
  // see `loadDoorwayFacts`. One of them cannot live in a cached loader:
  //
  // 🚨 THE MONEY-GIFT PAGE AND THIS PAGE DO NOT ASK THE SAME VISIBILITY
  // QUESTION. `/[slug]/pabuya` runs `canViewSlugEvent` against the RAW
  // `landing_page_visibility` column; this page decides what it renders from
  // `resolveEffectiveVisibility`, which ALSO reports 'public' the instant a
  // scheduled launch falls due — before anything has written the column (the
  // write is deferred to the `after()` task above, which is allowed to fail).
  // In that window a stranger reads a fully public wedding page, taps "Send a
  // blessing", and is redirected straight back with no explanation. So the
  // door asks the destination's own question.
  //
  // 🪤 AND THE SENTENCE THAT USED TO STAND HERE WAS FALSE. It read "when the two
  // visibilities agree, the gate at the top of this function has ALREADY proved
  // the answer is yes" — true when it was written, and untrue from the moment
  // this page grew a fifth way in that `canViewSlugEvent` did not have. A booked
  // supplier passed the gate above, took this shortcut, and was drawn a "Send a
  // blessing" card leading to a page that redirected them straight back out. The
  // shortcut is sound again ONLY because both gates now decide through the one
  // rule in `lib/closed-event-admission.ts` and resolve the same five facts; it
  // becomes a lie again the day one side grows a sixth arm alone.
  const rawVisibility = event.landing_page_visibility ?? 'private';
  const pabuyaViewerAllowed =
    rawVisibility === visibility
      ? true
      : await canViewSlugEvent(event.event_id, rawVisibility);
  timer.mark('pabuya-admission');
  const doorwayFacts: DoorwayFacts = {
    ...(await timer.track('doorway-facts', () => loadDoorwayFacts(admin, event.event_id, event.event_type ?? null))),
    pabuyaViewerAllowed,
  };

  // The coordinator's announcement for the guests in the room. Live window
  // only — the loader returns null outside it, so nothing stale survives the
  // day. Guests only; see the render site in site-body.
  /* ⛔ THE ANNOUNCEMENT IS LOADED BY `[slug]/layout.tsx` NOW (2026-09-22), not
     here. It used to be read on this page and handed to SiteBody — which is
     why it reached ONE of the twelve guest pages. The layout wraps all twelve
     and mounts the card; since EV1 (2026-10-28) the card asks
     `GET /{slug}/announcement`, which carries the guests-only gate. Do not re-add
     a read here: it would make this page read the viewer for a banner the
     layout already draws, and a second MOUNT would double it. */

  // Shared SiteBody props — identical for every identity tier. The per-tier
  // delta travels in the `identity` union (see _lib/site-identity.ts): the
  // anonymous variant is built by `anonymousIdentity()` (the key-pick
  // firewall) and structurally cannot carry guest-derived data.
  /* 🪪 THE ACCOUNT OUTRANKS THE PASS (owner bug 2026-10-19 — lib/pass-account-rule.ts). The one plain line when this
     browser holds an invitation that is not the signed-in viewer's (or a host has opened it on purpose), and the
     host's OWN guest row — the only id a host's page may mark "You" in the entourage. Never on the Maker's canvas or
     a See as sample: those are the host's previews, not the host. Reads only. */
  const heldPassAside =
    !isEditorCanvas && search.as === undefined && passStandingNow.setAside?.pass.event_id === event.event_id
      ? passStandingNow.setAside
      : null;
  const hostOpenedPass =
    !isEditorCanvas && search.as === undefined && passStandingNow.standing === 'host_preview' && session?.event_id === event.event_id
      ? session
      : null;
  const heldPassGuestId = heldPassAside?.pass.guest_id ?? hostOpenedPass?.guest_id ?? null;
  /* 🪪 A GUEST holding another guest's link (not a host, who previews guests from Me): said at the top of every page of
     the hub, and never whose link it is until they open it (`whose-page.tsx`). */
  const asksWhosePage = heldPassAside?.standing === 'set_aside_seat';
  const openedTheirs = Boolean(hostOpenedPass) && !ownerCapability;
  const heldPassFirstName = heldPassGuestId && !asksWhosePage ? await heldPassFirstNameFor(admin, event.event_id, heldPassGuestId) : null;
  const heldPassNode = asksWhosePage || openedTheirs ? null : heldPassAside ? (
    <HeldPassLine
      slug={event.slug ?? slug}
      firstName={heldPassFirstName}
      mode={heldPassAside.standing === 'set_aside_host' ? 'set_aside_host' : 'set_aside'}
    />
  ) : hostOpenedPass ? (
    /* 🪪 The guest tree draws it as Me's slim bar (owner 2026-10-24, the Me redraw); the reply page keeps its line. */
    <HeldPassLine slug={event.slug ?? slug} firstName={heldPassFirstName} mode="host_preview" bar />
  ) : null;
  const hostOwnGuestId =
    ownerCapability && viewerAccount?.id && !isEditorCanvas && search.as === undefined
      ? await hostOwnGuestRowFor(admin, event.event_id, viewerAccount.id)
      : null;
  /* 🗳 The host's OWN reply (owner bug 2026-10-24): the host's Reply card reads it and opens the reply page as them
     (`readReplyIdentityForEvent`) — never the Maker's sample. Null: no live row of their own here — the card stays, and the reply page tells them so. */
  const hostOwnRsvp = hostOwnGuestId ? await hostOwnRsvpFor(admin, event.event_id, hostOwnGuestId) : null;
  /* 🏠 THE HOST SEES THEIR OWN VENUE (live re-walk 2026-11-14 — the host's hub told the HOST "The address and directions
     open as soon as you reply."). The host is the page's own server-verified `ownerCapability` (event_members +
     moderators, `loadHostMembership`), on the host's own look: never the Maker's canvas, a See as sample (`?as=`) or a
     guest's pass the host opened on purpose (`host_preview`) — those show what a GUEST sees. */
  const hostSeesOwnVenue = Boolean(ownerCapability) && !isEditorCanvas && search.as === undefined;
  /* 🔒 THE SCHEDULE'S TYPED PLACES WAIT WITH THE VENUE (owner 25 Dec 2026 Manila): what the host typed beside each part
     — often the street address — is dropped here, on the server, for anyone who has not replied, by the venue's own
     `venueIsOpen`. The host reads their whole schedule, the Maker's canvas included (they are editing it); a See as
     sample and a guest's pass are given their own answer below. */
  const hostSeesOwnPlaces = Boolean(ownerCapability) && search.as === undefined;
  const placeViewer = (viewer: Pick<VenueViewer, 'isHost' | 'rsvpStatus'>): VenueViewer => ({
    ...viewer,
    eventDate: knownDay,
    // The VENUE's day, not the server's — this runs in UTC on Vercel.
    timeZone: venueTz,
  });
  const siteProps = {
    // 🪪 Drawn under the host's / a signed-in stranger's cover (the guest tree draws it in Me, below).
    heldPassSlot: heldPassNode,
    hostOwnGuestId,
    hostOwnRsvp,
    // 🔒 WITHHELD BY DEFAULT (owner 2026-09-20 · lib/venue-disclosure.ts). Every
    // render branch spreads this object, so a branch that knows nothing about
    // the viewer's reply shows no address, no map and no directions. It opens
    // here for the HOST only (`hostSeesOwnVenue`, 2026-11-14); the guest branch
    // below opens it on a real reply; a See as sample re-closes it.
    event: venueForViewer(venuedEvent, { isHost: hostSeesOwnVenue }),
    monogram,
    animatedMonogram,
    studioAnim,
    bespokeSvg,
    dayOfPhase,
    hostCameraOpen,
    storyAsked: search.story === STORY_LATER,
    // 📖 The Day's own closing instant (the one clock) — after it, the line says the story is not out yet.
    storyDayOver: eventOver,
    phasesEnabled,
    lifecyclePhase,
    replyWindow: repliesNow,
    // 📱 The tab in the address — the page opens on it (`_lib/hub-tabs.ts`).
    activeTab: typeof search.tab === 'string' ? search.tab : null,
    // 📸 Back from the camera: how many shots landed (`cameraExitHref`).
    shotsAdded: addedShots(search[CAMERA_ADDED_PARAM]),
    stdFilm,
    stdVideoUrl,
    stdVideoPosterUrl,
    stdVenues,
    heroPhotoUrl,
    heroVideoUrl,
    bgMusicUrl,
    ownsStdReveal,
    ourPhotoUrls,
    widgets,
    scheduleBlocks: placesForViewer(scheduleBlocks, placeViewer({ isHost: hostSeesOwnPlaces })),
    scheduleUnreadable,
    invitationChapters: invitationChapters ? placesForViewer(invitationChapters, placeViewer({ isHost: hostSeesOwnPlaces })) : invitationChapters,
    backdrop,
    liveWall,
    /* 🔑 A failed read reaches the render (#8907 review 1): the wall's flag was read by the loader and dropped here. */
    liveWallUnreadable,
    watchLive,
    watchLiveUnreadable,
    broadcastPlanned,
    doorwayFacts,
    /* 🎁 E-Gifts on Welcome is the content (owner 2026-10-14): the gift page's OWN reader, the same one `/pabuya`
       calls — identifiers withheld from a reader the event does not recognise. SiteBody calls it only where the gift
       door would stand (`doorways.pabuya`) on a Welcome that carries E-Gifts. */
    giftPageReader: (e: GiftPageEvent) => loadGiftPage(admin, e),
    /* 🍽 The day's menu reader (`loadGuestMenu`, the print menu off the event row). SiteBody calls it only for a guest
       on The Day whose couple has not hidden the menu there. */
    menuReader: (eventId: string) => loadGuestMenu(admin, eventId),
    /* 💬 Who a guest's "Message the coordinator" reaches — the database's one rule (`guest_day_message_goes_to`,
       migration 20271382547823). SiteBody calls it only for a guest on The Day. A failed read → no door. */
    dayMessageReader: async (eventId: string) => {
      const { data, error } = await admin.rpc('guest_day_message_goes_to', { p_event_id: eventId });
      if (error) {
        logQueryError('[slug]/page.dayMessageReader', error, { event_id: eventId }, 'graceful_degrade');
        return null;
      }
      return asDayMessageTo(data);
    },
    proWatermarkHidden,
    setnayanMark,
    hubParts,
    isEditorCanvas,
    // 💾 Post Event's drafted scenes (owner 2026-09-25 / 2026-09-29) — the
    // host's draft only; `hostDraft` is null for every guest, so their story
    // reads the live row.
    editorialDraft: hostDraft?.editorial ?? null,
    // The click-to-edit bridge: the Maker's iframe only, never the preview tab.
    editorBridge: isEditorCanvas && asksForEditorBridge(search),
    // 🎨 …and never a theme TILE: it is drawn as the canvas, but its parent is
    // the Maker, which would hear its bridge as the canvas's.
    themeTile: triedTheme !== null,
    canvasGuestBars: isEditorCanvas && search.bars === '1',
    /* 🧭 The Maker's Stages canvas: each tab its own page, as guests get it (owner 2026-10-07 "yes pages"). */
    stagesTabs: isEditorCanvas && search.tabs === '1',
    // 🎟 Public events only — `visibility` is the effective one this page
    // renders from, so a private or unlisted event never draws the button.
    ticketUrl: publicTicketUrl({ visibility, ticketUrl: event.ticket_url }),
    // 🖼 `?only=hero` — the Maker's Hero page draws the hero alone. Host canvas
    // only: `canvasOnlyScene` is null unless `isEditorCanvas` (a guest's
    // `?only=` is ignored). See `_lib/editor-canvas.ts`.
    canvasOnly: canvasOnlyScene(search, isEditorCanvas),
    // 🖼 `?style=<type>:<id>` — a style's true miniature for the Maker's carousel. Host
    // canvas only (`canvasStylePreview` is null unless `isEditorCanvas`).
    stylePreview: canvasStylePreview(search, isEditorCanvas),
    // ↩ "Back to the Maker" — the preview tab only (`?preview=draft`), a
    // verified host only; null for a guest, the canvas, a tile or a one-scene
    // page. See `_lib/editor-canvas.ts`.
    makerWayBack: previewWayBackHref(search, event.event_id, isEditorCanvas),
    // ⚠ NO LONGER "declared but unconsumed", which this line claimed long after
    // both had consumers. `ownerCapability` drives the host's own body copy
    // (site-body.tsx — the owner ribbon that also read it went 2026-10-15);
    // `vendorCapability` mounts the supplier doorway above the tier fork. Both
    // are null for everyone else, so nothing renders for a stranger.
    ownerCapability,
    vendorCapability,
    supplierDesk,
    // The stories written about this day, for the people of this day. Loaded
    // ONLY for a viewer the event recognises — a passer-by on a public event
    // page is not one of them — so a chapter shared with "the people of this
    // celebration" cannot reach the internet through this route.
    chaptersOnThisDay:
      ownerCapability || vendorCapability || viewerHoldsASeat || session?.event_id === event.event_id
        ? await loadChaptersOnThisDay(event.event_id)
        : [],
    /* 👪 The parents' names on a christening: for the hosts and for a guest who opened their own invitation, as the line above.
       The public page before that never reads them (`loadParentNames`). */
    parentNames:
      ownerCapability || viewerHoldsASeat || session?.event_id === event.event_id
        ? await loadParentNames(admin, event.event_id, draftedParentNames)
        : null,
    /*
      THE ENTOURAGE — loaded for every viewer this page already admits, which
      is NOT the rule one line above.

      ⚠ THE DIFFERENCE IS DELIBERATE AND IT IS A DISCLOSURE DECISION, so read
      it before copying either shape. `chaptersOnThisDay` is content written
      FOR the people of this celebration and is withheld from a passer-by. The
      entourage is the opposite kind of fact: it is what an invitation PRINTS
      — the names every guest reads on the paper — so it is shown to whoever
      can already read the couple's names, date and venue on this page. On a
      PRIVATE event that is only people who got through the gate above; on a
      public one it is anybody with the link, exactly as their names and date
      already are. If the owner ever wants the entourage held back from the
      open internet on a public event, this is the one line to change.
    */
    /* 🔤 …in the host's DRAFTED Name style when the couple picked one in the
       Maker (owner 2026-10-01: nothing takes effect until Apply). `hostDraft` is
       null for every guest, so a guest always reads the live style. */
    entourage: await loadEntourage(
      admin,
      event.event_id,
      draftedNameStyle,
      // 🚶 …and the host's DRAFTED Wedding March moves (owner 2026-10-07) — guests read the live march.
      draftedMarch,
    ),
    // Ask-the-band card (SUP-52): only this event's own guest, only live. The
    // check asks the band's own song-desk gate, so it is not run for anybody
    // the card could never render for.
    songRequestDoor:
      dayOfPhase === 'live' && guestViewer.kind !== 'anonymous'
        ? await eventSongRequestDoor(admin, event.event_id)
        : null,
  };
  // 🔑 SHARE AND REPORT, AT THE BOTTOM (owner 2026-09-21: "make a place at
  // the bottom for report and share"). Mounted HERE, after everything, because
  // on a guest's page SiteBody is not the end — the guest's own section
  // (GuestHubBar) renders after it. Same gate as before: never on a private
  // page; Share only once the page is public.
  // 🖼 Not in the Maker's canvas — Share and Report are chrome, not a section.
  const pageFooter =
    visibility !== 'private' && !isEditorCanvas ? (
      <PublicPageActions
        canShare={visibility === 'public'}
        reportTargetId={event.event_id}
        shareTitle={event.display_name}
        clearOfMenuBar={siteMenuEnabled({
          flag: process.env.NEXT_PUBLIC_WEBSITE_MENU_ENABLED,
          isSample: Boolean(event.is_sample),
        })}
      />
    ) : null;
  const renderAnonymous = (reason: AnonymousReason) => {
    // The most common exit — every anonymous visitor and the Maker's own
    // host-canvas preview (a host has no guest session for their own event)
    // land here. See lib/server-timing.ts.
    timer.flush();
    return wearDraft(
      <>
      <SiteBody
        {...siteProps}
        identity={anonymousIdentity({
          reason,
          publicCandidCameraActive,
          publicAlbumHref,
          // Signed in, holding no seat here, and neither host nor booked
          // supplier → "You're not on the guest list for this event yet" +
          // "Ask to join" (owner 2026-09-26). Never an automatic entry.
          // 🔌 ONLY when the seat read happened: a refused read draws the
          // try-again door instead (`seatUnread`), never the not-listed copy.
          signedInNotListed:
            Boolean(viewerAccount?.id) && !viewerSeatUnread && !viewerHoldsASeat && !ownerCapability && !vendorCapability,
          seatUnread:
            Boolean(viewerAccount?.id) && viewerSeatUnread && !ownerCapability && !vendorCapability,
        })}
      />
      {pageFooter}
      </>
    );
  };

  // ── EDITOR "RSVP'd" PREVIEW TAB (2026-07-26) ─────────────────────────────
  // The RSVPed fork (keepsake ticket instead of the ask) is keyed on a GUEST's
  // own rsvp_status, so a host previewing `?phase=rsvp` can never see it — they
  // have no guest row. `?as=replied` substitutes a FABRICATED guest so they can.
  //
  // Gated on `ownerCapability` and nothing else — the same server-verified host
  // membership that gates `?phase=` and `?editor=1`. For a guest or an anonymous
  // visitor the param is ignored outright and the branches below run unchanged.
  //
  // The substituted identity is built from constants in
  // lib/simulated-guest-preview.ts — no `guests` read happens here or there, so
  // no real guest's name, meal preference or dietary notes can surface in a
  // host's preview. Placed above the session branches so it also wins for a host
  // who happens to hold a guest cookie for their own event: they asked for the
  // simulated view explicitly. Preview only — nothing is written or persisted.
  //
  // 👁 SEE AS ▾ (PR-10, owner 2026-10-04) — the SAME branch, extended: `?as=`
  // may name any of the four See as states (lib/see-as.ts `SEE_AS`) on any
  // stage, for a verified host only — from the Maker's canvas (👁 Preview) or
  // the Maker's hold-▶ preview on a phone (See as ▾ beside "Exit preview"): one preview mechanism. The
  // sample is drawn AS A GUEST, never as the host: the owner and supplier
  // capabilities are dropped for the body, and `sampleViewer` makes the body swallow every submit and every
  // press that could act (sample-viewer-inert.tsx). 🔒 READS ONLY —
  // `loadPreviewPerson` is a select; nothing here inserts, updates or deletes
  // (`see-as-never-writes.test.ts`).
  const seeAs = resolveSampleViewer({
    ownerCapability,
    asParam: search.as,
    lifecyclePhase,
    eventId: event.event_id,
  });
  const asSample = seeAs
    ? {
        ...siteProps,
        ownerCapability: null,
        vendorCapability: null,
        supplierDesk: null,
        chaptersOnThisDay: [],
        songRequestDoor: null,
        sampleViewer: seeAs,
        // 👁 A sample is drawn AS A GUEST: the host's open venue closes again (it opens only on a real reply).
        event: withheldVenue(venuedEvent),
      }
    : siteProps;
  if (seeAs === 'signed-out') {
    timer.flush();
    // 🚪 THE DOOR a signed-out visitor meets. On a private event that is the lock
    // screen itself — the same component, never a softer copy of it.
    if (visibility === 'private' || visibility === 'invited_accounts') {
      return (
        <>
          <PrivateLanding
            event={event}
            monogram={monogram}
            animatedMonogram={animatedMonogram}
            bespokeSvg={bespokeSvg}
            proWatermarkHidden={proWatermarkHidden}
            setnayanMark={setnayanMark}
          />
          <SampleViewerInert canvas={isEditorCanvas} />
        </>
      );
    }
    return wearDraft(
      <SiteBody
        {...asSample}
        identity={anonymousIdentity({
          reason: null,
          publicCandidCameraActive,
          publicAlbumHref,
          signedInNotListed: false,
        })}
      />,
    );
  }
  if (seeAs) {
    timer.flush();
    /* 🎭 ROLE ▾ (owner 2026-10-17, "view it as a father of the bride"): the sample stands in one role of THIS event's
       guest-list vocabulary, checked against its role set — anything else is no role. A role preview is named for
       its role and reads NO guest row (⚖ 2026-09-14: a generic guest, never a real named one), so the preview
       person is not loaded for it. */
    const previewRole = search.asrole
      ? previewRoleOf(
          search.asrole,
          (await resolveRoleSetForEvent(event.event_id)).offeredRoles,
          await loadEventRoleNames(admin, event.event_id),
        )
      : null;
    const sampleIdentity = buildSimulatedGuestIdentity({
      slug: event.slug ?? slug,
      // "Each editor of each event will adapt to their event" (owner
      // 2026-09-27): a real person's name and plus-one allowance, read only.
      person: previewRole ? null : await loadPreviewPerson(admin, event.event_id),
      seeAs,
      role: previewRole,
    });
    const sampleName =
      sampleIdentity.guest.display_name?.trim() ||
      `${sampleIdentity.guest.first_name ?? ''} ${sampleIdentity.guest.last_name ?? ''}`.trim();
    return wearDraft(
      <>
        <SiteBody
          {...asSample}
          identity={sampleIdentity}
          /* 🔒 The schedule as a guest with the sample's own answer reads it. */
          scheduleBlocks={placesForViewer(scheduleBlocks, placeViewer({ rsvpStatus: sampleIdentity.guest.rsvp_status }))}
          invitationChapters={invitationChapters ? placesForViewer(invitationChapters, placeViewer({ rsvpStatus: sampleIdentity.guest.rsvp_status })) : invitationChapters}
          /* 👤 ME, DRAWN FOR A SAMPLE GUEST (calm audit PR-E · PR-10) — the
             guest page's own Me section and ticket, the ticket's picture the
             host's own preview (the sample has no ticket session). */
          meSection={
            widgetShouldRender(widgetByType(widgets, 'qr_card')) ? (
              ({ replyHref, inMe, replyOwed }: { replyHref: string | null; inMe?: boolean; replyOwed?: boolean }) => (
                <GuestMeSection
                  meSlot={
                    /* 🪪 The redrawn Me (owner 2026-10-24): its one Reply is Me's own — no ticket while one is owed. */
                    inMe && replyOwed ? (
                      <span id={PASS_ANCHOR} aria-hidden className="sr-only" />
                    ) : (
                    <GuestTicket
                      state={sampleTicketState(seeAs)}
                      name={sampleName}
                      invitationUrl={SIMULATED_GUEST_INVITATION_TEXT}
                      src={sampleTicketSrc(event.event_id)}
                      replyHref={inMe ? null : replyHref}
                      mark={passBlockMark}
                    />
                    )
                  }
                  galleryCount={0}
                  asTab
                />
              )
            ) : null
          }
        />
        {pageFooter}
      </>
    );
  }

  if (guestViewer.kind === 'anonymous') {
    // Cookie session is for a different event AND this viewer holds no seat
    // here → the public landing, with the wrong-event line. (A signed-in guest
    // holding a seat on THIS event never reaches this — `resolveGuestViewer`
    // answered with their seat.)
    if (guestViewer.reason === 'wrong_event') return renderAnonymous('wrong_event');
    return renderAnonymous(inviteError === 'invalid_token' ? 'invalid_invite' : null);
  }
  const guestSession = guestViewer.session;

  // Guest-scoped context — moved verbatim to `loadGuestContext`
  // (_lib/loaders.ts), THE ONLY loader that selects guest columns. Reached only
  // past the `!session` / wrong-event branches above, so the session argument
  // is always verified for THIS event (the loader never reads cookies itself).
  // Control flow — the invalid-invite landing and the /welcome redirect — stays
  // here, keyed off the loader's discriminated result.
  timer.mark('chapters+entourage+identity');
  const guestContext = await timer.track('guest-context', () =>
    loadGuestContext(admin, event, guestSession, dayOfPhase, slug, scheduleBlocksAhead),
  );

  // A cookie-holder whose guest row no longer exists (replaced invite) gets
  // the stale-cookie messaging — the same `invalid_invite` reason variant as
  // the `?invite_error=invalid_token` URL path above.
  if (guestContext.kind === 'not_found') {
    return renderAnonymous('invalid_invite');
  }

  // TBA +1 still hasn't confirmed their name — re-route them to onboarding.
  // (The check runs inside loadGuestContext, before any further guest reads,
  // exactly where it ran inline — only the redirect() throw stays out here,
  // since a thrown redirect must never be cached.)
  if (guestContext.kind === 'unconfirmed_tba') {
    redirect(`/${slug}/welcome`);
  }

  // ⚠ ITS REDIRECT WAS RETIRED 2026-10-19 (owner: the reply opens only from the cover's button) — see 💌 below.
  // ── THE KEY GATE (owner 2026-09-26, "NOBODY WITHOUT A KEY"): *"if they enter.
  // using QR and they do not have the proper information, that should be filled
  // first until they are all answered."* A guest holding their key (link = QR =
  // NFC, or a signed-in seat) with a REQUIRED answer missing meets the RSVP page
  // first — only what is missing, so a question the couple switches on later is
  // asked alone. Decided by `rsvpGate` (lib/guest-one-path.ts), the one rule the
  // reply door also asks. 🔒 A SERVER redirect, so nothing inside renders first.
  // Never in the Maker's canvas and never for the event's own host (a host
  // holding a guest cookie for their own event is previewing, not arriving).
  const gateLocked = guestListIsClosed({
    lockedAt: event.guest_count_locked_at ?? null,
  });
  // 👋 A PLUS-ONE IS ASKED THE MINIMUM (owner 2026-09-29: *"plus guests are
  // only minimum questions"*) — their name and, when the couple asks it, their
  // meal; never attendance (theirs follows their own reply IF they give one),
  // never a mobile. Missing → THEIR OWN door (`/welcome`, frame F), never the
  // full reply. The unnamed case already left above (`unconfirmed_tba`), so the
  // name counts as given here. lib/plus-one-welcome.ts.
  // 🕯 After the day replies have closed — nobody is held at a door for a meal
  // already served (guest walk round 3, 20 Dec 2026).
  const isPlusOne = guestContext.guest.plus_one_of_guest_id !== null;
  if (
    isPlusOne &&
    !isEditorCanvas &&
    !ownerCapability &&
    plusOneGate(
      {
        first_name: guestContext.guest.first_name,
        last_name: guestContext.guest.last_name,
        plus_one_name_confirmed_at: 'past-the-tba-door',
        meal_preference: guestContext.guest.meal_preference,
        dietary_restrictions: guestContext.guest.dietary_restrictions,
      },
      resolveRsvpAsk(event.rsvp_ask_config),
      gateLocked || repliesNow.reason === 'after_the_day',
    ) === 'welcome'
  ) {
    redirect(`/${event.slug ?? slug}/welcome`);
  }
  const keyGate = rsvpGate({
    rsvpStatus: guestContext.guest.rsvp_status,
    mealPreference: guestContext.guest.meal_preference,
    mobile: guestContext.guest.mobile,
    askMeal: resolveRsvpAsk(event.rsvp_ask_config).meal,
    askMobile: resolveRsvpAsk(event.rsvp_ask_config).mobile,
    locked: gateLocked,
    // 📅 …AND NOBODY IS ASKED YET WHILE THE STAGE IS THE SAVE THE DATE (owner
    // 2026-10-11, `replyAskedInStage`): the gate's own "no reply needed" arm —
    // the key opens the door, and the door is the Save the Date.
    guestsReply: readGuestsReply(event.rsvp_ask_config) && replyAskedInStage({ phasesEnabled, lifecyclePhase }) &&
      // 📬 …nor while the couple's replies are not open (owner 2026-10-14): never sent to a form that refuses.
      repliesNow.state === 'open',
  });
  /* ✉️ "YOU'RE COMING ✓ · N MORE ANSWERS" (owner 2026-10-20, DECISION_LOG "THE COVER'S REPLY BUTTON HAS THREE STATES")
     — N is THIS gate's own missing set, counted (`moreAnswersOf`): the same `rsvpGate` the reply page asks for the
     questions it shows, on the same row. A row that did not carry the answers (`guestAnswersRead`) is not counted —
     the cover then says the plain "Change" and the miss is logged, never a wrong number. */
  const answersRead = guestAnswersRead(guestContext.guest);
  if (!answersRead) {
    console.error('[read-gap] app/[slug]/page.tsx · guests row without rsvp_status/meal_preference/mobile — the cover draws "Change", not "N more answers"');
  }
  const moreAnswers = answersRead ? moreAnswersOf(keyGate) : null;
  // 💌 THE EVENT HUB NEVER SENDS A KEY TO THE REPLY PAGE (owner 2026-10-19, 21:40 — "why am i at rsvp. we should
  // be at the invitation page and not here" — and, the same evening: "so their QR code should not directly go to
  // RSVP. they only go there when they click to the button on the cover"). This overrides the 2026-09-26 key gate's
  // redirect: every personal link / QR opens the invitation, and the reply page opens only from the cover's own
  // Reply button. `keyGate` still decides the "Didn't reply" mark below, and the reply page asks `rsvpGate` itself
  // for which questions to show. 🛡 app/[slug]/redeem/a-personal-link-opens-the-invitation.test.ts

  const {
    guest,
    qrSvg,
    invitationUrl,
    papicGuestActive,
    guestRollCameraReady,
    seatPassActive: seatPassHeld,
    guestLiveGallery,
    guestOwnShots,
    poolGalleryOpen,
    earlyOwnShots,
    needsFaceEnroll,
    papicGuest,
    guestHubData,
    seatMap,
    rsvpFaceMode,
    faceTaggingAskable,
    faceStepOpen,
    faceSelfieCount,
    selfieUpdatePrompt,
    eventVendorCredits,
  } = guestContext;

  /* 📅 YOUR SCHEDULE on Me (owner 2026-11-01, plan §3 · §3b · §11b): the chapters this guest is invited to, and after
     Release (Pro) their own lines and exact call time. Started here, awaited where Me is drawn; never in the Maker's
     canvas. A refused read is said on the card (`unread`), never drawn as no schedule. Nothing live: guests hold no
     connection — this renders into the cached Event Hub copy. */
  const yourScheduleAhead = isEditorCanvas
    ? null
    : startAhead(
        readYourSchedule(admin, {
          eventId: event.event_id,
          guestId: guest.guest_id,
          roles: [guest.role as string | null, ...(((guest as { extra_roles?: string[] | null }).extra_roles) ?? [])].filter(
            (r): r is string => typeof r === 'string' && r.trim().length > 0,
          ),
          guestsArriveBy: guestsArriveTime(scheduleBlocks),
          viewer: placeViewer({ isHost: hostSeesOwnPlaces && passStandingNow.standing !== 'host_preview', rsvpStatus: guest.rsvp_status }),
        }).catch((): YourScheduleRead => ({ kind: 'unread' })),
      );
  /* ⚡ Speed pass (2026-11-18): two more of this guest's reads that need nothing from the ones below — the 7-day
     supplier notice and "Who made the day?" (after the day only) — start here and are awaited where they always were.
     Same conditions, asked once; never in the Maker's canvas. */
  const supplierPageNoticesAhead = isEditorCanvas ? null : startAhead(readGuestSupplierPageNotices(event.event_id));
  const whoMadeTheDayAhead =
    !isEditorCanvas && (knownDay ? isAfterTheDay(knownDay, manilaToday()) : eventOver)
      ? startAhead(readWhoMadeTheDay(admin, event.event_id, guest.guest_id))
      : null;
  /* ⚡ THE TAIL LEAVES TOGETHER (2026-12-08, walk F7: a guest's hub and Me 2–4 s; production's timing line put a median
     284 ms in `unnamed`, the stretch from here to the end). From here the page asked about THIS guest one read after
     another — whose account holds the seat, the checklist, their plus-ones, the pass card, their chapters — and none
     needs another's answer (the chapter reads and the celebrants need only the read they follow, so each is CHAINED to
     it, never asked early). Each now leaves here, under the SAME condition it was asked on, and is
     awaited at the line that always awaited it: the same value, the same thrown error, the same fallback, no read
     added. Nothing here writes; nothing is cached across guests. `lib/start-ahead.ts`; 🛡 lib/guest-hub-speed.test.ts */
  // 🪪 …and never the signed-in guest's own answers on another guest's page they opened (`openedTheirs`).
  const profileDetailsAhead = viewerAccount?.id && !openedTheirs
    ? startAhead(
        Promise.resolve(
          admin
            .from('users')
            .select('meal_preference, dietary_restrictions, email, phone, display_name')
            .eq('user_id', viewerAccount.id)
            .maybeSingle(),
        ),
      )
    : null;
  const seatHolderAhead: Promise<string | null> =
    viewerSeat && viewerAccount && viewerSeat.guestId === guest.guest_id
      ? Promise.resolve(viewerAccount.id)
      : startAhead(readSeatHolder(event.event_id, guest.guest_id));
  const accountAhead = startAhead(
    seatHolderAhead.then((seatHolderUserId) =>
      guestAccountState({
        viewerUserId: viewerAccount?.id ?? null,
        viewerEmail: viewerAccount?.email ?? null,
        seatHolderUserId,
        seatName: seatDisplayName(guest),
        seatIsCouple: isCoupleSeat(guest.role as string | null),
        // 🔒 THE HOST HOLDS A GUEST'S LINK TO LOOK, NEVER TO KEEP (owner 2026-10-21, Pam's link on his own wedding):
        // `ownerCapability` is the page's one host check (couple · coordinator · accepted delegate), so a host who
        // pressed "Open as <name>" meets "You're viewing <name>'s invitation as the host", never "Save it to <you>?".
        viewerManagesEvent: ownerCapability !== null,
      }),
    ),
  );
  const hubFavoritesAhead =
    viewerAccount && !viewerAccount.is_anonymous && eventVendorCredits.length > 0 &&
    knownDay !== null && knownDay <= manilaToday()
      ? startAhead(
          Promise.all([
            readCheckedInEvents(admin, viewerAccount.id, [event.event_id]),
            readOwnFavoriteKeys(admin, viewerAccount.id, eventVendorCredits.map((c) => c.vendorProfileId)),
          ]),
        )
      : null;
  // The checklist's ticks — THIS guest's only, and only inside the window (read where the checklist is built, below).
  const readTicks = () =>
    Promise.resolve(
      admin
        .from('guest_checklist_ticks')
        .select('ticks')
        .eq('guest_id', guest.guest_id)
        .maybeSingle(),
    );
  let checklistAhead: ReturnType<typeof readTicks> | null = null;
  if (checklistShows({ eventDate: knownDay, today: manilaToday(), rsvpStatus: guest.rsvp_status })) {
    checklistAhead = startAhead(readTicks());
  }
  const myGuestsAhead =
    event.slug && !isEditorCanvas
      ? startAhead(
          yourGuestsFor(admin, { event_id: event.event_id, slug: event.slug }, guest.guest_id, {
            // 🎫 No inline pass: each named plus-one's ticket IS their QR (`TicketRow`, guest_page_fixes_2_4 fix 4) —
            // the route's own PNG, opened big in the sheet. The second drawing ("Show …'s ticket") was retired.
            withPasses: false,
          }),
        )
      : null;
  const passCardAhead = isEditorCanvas
    ? null
    : startAhead(
        Promise.all([
          passCardEligibilityFor(admin, guest.guest_id),
          plusOnePassCardIds(admin, event.event_id, guest.guest_id),
        ]),
      );
  /* 🎟 THE STUBS leave HERE, beside the pass card — never after the tail's awaits, where they ran one round trip deeper
     than every other read (#8874 + #8914: `lib/guest-hub-speed.test.ts`, hub and Me 9 deep > 8). Not chained to the
     pass card either: Me's Your stubs (`YourNumberCard`, below) asks this same `cache()`d read for every real guest,
     ticket or not, so asking it now adds no read. The strip under the ticket still uses it only for a real ticket. */
  const meStubsAhead =
    !isEditorCanvas && guest.guest_id !== SIMULATED_GUEST_ID
      ? startAhead(readGuestClaimStubs(event.event_id, guest.guest_id, venueTz))
      : null;
  const celebrantsAhead =
    !isEditorCanvas && viewerAccount?.id
      ? startAhead(
          accountAhead.then((acct) =>
            acct.kind === 'linked' ? celebrantsForViewer(admin, event.event_id, viewerAccount.id) : [],
          ),
        )
      : null;
  const notInvitedAhead =
    invitationChapters && invitationChapters.length > 0 ? startAhead(readGuestNotInvited(admin, guest.guest_id)) : null;
  const chapterRepliesAhead = notInvitedAhead
    ? startAhead(
        notInvitedAhead.then((notInvited) =>
          invitationChapters && notInvited && chaptersForGuest(invitationChapters, notInvited).length > 0
            ? readGuestChapterReplies(admin, guest.guest_id)
            : null,
        ),
      )
    : null;

  // Invite/Join v2: offer an accountless guest a "claim your account by email"
  // prompt on the lifecycle site (RSVP/Event/Editorial). A signed-in account-
  // holder doesn't need it, so gate on the absence of a Supabase auth session.
  // (`viewerAccount` is read once, above the siteProps block — same request,
  // same cookies, same answer; the owner gate shares it.)

  // 📸 THE PAGE STOPS DRAWING "PHOTOS OF YOU" once the post-event grace ends
  // (dayOfPhase leaves live/post, ~24h after the day) — from then on Me's one
  // "Photos of you" link is the way to them; before the day there are none, and
  // through the day the Gallery draws them itself (owner 2026-10-03: one place
  // each). eventIsPast disambiguates a post-event 'inactive' from the
  // far-pre-event 'inactive'.
  // ⏱ The one clock: "past" is The Day having closed (06:00 the morning after the LAST day, at the venue) — this
  // parsed the bare date as midnight UTC (08:00 in Manila) and never read the last day.
  const eventIsPast = eventOver;
  const photosLeftThePage = eventIsPast && dayOfPhase !== 'live' && dayOfPhase !== 'post';

  // 📣 The 7-day guest notice (owner 2026-10-03): suppliers who will show photos from this event on their own page.
  // Read on the service role only because the guest-session cookie already proved this event (loadGuestContext);
  // never in the Maker's canvas, which is the couple editing, not a guest arriving. null = the read failed.
  const supplierPageNotices = supplierPageNoticesAhead ? await supplierPageNoticesAhead : [];

  // (eventVendorCredits — "vendors who made this day" — now resolves inside
  // loadGuestContext, destructured above.)
  // The guest's reply either landed or it did not, and until now BOTH outcomes
  // rendered the same page with no message. Success at least left their answer
  // on the form; a failure left the form showing whatever was there before,
  // which for a first-time reply is an empty form — indistinguishable from
  // never having tapped Save.
  /**
   * The answers this person has already given Setnayan once (owner 2026-08-21:
   * *"we can just grab those answers"*). Read ONLY for a signed-in viewer —
   * a cookie-only guest has no account to read from — and used ONLY as a
   * default where this event's own answer is blank.
   * Best-effort: a failed read must cost a convenience, never the page.
   */
  // ⚠ RENAMED from `profileFood` 2026-08-21. It now carries a phone number and
  // an email address, and a value whose NAME misleads is a defect this project
  // has already paid for twice (`sponsored_included`, `tagged_only`). A comment
  // does not travel with a value into a log line or a query result; the name does.
  let profileDetails: {
    mealPreference: string | null;
    dietaryRestrictions: string | null;
    email: string | null;
    phone: string | null;
    displayName: string | null;
  } | null = null;
  if (profileDetailsAhead) {
    const { data: me } = await profileDetailsAhead;
    if (
      me &&
      (me.meal_preference || me.dietary_restrictions || me.email || me.phone || me.display_name)
    ) {
      profileDetails = {
        mealPreference: (me.meal_preference as string | null) ?? null,
        dietaryRestrictions: (me.dietary_restrictions as string | null) ?? null,
        email: (me.email as string | null) ?? null,
        phone: (me.phone as string | null) ?? null,
        displayName: (me.display_name as string | null) ?? null,
      };
    }
  }

  // ── THE ONE ACCOUNT PROMPT (owner 2026-09-25) — lib/guest-one-path.ts.
  // Whose account holds THIS guest's seat: the viewer's own seat answers it
  // without a read; otherwise one lookup.
  const seatHolderUserId = await seatHolderAhead;
  // (`guestAccountState`, asked on the seat holder's answer — started with the tail, above.)
  const account = await accountAhead;

  const rsvpFlash =
    search.rsvp === 'ok'
      ? {
          tone: 'ok' as const,
          text:
            'Your reply is in — thank you.',
        }
      : search.rsvp === 'error'
        ? {
            tone: 'error' as const,
            text: 'We could not save your reply just now. Please try again — it has not been recorded yet.',
          }
        : // A 'maybe' posted from a stale tab (owner 2026-09-30: guests are
          // offered yes or no only). Nothing saved — say so, and reopen the card.
          search.rsvp === 'choose'
          ? {
              tone: 'error' as const,
              text: 'Please choose whether you will be there — yes or no. Your reply has not been saved yet.',
            }
        : // A yes without the mobile number the couple asks for — nothing saved
          // (submitRsvp). The sheet reopens on this, where the box is.
          search.rsvp === 'mobile'
          ? {
              tone: 'error' as const,
              text: 'Please add your mobile number so we can reach you. Your reply has not been saved yet.',
            }
        : // The guest list is final, so the going-or-not answer is frozen. Their
          // DETAILS still saved — say which, or a guest reads a warning and
          // assumes their allergy note went nowhere.
          search.rsvp === 'details'
          ? {
              tone: 'ok' as const,
              text: 'Your details are saved. The guest list is final, so your reply itself can no longer change.',
            }
          : // They posted a DIFFERENT answer into a closed list (a tab left open
            // when the deadline passed). The details saved; the answer did not.
            search.rsvp === 'refused'
            ? {
                tone: 'error' as const,
                text: 'Your details are saved, but your reply was not changed — the guest list is already final. Please tell the host directly.',
              }
            : // 📬 A reply that arrived outside the couple's reply window (submitRsvp) — nothing was saved.
              search.rsvp === 'window'
              ? {
                  tone: 'error' as const,
                  text: replyRefusedWords(repliesNow, eventWordsFromProfile(eventTypeProfile).theOrganizer) || 'Your reply was not sent.',
                }
              : null;

  /* ♡ FAVORITES AFTER AN EVENT (owner 2026-11-06, prototype §F): only a guest the app can place at the event — a
     door check-in on THEIR OWN guest row — may keep the services that made the day. Read only for a signed-in viewer,
     once the day has come, and only when there is a supplier to keep. The press re-checks all of it on the server. */
  const hubFavorites = hubFavoritesAhead
      ? await hubFavoritesAhead.then(([checked, kept]) => ({
          door: checked === null ? ('unread' as const) : checked.has(event.event_id) ? ('open' as const) : ('closed' as const),
          kept: kept ? [...kept] : [],
        }))
      : null;

  const saveFlash =
    search.save === 'ok'
      ? 'Added to your favorites — find it in your Library for your own plans.'
      : search.save === 'not_there'
        ? 'Favorites open for guests who checked in at the door.'
      : search.save === 'needs_account'
        ? 'Make a free account (the box above) to save suppliers for your future plans.'
        : search.save === 'error'
          ? 'Couldn’t save that just now — please try again.'
          : null;

  // (rsvpFaceMode — the effective face-tag mode for the RSVP selfie + day-of
  // enroll surfaces — now resolves inside loadGuestContext, destructured above.)

  // ── THE ONE PLACE THE VENUE OPENS (owner 2026-09-20 · lib/venue-disclosure.ts).
  // This guest has been read, so their reply is known. `venueIsOpen` also opens
  // from the event day onward, so a guest who never replied is never locked out
  // while travelling to the wedding.
  // ☑ "YOUR CHECKLIST" — the last 30 days (owner 2026-09-26). Read only inside
  // the window, and only THIS guest's own row (service role; the table has no
  // browser grants — the ticks are private to the guest). A failed read is SAID
  // on the page, never drawn as "nothing ticked".
  let checklist: { ticks: ChecklistKey[]; readFailed: boolean } | null = null;
  if (checklistAhead) {
    const { data: tickRow, error: tickErr } = await checklistAhead;
    if (tickErr) console.error('[supabase-error] app/[slug]/page.tsx · from:guest_checklist_ticks.select', tickErr);
    checklist = { ticks: sanitizeTicks(tickRow?.ticks), readFailed: Boolean(tickErr) };
  }

  // ── ME (guest pathway item 4, owner 2026-09-26/27) — their name + "Not you?
  // Switch", their plus-ones (their own links and passes), and "Save to my
  // account" any time. Mounted into the one `#site-me` section GuestHubBar owns.
  const myGuests = myGuestsAhead ? await myGuestsAhead : { guests: [], passes: {} };
  // 🎫 THE PASS CARD (owner 2026-09-29: "only accepted accounts get their
  // images" · "no pass for those who cannot come"). Asked once for this guest
  // and for the plus-ones they brought; the card route asks again on its own.
  const [passCard, plusOnePassIds]: [PassCardEligibility | null, Set<string>] = passCardAhead
    ? await passCardAhead
    : [null, new Set<string>()];
  const passCardHrefs =
    passCard === 'pass'
      ? {
          // 🔑 A4-B11: each route names this event, so a signed-in seat holder with no invite-link cookie gets its own card.
          own: passRouteForEvent(PASS_CARD_ROUTE, event.event_id),
          plusOnes: Object.fromEntries(
            [...plusOnePassIds].map((id) => [id, passRouteForEvent(`${PASS_CARD_ROUTE}?guest=${id}`, event.event_id)]),
          ),
        }
      : null;
  // 🪪 "Use this on your profile" (B9) — only a viewer whose OWN account holds this
  // seat. Read-only here; only the person's confirm writes. (Asked before the
  // celebrants are awaited: theirs left with the tail above, so the two overlap.)
  const seatNameOffer =
    !isEditorCanvas && viewerAccount?.id && account.kind === 'linked'
      ? await seatNameOfferFor(admin, viewerAccount.id, event.event_id, guest.guest_id)
      : null;
  // "The celebrants" (owner 2026-09-28) — Follow or Add the people this event
  // is for. The same door: only for a viewer whose OWN account holds this seat;
  // nothing is read for anybody else. Add re-checks all of it server-side.
  const celebrants = celebrantsAhead ? await celebrantsAhead : [];
  // Read before the slot is built: the slot is a function now (Me's answer to
  // "lead with the reply?" comes from the body), and a function cannot await.
  // 🗄 On the cached hub the request is never read (lib/hub-request.ts): the device facts come from its address, there
  // is no user agent to hand Me (only a HOST's Me reads it, and a host is never served the cache), and no Terms
  // cookie (a request carrying one keeps the live render — `HUB_LIVE_COOKIES`).
  const hubViewer = cachedHubViewer();
  const meUserAgent = hubViewer ? null : (await headers()).get('user-agent');
  // 🍎 "Add to Apple Wallet" beside "Save my ticket" (lib/wallet-pass.ts) — only for a real ticket (`GuestTicket` draws
  // it under the Save it draws, and nowhere else), on an iPhone, and only while the pass can be SIGNED right now
  // (`appleWalletOffered` — on for everyone, owner 2026-10-25). In the Setnayan app it opens the in-app browser sheet.
  const meAppleWallet =
    passCard === 'pass' && !isEditorCanvas
      ? hubViewer
        ? appleWalletLinkFor(hubViewer.ua ?? hubUaFacts(null), invitationUrl, await appleWalletOffered(), { storeShell: false })
        : appleWalletLink(meUserAgent, invitationUrl, await appleWalletOffered(), { storeShell: await isStoreShellRequest() })
      : null;
  const meTermsCarried = rsvpTermsCarried(hubViewer ? undefined : (await cookies()).get(RSVP_TERMS_COOKIE)?.value);
  // ✉ `replyHref` — set when Me leads with the reply (`meLeadsWithReply`,
  // decided in SiteBody from the plan it resolves): the ticket waits for a Yes.
  /* 👁 THE PARTS THE COUPLE HID ON THIS STAGE ("What guests see", pass 2 — `config_json.part_show` on the hero row).
     The body withholds them itself (`site-body.tsx` `partsOff`); the Me slot and the bar below are drawn HERE, from
     this function's own facts, so they ask the same one reading. Empty when nothing is stored for the stage. */
  const partsOffHere = partsHiddenOn(widgets, lifecyclePhase, phasesEnabled);
  /* The seat fact, withheld at its source: Me's seat line below and the body's own seat places read this one name. */
  const seatPassActive = seatPassHeld && !partsOffHere.has('seat');
  /* The door to the guest's own photos (the bar's and Me's) — none on a stage the couple hid Photos of you on. */
  const myPhotosHref = partsOffHere.has('photosofyou') ? null : `/papic/me/${guest.qr_token}`;
  /* 🪪 `inMe` — the redrawn Me (owner 2026-10-24, `me_tab_redraw_2026-10-24_fable.html`): the held-pass bar, the
     guest's name and the ONE Reply are drawn by Me itself (`site-body.tsx`), so this slot draws none of them — no
     name card, no "Reply to the invitation" bar on the ticket, and no ticket at all while a reply is still owed (the
     ticket shows after a Yes). Its anchor stays, so the bar's "My QR" does not offer a code before the reply. */
  /* 🪪 KEEP IT ON EVERY PHONE — Me's ONE save offer (`MeKeepInvitation`: the offer · the host's labelled preview ·
     "✓ Saved to your account"). WHERE: with the ticket's keep actions, directly under its Save · Add to Apple Wallet
     (owner 2026-10-25, verbatim: "but we are supposed to have that with the save to wallet, correct?" — superseding the
     2026-10-24 "first, under the greeting"), whenever a real ticket is drawn; otherwise in the ticket's place. */
  const keepOnTicket = passCard === 'pass' && widgetShouldRender(widgetByType(widgets, 'qr_card'));
  /* 🪪 …and never on another guest's page this guest opened (`openedTheirs`): it is not theirs to keep. */
  const keepNode = openedTheirs ? null : (
    <MeKeepInvitation
      state={account}
      eventId={event.event_id}
      slug={event.slug ?? slug}
      personalLink={invitationUrl}
      userAgent={meUserAgent}
      termsCarried={meTermsCarried}
      termsMissing={search.keep === 'terms'}
      ticketNames={event.display_name}
      dayOver={eventIsPast}
      saidNo={guest.rsvp_status === 'declined'}
    />
  );
  /* 🎟 THE STUBS' STRIP UNDER ME'S TICKET (owner 2026-12-08, tickets drawing frame E): the page's ONE stubs read
     (`cache()`d — Your stubs below shares it), beside the schedule's. A real ticket only; the picture is untouched. */
  const yourScheduleRead = yourScheduleAhead ? await yourScheduleAhead : null;
  const stubsRead = meStubsAhead ? await meStubsAhead : null;
  const meStubs = passCard === 'pass' ? stubsRead : null;
  const meStubStrip = meStubs ? stubStrip(sortedStubViews(meStubs, Date.now())) : null;
  /** 🎞 The event day: Your stubs asks again, so a stub tears while the guest looks (owner answer 2). */
  const meDayOf = pageStageFor({ phasesEnabled, lifecyclePhase, dayOfPhase }) === 'event';
  /* 📅 YOUR SCHEDULE, SAVED FOR NO SIGNAL (`lib/offline-copies.ts`) — kept on this phone only when the day on screen is
     the VIEWER'S OWN: the pass holder's (no account: `g-<guest>`), or the signed-in account whose seat this is. Never a
     host's look at a guest (hosts keep their own day on the Schedule), a sample, or the Maker's canvas. 📶 R18: the
     same ONE rule (`guestCopyViewer`) decides whose saved Event Hub this page is — and the rooms ask it too. */
  const ownDayViewer: string | null = guestCopyViewer({
    refused: isEditorCanvas || search.as !== undefined || Boolean(ownerCapability) || passStandingNow.standing === 'host_preview',
    accountId: viewerAccount?.id ?? null,
    seatHolderId: seatHolderUserId ?? null,
    passGuestId: session?.event_id === event.event_id ? (session?.guest_id ?? null) : null,
    drawnGuestId: guest.guest_id,
  });
  const meCopyPath = ownDayViewer ? guestMePath(event.slug ?? slug) : null;
  /* 📶 R18 — THE WHOLE EVENT HUB, SAVED FOR ITS GUEST: the mark at the top of every one of their pages (the 28 Oct
     drawing: "the saved mark at the top of Home"), the seal the worker keeps it by, and the save of every page they can
     open. Me already wears its own mark on "Your schedule" (`meSaved`), so there it saves and seals but draws no line. */
  const hubCopyBase = ownDayViewer ? guestHubBase(event.slug ?? slug) : null;
  const hubSaved =
    ownDayViewer && hubCopyBase && !isEditorCanvas ? (
      <>
      {/* 🔑 ONE VIEWER: on a shared phone, this guest's page erases the copies somebody else saved here. */}
      <OfflineViewerScript viewer={ownDayViewer} />
      {/* 🔒 B3: the seal from the server itself, so the saved copy is sealed whatever the client parts do. */}
      <CopySeal viewer={ownDayViewer} />
      <HubSavedMark
        viewer={ownDayViewer}
        base={hubCopyBase}
        eventDate={knownDay}
        eventEndDate={event.event_end_date ?? null}
        draw={!(search.tab === 'me' && yourScheduleRead)}
      />
      </>
    ) : null;
  const meSaved =
    ownDayViewer && meCopyPath && yourScheduleRead ? (
      <>
        <OfflineViewerScript viewer={ownDayViewer} />
        <ScheduleSavedMark
          viewer={ownDayViewer}
          eventKey={meCopyPath.slice(1, meCopyPath.indexOf('?'))}
          eventDate={knownDay}
          eventEndDate={event.event_end_date ?? null}
          path={meCopyPath}
          version={yourScheduleRead.kind === 'ok' ? copyVersionOf(yourScheduleRead.schedule) : OFFLINE_COPY_UNREAD}
        />
      </>
    ) : null;
  const meSlotFor = (replyHref: string | null, me: { inMe?: boolean; replyOwed?: boolean } = {}) => isEditorCanvas ? null : (
    <>
    {/* 🪪 "This browser also holds <name>'s invitation. Viewing as you." — or the host's "Back to you". */}
    {heldPassNode && !me.inMe ? <div className="mb-6">{heldPassNode}</div> : null}
    {/* 🪪 THE ONE SAVE OFFER WHEN NO TICKET HOLDS IT (owner 2026-10-25: "there is no Save my account on me"). With a
        real ticket the offer sits under its Save · Wallet (`keep`, below); without one — a reply still owed, a No, a
        pending request, the couple's QR card switched off — it is drawn here instead, on this slot's own Me (a page
        without tabs hands Me to `GuestHubBar` through it). The Me TAB draws the same fallback itself (`meSave`).
        `GuestMe` draws none of its own: one offer per page. */}
    {me.inMe || keepOnTicket ? null : <div className="mb-8">{keepNode}</div>}
    {/* 🎫 THE DIGITAL TICKET — first on Me, and only on Me (owner 2026-09-30).
        Follows the couple's own "QR card" switch, as the pass on Home did; with
        it off, Me offers "My QR" instead (GuestHubBar asks the page for the
        anchor this carries). */}
    {passCard && widgetShouldRender(widgetByType(widgets, 'qr_card')) ? (
      me.inMe && me.replyOwed ? (
        <span id={PASS_ANCHOR} aria-hidden className="sr-only" />
      ) : (
      <div className="mb-8">
        <GuestTicket
          state={passCard}
          name={guest.display_name?.trim() || `${guest.first_name ?? ''} ${guest.last_name ?? ''}`.trim() || 'You'}
          invitationUrl={invitationUrl}
          src={passRouteForEvent(PASS_CARD_ROUTE, event.event_id)}
          qrSrc={passRouteForEvent(GUEST_QR_ROUTE, event.event_id)}
          replyHref={me.inMe ? null : replyHref}
          appleWallet={meAppleWallet}
          calendar={guestCalendarFile({
            displayName: event.display_name,
            dateIso: event.event_date,
            datePrecision: event.event_date_precision,
            venueName: event.venue_name,
            publicId: event.public_id,
            rsvpStatus: guest.rsvp_status,
            dayOver: eventIsPast,
          })}
          replyChangeable={repliesNow.state === 'open'}
          keep={keepOnTicket ? keepNode : null}
          stubs={meStubStrip ? { strip: meStubStrip, href: `#${STUB_YOUR_STUBS_ID}` } : null}
          dayOver={eventIsPast}
          mark={passBlockMark}
        />
      </div>
      )
    ) : null}
    {/* No ticket is drawn on the redrawn Me while a reply is owed — the offer still shows, where the ticket would be. */}
    {keepOnTicket && me.inMe && me.replyOwed ? <div className="mb-8">{keepNode}</div> : null}
    {/* 🪑 Me repeats the seat (owner 2026-09-27, "FIND YOUR SEAT, REDESIGNED"
        (4)) — the same line the Details scene carries; never a bar slot. */}
    {seatPassActive ? (
      <SeatDoorLine slug={event.slug ?? slug} tableLabel={guestHubData.tableLabel} unreadable={guestHubData.seatUnreadable} dayOver={eventIsPast} saidNo={guest.rsvp_status === 'declined'} className="mb-3" />
    ) : null}
    {/* 🎟 The same claim stubs Live carries, on Me (claim stubs drawing 2026-12-07, frame B). */}
    <YourNumberCard
      eventId={event.event_id}
      guestId={guest.guest_id}
      venueTz={venueTz}
      dayOf={meDayOf}
      showHref={passCard === 'pass' ? `#${PASS_ANCHOR}` : null}
      eventLine={event.display_name ?? null}
      className="mb-6"
    />
    <GuestMe
      plain={me.inMe}
      name={
        guest.display_name?.trim() || `${guest.first_name ?? ''} ${guest.last_name ?? ''}`.trim() || 'You'
      }
      slug={event.slug ?? slug}
      eventId={event.event_id}
      guestId={guest.guest_id}
      askMeal={resolveRsvpAsk(event.rsvp_ask_config).meal}
      askDietary={resolveRsvpAsk(event.rsvp_ask_config).dietary}
      askPlusOnes={resolveRsvpAsk(event.rsvp_ask_config).plus_ones}
      eventName={event.display_name ?? 'the event'}
      guests={myGuests.guests}
      passCards={passCardHrefs}
      account={null}
      personalLink={invitationUrl}
      userAgent={meUserAgent}
      termsCarried={meTermsCarried}
      inviteFacts={{
        hostsName: event.display_name ?? null,
        eventWord: eventTypeProfile.terminology.eventWord,
        solemn: eventTypeProfile.terminology.register === 'solemn',
        eventDate: event.event_date ?? null,
        datePrecision: event.event_date_precision ?? null,
      }}
      celebrants={celebrants}
      canAddCelebrants={peopleConnectionsEnabled()}
      celebrantActions={{ follow: setFollowByPublicId, add: addCelebrantFromEvent }}
      profileName={seatNameOffer ? { name: seatNameOffer.name, adopt: adoptSeatNameOnProfile } : null}
      yourSchedule={<YourScheduleCard read={yourScheduleRead} eventName={event.display_name ?? 'the event'} saved={meSaved} />}
      /* Me → "Face tagging" (face-registration design, frame D): only where
         face tagging is on offer — no Papic, no row (frame F). */
      faceTagging={
        faceTaggingAskable || guest.photo_source === 'selfie'
          ? {
              on: guest.photo_source === 'selfie',
              open: faceStepOpen,
              selfies: faceSelfieCount,
              updatePrompt: selfieUpdatePrompt,
              faceMode: rsvpFaceMode,
              wish: guest.face_tagging_wanted ?? null,
              turnOff: withdrawFaceConsent.bind(null, event.event_id, guest.guest_id),
            }
          : null
      }
    />
    </>
  );
  // ✉ A PAGE WITHOUT TABS hands Me to `GuestHubBar` (below), where SiteBody's
  // answer cannot reach — so the same rule is asked here, from the same two
  // facts: the page's one action (`resolveArrivalAction`) and the plan's own
  // reply-sheet gate (`rsvpReplyOpen`, what `plan.rsvpShouldRender` is).
  const meSlot = meSlotFor(
    meLeadsWithReply({
      action: resolveArrivalAction({
        slug: event.slug ?? slug,
        rsvpStatus: guest.rsvp_status,
        eventDate: knownDay,
        today: manilaToday(),
      }),
      replyOpen: rsvpReplyOpen({
        widgets,
        openBrowse: Boolean((event as { website_open_browse?: boolean | null }).website_open_browse),
        phasesEnabled,
        lifecyclePhase,
      }),
      isPlusOne: Boolean(guest.plus_one_of_guest_id),
    })
      ? inviteReplyPath(event.slug ?? slug)
      : null,
  );

  /* 📱 EACH TAB ITS OWN PAGE (owner 2026-09-30) — on the Invitation and The
     Day a guest's page is tabs, and Me is one of them: the SAME section
     GuestHubBar draws under a page that is one scroll (`GuestMeSection`), drawn
     by the page body INSIDE the page instead. Decided by the one rule the body
     itself uses (`hubTabsOn`); a stage that is tabbed always has the ordinary
     body (only the Save the Date and Post Event stages change it), and a guest
     is never the Maker's canvas, whose guest bars are the only ones switched off. */
  const menuOnHere = siteMenuEnabled({
    flag: process.env.NEXT_PUBLIC_WEBSITE_MENU_ENABLED,
    isSample: Boolean(event.is_sample),
  });
  const guestPageTabbed = hubTabsOn({
    stage: pageStageFor({ phasesEnabled, lifecyclePhase, dayOfPhase }),
    bodyNormal: true,
    barDrawn: menuOnHere,
    makerCanvas: isEditorCanvas,
  });
  const galleryCountHere = partsOffHere.has('photosofyou') ? 0 : (guestLiveGallery?.total ?? 0);

  const venueOpen = venueIsOpen({
    // 🏠 A host on their OWN seat sees their venue; a host who opened a guest's pass (`host_preview`) sees that guest's.
    isHost: hostSeesOwnVenue && passStandingNow.standing !== 'host_preview',
    rsvpStatus: guest.rsvp_status,
    eventDate: knownDay,
    // The VENUE's day, not the server's — this runs in UTC on Vercel.
    timeZone: venueTz,
  });

  // 🔒 The schedule's typed places open with it — and, for the host, on the Maker's canvas too.
  const placesOpen = venueOpen || (hostSeesOwnPlaces && passStandingNow.standing !== 'host_preview');

  /* ✉ THIS GUEST'S OWN ANSWERS PER CHAPTER (Step 5) — read only when the invitation has chapters, then the names of
     any they said yes to that left it (ruled 1 Nov: they are told, once). Their own rows, by their own guest id. */
  /* ✉ …AND ONLY THE CHAPTERS THEY ARE INVITED TO (owner 2026-11-02, "Invited to"): the hosts may take one guest off a part
     of the day on their card ("after party only"). The reply card, the notices and Details › Schedule all draw from this
     one narrowed list. A refused read of what they were taken off is `null` — the page then draws as it does with no
     chapters, never the whole invitation to a guest who was taken off part of it. */
  const notInvitedHere = notInvitedAhead ? await notInvitedAhead : new Set<string>();
  const invitedChapters = invitationChapters && notInvitedHere ? chaptersForGuest(invitationChapters, notInvitedHere) : null;
  // 🔒 Their typed places leave the server only once this guest has replied (above).
  const guestChapters = invitedChapters && !placesOpen ? withheldPlaces(invitedChapters) : invitedChapters;
  const chapterReplies = chapterRepliesAhead ? await chapterRepliesAhead : null;
  const removedChapterLabels = await readRemovedChapterLabels(admin, event.event_id, chapterReplies, guestChapters);
  /* 🚪 "WHO MADE THE DAY?" (prototype 6 Nov § 8, door 2) — after the day only, and only for a guest the door checked in
     with at least one delivered supplier on this event (`readWhoMadeTheDay`); otherwise absent. Read only after the
     day, so every page before it pays nothing. Never in the Maker's canvas. */
  const whoMadeTheDay = whoMadeTheDayAhead ? await whoMadeTheDayAhead : null;
  const afterDayNode = whoMadeTheDay ? <WhoMadeTheDay eventId={event.event_id} suppliers={whoMadeTheDay} /> : null;
  // ⏱ The guest's own tail (everything after `guest-context`) gets its name on the timing line — it was `unnamed`.
  timer.mark('guest-tail');
  timer.flush();
  return wearDraft(
    <>
      {hubSaved}
      {asksWhosePage || openedTheirs ? (
        <WhosePage
          underBar
          slug={event.slug ?? slug}
          mode={asksWhosePage ? 'asks' : 'opened'}
          ownFirstName={asksWhosePage ? guest.first_name : null}
          theirFirstName={asksWhosePage ? null : heldPassFirstName}
        />
      ) : null}
      <SiteBody
        {...siteProps}
        invitationChapters={guestChapters}
        scheduleBlocks={placesOpen ? scheduleBlocks : withheldPlaces(scheduleBlocks)}
        /* 🚪 SIGNED IN AND ON THIS LIST (owner 2026-11-03): no door — the server answered with their seat and this is
           their invitation — plus "Not [first name]? Switch account" under the cover's button. Only when the signed-in
           account's OWN seat is the guest drawn (a pass held for somebody else has its own line, `heldPassNode`). */
        switchAccountName={
          viewerAccount?.id && viewerSeat?.guestId === guest.guest_id && !isEditorCanvas
            ? (guest.first_name ?? '').trim().split(/\s+/)[0] ?? ''
            : null
        }
        /* 🚪 "LEAVE THIS EVENT" ON ME (owner 3 Dec 2026, DECISION_LOG "A WAY OUT OF THE EVENT HUB, AND "LEAVE THIS EVENT"
           ON ME"): only the signed-in account's OWN seat, never a host, before the day only (`leaveIsOffered`). The action
           re-checks all of it (`leaveEvent`, scope=event). */
        leaveSlot={
          leaveIsOffered({
            signedIn: Boolean(viewerAccount?.id),
            ownSeat: viewerSeat?.guestId === guest.guest_id,
            isHost: Boolean(ownerCapability),
            canvas: isEditorCanvas,
            dayOpensMs: knownDay ? theDayWindow(knownDay, venueTz, event.event_end_date ?? null).opensMs : Number.NaN,
            nowMs: Date.now(),
          }) ? (
            <LeaveThisEvent
              eventId={event.event_id}
              called={eventCalled(event.display_name, event.event_type)}
              replyTo={replyGoesTo(event.display_name, event.event_type)}
              tableLabel={guestHubData.tableLabel ?? null}
            />
          ) : null
        }
        chapterReplies={chapterReplies}
        removedChapterLabels={removedChapterLabels}
        event={venueOpen ? venuedEvent : withheldVenue(venuedEvent)}
        comingWith={myGuests.guests.map((g) => g.name ?? '')}
        identity={guestIdentity({
          guest,
          passCard,
          qrSvg,
          guestLiveGallery,
          guestOwnShots,
          poolGalleryOpen,
          earlyOwnShots,
          supplierPageNotices,
          seatPassActive,
          needsFaceEnroll,
          guestHubData,
          seatMap,
          // 📷 NO CAMERA IN THE MAKER'S CANVAS (owner 2026-09-30: "we do not
          // need camera on event hub maker because it just fix details and
          // design"). The inline Papic camera turns itself on at mount, so every
          // canvas frame the Maker loaded or re-keyed asked the browser for the
          // camera and microphone again — Safari's prompt, on every edit.
          papicGuest: isEditorCanvas ? null : papicGuest,
          showClaimAccountCta: !viewerAccount,
          account,
          eventVendorCredits,
          hubFavorites,
          saveFlash,
          rsvpFlash,
          faceMode: rsvpFaceMode,
          faceTaggingAskable,
          profileDetails,
          didntReply: keyGate.kind === 'inside' && keyGate.didntReply,
          moreAnswers,
          checklist,
        })}
        /* 🪪 Me's save offer, under the greeting ONLY when no ticket holds it (`keepOnTicket`): with a ticket it sits under
           the ticket's Save · Wallet (owner 2026-10-25, "we are supposed to have that with the save to wallet"). One
           offer per page — GuestMe draws no Save of its own. */
        meSave={
          guestPageTabbed && !isEditorCanvas && !keepOnTicket ? (
            keepNode
          ) : null
        }
        meSection={
          guestPageTabbed ? (
            ({ replyHref, inMe, replyOwed }: { replyHref: string | null; inMe?: boolean; replyOwed?: boolean }) => (
              <GuestMeSection meSlot={meSlotFor(replyHref, { inMe, replyOwed })} photosHref={photosLeftThePage ? myPhotosHref : null} galleryCount={galleryCountHere} asTab afterDay={afterDayNode} />
            )
          ) : null
        }
      />
      {/* Guest event-page hub bar (owner 2026-06-26) — fixed bottom control bar
          (My QR · Camera · Photos) + the top-right corner (no Account button: 1 Dec 2026). Replaces the
          two lone floating Papic CTAs that used to sit here; everything it needs
          is already computed above (no new DB reads). The #claim-account anchor
          only exists when the claim section renders (no account + not STD). */}
      {/* 🖼 Not in the Maker's canvas — it is chrome, not a section. */}
      {isEditorCanvas ? null : (
      <GuestHubBar
        qrToken={guest.qr_token}
        invitationUrl={invitationUrl}
        qrSvg={qrSvg}
        cameraReady={guestRollCameraReady && !partsOffHere.has('camera')}
        papicGuestActive={papicGuestActive && !partsOffHere.has('camera')}
        galleryCount={galleryCountHere}
        // 🧭 No "Live hub" chip (20 Nov 2026, one bar per stage): `/hub` sends a guest to this page's Live.
        selfRotateEnabled={envFlagEnabled(process.env.GUEST_QR_SELF_ROTATE)}
        dayOfLive={dayOfPhase === 'live'}
        slug={event.slug ?? slug}
        // Resolved from the SAME two inputs as the menu itself (site-body.tsx),
        // so the bar this component gives up and the bar that replaces it can
        // never disagree — and neither can the two owners of `#site-me`.
        menuOn={menuOnHere}
        meSlot={guestPageTabbed ? null : meSlot}
        mePhotosHref={photosLeftThePage ? myPhotosHref : null}
        meInPage={guestPageTabbed}
        meAfterDay={afterDayNode}
      />
      )}
      {/* A signed-in guest recognised by their SEAT (no cookie for this event)
          gets their guest pass written into this browser — on MOUNT, from a
          Server Action, never from the render (which cannot) and never behind a
          link (a prefetch would run it). The page above already rendered their
          own tree without it; this only lets the sub-pages (seat, camera,
          find-my-table) that still read the cookie recognise them too.
          🪪 Not while the page is asking whose it is: writing theirs would drop the other guest's pass unasked. */}
      {guestViewer.kind === 'seat' && !isEditorCanvas && !asksWhosePage ? (
        <AdoptSeatSession eventId={event.event_id} />
      ) : null}
      {/* 🔕 QUIET SCHEDULE REFRESH (owner-approved 5 Nov, item 1) — on the Hub's other tabs the guest's saved Me copy is
          re-rendered in the background, at most every 30 min, around event days; it draws nothing (Me shows freshness). */}
      {ownDayViewer && meCopyPath && search.tab !== 'me' && !isEditorCanvas ? (
        <QuietScheduleRefresh
          viewer={ownDayViewer}
          copies={[
            {
              eventKey: meCopyPath.slice(1, meCopyPath.indexOf('?')),
              eventDate: knownDay,
              eventEndDate: event.event_end_date ?? null,
              path: meCopyPath,
            },
          ]}
        />
      ) : null}
      {pageFooter}
    </>
  );
}
