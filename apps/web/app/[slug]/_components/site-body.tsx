import { publicEventPath } from '@/lib/public-event-url';
import { entourageWord } from '@/lib/entourage-word';
import { Fragment, isValidElement } from 'react';
import type { SetnayanMark } from '@/lib/setnayan-mark-by-plan';
import { effectiveRoleOf, standingInWords, standsInForYouWords } from '@/lib/guest-proxy';
import { BLOCK_LOOKS_STYLE_ATTR, BLOCK_MARK_ATTR, blockLooksCss, blockOfCanvas, readBlockLooks, type BlockLookBlock } from '@/lib/block-looks';
import Link from 'next/link';
import { watchLiveOccasion } from '@/lib/watch-live-occasion';
import { daysToGo } from '@/lib/countdown-target';
import { actionOpensReply, resolveArrivalAction } from '@/lib/arrival-action';
import { inviteReplyPath } from '@/lib/invite-arrival';
import { PASS_CARD_ROUTE } from '@/lib/pass-card';
import { ArrivalActionRow } from './arrival-action';
import { DayDetailsHeading } from './day-details-heading';
import { routes } from '@/lib/routes';
import { guestAvatarsEnabled } from '@/lib/venue-avatars';
import { DayLinkDoor } from './day-quick-row';
import { GuestMeParts, ReplyCardRow } from './guest-me-parts';
import { guestMeFacts, guestMeNoteShown, guestMePartsShown, readerIsListed, replyCardOf } from '@/lib/guest-me-parts';
import { readGuestsGetIn } from '@/lib/who-can-reply';
import { MapPin, Shirt } from 'lucide-react';
import { resolveDayOfLead } from '@/lib/day-of-lead';
import { hasVenueContent } from '@/lib/website-section-content';
import { firstVenue, receptionVenue, venueNamesLine } from '@/lib/event-venues';
import { eventDayHasArrived, stdFilmPlaceLine } from '@/lib/venue-disclosure';
import { formatEventDateWithPrecision } from '@/lib/events';
import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import { greetingWhen } from '../_lib/day-words';
import type { ChapterOnThisDay } from '@/lib/chapters-on-this-day';
// The event hub's sanctioned column widths — a page-level column outside the
// four is a defect, and `measures.test.ts` counts them.
import { PAGE_COLUMN, PLATE } from '../_lib/measures';
import { greetingDateLine, greetingAskOf, guestGreetingOf } from '@/lib/guest-greeting';
import { MeGreeting, MeReply } from './guest-greeting';
import { DRESS_CODE_ANCHOR, dressCodeGuideDraws } from './dress-code-widget';
import { guestFullName, plusOneSeats, type RsvpStatus } from '@/lib/guests';
import { guestAttireOf, guestNamePartsOf } from '@/lib/attire-rows';
import { createAdminClient } from '@/lib/supabase/admin';
import { countGalleryFrames } from '@/lib/papic-gallery';
import { loadEventNameStyle, loadEventRoleNames } from '../_lib/loaders';
import type { MenuMoment } from '@/lib/print-pieces';
import { DayNowNext } from './day-now-next';
import { DayQuickRow } from './day-quick-row';
import { DayMessageDoor, MenuDoor, SongDoor } from './day-doors';
import type { DayMessageTo } from '@/lib/guest-day-message-rule';
import { DayMenu } from './day-menu';
import { DAY_SCENES_OFF_LIVE, dayMomentOf, dayNowNext, liveOrder, menuCourseNow, type LiveSection } from '@/lib/day-moment';
import { withoutBackstage } from '@/lib/chapter-section';
import { DEFAULT_NAME_STYLE } from '@/lib/name-style';
import { resolveMonogram, type MonogramConfig } from '@/lib/monogram';
import { HeroMonogram } from '@/app/_components/hero-monogram';
import type { StudioAnim } from '@/app/_components/studio-reveal-player';
import { type MonogramMotionKey } from '@/lib/monogram-motion';
import { submitRsvp } from '../actions';
import { HubSuppliersMadeThisDay } from './hub-suppliers-made-this-day';
import { joinEventAction } from '@/app/join/[eventId]/actions';
import { GuestChecklist } from './guest-checklist';
import { guestChecklistItems } from '../_lib/guest-checklist-facts';
import { ScheduleWidget } from './schedule-widget';
import { TeaCeremonyCard } from './tea-ceremony-card';
import { dressRiteOf, isChineseWedding } from '@/lib/chinese-wedding';
import { eventTimezoneFromCoords } from '@/lib/event-timezone.server';
import type { ScheduleBlockRow } from '@/lib/schedule';
import { GuestGuidedTour } from '@/app/_components/guest-guided-tour';
import { guidedTourView } from '@/app/_components/guided-tour';
import { type DayOfPhase, theDayCalendarDay } from '@/lib/day-of-mode';
import { theDayFor } from '@/lib/event-clock.server';
import { isGuestNowTriggerEnabled } from '@/lib/guest-now-trigger';
import { anyoneMayAskToJoin, guestReplyBy, oneQrLetsYouIn, readRsvpWords, resolveRsvpAsk, todayYmd } from '@/lib/rsvp-ask';
import { GuestPreload } from './guest-preload';
import { PublicEventDayBar } from './public-event-day-bar';
import { SiteMenuBar } from './site-menu-bar';
import { EventWordsProvider } from './event-words-provider';
import { ChapterNotices } from './chapter-notices';
import { chapterNotices, type InvitationChapter, type StoredChapterReply } from '@/lib/invitation-chapters';
import { eventWordsFor } from '../_lib/event-words';
import { resolveWeddingOnlyParts } from '@/lib/wedding-only-parts';
import { resolveProfile } from '@/lib/event-type-profile';
import {
  resolveSiteNav,
  navPhaseFor,
  resolveGuestDoorways,
  showBroadcastNotice,
  type DoorwayFacts,
} from '../_lib/site-nav';
import { GuestDoorwayStrip } from './guest-doorway-strip';
import { STAGE_BAR, pageStageFor, makerBarItems } from '../_lib/stage-bar';
import { loadEditorialData } from './editorial/data';
import { editorialPhotoBlocks, editorialShowsPhotos } from './editorial/gallery-anchor';
import {
  POST_EVENT_SUPPLIERS_ANCHOR,
  postEventFilmDrawn,
  postEventSuppliersAnchorKey,
} from './editorial/post-event-bar-facts';
import { resolveSectionOrder, shippedSections } from './editorial/editorial-order';
import { openUpHash } from '@/lib/post-event-scenes';
import { siteMenuEnabled, browsableBodyRenders, SITE_MENU_ANCHORS, SITE_WATCH_LIVE_ANCHOR } from '../_lib/site-menu';
import { dayCoverCard, hubLinkWords, invitationCard, mastheadEyebrow } from '../_lib/invitation-card';
import { coverMoment, guestsArriveTime } from '@/lib/guests-arrive';
import { belongsToThisEvent } from '../_lib/belongs-to-this-event';
import { redactStoryLayers } from '@/lib/the-guests-layer-is-theirs-until-you-publish';
import { storyAudienceAdmits } from '@/lib/who-can-see-your-story';
import { VendorDoorway } from './vendor-doorway';
import { SupplierRibbon } from './supplier-ribbon';
import type { SupplierDeskModel } from '../_lib/supplier-desk.server';
import { StdFilmHandoff } from './std-film-handoff';
import { StdViewBeacon } from './std-view-beacon';
import { HubSeenBeacon } from './hub-seen-beacon';
import { hubViewsEnabled } from '@/lib/whos-here';
import { BackgroundMusic } from './background-music';
import { EditorialContent } from './editorial/editorial-content';
import type { PostEventDraft } from '@/lib/post-event-draft';
import { POST_EVENT_STYLE_HOME } from '@/lib/post-event-styles';
import { SaveTheDateView } from './save-the-date';
import { type StdLockup } from './save-the-date-film';
import { RevealOverlayServer } from './reveal/reveal-overlay-server';
import { CoverPlayOpeningServer } from './reveal/cover-play-opening-server';
import { INVITE_THEMES } from '@/lib/invite-themes';
import { revealMaterialsFor } from '@/lib/reveal-materials';
import {
  coerceRevealTemplate,
  revealMarkSvg,
  revealMonogram,
  revealSealConfig,
  revealVeilColor,
  revealWaxColor,
} from '../_lib/reveal-props';
import { resolveRevealEffects } from '@/lib/std-reveal-effects';
import { stdFilmOnMain, stdFollowLegibility } from '@/lib/std-backgrounds';
import { themeColours } from '@/lib/theme-colours';
import { defaultInvitationLaunchIso } from '@/lib/save-the-date-content';
import { OurStory, storyTabHasChapter } from './our-story';
import { HubShell } from './hub/hub-shell';
import { DayDirections } from './day-directions';
import {
  HUB_PAGE_ATTR,
  HUB_TAB_ATTR,
  activeHubTab,
  directionsLead,
  hubPageModeOf,
  hubPageOf,
  hubPagesOf,
  hubTabFor,
  hubTabHref,
  hubTabsOn,
} from '../_lib/hub-tabs';
import type { NavSlot } from '../_lib/site-nav';
import { SITE_WELCOME_ANCHOR } from '../_lib/site-menu';
import { venueNowMs } from '@/lib/schedule';
import { dayVenuesNow } from '@/lib/day-venue-now';
import { widgetByType, widgetShouldRender } from '@/lib/invitation-widgets';
import { welcomePartsOnTheDay } from '@/lib/invitation-welcome';
import { SCENES_OFF_THE_DAY, hiddenOnStage, partOnStage, partsHiddenOn, stageChoiceOr } from '@/lib/what-guests-see';
import { PUBLIC_WIDGET_ALLOWLIST } from '@/lib/public-widget-allowlist';

/* The dayOfPhase → NavPhase mapping moved into `_lib/site-nav.ts` as
   `navPhaseFor`, because it needed a SECOND input (whether the page is showing
   the post-event recap) and because the rule it encodes is a nav ruling, not a
   layout detail — it belongs beside the rules it feeds and under their test.
   See that function's docblock for what the old one-input version got wrong. */

import { GuestColumnCard } from './guest-column-card';
import { WRITE_A_COLUMN_SHOWN_IN_APP } from '@/lib/hidden-guest-extras';
import { resolveHubTheme } from '../_lib/hub-look';
import { sanitizeRolePalette } from '@/lib/mood-board';
import { resolveDisplayPalette } from '@/lib/room-palette';
import { fetchSeatLooks, seatLookOf, seatLookPlaceOfGuest } from '@/lib/seat-plan-look-of-guest';
import { SEAT_MANNEQUIN_READY } from '@/lib/seat-plan-look';
import { ChooseYourLook } from './choose-your-look';
import { stdAccentFromPalette, paletteSwatches } from '@/lib/site-palette';
import { RED_GOLD_PALETTE } from '@/lib/feel-palettes';
import { fallbackSeedFromPublicId } from '@/lib/wax-seal/types';
import { LiveWallBlock } from './live-wall-block';
import { SongRequestCard } from './song-request-card';
import { songRequestCardShows, type SongRequestDoor } from '@/lib/guest-song-request-rule';
import { SELFIE_LIFETIME_LINE, SIGN_OUT_ERASES_SELFIE } from '@/lib/face-selfie-lifetime';
import { SignOutOfInvitation } from './sign-out-of-invitation';
import { PhotosOfYouGallery } from './photos-of-you-gallery';
import { SupplierPageNoticeLine } from './supplier-page-notice-line';
import { YourShotsGallery } from './your-shots-gallery';
import { phoneDoorAfterTheDay } from '@/lib/after-the-day-adds';
import { fullSizeKeptUntil } from '@/lib/papic-originals-reminder-core';
import { AddPhonePhotosLink } from '@/app/papic/_components/add-phone-photos-link';
import { YourSeatBlock } from './your-seat-block';
import { HubSeatPicture } from './hub-seat-picture';
import { SeatDoorLine } from './seat-door-line';
import {
  type InvitationWidgetRow,
  type LifecyclePhase,
} from '@/lib/invitation-widgets';
import { resolveSiteBodyPlan } from '@/lib/site-body-plan';
import { revealOnlyOnTheFirstPage } from '@/lib/reveal-stages';
import { guestListIsClosed } from '@/lib/guest-list-closed';
import { buildAfterEventMemento } from '@/lib/pahina-memento';
import { viewerIsEventHost } from '../_lib/site-identity';
import type {
  AnonymousSiteIdentity,
  GuestSiteIdentity,
  OwnerCapability,
  VendorCapability,
  SiteIdentity,
} from '../_lib/site-identity';
import type {
  EventRow,
  LiveWallData,
  StdVenues,
  WatchLiveData,
} from '../_lib/types';
import { DayOfBanner } from './day-of-banner';
import { FaceDataNotice } from './face-data-notice';
import { readGuestClaimStubs } from '@/lib/guest-claim-stubs.server';
import { STUB_YOUR_STUBS_ID, sortedStubViews, stubStrip } from '@/lib/claim-stubs';
import { guestMePath } from '@/lib/offline-copy-addresses';
import { SIMULATED_GUEST_ID } from '@/lib/simulated-guest-preview';
import type { TicketStubStrip } from './arrival-action';
import { ScanTrailNotice } from './scan-trail-notice';
import { HeroBackgroundMedia } from './hero-background-media';
import { hubCanvasMediaRefs, hubSlotClipStillRefs, sanitizeHubCanvas } from '@/lib/hub-canvas';
import { hubMusicButton } from '@/lib/hub-music-button';
import { HUB_ELEMENT_EXCLUDED_WIDGETS, hubElementInlineStyle, hubSceneRunsAttr } from '@/lib/element-style';
import { placeCardName } from '@/lib/formal-name';
import { HubSceneRuns } from './hub-scene-runs';
import { heroDesignOf } from '@/lib/hero-design';
import { heroCanvasOf } from '../_lib/hero-design-of';
import { fixedTileHidden, makerDayPartsOn, makerDrawsEmpty, widgetsGuestsMeet, type MakerDayPartPlace } from '@/lib/maker-scene-list';
import { splitAroundEntourage, stageShowsEntourage } from '@/lib/stage-scenes';
import { sceneBoundTextOf } from '@/lib/details-bound';
import { MakerGuestScenes } from './maker-guest-scenes';
import { GuestWelcome } from './guest-welcome';
import type { GiftPageEvent } from '../pabuya/_lib/gift-page.server';
import type { GiftPageContent } from '../pabuya/_lib/gift-cards';
import { logQueryError } from '@/lib/supabase/error-detect';
import { scenesLeftForDetails, welcomeCarriesGifts, welcomeParts } from '@/lib/invitation-welcome';
import { mainGroundLayerFor, mainGroundStillFor } from '../_lib/main-ground-layer';
import { loveStoryMediaRefs, loveStoryScenes } from '@/lib/love-story-moments';
import { customSectionHasContent, isCustomSectionType } from '@/lib/custom-sections';
import { sanitizeMagicTraveller } from '@/lib/magic-move';
import { isOmbreValue } from '@/lib/ombre';
import { parseSiteBackground } from '@/lib/ombre';
import { siteMediaServeRef } from '@/lib/site-media-ref';
import { displayUrlForStoredAsset } from '@/lib/uploads';
import { HideableWidgetRender } from './hideable-widget-render';
import { InvitationShell } from './invitation-shell';
import { PublicHideableWidget } from './public-hideable-widget';
import { HubCoverHold, HubPageHold, HubScenes, hubCoverLeaves, hubScrubHoldsAtMost, type HubCoverHoldBoxes } from './hub-scenes';
import { RsvpWidget } from './rsvp-widget';
import { OPEN_REPLY_WINDOW, replyWindowWords, type ReplyWindow } from '@/lib/reply-window';
import { ReplyWindowNote } from './reply-window-note';
import { RsvpLookStyle } from './rsvp-look-style';
import { readRsvpLook, rsvpScreenLayout } from '@/lib/rsvp-look';
import { signRsvpPictures } from '@/lib/rsvp-pictures.server';
import { celebrationColours } from '@/lib/rsvp-celebration';
import { boardSwatches } from '@/lib/mood-board-palette-set';
import { sceneStyleOfRow, paletteLookOfRow, dosLookOfRow } from '@/lib/scene-style-of-row';
import type { FixedStyleScene, StyledScene } from '@/lib/fixed-scene-styles';
import { HERO_PART_LOOK, partLookAttr } from '@/lib/scene-styles-parts';
import { fixedSceneStyleOf } from '@/lib/fixed-scene-style-of';
import { LiveHubArrangement } from './live-hub-styles';
import { MakerDayPartStandIn, MakerPageStandIn } from './maker-fixed-parts';
import { WELCOME_PART_CANVAS, fileScenes, makerStagesPageOf, makerStagesPages, ownPageOf, pageTabKeys, readerPageOf, stagesPagesLeft } from '@/lib/maker-stage-filing';
import { sceneStylesOn } from '@/lib/scene-styles';
import { RsvpSheet } from './rsvp-sheet';
import { rsvpSheetHeading, rsvpSheetTrigger } from './rsvp-sheet-state';
import { PahinaKeepsake } from './pahina-keepsake';
import { WatchLiveBlock } from './watch-live-block';
import { SpotlightCard } from './spotlight-card';
import {
  SectionEmptyPlate,
  FindModeCard,
} from './empty-states';
import { EditorBridge } from './editor-bridge';
import { SampleViewerInert } from './sample-viewer-inert';
import type { SeeAs } from '@/lib/see-as';
import { EDITOR_CANVAS_HIDES_APP_CHROME, canvasOnlyCss, type CanvasOnlyScene, type CanvasStylePreview } from '../_lib/editor-canvas';
import { withStylePreview } from '../_lib/style-preview';
import { PreviewWayBack } from './preview-way-back';
import { coverSceneLayer, signCoverSceneMedia } from '../_lib/cover-scene-layer';
import { COVER_RSVP_PART, coverRsvpOf, hostHasOwnReply } from '@/lib/cover-rsvp';
import { coverEntranceIsStill, resolveCoverEntrance } from '@/lib/cover-entrance';
import { PahinaMasthead } from './pahina-masthead';
import { artKitView, sceneAccentsFromPreferences } from '@/lib/art-kits';
import { KitClosing, KitSeal, KitSlot, KitStyle } from './kit-piece';
import { ArtKitMotion } from './art-kit-motion';
import { EntourageSection } from './entourage-section';
import { ParentNamesSection } from './parent-names-section';
import type { ParentNames } from '@/lib/parent-names';
import { GetInside } from './get-inside';
import { NotYouSwitch } from './not-you-switch';
import { GetTickets } from './get-tickets';
import { askOneAtATime } from '@/lib/rsvp-one-at-a-time';
import { hostPitchShows } from '@/lib/guest-one-path';
import { roleWordOfGuest, type EntourageGroup } from '@/lib/entourage';
import { marchPlaceOf } from '@/lib/march-place';
import { LIVE_WALL_UNREADABLE_LINE } from '@/lib/live-wall-read-state';
import { WATCH_LIVE_UNREADABLE_LINE } from '@/lib/watch-live-links';
import { SeatReloadButton } from './seat-reload-button';
import { ProgramUnreadableLine } from './program-unreadable-line';
import type { HubPartId } from '@/lib/hub-parts';
import { storyLaterWords } from '../_lib/story-later';

/**
 * SiteBody — the ONE body tree for the guest event website
 * (OPEN-BROWSE PR3 — council build plan §3 row 3).
 *
 * Before this PR the page's 3-way body (editorial | save-the-date | normal)
 * was written TWICE in page.tsx — once in PublicLanding (anonymous) and once
 * in InvitationSite (cookie-verified guest) — with the shared chrome
 * (InvitationShell · GuestPreload · PublicPageActions · StdViewBeacon ·
 * RevealOverlayServer · BackgroundMusic) and the editorial/STD computation
 * sites duplicated verbatim. Both trees now live here:
 *
 *   - The phase spine (which body renders, full-bleed, beacon, reveal,
 *     music, STD text-hero) is computed ONCE by `resolveSiteBodyPlan`
 *     (lib/site-body-plan.ts — pure, golden-tested).
 *   - `EditorialContent` and `SaveTheDateView` each have exactly ONE
 *     computation site (the `phasedBody` ternary below).
 *   - The per-identity "normal" bodies remain genuinely different surfaces
 *     and render as two verbatim-preserved branches inside this one tree.
 *
 * Identity is a discriminated union (`_lib/site-identity.ts`): the anonymous
 * variant is structurally unable to carry guest-derived data — the RA 10173
 * zero-guest-bytes firewall is the type + the `anonymousIdentity()` key-pick
 * + the allow-list fence in the plan, not reviewer discipline.
 */





/** The reply sheet draws the FORM's lines only (the notes after a reply are the page after a reply's). */
const RSVP_SHEET_PARTS = ['rsvp'] as const;

/** Save-the-Date film accent (button + accent marks): the couple's manual
 *  override (events.std_film_accent_hex) when set, else their Mood-Board accent
 *  (deep, button-legible), else brand mulberry. Mirrors revealWaxColor.
 *
 *  Chinese-wedding default: when there's no manual override AND the Mood Board is
 *  empty (yields no swatch), a Chinese (Tsinoy) event falls back to the auspicious
 *  red/gold deep red instead of brand mulberry — so the PUBLISHED page matches the
 *  builder's suggested default. This is a pure FALLBACK only: a manual override or
 *  any real palette swatch always wins, and nothing is written to the DB. */
function stdAccentColor(event: EventRow): string {
  if (event.std_film_accent_hex) return event.std_film_accent_hex;
  const palette = sanitizeRolePalette(event.role_palette);
  if (isChineseWedding(event) && paletteSwatches(palette).length === 0) {
    return RED_GOLD_PALETTE[0]!; // #7A1F2B — auspicious deep red
  }
  return stdAccentFromPalette(palette);
}


/**
 * The couple's ONBOARDING lockup for the Save-the-Date film — their chosen
 * monogram design (bar/duo/script/infinity/framed/circle). The film shows THIS
 * when they have no uploaded/lab SVG (owner 2026-06-19 logo precedence: upload /
 * monogram-lab bypass the onboarding logo). Reuses resolveMonogram → HeroMonogram
 * so the film's mark matches the hero/chrome exactly.
 */
function stdLockupFor(event: EventRow): StdLockup {
  return {
    design: {
      monogram_style: event.monogram_style,
      monogram_font_key: event.monogram_font_key,
      monogram_frame_key: event.monogram_frame_key,
    },
    monogram: resolveMonogram({
      display_name: event.display_name,
      monogram_text: event.monogram_text ?? null,
      monogram_color: event.monogram_color ?? null,
      monogram_font_key: event.monogram_font_key,
      monogram_style: event.monogram_style,
      monogram_frame_key: event.monogram_frame_key,
    }),
  };
}



/**
 * 🎬 WHAT THE GUEST TREE SAYS ON THE COVER'S THREE BOXES when its cover hands over (`hub-scenes.tsx` `HubCoverHold`
 * `boxes`) — so the wrapped page, before the engine arms and for every guest it never arms for (no script, "reduce
 * motion"), is still the page it was. Drawn only WITH the boxes: a cover that does not leave draws none of this.
 *   · THE REVEAL'S CHAPTERS. The group the cover is drawn in is a chapters box (`data-pahina-chapters`): the scroll
 *     reveal watches its CHILDREN, and hides one until it is reached unless it is the first screen. Wrapped, that
 *     child is the cover's cell — so the cell is marked the first screen (never hidden: it holds the cover), and the
 *     two boxes inside it are chapters boxes themselves, so the masthead and the reply row are watched exactly as
 *     they were (both are the first screen too; neither is ever hidden).
 *   · THE RHYTHM. `space-y-12` on the group reaches its own children only: the 3rem between the cover and the reply
 *     row is said on the rest-of-the-group box (`mt-12`), and between that box's children (`space-y-12`); a box with
 *     nothing in it draws nothing (`empty:hidden`, as a group does).
 * Measured in a browser on the fixture page, wrapped against today's (`scripts/scrub-browser-check.mjs` 16).
 */
/** 📜 The one page's Home mark (owner 2026-10-15): the first thing after the cover, kept out of the `space-y-*`
 *  rhythm of the group it ends. Its height and where a jump to it stops are NOT said here: `[data-home-after-cover]`
 *  in globals.css lands it 2 px past the cover's edge, so the bars stay, and under the pinned top bar makes it tall
 *  enough that what follows the cover starts 8 px clear of the bar (a `scroll-mt-*` or `h-*` here would fight that rule). */
const ONE_PAGE_HOME_MARK = '!mt-0';

const GUEST_COVER_BOXES: HubCoverHoldBoxes = {
  cell: { 'data-pahina-first-screen': '' },
  cover: { 'data-pahina-chapters': '' },
  rest: { 'data-pahina-chapters': '', className: 'mt-12 space-y-12 empty:hidden' },
};
/**
 * 🎬 …AND THE STRANGER'S TREE, whose two mastheads stand in two different places:
 *   · THE PHOTO COVER is a child of the page's first group — a chapters box with no rhythm of its own. The same
 *     chapter marks as the guest tree's; nothing after the cover in that group, so the rest box draws nothing.
 *   · THE TEXT-ONLY COVER is inside the marked first-screen wrapper (`space-y-6`), which is itself the chapter: no
 *     chapter mark is needed, only that wrapper's 1.5rem — on the rest box and between its children.
 */
const STRANGER_PHOTO_COVER_BOXES: HubCoverHoldBoxes = {
  cell: { 'data-pahina-first-screen': '' },
  cover: { 'data-pahina-chapters': '' },
  rest: { 'data-pahina-chapters': '', className: 'empty:hidden' },
};
const STRANGER_TEXT_COVER_BOXES: HubCoverHoldBoxes = { rest: { className: 'mt-6 space-y-6 empty:hidden' } };
/**
 * …and when the DOOR is the first thing after that cover (no "Get tickets" before it). The door's row draws no box
 * of its own (`.sn-door-row`, `display: contents`), and the door takes its top margin from "something stands before
 * my row" (`globals.css`: `:not([hidden]) ~ .sn-door-row > :first-child`) — a margin the first-screen fit closes up
 * on a short phone (`--fs-air`). Inside the rest box nothing stands before the row, so the rest box says that same
 * margin, by the same number: the fit still closes it, and the wrapped page is still the page.
 */
const STRANGER_TEXT_COVER_BOXES_DOOR_FIRST: HubCoverHoldBoxes = {
  rest: { className: 'mt-[calc(0.75rem+0.75rem*var(--fs-air,1))] space-y-6 empty:hidden' },
};

type SiteBodyProps = {
  event: EventRow;
  /** WHO is looking — the discriminated per-tier delta. Anonymous carries the
   *  reason variants + public event-day chrome inputs; guest carries the full
   *  guest context. See _lib/site-identity.ts. */
  identity: SiteIdentity;
  // The couple's resolved mark (resolveMonogram) — feeds both heroes so the
  // highest-traffic shared-link open shows the SAME mark as the signed-in
  // guest hero (owner 2026-06-22 animated-logo rollout).
  monogram: MonogramConfig;
  // The chosen Motion Library signature when the event owns the paid
  // ANIMATED_MONOGRAM upgrade, or false → static hero circle. Threaded into
  // the hero monogram + the STD film's monogram beats. Required (every call
  // site passes it) so it can feed HeroMonogram, which needs a non-optional
  // value. Mirrors PrivateLanding's prop.
  animatedMonogram: MonogramMotionKey | false;
  /** The bespoke-mark reveal designed in the studio panel — fed to the STD film. */
  studioAnim: StudioAnim;
  /** Sanitized bespoke monogram SVG (uploaded ?? Cipher) — wins over the
   *  typographic circle in both hero branches when present; also feeds the STD
   *  film's monogram beats. null → text initials. */
  bespokeSvg: string | null;
  dayOfPhase: DayOfPhase;
  /** The host's Papic switch — the gate for the menu's camera slot, on ANY day. */
  hostCameraOpen?: boolean;
  /** 📖 The visitor came by `/{slug}/recap` (`?story=later`): until the story is the page, one plain line says so. */
  storyAsked?: boolean;
  /** 📖 The Day has closed (06:00 the morning after the last day, venue time) — the line stops promising "after the day". */
  storyDayOver?: boolean;
  // Website lifecycle-phase engine (Increment C · flag-dark). When
  // `phasesEnabled` is false (the default), NONE of the phase gating below
  // changes — the page renders exactly as today. `lifecyclePhase` is only
  // consulted when `phasesEnabled` is true. See lib/invitation-widgets.ts.
  phasesEnabled: boolean;
  lifecyclePhase: LifecyclePhase;
  /**
   * 📬 The couple's reply window (owner 2026-10-14, `lib/reply-window.ts`), resolved by the page from the
   * row it holds. Absent = open (every mount written before it, and the Maker's canvas, unchanged).
   * Not open: no door to the reply anywhere on the page, and the Reply card says when — or that they closed.
   */
  replyWindow?: ReplyWindow;
  /** PR4 P1 — render the auto-playing STD film instead of the static section. */
  stdFilm: boolean;
  /** Presigned URL of the couple's NSFW-approved closing video (stdVideoServeUrls
   *  — the verdict must still bind this media, SEC-6),
   *  or null → the gallery beat shows. Resolved once at the top-level page. */
  stdVideoUrl?: string | null;
  /** Poster still of that video — fills the full-screen letterbox bars with a
   *  blurred image, since iOS won't play a 2nd <video> for that backdrop. */
  stdVideoPosterUrl?: string | null;
  /** Auto-filled ceremony + reception venue names (finalized bookings ?? manual
   *  ?? event) + reception city, for the STD film's venue beats. */
  stdVenues?: StdVenues;
  // Presigned GET URL for the host's uploaded hero photo, or null when the
  // monogram-only fallback should render. See displayUrlForStoredAsset() in
  // lib/uploads.ts — caller resolves once at the top-level page so every
  // identity tier shares the result.
  heroPhotoUrl?: string | null;
  // Hero video + background music chrome (Increment B). Presigned URLs (or
  // null). Video replaces the still hero; music mounts the tap-to-play player.
  heroVideoUrl?: string | null;
  bgMusicUrl?: string | null;
  /** Whether the couple owns the Cinematic Reveal (STD_PREMIUM_OPENINGS) — gates
   *  the Save-the-Date film's own media beats (music, video, photos). */
  ownsStdReveal: boolean;
  // Presigned GET URLs for the couple's "Our photos" gallery (Increment A.4),
  // in display order. Resolved once at the top-level page; empty → the
  // OurPhotosWidget hides itself. Couple-curated, no PII → safe for anonymous.
  ourPhotoUrls: string[];
  // Widget visibility registry from migration 20260607030000. Drives which
  // widgets render + in what order. The guest tree renders always-on widgets
  // in fixed positions per the editor contract + hideable widgets in
  // display_order after RSVP; the anonymous tree renders only the
  // PUBLIC_WIDGET_ALLOWLIST types (see lib/site-body-plan.ts).
  widgets: readonly InvitationWidgetRow[];
  // Public schedule rows (host-marked-public only — safe for anonymous
  // visitors). Hoisted to the page level 2026-05-23 so both identity tiers
  // can render the Schedule widget.
  scheduleBlocks: ScheduleBlockRow[];
  /** 📋 TRUE when the program's read FAILED (#8907 review 1): say so where the program stands, never an empty day. */
  scheduleUnreadable?: boolean;
  /**
   * ✉ GUESTS AND RSVP BY CHAPTER (owner 2026-11-01, plan §3 · §11c, Step 5). The invitation's chapters (`null` = the
   * read failed or none were read — the page then draws the reply and Details › Schedule as before), this guest's own
   * answers per chapter, and the names of chapters they said yes to that left the invitation.
   */
  invitationChapters?: readonly InvitationChapter[] | null;
  chapterReplies?: readonly StoredChapterReply[] | null;
  removedChapterLabels?: ReadonlyMap<string, string>;
  /** Spatial backdrop node (or null) — rendered by InvitationShell behind the page. */
  backdrop?: React.ReactNode;
  /** Live Photo Wall mirror — non-null only during the live window when the event owns LIVE_WALL. */
  liveWall?: LiveWallData | null;
  /**
   * LAU-33 · TRUE when the wall read was attempted and failed. Distinct from
   * `liveWall == null`, which also means "not owned" and "mirror off" — those
   * three were one value, so a failure rendered as a setting.
   */
  liveWallUnreadable?: boolean;
  /** Panood Watch-Live — non-null only during the live window when a watch URL is staged (single-cam Panood live is free for every host). */
  watchLive?: WatchLiveData | null;
  /** 📺 TRUE when the stream's read FAILED — said where the player would stand, never drawn as "no broadcast". */
  watchLiveUnreadable?: boolean;
  /** Has the couple staged a broadcast worth ANNOUNCING before the day? The
   *  player above is live-window-only; this is the one fact the "we'll be
   *  streaming" notice needs, and the loader reads it in every phase that
   *  notice can appear in. */
  broadcastPlanned?: boolean;
  /** Facts for the two non-slot guest doorways (the 3D room · the money gift),
   *  each read the way the DESTINATION reads it. Absent → both doors stay shut,
   *  which is the honest default for a caller that did not resolve them. */
  doorwayFacts?: DoorwayFacts | null;
  /** 🎁 The gift page's own reader (`loadGiftPage`), handed in by the page that holds the request (it reads the
   *  reader's invitation and sign-in, as `/pabuya` does). Called only where Welcome draws E-Gifts. Absent → the
   *  E-Gifts door, as before (a caller with no request — the test fixtures — draws the door). */
  giftPageReader?: ((event: GiftPageEvent) => Promise<GiftPageContent>) | null;
  /** 🍽 The day's menu reader (`loadGuestMenu`), handed in by the page like `giftPageReader`. Called only for a guest
   *  on The Day whose couple has not hidden the menu there. Absent → no menu section (the test fixtures hand their own). */
  menuReader?: ((eventId: string) => Promise<MenuMoment[] | 'failed'>) | null;
  /** 💬 Who a guest's "Message the coordinator" reaches (`guest_day_message_goes_to`), handed in by the page like
   *  `menuReader`. Called only for a guest on The Day. Absent or null → no message door. */
  dayMessageReader?: ((eventId: string) => Promise<DayMessageTo | null>) | null;
  /** Paid COUPLE_WEBSITE_PRO perk — drop the "Powered by Setnayan" footer
   *  watermark when the event owns the active upgrade. Resolved once at the
   *  top-level page (eventCoupleWebsiteProActive). */
  proWatermarkHidden: boolean;
  /** 🏷 The event plan's Setnayan mark (`eventSetnayanMark`, Build 6 Lane L): Free = the watermark · Event Plus = one
   *  quiet "Made with Setnayan" · Event Pro = none. Absent → read from `proWatermarkHidden` as before. */
  setnayanMark?: SetnayanMark | null;
  /** 💎 The Event Pro PARTS the event holds (owner 2026-10-22, part by part) — Decorations are Style's, Scrub and
   *  Auto-scroll are Motion's. Absent: every part while the footer is off (Full Pro), none otherwise — the old meaning. */
  hubParts?: readonly HubPartId[];
  /** 🖼 THE MAKER'S CANVAS — TRUE only when the page resolved `?editor=1` AND
   *  server-verified host membership (page.tsx). Two jobs, both one-way:
   *  it mounts the click-to-edit bridge, and it HIDES every piece of app and
   *  host chrome so the canvas is only the page (owner 2026-09-25: *"editing
   *  should only be the page"*) — see `the-maker-canvas-is-only-the-page.test.ts`.
   *  FALSE for every guest/anonymous visitor (and absent → false), so their
   *  HTML is unchanged byte-for-byte. It never reveals anything. */
  isEditorCanvas?: boolean;
  /**
   * 💾 POST EVENT'S DRAFTED SCENES — the host's draft of the story's order,
   * switches and each scene's look (`HubDraft.editorial`), laid over the story
   * ONLY in the host's preview. Null / absent for every guest, so their HTML is
   * unchanged.
   */
  editorialDraft?: PostEventDraft | null;
  /** The click-to-edit bridge — the Maker's iframe (`?editor=1`) only, never
   *  the "Preview the whole stage" tab. Implies `isEditorCanvas`. */
  editorBridge?: boolean;
  /** 🖼 The Maker's "Guest bars" switch (owner 2026-09-25: *"add a switch to
   *  show or hide"*). In the canvas, TRUE brings back the GUEST header and the
   *  guest tab bar so the couple can check nothing sits under them. Host chrome
   *  (the Host controls bar, "Manage", the Live hub pill) never returns. Inert
   *  outside the canvas. */
  canvasGuestBars?: boolean;
  /** 🧭 The Maker's Stages canvas draws each tab as its own page (`hubTabsOn`'s one canvas exception). */
  stagesTabs?: boolean;
  /** 🎟 "Get tickets" — `publicTicketUrl(...)` (lib/ticket-url.ts): the
   *  organizer's own ticket page, or null unless the event is Public. */
  ticketUrl?: string | null;
  /** 🖼 The Maker's made-once Hero page (`?only=hero`) — draw that ONE scene.
   *  Resolved by `canvasOnlyScene`, which is null off the host canvas. */
  canvasOnly?: CanvasOnlyScene | null;
  /** 🖼 A style's true miniature (`?style=<type>:<id>`, `canvasStylePreview`) — the
   *  page drawn with that one scene or part in that style. Null off the host canvas.
   *  Like a theme tile, it never mounts the click-to-edit bridge. */
  stylePreview?: CanvasStylePreview | null;
  /** 🎨 A theme TILE on the Maker's Details page (`canvasTriedTheme`): drawn as
   *  the canvas, but the click-to-edit bridge is NEVER mounted — the tile's
   *  parent is the Maker, which would hear its `ready` / `edit` as the canvas's
   *  (`browsing-themes-never-moves-the-canvas.test.ts`). */
  themeTile?: boolean;
  /** ↩ "Back to the Maker" — the Maker's address, or null. Non-null ONLY for a
   *  verified host's "Preview the whole stage" tab (`previewWayBackHref`,
   *  `_lib/editor-canvas.ts`); null for every guest, the canvas and its tiles. */
  makerWayBack?: string | null;
  /** OWNER LAYER · FOUNDATION (2026-07-26). Non-null ONLY when the page
   *  server-verified this viewer's host membership of THIS event via
   *  `loadHostMembership` (see the owner-layer block in page.tsx). It travels
   *  BESIDE `identity`, never on it — neither identity tier may carry owner
   *  keys (compile-time assertion in _lib/site-identity.ts).
   *
   *  DELIBERATELY NOT CONSUMED YET. This PR is the gate + its firewall only;
   *  nothing here reads it, so the rendered tree is byte-identical for every
   *  visitor including the owner. The PR that mounts owner controls consumes
   *  it — and must keep the gate here on the server, never by hiding UI. */
  ownerCapability?: OwnerCapability | null;
  /** 🪪 The one plain line when this browser holds an invitation that is not the signed-in viewer's
   *  (`held-pass-line.tsx`, owner bug 2026-10-19). Drawn under the cover on the host's / a signed-in stranger's page;
   *  the guest tree draws it in Me (page.tsx). Null for everyone else. */
  heldPassSlot?: React.ReactNode;
  /** 🚪 "Leave this event" (owner 3 Dec 2026) — the third pill at the foot of Me, after "Sign out of this invitation".
   *  page.tsx draws it only for a signed-in member holding this seat who is not a host, before the day
   *  (`leaveIsOffered`). Null for everyone else. */
  leaveSlot?: React.ReactNode;
  /** 🚪 A SIGNED-IN guest on this list (their account holds this seat): their first name, for "Not [name]? Switch
   *  account" under the cover's button (owner 2026-11-03, `NotYouSwitch account`). Null for everyone else. */
  switchAccountName?: string | null;
  /** 🪪 The HOST's own guest row (the groom, a co-host who is also a sponsor) — the only id a host's page marks
   *  "You" in the entourage (owner ruling 2026-10-19 (a)). Null for everyone else, and never on the canvas. */
  hostOwnGuestId?: string | null;
  /** 🗳 The HOST's own row's reply status ('pending' · 'attending' · 'declined' …) — the host's Reply card reads it and
   *  opens the reply page AS that row (owner bug 2026-10-24). Null: the host has no live row here — the card asks, and the reply page tells them they are not on the list. */
  hostOwnRsvp?: RsvpStatus | null;
  /** A booked supplier's server-verified grant; drives the doorway strip. */
  /** Stories about THIS day, for the people of this day. Empty for anybody the
   *  event does not recognise — the page never decides that itself. */
  chaptersOnThisDay?: ChapterOnThisDay[];
  /** The entourage, already grouped and ordered by `lib/entourage.ts`. */
  entourage?: EntourageGroup[];
  /** 👪 The parents' names of a christening, for its own people (`loadParentNames`); they share the entourage's on/off. */
  parentNames?: ParentNames | null;
  vendorCapability?: VendorCapability | null;
  /** THE SUPPLIER'S DESK — built only on the day, only for a booked supplier,
   *  and only from reads made under that supplier's OWN session. Null on every
   *  other day and for everybody else, in which case the doorway stays the
   *  link-out it has always been. Resolved on the page, never here: this
   *  component takes an admin client and must not become the thing that reads a
   *  celebration's private cues with it. */
  supplierDesk?: SupplierDeskModel | null;
  /** Whether a booked act can read song requests on this event (and whether
   *  they have paused). Loaded only for this event's own guest in the live
   *  window; null everywhere else, which renders no card. See
   *  lib/guest-song-request.ts. */
  songRequestDoor?: SongRequestDoor;
  /**
   * 📱 EACH TAB ITS OWN PAGE (owner 2026-09-30) — the address's `?tab=`, raw.
   * On the Invitation and The Day the page draws every tab's content once and
   * shows this one (`_lib/hub-tabs.ts`); an unknown or absent value is the first
   * tab. Inert on every page that is still one scroll.
   */
  activeTab?: string | null;
  /** 📸 Back from the Papic camera, the shots that landed this visit (`addedShots`), or null. */
  shotsAdded?: number | null;
  /**
   * 👤 THE GUEST'S ME, handed in by page.tsx when the page is tabs — the same
   * section GuestHubBar draws below the page otherwise (`GuestMeSection`). On a
   * tabbed page it is a tab like the others, so it sits INSIDE the page's column
   * rather than under its closing footer. Null everywhere else.
   *
   * ✉ A FUNCTION when page.tsx needs the page's answer to "does Me lead with
   * the reply?" (`meLeadsWithReply`) — the reply sheet's gate is the plan this
   * body resolves, so the body asks once and hands the answer down rather than
   * page.tsx re-deriving the plan.
   */
  meSection?: React.ReactNode | ((me: { replyHref: string | null; inMe?: boolean; replyOwed?: boolean }) => React.ReactNode);
  /** 🪪 Me's FIRST offer, under the greeting — "Keep this invitation" (`MeKeepInvitation`, owner 2026-10-24), handed
   *  in by page.tsx, which holds the account's facts. Null: nothing (the sample, the canvas, a host viewing as a guest). */
  meSave?: React.ReactNode;
  /**
   * 👁 SEE AS ▾ (PR-10, owner 2026-10-04) — the Maker's canvas drawn as a SAMPLE
   * viewer (page.tsx `resolveSampleViewer`, verified host + `?editor=1` only):
   * the guest tree for a sample guest who hasn't replied / replied Yes /
   * declined, or the stranger's page with its door for Signed out. Null
   * everywhere else — every real guest's and stranger's bytes are unchanged.
   * While set, `SampleViewerInert` swallows every submit and press, and Me is
   * drawn on the canvas (`meSection`).
   */
  sampleViewer?: SeeAs | null;
  /** 👤 The named companions on this guest's own seats ("Coming with you") — page.tsx's `yourGuestsFor` read. */
  comingWith?: readonly string[];
};

export async function SiteBody({
  event: eventIn,
  identity,
  monogram,
  animatedMonogram,
  studioAnim,
  bespokeSvg,
  dayOfPhase,
  hostCameraOpen = false,
  storyAsked = false,
  storyDayOver = false,
  songRequestDoor = null,
  phasesEnabled,
  lifecyclePhase,
  replyWindow: repliesWindow = OPEN_REPLY_WINDOW,
  stdFilm,
  stdVideoUrl,
  stdVideoPosterUrl,
  stdVenues,
  heroPhotoUrl,
  heroVideoUrl,
  bgMusicUrl,
  ownsStdReveal,
  ourPhotoUrls,
  widgets: widgetsIn,
  scheduleBlocks,
  scheduleUnreadable = false,
  invitationChapters = null,
  chapterReplies = null,
  removedChapterLabels,
  backdrop,
  liveWall,
  liveWallUnreadable = false,
  watchLive,
  watchLiveUnreadable = false,
  broadcastPlanned = false,
  doorwayFacts = null,
  giftPageReader = null,
  menuReader = null,
  dayMessageReader = null,
  proWatermarkHidden,
  setnayanMark = null,
  hubParts,
  isEditorCanvas = false,
  editorialDraft = null,
  editorBridge = false,
  canvasGuestBars = false,
  stagesTabs = false,
  ticketUrl = null,
  canvasOnly = null,
  stylePreview = null,
  themeTile: themeTileIn = false,
  makerWayBack = null,
  ownerCapability = null,
  heldPassSlot = null,
  leaveSlot = null,
  switchAccountName = null,
  hostOwnGuestId = null,
  hostOwnRsvp = null,
  vendorCapability = null,
  supplierDesk = null,
  chaptersOnThisDay = [],
  entourage = [],
  parentNames = null,
  activeTab = null,
  shotsAdded = null,
  meSection = null,
  meSave = null,
  sampleViewer = null,
  comingWith = [],
}: SiteBodyProps) {
  /* 🖼 A style's true miniature lays its one style over the rows (`_lib/style-preview.ts`);
     for every guest `stylePreview` is null and both come back exactly as read. */
  const { event, widgets } = withStylePreview(eventIn, widgetsIn, isEditorCanvas ? stylePreview : null);
  /* 🖼 A miniature is drawn like a theme tile: its parent is the Maker, so it never mounts the editor bridge. */
  const themeTile = themeTileIn || Boolean(stylePreview);
  // 👁 THE PARTS THE COUPLE HID ON THIS STAGE ARE WITHHELD AT THE SOURCE (owner 2026-10-10/11, "WHAT GUESTS SEE",
  // pass 2 — `config_json.part_show` on the hero row, `lib/what-guests-see.ts` `partsHiddenOn`). E-Gifts, the
  // Entourage, the seat, Live, the Camera: each is handed to this page as a FACT (a list, a link, a flag), and the
  // body, the Event Bar and the menu all read that one fact — so the fact itself is put in the state the page
  // already knows as "there is none here" (no gift method on · nobody with a role · no table yet · no stream · no
  // camera), and every place that draws from it stands down together. Nothing stored for the stage → `partsOff` is
  // empty and not one value below is touched.
  const partsOff = partsHiddenOn(widgets, lifecyclePhase, phasesEnabled);
  if (partsOff.size > 0) {
    if (partsOff.has('live')) {
      watchLive = null;
      liveWall = null;
      broadcastPlanned = false;
    }
    if (partsOff.has('camera')) hostCameraOpen = false;
    if (partsOff.has('entourage')) [entourage, parentNames] = [[], null];
    if (partsOff.has('gifts') && doorwayFacts) doorwayFacts = { ...doorwayFacts, enabledEgiftCount: 0 };
    // …and the seat finder's own door (the link in the body, the room walk in the menu) reads `seatingPublished`.
    if (partsOff.has('seat') && doorwayFacts) doorwayFacts = { ...doorwayFacts, seatingPublished: false };
    if (identity.kind === 'guest') {
      identity = {
        ...identity,
        ...(partsOff.has('seat') ? { seatMap: null, seatPassActive: false, guestHubData: { ...identity.guestHubData, tableLabel: null, seatUnreadable: false, seatsOpen: false } } : {}),
        ...(partsOff.has('camera') ? { papicGuest: null } : {}),
      };
    } else if (partsOff.has('camera') || partsOff.has('live')) {
      identity = {
        ...identity,
        ...(partsOff.has('camera') ? { publicCandidCameraActive: false } : {}),
        ...(partsOff.has('live') ? { publicAlbumHref: null } : {}),
      };
    }
  }
  // 🪑 After The Day has closed (the one clock's instant: 06:00 the morning after the last day, at the venue, so never
  // at midnight while the event still runs) "Find your seat" leads to "No table was set for you" — it is not offered.
  // The Maker's canvas keeps it, so the part can still be edited.
  const seatFinderOver = storyDayOver && !isEditorCanvas;
  // 🎨 SECTION BACKGROUNDS — signed ONCE for the whole page.
  // Every arranged section's `config_json.canvas.media` is an `r2://` ref, held
  // to the public bucket by `siteMediaServeRef` on the way in. They are
  // collected, deduped and signed in a single parallel pass here and handed to
  // both widget dispatchers. A frame that signed its own would make one AWS
  // round trip per section — the failure `displayUrlForStoredAsset` warns list
  // surfaces about by name.
  // ⛔ A ref that fails to sign is simply ABSENT from this map, and the frame
  // then draws the section with no background rather than an empty dark plate
  // waiting for a picture that is not coming.
  //
  // 🪤 LINE COMMENTS, NOT A BLOCK COMMENT, AND THAT IS NOT A STYLE CHOICE.
  // This sits immediately after the function's opening brace. A block comment
  // in that position is byte-identical to the opening of a JSX comment, and
  // `the-wake-never-celebrates.test.ts` strips those with a regex that then
  // runs on to the next closer anywhere in the file. Measured 2026-09-23: it
  // swallowed 7,500 characters of real code, including the tone literals on
  // line 873, and the guard reported that this file had "lost the celebratory
  // arm" — true of what it could see, false of the file.
  //
  // ⚠ The first fix said so IN A BLOCK COMMENT and reproduced the bug, because
  // writing the offending two-character pair is enough to trip the same regex.
  // Hence the prose: never open a brace body with a block comment here, and
  // never spell the sequence out when explaining why.
  /* ✈ MAGIC MOVE — READ ONCE, HERE, FOR BOTH ENDS.
     The shell owns the berth in the sticky header; `EditorialContent` owns the
     mark that flies into it, and the two are hundreds of lines apart in this
     one function. Two separate reads of one column is two chances for one end
     to be armed and the other not — and both failures are quiet: a traveller
     with no berth gives up and writes a console line, a berth with no traveller
     is a gap in the header nobody can explain.
     🪤 IT ALSO HAS TO BE DECLARED ABOVE ITS FIRST USE, not beside the shell it
     reads most obviously for. `const` is not hoisted, and the editorial call
     sits ~1,500 lines earlier — a declaration next to `<InvitationShell>` looks
     right and throws a ReferenceError on every render.
     ⛔ Sanitized, never repaired: a value this product did not write came from
     somewhere else, and a guess at what it meant would put motion on a wedding
     page nobody asked for. Cast inline like `site_font_key` — the PostgREST row
     type does not declare the column. */
  const magicTraveller = sanitizeMagicTraveller(
    (event as { site_magic_traveller?: unknown }).site_magic_traveller,
  );
  // 🏷 THE COUPLE'S WORDS FOR ROLES (owner 2026-09-30 — Bridesmaid → "Bride's
  // Crew"). Read once per request (cached loader), graceful: an unreadable
  // value is the usual words. Handed to every widget that names a reader's role.
  // 🪑👗 …and, for a guest, their own saved seat look (`guests.seat_look`) for Me's "Choose your look" — read beside the
  // role names (started first, so the two run together). Its own query (`fetchSeatLooks`): a refusal only means their role's default look.
  const seatLooksRead =
    SEAT_MANNEQUIN_READY && identity.kind === 'guest' ? fetchSeatLooks(createAdminClient(), event.event_id, identity.guest.guest_id) : null;
  const roleNames = await loadEventRoleNames(createAdminClient(), event.event_id);
  const savedSeatLooks = seatLooksRead ? await seatLooksRead : null;
  // 🔤 THE EVENT'S NAME STYLE (owner 2026-09-30) — the Place card prints the
  // guest's name in it. Read only where a guest's own page is drawn (the one
  // tree with a Place card); graceful: unreadable is Full.
  const eventNameStyle =
    identity.kind === 'anonymous' ? DEFAULT_NAME_STYLE : await loadEventNameStyle(createAdminClient(), event.event_id);
  // ⚙ WHAT DO YOU WANT TO ASK YOUR GUESTS? (owner 2026-09-25, Event Hub Maker
  // Details panel) — read once here for both mounts below (the reply card and
  // the song-request card). An absent key is ON, so an event that never opens
  // the panel renders byte-identically to before this existed.
  const rsvpAsk = resolveRsvpAsk(event.rsvp_ask_config);
  // 🖼 The reply sheet's picture lines, signed once (a file that is gone is not drawn — `signRsvpPictures`).
  const rsvpPictures = await signRsvpPictures(event.rsvp_ask_config);
  // The Love Story's photos (Event Pro) ride the SAME one signing pass as
  // the section backgrounds — one Promise.all per page, one allow-list.
  const canvasMediaRefs = [
    ...new Set([
      ...hubCanvasMediaRefs(widgets),
      ...loveStoryMediaRefs(event.love_story),
      // 🎞 A template slot's clip that may not play shows the hero photo instead.
      ...hubSlotClipStillRefs(widgets, siteMediaServeRef(event.landing_page_hero_image_url)),
    ]),
  ];
  const canvasMediaUrls: Record<string, string> = {};
  if (canvasMediaRefs.length > 0) {
    await Promise.all(
      canvasMediaRefs.map(async (ref) => {
        // 🔒 HELD AT THE SIGNER TOO, not only on the way in. `hubMediaRef`
        // already refused everything but the public bucket when the ref was
        // stored, and `every-render-read-is-pinned.test.ts` requires the check
        // to be visible HERE as well — because the next person to add a call
        // beside this one will copy what they see, and a stored value can
        // always predate a rule. One allow-list, asked twice.
        // (Line comments for the same reason given above: this opens a brace
        //  body, where a block comment is indistinguishable from a JSX one.)
        const url = await displayUrlForStoredAsset(siteMediaServeRef(ref));
        if (url) canvasMediaUrls[ref] = url;
      }),
    );
  }

  // 🔤 The live theme, for the scenes' readable ink over their own grounds
  // (free — `lib/scene-legibility.ts`). Its one I/O, the Pro gate, is
  // `cache()`d, so the shell's own call further down costs nothing extra.
  const sceneTheme = (await resolveHubTheme(event)).theme;

  /*
    🕯 THE ART KIT'S ACCENTS (owner 2026-10-16, DECISION_LOG "APPROVED — THE VINTAGE ART KIT" and "AN ACCENT BELONGS TO
    ITS SCENE AND IS ADDED FROM THAT SCENE'S STYLE") — decided ONCE here and handed to each fixed place
    (`lib/art-kits.ts` · `kit-piece.tsx`): each scene's Accent pick (`style_preferences.scene_accents`, draft-overlaid
    on the host's canvas) or the look's default; the look's own seal, flourish and divider when the RESOLVED theme brings
    a kit; and, while `ART_KIT_IS_PRO`, only with the event's Event Pro as the viewer is shown it
    (`proWatermarkHidden` — `websiteProActiveFor`, an internal host included) or on the host's own Maker canvas, where a
    Pro look is tried free. Null → every mount draws nothing: the page byte for byte as before.
  */
  const holdsPart = (part: HubPartId) => (hubParts ? hubParts.includes(part) : proWatermarkHidden);
  /* 💎 Decorations are the Style part's (gate 16); Scrub and Auto-scroll are Motion's (gate 20) — owner 2026-10-22. */
  const ownsStyle = holdsPart('style');
  const scrubAllowed = holdsPart('motion');
  const artKit = artKitView({ theme: sceneTheme, accents: sceneAccentsFromPreferences((event as { style_preferences?: unknown }).style_preferences), ownsPro: ownsStyle, tryOn: isEditorCanvas });
  const kitCover = artKit ? <KitSlot kit={artKit} slot="cover" eager /> : null;

  const hasHeroMedia = Boolean(heroVideoUrl || heroPhotoUrl);

  /**
   * Is the viewer a verified HOST of this event?
   *
   * 🔴 WHY THE BODY NEEDS TO KNOW. A signed-in couple with no guest cookie —
   * the ordinary case, since hosts are never sent an invitation QR — falls
   * through `if (!session) return renderAnonymous(...)` in page.tsx and gets
   * the STRANGER'S body: "This is a Setnayan invitation page. Scan your
   * personal QR or open the link the couple sent you." That sentence is
   * addressed to the couple, about their own wedding, telling them to go and
   * find a link they are the ones who send. (A read-only host strip sat on top
   * of it saying "your event", so the page contradicted itself; the strip went
   * on 2026-10-15 — owner: "Remove it" — and the host's page now looks like a
   * guest's, less the stranger's door.)
   *
   * ⚖ READ-ONLY STAYS READ-ONLY. This changes only what the host is TOLD. Every
   * real control (guest list, seating, budget, schedule, vendors) stays in
   * /dashboard/[eventId] and nothing here links into it. It is the same
   * server-verified capability every host read uses — no new gate. The rule
   * lives in ONE place — `viewerIsEventHost` in _lib/site-identity.ts — rather
   * than being restated here.
   */
  const viewerIsHost = viewerIsEventHost(ownerCapability, event.event_id);

  // 🎞 THE MAIN BACKGROUND (Maker Phase 10) — the hero (or the couple's own
  // clip or photo) laid over the page, on a Pro theme only. Resolved by ONE
  // helper shared with the RSVP page, whose background follows this one (owner
  // 2026-09-28): see `_lib/main-ground-layer.tsx` for the whole rule. The hero
  // row is draft-overlaid for the host's preview like every other canvas.
  const heroRow = widgets.find((w) => w.widget_type === 'hero');
  /* 🧍 How many pairs the page's own hold needs — at most one a scene that Leaves by Scrub (`HubPageHold`). (0 while Scrub shipped dark, to 2026-10-13.) */
  const pageHolds = hubScrubHoldsAtMost(widgets, scrubAllowed);
  /* 🎬 THE COVER AS HAND-OVER ZERO (`hub-scenes.tsx` `HubCoverHold`): is the hero row STORED to leave by Scrub, with a
     Build out to play? The same question a scene is asked, through the same door — were "Scrub out" not offered
     (`lib/scrub-out-offered.ts`, on since 2026-10-13) the answer would be no, on every page. 🔢 NO PAIR IS ADDED FOR IT: the hero row is a row,
     so `pageHolds` above already counts it — one pair for the cover, never two. */
  const coverStoredToLeave = hubCoverLeaves(widgets, scrubAllowed);
  const mainGroundLayer = await mainGroundLayerFor({
    theme: sceneTheme,
    heroConfig: heroRow?.config_json,
    event,
    viewerIsHost,
    signed: canvasMediaUrls,
    // 🎞 A moving background tried in the draft shows on the host's own canvas (verified host only).
    tryOn: isEditorCanvas,
  });
  /* 🎞 THE SAVE THE DATE FILM WEARS THE MAIN BACKGROUND (Look restudy row 6, owner-approved 2026-10-08: *"Save the
     date should adapt to the main background as well. we stay 1 design for all."*) — the picture the page wears
     (`mainGroundStillFor`, the same resolution as the layer above, draft-overlaid for the host), else the page
     colour; the couple's Readability kept. Resolved only when the film is drawn. */
  const filmGround = stdFilm
    ? stdFilmOnMain({
        still: await mainGroundStillFor({
          theme: sceneTheme,
          heroConfig: heroRow?.config_json,
          event,
          viewerIsHost,
          signed: canvasMediaUrls,
          tryOn: isEditorCanvas,
        }),
        pageColour: (() => {
          const bg = parseSiteBackground(event.site_bg_color);
          return bg ? (bg.kind === 'plain' ? bg.hex : bg.ombre.base) : themeColours(sceneTheme, event.role_palette).colours.canvas;
        })(),
        legibility: stdFollowLegibility(event.std_background),
      })
    : null;
  // 🖼 The guest's own bars (header + tab bar): everywhere but the Maker's
  // canvas, and in the canvas only when its "Guest bars" switch is on. In the
  // canvas they are drawn as a GUEST sees them — the host's "Manage" slot is
  // editor noise, not something a guest could ever sit under.
  //
  // 🎬 "PREVIEW THE WHOLE STAGE" IS THE WHOLE GUEST EXPERIENCE (owner
  // 2026-09-26, verbatim: *"guest bars should only show on the slide and not
  // the actual whole stage openning. that role is for the preview stage"*).
  // Two host doors, two jobs:
  //   · the Maker's canvas (`?editor=1`, `isMakerCanvas`) is the scenes, one
  //     after another, to edit — no opening, no film takeover; its "Guest
  //     bars" switch frames whichever slide is in view;
  //   · the preview tab (`?preview=draft`, `isStagePreview`) plays the stage as
  //     a guest meets it — opening, film, hand-over and the guest's bars.
  const isMakerCanvas = isEditorCanvas && editorBridge;
  const isStagePreview = isEditorCanvas && !editorBridge;
  const showGuestBars = !isEditorCanvas || canvasGuestBars || isStagePreview;

  // 🧭 THE NAVIGATOR'S HANDLES — in the Maker's canvas only. A hidden, empty
  // marker sits immediately BEFORE each section the navigator lists
  // (`lib/maker-scene-list.ts` keys: `f:hero`, `w:<widget_type>`, …), so the
  // bridge can scroll to a section and tell the Maker which one was tapped
  // without any section growing editor attributes. `hidden` keeps it out of
  // the `space-y` rhythm and out of layout; for every guest it is not rendered.
  const makerMark = (key: string) =>
    isEditorCanvas && editorBridge ? <span hidden data-maker-section={key} /> : null;
  // 🧱 A FIXED BLOCK'S OWN LOOK (`lib/block-looks.ts`: how the March, The details, E-Gifts and Happening now move).
  // The rules address a block from a hidden mark standing right BEFORE it — never an attribute on the block, so
  // whichever arrangement it is drawn in is the one found. A guest is served the mark ONLY for a block that has a
  // look (a page with none is byte-identical to before); the Maker's canvas has every mark, so a look picked there
  // has something to land on. `hidden`: out of layout and out of the `space-y` rhythm, like the marker above.
  const blockLooks = readBlockLooks((event as { style_preferences?: unknown }).style_preferences);
  /** 📺 THE STREAM COULD NOT BE READ (#8907 review 1) — said where the player stands, on the day only, with a Reload
   *  that re-runs the page's reads and keeps the viewer where they are. Never drawn as "no broadcast". */
  const streamUnreadableNote =
    watchLiveUnreadable && !watchLive && dayOfPhase === 'live' ? (
      <p data-stream-unreadable="" className="flex flex-wrap items-center justify-center gap-x-2 rounded-2xl bg-ink/5 px-4 py-3 text-center text-sn-lg text-ink/70">
        <span>{WATCH_LIVE_UNREADABLE_LINE}</span>
        <SeatReloadButton />
      </p>
    ) : null;
  const blockMark = (block: BlockLookBlock) => (isEditorCanvas || blockLooks[block] ? <span hidden {...{ [BLOCK_MARK_ATTR]: block }} /> : null);
  const blockCss = blockLooksCss(blockLooks);
  /** E-Gifts is drawn by the welcome block, which takes its marker as a prop: the gifts' own mark rides there. */
  const giftsBlockMark = (key: string) => (key === 'f:gifts' ? blockMark('gifts') : null);
  /** 🪑 A day's part whose REAL block takes a look (Your seat): the canvas's SAMPLE of it stands behind the same mark,
   *  so the look picked in the Maker is drawn there by the very rules that draw it for a guest. */
  const sampleBlockMark = (key: string) => {
    const block = blockOfCanvas(key);
    return block ? blockMark(block) : null;
  };
  /** 🎫 …and a guest-link scene whose real block takes one (the Digital pass): the block's mark, then the Maker's own
   *  marker, which stays right next to the sample. The greeting and the reply have no block: the marker alone. */
  const guestSceneMark = (key: string) => (
    <>
      {sampleBlockMark(key)}
      {makerMark(key)}
    </>
  );
  // 🔤 The hero's parts in the couple's own font · colour · size · animation
  // (`lib/element-style.ts`, on the hero row's canvas), and — in the Maker's
  // canvas only — the `data-el` keys that tell the Maker which part was tapped.
  // 🎴 …and which of the four designs arranges them (`lib/hero-design.ts`, on
  // the same canvas) — every masthead mount below spreads this ONE object, so
  // the design and the edits can never reach one mount and not another.
  // 🪞 `heroCanvasOf` is the ONE hero-canvas read the loading screen shares
  // (`_lib/hero-design-of.ts`), so the skeleton loads in this same design.
  const heroCanvas = heroCanvasOf(widgets);
  const heroElements = {
    /* 🎬 THE COVER'S ONE ENTRANCE, resolved here onto every word with no Build in of its own (owner-approved
       2026-10-16, `lib/cover-entrance.ts`) — a word's own Build in wins; nothing stored: the elements as they are. */
    elements: resolveCoverEntrance(heroCanvas.entrance, heroCanvas.elements),
    still: coverEntranceIsStill(heroCanvas.entrance),
    stampElements: isMakerCanvas,
    design: heroDesignOf(heroCanvas),
    /* 🎨 The hero parts' own styles — set below, once the page's stage is known. */
    looks: null as Partial<Record<keyof typeof HERO_PART_LOOK, string>> | null,
    /* 🖼 The Cover Scene's background (owner-approved 2026-10-15) — nothing stored: The theme's own, as before. */
    /* 🔏 …its files signed on the Main background's own host, never the `r2.dev` one (`signCoverSceneMedia`). */
    ground: coverSceneLayer(heroCanvas.ground, { heroPhotoUrl: heroPhotoUrl ?? null, signed: await signCoverSceneMedia(heroCanvas.ground) }),
  };
  /* ✍ Does any scene carry a run (one letter, one word in its own look)? Only
     then is the small script that lays them mounted (`HubSceneRuns`) — the
     same test `HubCanvasFrame` puts the runs on the page by. */
  const sceneRunsOnPage = widgets.some(
    (w) =>
      !HUB_ELEMENT_EXCLUDED_WIDGETS.includes(w.widget_type) &&
      hubSceneRunsAttr(sanitizeHubCanvas(w.config_json).elements) !== null,
  );

  /*
    WHO IS ASKING — resolved ONCE, here, from the same facts this page already
    established for its lock screen and its host body.

    ⚠ IT USED TO BE BUILT AT THE `<EditorialContent>` CALL, AND ONE READER GOT
    THERE FIRST. The gallery-anchor probe below asks the story loader how many
    photos an edition has, ~120 lines earlier, and that answer decides whether a
    **Gallery tab appears in the menu** — so a stranger before publish was told
    the guests had been shooting by a tab that only exists when they have. The
    photos were correctly withheld and the SHAPE of them was not, which is the
    exact finding this build closes. One viewer, resolved before its first
    reader, is what stops a second reader appearing above the definition again.
  */
  const storyViewer = {
    isHost: viewerIsHost,
    // ⚖ THROUGH THE ONE SHARED RULE (`_lib/belongs-to-this-event.ts`), because
    // the print keepsake at /{slug}/print asks the same question and once
    // answered it with a hardcoded `true`.
    belongsToEvent: belongsToThisEvent({
      holdsGuestPass: identity.kind === 'guest',
      isBookedSupplier: vendorCapability !== null,
    }),
  };

  // Open-browse PR7 — per-widget content presence for the shared hasContent()
  // predicate. Only consulted when `event.website_open_browse` is TRUE; a
  // widget the couple kept visible but that has no content this event is
  // dropped from the widened list so the menu never points at an empty
  // section. Unmapped types fail OPEN (assumed present). Byte-inert on the
  // flag-off path (resolveSiteBodyPlan ignores `content` when openBrowse=false).
  // 🏛💒 WHERE, ONCE (2026-09-27 · lib/event-venues.ts). Every line below that
  // names the venue reads it from here, so the greeting, the masthead, the
  // keepsake, the checklist and the calendar cannot name different places. All
  // three read the already-withheld `event` — never an address the viewer may
  // not have yet.
  const venueLine = venueNamesLine(event);
  const firstPlace = firstVenue(event);
  const receptionPlace = receptionVenue(event);
  const openBrowseContent = {
    schedule: scheduleBlocks.length > 0,
    venue_map: hasVenueContent(event),
    our_love_story: loveStoryScenes(event.love_story).length > 0,
    our_photos: ourPhotoUrls.length > 0,
    // 🔗 Bound to Details — a scene's own version counts too (`lib/details-bound.ts`).
    special_message: Boolean(
      sceneBoundTextOf(
        'message',
        widgets.find((w) => w.widget_type === 'special_message')?.config_json,
        event.special_message,
      ).text,
    ),
    what_to_bring: Boolean(event.what_to_bring),
    countdown: Boolean(knownEventDay(event.event_date, event.event_date_precision)),
    // The couple's own sections: their words are on their own rows, not on the
    // event. A slot that exists but is empty is dropped from the widened list;
    // one that was never added contributes no key, and `hasContent` fails open.
    ...Object.fromEntries(
      widgets
        .filter((w) => isCustomSectionType(w.widget_type))
        .map((w) => [w.widget_type, customSectionHasContent(w.config_json)]),
    ),
  };

  // THE phase spine — computed once, consumed by every gate below. See
  // lib/site-body-plan.ts for the verbatim old-condition mapping. `openBrowse`
  // (DEFAULT FALSE per-event) flips phases from gates to emphasis; when FALSE
  // the plan is byte-identical to the pre-PR7 computation (golden-locked).
  // The event type's own word for whoever is throwing it, resolved ONCE on the
  // server and handed to the client half through the provider below. Wedding →
  // 'the couple', so every sentence downstream is byte-identical for a wedding.
  const clientWords = await eventWordsFor(event.event_type);
  // 🎴 The invitation card's words (canvas "1 · Arrival"), resolved once for
  // both the stranger's and the guest's first screen. Null for the solemn
  // register, which keeps its quiet masthead. See _lib/invitation-card.ts.
  // 🎴 F-W2-40: the event's own first moment a guest sees — never a private block, never the Prep chapter.
  const coverAt = coverMoment(scheduleBlocks);
  const inviteCard = invitationCard({
    words: clientWords,
    firstStartAt: coverAt?.start_at ?? null,
    firstLabel: coverAt?.label ?? null,
    eventName: event.display_name,
  });
  /* ⏰ When GUESTS arrive — the card's first moment when it is an arrival of its own (`lib/guests-arrive.ts`), the dress
     code's Guests call time (owner 2026-10-19). A plain guest's Me › Arrive by. */
  const guestsArriveBy = guestsArriveTime(scheduleBlocks);
  // Which wedding-only parts this event TYPE may show. The words half of the
  // owner's ruling is done; this is the other half — a seven-year-old does not
  // need a neutrally-worded love story, he needs no love story.
  const weddingOnly = resolveWeddingOnlyParts(
    await resolveProfile(event.event_type ?? 'wedding'),
  );

  const plan = resolveSiteBodyPlan({
    weddingOnlyParts: weddingOnly,
    // 🎭 Where the couple has the reveal play (2026-09-25 · lib/reveal-stages.ts).
    revealStages: event.reveal_stages,
    identity: identity.kind,
    phasesEnabled,
    lifecyclePhase,
    stdFilm,
    streamOn: Boolean(watchLive),
    isSample: Boolean(event.is_sample),
    hasHeroMedia,
    hasBgMusic: Boolean(bgMusicUrl),
    liveMediaPublic: Boolean(event.live_media_public),
    /* 🧾 "TWO WAYS TO CELEBRATE" LEAVES THE INVITATION AND THE DAY (owner
       2026-09-26: *"plan it properly … when linking to an account"* — the pitch
       is REPLACED by the post-RSVP "Save to my account" step). Filtered before
       the plan so every list the plan derives (the scenes, the Details tab's
       presence) agrees. Post Event is untouched.
       🪞 THE MAKER SHOWS WHAT GUESTS SEE (owner review 2026-09-27): its canvas
       and its navigator omit it too, through the ONE rule `widgetsGuestsMeet`. */
    widgets: widgetsGuestsMeet(widgets, lifecyclePhase),
    openBrowse: Boolean(event.website_open_browse),
    // Is the invitation still open? The couple's guest-list deadline decides
    // (owner 2026-08-20). Read, never written — a public page load must not
    // stamp anything, so this asks the DEADLINE rather than waiting for the
    // lazy finalize write on the couple's own roster.
    guestListClosed: guestListIsClosed({
      lockedAt: event.guest_count_locked_at,
    }),
    /* 🧩 In the Maker an EMPTY scene keeps its place (owner 2026-09-27): the
       plan fails open on content there, and the dispatcher draws the scene's
       placeholder (`makerEmpty` below). Guests: unchanged. */
    content: isMakerCanvas ? {} : openBrowseContent,
  });

  // 🎬 THE STAGE'S AUTO — the Save the Date walks itself (film → names →
  // every scene, `lib/stage-autoplay.ts`) for guests and the preview tab, and
  // NEVER in the Maker's canvas, where the couple is editing and a page that
  // scrolled itself away would take the scene out from under them. It stamps
  // the scenes the runner walks (`HubScenes stageMarks`); the runner itself is
  // mounted by `StdFilmHandoff autoplay={!isMakerCanvas}` inside this same
  // `save_the_date` branch — the same condition, so the two cannot disagree.
  const stageAutoplayOn = plan.body === 'save_the_date' && !isMakerCanvas;

  // ── THE GALLERY, AFTER THE WEDDING ────────────────────────────────────────
  //
  // On the day the Gallery tab lands on the Live Photo Wall. The wall is a
  // live-window surface and the guest's own "photos of you" strip closes with
  // the post-event grace — so a week later neither exists, and the tab used to
  // simply stop coming back. What DOES exist by then is the recap, and the
  // recap is where the photographs are.
  //
  // 🔑 THE TAB IS DRAWN ONLY IF THE RECAP ACTUALLY DREW PHOTOGRAPHS. A recap
  // with prose and no pictures is an ordinary outcome (nothing uploaded, no
  // Papic captures, or the couple switched the photo blocks off), and pointing
  // a tab at it would both dead-end the tap and ANNOUNCE that pictures exist —
  // the exact thing the resolver's rule 3 says never to do.
  //
  // The recap answers for itself: same loader, same pure block resolver the
  // recap uses to decide what to render, memoised per request so asking costs
  // nothing. Best-effort — the recap's own contract is that it never throws,
  // and a failed read here must cost a tab, never the page.
  const recapBody = plan.body === 'editorial';
  let recapHasPhotos = false;
  /* 📖 THE POST EVENT BAR'S FILM AND SUPPLIERS (owner 2026-09-25, E1) — asked of
     the SAME redacted recap, through the SAME predicates the recap draws those
     scenes with (`post-event-bar-facts.ts`), so neither slot can point at a
     scene the page did not draw. */
  let recapBar = { film: false, suppliers: false };
  /** 🔒 The story is not this reader's to read yet — the recap is then only its "isn't available yet" note. */
  let recapClosed = false;
  if (recapBody) {
    try {
      // Redacted with the SAME viewer the story itself is rendered for: this
      // probe counts photo blocks, and a count of a layer is the layer.
      const recap = redactStoryLayers(
        await loadEditorialData(event.event_id),
        storyViewer,
      );
      recapHasPhotos = recap
        ? editorialShowsPhotos(
            editorialPhotoBlocks({
              sections: recap.sections,
              dayChapters: recap.dayChapters.length,
              essayPhotos: recap.essayPhotos.length,
              galleryPhotos: recap.galleryPhotos.length,
              photoWallActive: recap.photoWallActive,
              photoWallPhotos: recap.photoWallPhotos.length,
            }),
          )
        : false;
      /* 🔒 THE BAR ASKS THE RECAP'S OWN DOOR (walk fault F2, 8 Dec 2026): a story not yet published to this reader is
         drawn as its "not available yet" page (`editorial-content.tsx`, `storyAudienceAdmits`), with no film, no team
         and no photos — so its Film, Suppliers and Memories tabs would all point at nothing. Same gate, same viewer. */
      if (recap && recap.audience && !storyAudienceAdmits(recap.audience, storyViewer)) {
        recapClosed = true;
        recapHasPhotos = false;
      } else if (recap) {
        // In the Maker's canvas the bar follows the couple's DRAFT, like the story does.
        const drafted = isEditorCanvas ? editorialDraft : null;
        const barInput = {
          sections: drafted?.sections ?? recap.sections,
          broadcast: Boolean(recap.watchFilmEmbedUrl),
          films: recap.films?.length ?? 0,
          teamVendors: recap.vendors.length,
          vendorMedia: recap.vendorMedia.length,
          vendorsWeLoved: recap.vendorsWeLoved.length,
        };
        recapBar = {
          film: postEventFilmDrawn(barInput),
          suppliers:
            postEventSuppliersAnchorKey(
              barInput,
              shippedSections(resolveSectionOrder(drafted?.sectionOrder !== undefined ? drafted.sectionOrder : recap.sectionOrder)),
            ) !== null,
        };
      }
    } catch {
      recapHasPhotos = false;
      recapBar = { film: false, suppliers: false };
    }
  }
  /** 🎞 The Recap's "Your keepsake reel" door: the album door `resolveAlbumDoor`
   *  already resolved (anonymous identity only), on a composed recap that has
   *  photos, never in the Maker's canvas — the gates the retired "Everything
   *  else" row carried, unchanged. */
  const recapKeepsakeHref =
    recapBody && recapHasPhotos && !isEditorCanvas && identity.kind === 'anonymous' ? identity.publicAlbumHref : null;
  // The id the recap stamps on its first photo block. Null unless the bar is
  // there to aim at it, so a menu-less page keeps its markup unchanged.
  const recapGalleryAnchorId =
    recapHasPhotos &&
    siteMenuEnabled({
      flag: process.env.NEXT_PUBLIC_WEBSITE_MENU_ENABLED,
      isSample: Boolean(event.is_sample),
    })
      ? SITE_MENU_ANCHORS.gallery
      : null;
  /** Which moment the bar is in. Both trees resolve it from the same pair. */
  const navPhase = navPhaseFor({ dayOfPhase, isRecapBody: recapBody });
  /* 🖼 MEMORIES OPENS ONCE THERE ARE PHOTOS (owner 2026-10-30, DECISION_LOG "PAPIC ON = A CAMERA TAB ON EVERY
     STAGE", point 2): the event's Papic frames — shots AND uploads, counted with the Memories grid's own filters
     (`countGalleryFrames`, the host's Memories count). Asked ONLY where the answer can change a bar: a guest before
     the day with early shooting on (their Memories closes when there is nothing), or a guest / the couple / the
     Maker's canvas on the day and after it when the page is not already drawing photographs there. A stranger never
     asks. A refused count is `null` — not known, so the bar's rules decide as before (never a confident zero). */
  const galleryAlreadyDrawn = dayOfPhase === 'live' ? Boolean(liveWall) : recapHasPhotos;
  const memoriesAsked =
    (identity.kind === 'guest' && identity.earlyOwnShots) ||
    ((identity.kind === 'guest' || Boolean(ownerCapability) || isEditorCanvas) && navPhase !== 'before' && !galleryAlreadyDrawn);
  const memoriesFrames = memoriesAsked ? await countGalleryFrames(createAdminClient(), event.event_id) : null;
  const memoriesHasPhotos = memoriesFrames === null ? null : memoriesFrames > 0;
  // 🧭 The stage this page is showing (a host's `?phase=` preview included) —
  // its Event Bar (`STAGE_BAR`) names the header and filters the tab bar.
  const pageStage = pageStageFor({ phasesEnabled, lifecyclePhase, dayOfPhase });
  /* 🍽 THE MENU ON THE DAY (the day template, owner-approved 8 Dec 2026 — PR #8894 PLAN §5.2): a guest's day reads what
     the couple wrote for print, through the page's reader (`menuReader` → `loadGuestMenu`, off the event row the render
     already holds).
     Hidden by the couple for The Day (`partsOff`, the Maker's Menu part) → not read at all. */
  /* 💬 WHO A GUEST'S MESSAGE REACHES (PLAN §5.3, 8 Dec 2026): the database's one answer (`dayMessageReader` →
     `guest_day_message_goes_to`) — 'coordinator', or 'hosts' when there is none. A failed read → null → no door (a door
     whose words might be wrong is worse than none; the route re-routes by the same rule anyway). Read beside the menu,
     and only when the day template draws (review 1, item 5): no other page has a door to put it on. */
  const dayTemplateOn = pageStage === 'event' && !isMakerCanvas;
  const guestOnTheDay = dayTemplateOn && identity.kind === 'guest';
  const [guestMenu, dayMessageTo] = await Promise.all([
    menuReader && guestOnTheDay && !partsHiddenOn(widgets, 'event', phasesEnabled).has('menu') ? menuReader(event.event_id) : null,
    dayMessageReader && dayTemplateOn && guestOnTheDay ? dayMessageReader(event.event_id).catch(() => null) : null,
  ]);
  /* 👁 DOES THIS STAGE SHOW THE ENTOURAGE? — our pick (`STAGE_FIXED`: the Invitation, The Day, Post Event), unless the
     couple chose for this stage ("What guests see": added to the Save the Date, or hidden — a hidden one has no
     names left to draw, above). Every mount below asks this one question. Its name says how it differs from the
     rule it is built on (`stageShowsEntourage`, lib/stage-scenes.ts — our pick alone): two definitions under one name
     do not stay equal (`scripts/lint-dup-rule.ts`, guard 1). */
  const entourageShownOn = (stage: LifecyclePhase): boolean =>
    partOnStage(widgets, 'entourage', lifecyclePhase, phasesEnabled, stageShowsEntourage(stage));
  /* 🎨 THE FIVE FIXED PARTS' STYLES (owner 2026-09-29) — the couple's pick from
     `events.style_preferences.scene_styles` (the host's canvas: with the draft
     laid on), resolved for this stage by the one registry. No pick = style A,
     the page exactly as before. */
  const fixedStyle = (scene: FixedStyleScene) =>
    fixedSceneStyleOf((event as { style_preferences?: unknown }).style_preferences, scene, pageStage, event.event_type);
  /* 🎨 THE PARTS' OWN STYLES (owner 2026-10-07, `lib/scene-styles-parts.ts`): each picked
     part's `data-part-look`, null for the shipped look — so a page nobody styled is unchanged. */
  const partLook = (type: StyledScene) =>
    partLookAttr(type, fixedSceneStyleOf((event as { style_preferences?: unknown }).style_preferences, type, pageStage, event.event_type));
  {
    const looks: Partial<Record<keyof typeof HERO_PART_LOOK, string>> = {};
    for (const [part, type] of Object.entries(HERO_PART_LOOK) as Array<[keyof typeof HERO_PART_LOOK, StyledScene]>) {
      const v = partLook(type);
      if (v) looks[part] = v;
    }
    heroElements.looks = Object.keys(looks).length > 0 ? looks : null;
  }
  /** E-Gifts and the guest's look on Welcome, and the four for-each-guest parts on Me. */
  const welcomeLooks = { gifts: partLook('gifts'), wear: partLook('my_wear') };
  const meLooks = { role: partLook('my_role'), wear: partLook('my_wear'), arrive: partLook('my_arrive'), guests: partLook('my_guests') };
  const entourageStyle = fixedStyle('entourage');
  /** 👪 Above the entourage in both trees, drawn only where the entourage is shown. */
  const parentsBlock = (gapAbove = false) => (parentNames && entourageShownOn(pageStage) ? <ParentNamesSection parents={parentNames} gapAbove={gapAbove} /> : null);
  const liveHubStyle = fixedStyle('live_hub');
  /** A live hub arranged by the couple (not style A): player and wall drawn together. */
  const liveHubArranged = liveHubStyle === 'theatre' || liveHubStyle === 'wall-first';

  // ── THE DOORWAY STRIP — resolved ONCE, above the identity fork. ────────────
  //
  // Two finished guest pages and one sentence about the broadcast, all three of
  // which belong to the invited cousin AND the cookie-less relative who opened
  // a shared link. Resolving them here rather than inside a tree is what makes
  // "both tiers get the same answer" a fact rather than a promise — the only
  // thing that differs is the personal token, which is what makes the 3D room
  // light up THIS guest's seat instead of an anonymised one.
  //
  // Every rule lives in `_lib/site-nav.ts`; nothing is decided here.
  const guestToken = identity.kind === 'guest' ? identity.guest.qr_token : null;

  /* ── ONE ACTION UNDER THE MARK, AND ITS LABEL IS THE STATUS (arrival design
     slice 2 · lib/arrival-action.ts). Null for an anonymous reader, who keeps
     the page's existing public call to action.

     ⏱ THE ONE CLOCK decides the day (owner ruling, 10 Nov 2026): `theDayCalendarDay` at the venue — a date is
     "today" from 06:00 on it to 06:00 the next morning, the instants The Day opens and closes on. (It was
     `manilaToday()`, midnight to midnight.) Never `new Date('YYYY-MM-DD')`, which is midnight UTC. */
  const venueDayToday = theDayCalendarDay(eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude));
  /* 🚪 ONE REPLY FORM (owner 2026-10-11, on a guest's walk: Me's button opened a sheet — "Save RSVP", no Terms
     tick, sendable with no answer — while the top "RSVP" loaded the reply page — "Send my reply", Terms tick, an
     answer required). Every reply door on this page now opens the reply PAGE (`replyDoor`), and the reply SHEET is
     not drawn for a guest at all.
     🧩 WHAT IS LEFT, AND WHY: the sheet is still drawn in the Maker's canvas (`replySheetDrawn`), because the Maker's
     own "RSVP page" opens the Event Hub with it up (`…&editor=1&as=replied#your-details`,
     `lib/maker-made-once-pages.ts`) and edits the card through it — pointing that at the reply page's own canvas is
     a Maker change. A guest is never served it. */
  /* 🪪 THE LOGO SWITCH IS REAL ON THE COVER (owner 2026-10-15 (4): "Show the logo on Cover and QR" — on = the couple's
     logo shows on the cover; off = it does not). Cover Scene › Edit's Logo line is the same fact (owner-approved
     2026-10-16). Unanswered (null) keeps the mark, as before. */
  const coverLogoOff = (event as { logo_wanted?: boolean | null }).logo_wanted === false;
  const replyDoor = inviteReplyPath(event.slug ?? '');
  const replySheetDrawn = plan.rsvpShouldRender && isEditorCanvas;
  /* 📬 THE REPLY IS OPEN HERE — the stage allows it (`plan.rsvpShouldRender`) AND the couple's window is
     open (owner 2026-10-14). Every guest door to the reply below asks THIS; the Reply card alone still
     draws while the window is shut, to say when replies open or that they have closed. */
  const replyOpenHere = plan.rsvpShouldRender && repliesWindow.state === 'open';
  const arrivalAction =
    identity.kind === 'guest'
      ? resolveArrivalAction({
          slug: event.slug ?? '',
          rsvpStatus: identity.guest.rsvp_status,
          eventDate: knownEventDay(event.event_date, event.event_date_precision),
          today: venueDayToday,
          hasPass: Boolean(guestToken),
          // A door to the reply only where the reply is open — never "RSVP" on the Save the Date,
          // nor outside the couple's reply window (📬 2026-10-14).
          replyOpen: replyOpenHere,
          // 📸 After the day, "See the photos" only where the recap draws them for this guest (F2).
          photosHref: recapBody && recapGalleryAnchorId === null ? null : undefined,
          // 🗓 On the day template the programme is Now · Next right below — no "Today's programme" press to a
          // `#site-details` the tabbed day does not have.
          programmeHref: pageStage === 'event' && !isMakerCanvas ? null : undefined,
          // 🎫 The page's day decides the ticket, not the calendar (#8907 review 2): a test event's forced day draws it.
          onTheDay: pageStage === 'event' ? true : undefined,
        })
      : null;
  const doorways = doorwayFacts
    ? resolveGuestDoorways({ slug: event.slug, guestToken, ...doorwayFacts })
    : { venueWalk: null, pabuya: null, wishes: 0 };
  /* 🎁 E-GIFTS ON WELCOME IS THE CONTENT, NOT A DOOR (owner 2026-10-14). Started HERE, beside the rest of this body's
     reads, and ONLY when the door would have been drawn (`doorways.pabuya` — gated on what the gift page itself
     demands) on a Welcome that carries it (`welcomeCarriesGifts`; the Maker's canvas, which can draw every stage's
     Welcome, always), so a guest whose page has no E-Gifts there pays nothing for it. The gift page's own reader
     (`loadGiftPage`): identifiers withheld from a reader the event does not recognise, exactly as on `/pabuya`. A
     failed read is null — the door stands in its place (`WelcomeGiftsContent`); it is logged, never shown as nothing.
     The reader comes from the page (`giftPageReader`), which holds the request it reads the viewer from. */
  const giftsOnWelcome =
    doorways.pabuya !== null &&
    (isMakerCanvas || welcomeCarriesGifts({ stage: pageStage, bodyNormal: plan.body === 'normal', giftHref: doorways.pabuya, maker: false }));
  const giftPage = giftsOnWelcome && giftPageReader
    ? giftPageReader(event).catch((error: unknown) => {
        logQueryError('site-body (welcome e-gifts)', error, { event_id: event.event_id }, 'graceful_degrade');
        return null;
      })
    : null;
  // Is the real player already on this page? The player follows the broadcast,
  // not the calendar (owner-ruled 2026-09-02) — both trees mount it whenever the
  // links resolve, regardless of dayOfPhase — so one expression covers both.
  // 🏁 Nothing will be streamed once the event is over (`storyDayOver`: with only a month, once it has passed).
  const broadcastNotice = !storyDayOver && showBroadcastNotice({
    broadcastPlanned,
    liveMediaVisible: plan.liveMediaVisible,
    dayOfPhase,
    playerOnPage: plan.liveMediaVisible && Boolean(watchLive),
    // `inactive` is BOTH "months before" and "the week after" — see the note on
    // the field. Without the date this notice comes back after the wedding.
    eventDate: knownEventDay(event.event_date, event.event_date_precision),
  });

  /* ── 📱 EACH MENU TAB IS ITS OWN FULL PAGE (owner 2026-09-30, verbatim: *"so
     this is not a 1 page scroll jumping to different marks. this is each menu
     gets their own full page scroll"*). DECISION_LOG "EACH MENU TAB IS ITS OWN
     FULL PAGE", "THE GUEST MENUS, NAMED", "THE DAY'S MENU HAS FIVE".

     On the Invitation (Welcome · Details · Our Love Story · Me) and The Day
     (Live · Welcome · Camera · Gallery · Me) every tab's content is drawn ONCE,
     here, in a group marked `data-hub-tab`; all but the tab in the address are
     `hidden`, and the hub shell's page frame (`hub/hub-shell.tsx`, the day-of
     hub's own shell — never a second one) shows one at a time. Each group asks
     for the tab it belongs to and `hubTabFor` files it on the nearest tab this
     reader's bar HAS, so nothing the long page showed is ever stranded on a tab
     nobody can open. Off these two stages, in the Maker's canvas, or with no
     bar, `group()` returns its content untouched — those pages are
     byte-identical to before. */
  const tabsOn = hubTabsOn({
    stage: pageStage,
    bodyNormal: plan.body === 'normal',
    barDrawn:
      siteMenuEnabled({ flag: process.env.NEXT_PUBLIC_WEBSITE_MENU_ENABLED, isSample: Boolean(event.is_sample) }) &&
      (showGuestBars || (stagesTabs && isMakerCanvas)),
    makerCanvas: isMakerCanvas || canvasOnly !== null,
    stagesCanvas: stagesTabs && isMakerCanvas && canvasOnly === null,
    bodyFilm: plan.body === 'save_the_date',
  });
  /* ☀ The cover on The Day: "Today", and "the details ↓" opens the Details page (F4) — `dayCoverCard`. */
  const coverCard = pageStage === 'event' ? dayCoverCard(inviteCard, tabsOn ? hubTabHref('home') : null) : inviteCard;
  /* 📜 THE INVITATION AND SAVE THE DATE ARE ONE PAGE (owner 2026-10-15, DECISION_LOG "THE INVITATION AND SAVE THE
     DATE BECOME ONE PAGE"; the approved `prototypes/event_hub_one_page_and_desktop_2026-10-15_fable.html` §1). The
     groups below are filed exactly as before — on Home · Details · Story · Me — but on these two stages every
     jump-mark tab is on ONE page (`hubPageOf`): Home's scenes, Details' scenes, the entourage and Story are all
     drawn, in that order, under one scroll, and only Me is a page of its own. The Day keeps a page per tab. */
  const onePage = tabsOn && hubPageModeOf(pageStage) === 'one-page';
  /** What each bar is told: The Day's tabs are pages; a one-page stage's are marks (and Me a page). */
  const barTabbed: boolean | 'one-page' = tabsOn ? (onePage ? 'one-page' : true) : false;
  /** The Day's first tab, or the Invitation's — where the masthead lives. */
  const leadTab = pageStage === 'event' ? 'live' : 'home';
  /* 🧭 THE STAGES CANVAS'S PAGES (owner 08 Oct, on the Maker's Stages view: *"i do not see the individual pages. i
     still see invitation as a 1 long page that scrolls down"*; his ruling 2026-10-07 *"yes pages"*). In the new
     Maker's Stages canvas — and nowhere else — the page is grouped by the MAKER's own page list
     (`makerStagesPages`, the one list its bar draws), so every tab that bar shows has a page here; and each part
     is on the page the approved prototype puts it on (`at`, `lib/maker-stage-filing.ts`). Null for every guest:
     their tabs are their own bar's, exactly as before. */
  const stagesPageList =
    tabsOn && stagesTabs && isMakerCanvas && canvasOnly === null ? makerStagesPages(pageStage, weddingOnly.love_story) : null;
  const stagesPages = stagesPageList ? stagesPageList.map((p) => p.key) : null;
  /* 📱 A GUEST'S PAGES ARE FILED LIKE THE MAKER'S (owner 2026-10-08, DECISION_LOG "EIGHT OWNER ANSWERS", answer 5 —
     asked whether the guest page should change to match the Maker, Countdown on Welcome there and on Details on a
     guest's phone: *"yes"*). On every tabbed page each part asks the ONE filing (`lib/maker-stage-filing.ts`) for the
     Maker's page — the prototype's — and stands on it when the reader's own bar has that tab; otherwise where the
     page asks (`want`), on the nearest tab their bar has (`hubTabFor`). `makerPages` is the Maker's page list for
     this stage; null on a page that is one scroll, where nothing here moves anything. */
  const makerPages = tabsOn ? (stagesPages ?? makerStagesPages(pageStage, weddingOnly.love_story).map((p) => p.key)) : null;
  /** The page a part asks for, whoever reads — what a reader's bar is resolved FROM (never from that bar). */
  const ownPage = (key: string, want: string): string => (makerPages ? ownPageOf(pageStage, key, want, makerPages) : want);
  /** A group with nothing in it draws no box — an empty box would still take
   *  its place in the page's rhythm (a fragment of conditions that all failed). */
  const nothingIn = (node: React.ReactNode): boolean =>
    node === null ||
    node === undefined ||
    node === false ||
    (Array.isArray(node) && node.every(nothingIn)) ||
    (isValidElement(node) && node.type === Fragment && nothingIn((node.props as { children?: React.ReactNode }).children));
  const pageTabsFor = (bar: readonly NavSlot[]) => {
    const inPage = pageTabKeys({ tabsOn, bar, stagesPages, onePage });
    const on = inPage.length > 0;
    /** 📜 The PAGE on show: The Day's tab; on a one-page stage the one page, or Me (`?tab=details` → the one page). */
    const active = activeHubTab(activeTab, hubPagesOf(inPage, onePage));
    /** The page a tab's group is on, and whether it is on the page on show. */
    const pageOf = (tab: string) => hubPageOf(tab, onePage);
    /** The tabs something was filed on — the Stages canvas draws every OTHER page of its list a stand-in (`rest`). */
    const filled = new Set<string>();
    /** One tab's content. `chapters` keeps the §6 scroll reveal on its children
     *  (the group itself is never hidden by it — it IS the page's first screen
     *  whenever it is shown). */
    const group = (
      want: string,
      node: React.ReactNode,
      opts: { chapters?: boolean; className?: string; id?: string; quiet?: boolean } = {},
    ) => {
      if (!on || nothingIn(node)) return on ? null : node;
      const tab = hubTabFor(want, inPage);
      /* `quiet`: a landing mark alone (a zero-height anchor) does not make a page. */
      if (!opts.quiet) filled.add(tab);
      return (
        <div
          id={opts.id}
          {...{ [HUB_TAB_ATTR]: tab, [HUB_PAGE_ATTR]: pageOf(tab) }}
          hidden={pageOf(tab) !== active ? true : undefined}
          {...(opts.chapters ? { 'data-pahina-first-screen': '', 'data-pahina-chapters': '' } : {})}
          className={`${opts.className ?? ''} empty:hidden`.trim()}
        >
          {node}
        </div>
      );
    };
    /** The same marks, for a block that draws its own root (a component
     *  outside both trees). Empty on a page that is one scroll. */
    const attrs = (want: string): { [HUB_TAB_ATTR]?: string; [HUB_PAGE_ATTR]?: string; hidden?: boolean } => {
      if (!on) return {};
      const tab = hubTabFor(want, inPage);
      return { [HUB_TAB_ATTR]: tab, [HUB_PAGE_ATTR]: pageOf(tab), ...(pageOf(tab) !== active ? { hidden: true } : {}) };
    };
    /** 🧭 Stages canvas only: a page of the Maker's list nothing was filed on is STILL a page — its stand-in, in
     *  its own group (the Camera, which guests open as its own screen; a page with nothing on it yet). Called
     *  last in each tree, after every `group()` has run. Nothing for a guest. */
    const rest = () =>
      on && stagesPageList
        ? stagesPagesLeft(inPage, filled).map((p) => (
            <div key={p} {...{ [HUB_TAB_ATTR]: p, [HUB_PAGE_ATTR]: pageOf(p) }} data-stages-page={p} hidden={pageOf(p) !== active ? true : undefined}>
              <MakerPageStandIn page={p} label={stagesPageList.find((x) => x.key === p)?.label ?? p} />
            </div>
          ))
        : null;
    /** Whether anything that makes a page was filed on a tab (read after the tree ran — the day's Details empty line). */
    const has = (tab: string) => filled.has(tab);
    return { on, active, group, attrs, bar, rest, inPage, has };
  };
  /* The tabs the tree below resolved for its reader — set by whichever tree
     renders (they are evaluated in JSX order, before the blocks after them that
     read it: the doorway strip, the stories). */
  let pageTabs = pageTabsFor([]);
  /** A READER's tab for a part — a guest, a stranger, the couple reading their own page (`readerPageOf`). Read after
   *  the tree has resolved its reader's bar (`pageTabs`). */
  const readerAt = (key: string, want: string): string =>
    makerPages && pageTabs.on ? readerPageOf(pageStage, key, want, pageTabs.inPage, makerPages) : want;
  /** The tab a part is on: in the Stages canvas the Maker's page for its canvas key; for every reader, theirs. */
  const at = (key: string, want: string): string => (stagesPages ? makerStagesPageOf(pageStage, key, stagesPages) : readerAt(key, want));
  /* 🧭 THE DAY'S WELCOME reads the couple's scenes whatever the day's own list
     says (`welcomePartsOnTheDay`): the dress code and the reminders are made on
     the Invitation, and a guest on the day still dresses by one and reads the
     other. Switched off by the couple → not shown. */
  /* 👁 …AND THE COUPLE'S CHOICE FOR THE DAY DECIDES FIRST (owner 2026-10-10, "WHAT
     GUESTS SEE" — `lib/what-guests-see.ts`). These places draw a scene without
     asking the day's list, so each asks for The Day's choice itself: hidden on
     The Day → not drawn; shown on The Day → drawn over the event-wide eye; no
     choice → exactly what it did before (`dayOn`'s second argument). */
  const dayOn = (type: 'dress_code' | 'what_to_bring' | 'schedule' | 'venue_map', today: boolean) =>
    stageChoiceOr(widgets, type, 'event', phasesEnabled, today);
  /* 📖 THE LOVE STORY HIDDEN ON THIS STAGE IS NOT TOLD ON THIS STAGE. The plan
     takes the scene off; the story's own fall-backs must stand down with it —
     the prose that stands in for a missing scene, the Story tab, and the line
     and the gallery the Save-the-Date film carries itself. With no choice for
     the stage they all do what they did (a scene hidden by the event-wide eye
     still falls back to the prose). */
  /* 📖 OUR LOVE STORY LEAVES THE DAY'S PAGES (owner 8 Dec 2026, day template PLAN §2: "Our love story leaves
     the day's pages"). On The Day a guest is at the event; the story stays on the invitation and comes back in
     Memories. Held by `the-day-template-holds.test.ts`. */
  const storyOffHere = (pageStage === 'event' && SCENES_OFF_THE_DAY.includes('our_love_story')) || hiddenOnStage(widgets, 'our_love_story', lifecyclePhase, phasesEnabled);
  const dayWelcomeFacts = {
    bodyNormal: plan.body === 'normal' && pageStage === 'event',
    dressCodeOn: dayOn('dress_code', widgetShouldRender(widgetByType(widgets, 'dress_code'))),
    remindersOn: dayOn('what_to_bring', widgetShouldRender(widgetByType(widgets, 'what_to_bring'))),
    reminders: event.what_to_bring,
    giftHref: doorways.pabuya,
    maker: isMakerCanvas,
  };
  /** 👗 The couple's Dress code scene on The Day — the full guide on Details and Live's "What to wear" door read it. */
  const dayDressRow = dayWelcomeFacts.dressCodeOn ? widgetByType(widgets, 'dress_code') : null;
  /** 👗 Live's "What to wear" door only where Details' guide draws something to land on (walk L1, 9 Dec 2026). */
  const dayDressDoor =
    dayDressRow !== null &&
    dressCodeGuideDraws({ config: event.dress_code_config ?? null, rolePalette: event.role_palette, ceremonyType: dressRiteOf(event), roleNames });
  const dayRemindersRow = dayOn('what_to_bring', widgetShouldRender(widgetByType(widgets, 'what_to_bring')))
    ? widgetByType(widgets, 'what_to_bring')
    : null;
  /* 🗺 THE DAY'S LIVE LEADS WITH DIRECTIONS until the programme begins
     (`directionsLead`). Only venues this reader may see — `event.venues` is
     already withheld per viewer by page.tsx. */
  const eventTzForDay = eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude);
  /* 🗺 ONE PLACE, NOT TWO (owner 2026-10-01: *"directions to the location/venue
     where things are happening is only 1 of 2"*). The ceremony venue until the
     ceremony is over, then the reception — `lib/day-venue-now.ts`, the one rule
     the Live directions, the Welcome venue and the day's venue scene ask. */
  // 👁 The map hidden on The Day: no directions on top, no venue on the Day's Welcome (they read this list).
  const dayVenues = dayOn('venue_map', true)
    ? dayVenuesNow({ venues: event.venues, blocks: scheduleBlocks, nowMs: venueNowMs(eventTzForDay) })
    : [];
  const directionsOnTop =
    pageStage === 'event' &&
    dayOfPhase === 'live' &&
    dayVenues.length > 0 &&
    directionsLead({ firstStartAt: scheduleBlocks[0]?.start_at ?? null, venueNowMs: venueNowMs(eventTzForDay) });

  /**
   * The 3-way phased body — the single computation site for the editorial
   * takeover and the Save-the-Date view (each was previously written twice).
   * Editorial stays date-gated + body-replacing for BOTH identity tiers.
   * `normalBody` is a thunk so the identity-specific normal branch is only
   * built when the lifecycle actually renders it (the old ternaries were
   * equally lazy).
   *
   * AFTER-EVENT MEMENTO (design §11 · Pahina tail). The second parameter is
   * the one guest-only node this shared helper accepts. It exists because the
   * memento belongs INSIDE the editorial takeover — that is the whole point of
   * it, the archive's object — and the takeover has exactly one computation
   * site, here, serving both identity tiers.
   *
   * The anonymous tier is protected in TWO independent ways, not one:
   *   1. `anonymousTree` calls this with one argument, so `memento` defaults to
   *      `null` and the branch below falls to the SAME single `EditorialContent`
   *      element it has always returned — the same expression, not a fragment
   *      that happens to render the same. The anonymous editorial DOM is
   *      byte-identical by construction, not by inspection.
   *   2. The node the guest tree passes is itself gated by
   *      `buildAfterEventMemento` (lib/pahina-memento.ts), which denies any
   *      tier that is not `guest` before it looks at anything else.
   */
  const phasedBody = (
    normalBody: () => React.ReactNode,
    memento: React.ReactNode = null,
    /** ⏳ The page's own Countdown scene is already drawn (the guest's Save the Date, owner 1 Dec 2026). */
    sceneCountdownDrawn = false,
    /** 📸 The guest's own photos, after the day (guest walk, 25 Dec 2026): the page used to open on their table map, with
     *  the photos near its foot. They follow the story, or lead when the story is not theirs to read yet. */
    galleryPart: React.ReactNode = null,
  ): React.ReactNode =>
    plan.body === 'editorial' ? (
      // AFTER THE WEDDING: the editorial cover leads, then the site persists
      // BELOW it — so Story, Details, the gallery and the guest's own QR stay
      // reachable instead of the whole site being stripped.
      //
      // ⚠ WHY THIS IS NO LONGER GATED ON `openBrowse` (2026-08-05).
      // It was, and the comment that used to live here said the quiet part
      // plainly: "today's editorial phase strips the whole site." With the flag
      // FALSE — every real event — that stripping WAS the shipped behaviour,
      // and it silently disabled four things the couple had set up:
      //   · the guest's tagged-photo gallery, which the loader deliberately
      //     keeps alive after the day so they can save their pictures;
      //   · the notice warning an account-less guest that their photo access is
      //     about to close — it could NEVER render, because its only mount is
      //     here and its condition is exactly this phase;
      //   · five widget types the couple can switch on FOR after the wedding
      //     (your_photos · our_photos · special_message · our_love_story ·
      //     tier_comparison) — configurable, and shown to nobody;
      //   · a thank-you message written for the people who came.
      //
      // Same shape as the Save-the-Date wall fixed earlier today: one flag was
      // answering both "may this visitor browse the new open site?" and "does
      // this visitor get a site at all?". Only the first is what it decides.
      <>
        {recapClosed ? galleryPart : null}
        {makerMark('f:editorial')}
        <EditorialContent
          eventId={event.event_id}
          galleryAnchorId={recapGalleryAnchorId}
          /*
            WHO IS ASKING — resolved ONCE here, from the same three facts this
            page already established for its lock screen and its host body, rather
            than re-derived inside the story where it could disagree with them.
            "The people of this celebration" is exactly who the page already
            recognises: a host, a guest with a seat or a redeemed invitation, and
            a supplier who worked the day.
          */
          viewer={storyViewer}
          placesOpen={!event.venue_withheld || eventDayHasArrived(knownEventDay(event.event_date, event.event_date_precision)) || Boolean(isEditorCanvas)}
          /* ✈ The other end of the same column the shell reads above. */
          magicTraveller={magicTraveller}
          /* 📖 Post Event's scene markers — the Maker's canvas only, the same
             gate as `makerMark` above; every guest's HTML is unchanged. */
          makerMarkers={Boolean(isEditorCanvas && editorBridge)}
          /* 💾 The host's drafted scenes — never a guest's (null for them) —
             and 🕰 the couple's own preview, where a scene with nothing yet
             says what fills it. Both false for every guest. */
          draft={isEditorCanvas ? editorialDraft : null}
          hostPreview={isEditorCanvas}
          /* 📖 Post Event reads as a story — one scene per screen — unless the couple chose Page (owner 2026-11-13). */
          storyReading
          /* 🎨 ONE VALUE ACROSS STAGES — the Schedule and Gallery scenes wear the
             style picked on the section of the same name (`POST_EVENT_STYLE_HOME`),
             read off the rows this page already holds (the host's draft laid
             over them in the Maker, live for everyone else). */
          sharedStyles={Object.fromEntries(
            Object.values(POST_EVENT_STYLE_HOME).map((t) => [
              t,
              sanitizeHubCanvas(widgets.find((w) => w.widget_type === t)?.config_json).style ?? null,
            ]),
          )}
        />
        {/* 🎞 "YOUR KEEPSAKE REEL" IN THE RECAP (owner 2026-10-04, DECISION_LOG
            "STORY-TAB PLACEMENT CORRECTED AND APPROVED") — it was a row of the
            retired "Everything else" sheet; now one quiet line under the story.
            Gated exactly as before: the album door resolved ONCE by
            `resolveAlbumDoor` (anonymous identity only — the guest tree has no
            resolved door), a composed recap that really has photos, and never
            in the Maker's canvas. */}
        {recapKeepsakeHref ? (
          <p className="mx-auto mt-8 w-full max-w-3xl px-4 text-center" data-recap-keepsake="">
            <Link
              href={recapKeepsakeHref}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[15px] text-ink underline-offset-4 hover:underline"
            >
              Your keepsake reel
              <span aria-hidden>→</span>
            </Link>
          </p>
        ) : null}
        {memento}
        <div aria-hidden className="mx-auto my-12 h-px w-24 max-w-full bg-ink/15" />
        {recapClosed ? null : galleryPart}
        {normalBody()}
      </>
    ) : plan.body === 'save_the_date' ? (
      // The film stops being a wall — for EVERY event, not only open-browse ones.
      // It still plays first and in full (nothing bought is skipped), but once
      // its closing beat is reached the visitor can step into the site and step
      // back whenever they like.
      //
      // ⚠ WHY THIS IS NO LONGER GATED ON `openBrowse` (2026-08-05).
      // It was, and on the one real wedding site that meant the film was the
      // ENTIRE guest experience: `stdFilmView()` alone renders no RSVP, no
      // details, no seat — they were not covered by the film, they were never
      // mounted. Both exit controls were gated on the same flag, so the exit
      // shipped in #4096 could not reach a real event either. Verified live on
      // /cale-ice: the whole served page was film beats + "Add to calendar".
      //
      // The gate conflated two different questions — "may this visitor browse
      // the new open site?" and "may this visitor LEAVE a full-screen takeover?"
      // Only the first is what `openBrowse` decides. This is also what the owner
      // asked for on 2026-08-03, in this wrapper's own docblock: *"we want them
      // to navigate around right away"*.
      //
      // It does NOT reshape anyone's site and so does not touch the 2026-07-22
      // no-backfill verdict: `normalBody()` is that event's OWN body, the same
      // one it renders inside 90 days. The only change is that it now exists to
      // step into.
      /* 🧭 The film's handle rides INSIDE the handoff, immediately before the
         film itself — outside it, the marker's next element was the page
         column, so the navigator's film tile pointed at the names below.
         🖼 In the Maker's canvas the film is one SLIDE in the stage's order
         (film → names → …), never the full-screen takeover: the takeover, the
         opening and the hand-over belong to "Preview the whole stage". */
      <StdFilmHandoff
        film={stdFilmView(sceneCountdownDrawn)}
        marker={makerMark('f:film')}
        asSlide={isMakerCanvas}
        autoplay={!isMakerCanvas}
        /* 🎞 Once per phone (owner 2026-10-11) — keyed by the event, never by a guest; only where the film
           itself plays (its plain stand-in, `?film=0`, has nothing to remember). */
        seenKey={isMakerCanvas || !stdFilm ? null : event.public_id}
        /* 🃏 An event with NO DAY YET has almost nothing under its film, so the film's closing card — the Save the
           Date's own still view — is the top of the page (owner 2026-10-11). With a date the page has its own
           scenes (the countdown, the photos), and nothing is added. Never in the Maker's canvas. */
        closing={!isMakerCanvas && stdFilm && !knownEventDay(event.event_date, event.event_date_precision) ? stdStillView() : null}
        /* 📜 Me is its own page on the one-page Save the Date (owner 2026-10-15): opened there, the film is lifted. */
        liftOnLanding={onePage && pageTabs.active !== hubPageOf('home', onePage)}
      >
        {normalBody()}
      </StdFilmHandoff>
    ) : (
      normalBody()
    );

  /** The Save-the-Date view, factored so the open-browse and flag-off branches
   *  above render the IDENTICAL film rather than two drifting copies. */
  const stdFilmView = (sceneCountdownDrawn = false) => (
      <SaveTheDateView
        displayName={event.display_name}
        dateIso={event.event_date}
        datePrecision={event.event_date_precision}
        venueName={firstPlace ? firstPlace.name : event.venue_name}
        venueAddress={firstPlace ? firstPlace.address : event.venue_address}
        publicId={event.public_id}
        loveStory={storyOffHere ? null : event.love_story}
        // 👁 The film's stand-in draws a countdown of its own: off when the couple hid it on this stage.
        // ⏳ ONE COUNTDOWN ON THE GUEST'S SAVE THE DATE (owner 1 Dec 2026, walkthrough 5 · item 1): the guest's page
        // draws its Countdown scene right under the cover, with "Your invitation and RSVP come here" — the plain
        // stand-in's own countdown further down was the same clock a second time. The film itself keeps its beats.
        countdown={!hiddenOnStage(widgets, 'countdown', lifecyclePhase, phasesEnabled) && !(sceneCountdownDrawn && !stdFilm)}
        // Anonymous with no hero media: the STD view carries the text hero
        // (that tree has no monogram hero fallback). Guest: the monogram hero
        // already renders above, so never here. (plan.stdShowTextHero)
        showTextHero={plan.stdShowTextHero}
        animatedMonogram={animatedMonogram}
        studioAnim={studioAnim}
        film={stdFilm}
        background={filmGround?.background}
        backgroundImageUrl={filmGround?.imageUrl ?? null}
        monogramText={event.monogram_text}
        monogramSvg={bespokeSvg}
        lockup={stdLockupFor(event)}
        // 💎 Part by part (owner 2026-10-22): the film's own song is Music's (gate 4), its own film Reveal's (gate 3),
        // its closing gallery Photos' (gate 6).
        musicUrl={holdsPart('music') ? bgMusicUrl : null}
        videoUrl={ownsStdReveal ? stdVideoUrl : null}
        videoPosterUrl={ownsStdReveal ? stdVideoPosterUrl : null}
        ceremonyVenue={stdVenues?.ceremony ?? null}
        receptionVenue={stdVenues?.reception ?? null}
        receptionCity={stdFilmPlaceLine(stdVenues?.receptionCity, event)}
        galleryUrls={
          // 👁 The gallery hidden on this stage is not the film's closing beat either.
          holdsPart('photos') && !hiddenOnStage(widgets, 'our_photos', lifecyclePhase, phasesEnabled)
            ? ourPhotoUrls.length
              ? ourPhotoUrls
              : heroPhotoUrl
                ? [heroPhotoUrl]
                : []
            : []
        }
        launchDateIso={event.std_invitation_launch_date ?? defaultInvitationLaunchIso(event.event_date, event.event_date_precision)}
        themeId={event.std_theme}
        accentHex={stdAccentColor(event)}
        // Always escapable. See the handoff note above.
        canExit
        // 🖼 The Maker's canvas draws the film as a slide in place — muted,
        // no opening to wait for, no full screen.
        slide={isMakerCanvas}
      />
  );

  /**
   * 🃏 The film's closing card, standing still — the Save the Date's own plain view (`SaveTheDateView` with the
   * film off: "Save the date", the names, the love story's first line, "Full invitation to follow…"). The SAME
   * component and words the `?film=0` page has always drawn; nothing new is written here.
   */
  const stdStillView = () => (
    <SaveTheDateView
      displayName={event.display_name}
      dateIso={event.event_date}
      datePrecision={event.event_date_precision}
      venueName={firstPlace ? firstPlace.name : event.venue_name}
      venueAddress={firstPlace ? firstPlace.address : event.venue_address}
      publicId={event.public_id}
      loveStory={storyOffHere ? null : event.love_story}
      countdown={!hiddenOnStage(widgets, 'countdown', lifecyclePhase, phasesEnabled)}
      // The page under the film draws no cover of its own, so the still view carries the names.
      showTextHero
      film={false}
    />
  );

  /** The anonymous tree — verbatim the old PublicLanding body. */
  const anonymousTree = (anon: AnonymousSiteIdentity) => {
    const { reason, publicCandidCameraActive, publicAlbumHref } = anon;
    /* 🔒 TWO LEVELS OF ACCESS (owner 2026-09-26, "THE GENERAL LINK IS GENERIC;
       THE KEY OR SIGN-IN IS PERSONAL"): *"if just the event link will be
       generic and no access to the announcements, and other info"*. This tree
       is the page for everyone WITHOUT a key, so the inside of the event — the
       camera, the photo wall, the seat finder — is not rendered for them at all.
       Decided HERE, on the server; nothing is drawn and then hidden. The couple
       (their own page) and a booked supplier (working the day) keep it. */
    const insideAllowed = viewerIsHost || vendorCapability !== null;
    // Open-browse MENU SHELL (PR6, flag-dark; always on for the sample event).
    // Present-flags gate each middle tab so it never anchors to a section that
    // did not render (the council's no-dead-anchors rule). Anchor ids below.
    const menuOn = siteMenuEnabled({
      flag: process.env.NEXT_PUBLIC_WEBSITE_MENU_ENABLED,
      isSample: Boolean(event.is_sample),
    });
    // Open-browse (PR8): the archive tense for post-event empty plates, and
    // whether Details/Story always render (they carry event-level facts + a
    // teaser plate under open-browse, so their menu tabs are never dead).
    const archiveTense = plan.body === 'editorial';
    // Details and Story anchor INSIDE `normalBody()`, which `phasedBody` skips
    // in the save-the-date phase — so both tabs must first ask whether that
    // body renders at all. Without this, open browse forced them on and the
    // taps went nowhere (the council's no-dead-anchors rule, broken by its own
    // open-browse branch).
    const bodyRenders = browsableBodyRenders(plan);
    /* 🏠 THE WELCOME PAGE, for a stranger and for the Maker's canvas (owner
       2026-09-30 — `lib/invitation-welcome.ts`). A stranger has no look to be
       shown (no role), so they meet Reminders and E-Gifts; the canvas draws
       every place so the couple can fill it, in the order the navigator lists. */
    const welcome = welcomeParts({
      stage: pageStage,
      bodyNormal: plan.body === 'normal',
      scenes: plan.publicSafeWidgets.map((w) => w.widget_type),
      identified: false,
      reminders: event.what_to_bring,
      giftHref: doorways.pabuya,
      // 👁 See as › Signed out: the stranger's Welcome, not the canvas's every place.
      maker: isMakerCanvas && sampleViewer === null,
      // 🗂 "Accept gifts? — No" (Your info): the canvas draws no gift place either.
      giftsOff: event.gifts_on === false,
      // 👁 …and no gift place on a stage the couple hid E-Gifts on (`partsOff`, above) — the canvas's too.
    }).filter((part) => part !== 'gifts' || !partsOff.has('gifts'));
    /* 🧭 Stages canvas: each Welcome place is on its own page (`at` — the guest's look is Me's, E-Gifts Welcome's),
       so each is its own run; for every reader the Welcome is one run, as before. */
    const welcomeRuns: ReadonlyArray<readonly (typeof welcome)[number][]> = stagesPages
      ? welcome.map((part) => [part])
      : welcome.length > 0
        ? [welcome]
        : [];
    const detailsScenes = scenesLeftForDetails(plan.publicSafeWidgets, welcome);
    // 📱 On a tabbed page the "Our love story" scene is Our Love Story's page,
    // not a Details section (owner 2026-09-30: each tab its own page). One
    // scene, one tab: it moves, it is never drawn twice.
    const storyScene = tabsOn && !storyOffHere ? (detailsScenes.find((w) => w.widget_type === 'our_love_story') ?? null) : null;
    const detailsSceneList = storyScene ? detailsScenes.filter((w) => w !== storyScene) : detailsScenes;
    // 📖 THE LOVE STORY ONCE (guest text audit 2026-09-30): the "Our love story"
    // scene and the prose `OurStory` below both drew it, so a guest read the
    // couple's story twice in a row. When the scene is on the page, it IS the
    // story; the prose stands in only when it is not.
    const storySceneShown = detailsScenes.some((w) => w.widget_type === 'our_love_story');
    const remindersScene = welcome.includes('reminders')
      ? (plan.publicSafeWidgets.find((w) => w.widget_type === 'what_to_bring') ?? null)
      : null;
    /** On the day the page's sections are Live's — except a supplier's, whose
     *  "Cues" tab IS the day's details. */
    const scenesTab = pageStage === 'event' && vendorCapability === null ? 'live' : 'details';
    /** 📱 A READER's tabbed page — a stranger, a supplier, the couple reading their own page. Never the Stages
     *  canvas, which files by the Maker's own list (`stagesPages`) and is not touched by any of this. */
    const readerFiled = makerPages !== null && stagesPages === null;
    /** The page each of the couple's scenes asks for: the prototype's, else this page's own sections tab. */
    const sceneOwnPage = (w: { widget_type: string }) => ownPage(`w:${w.widget_type}`, scenesTab);
    const menuSections = {
      // 📱 A tab is drawn only when something asks for it: with the Countdown and the Message on Welcome
      // (owner 2026-10-08), Details needs a scene of its OWN.
      details:
        bodyRenders &&
        (plan.openBrowse ||
          (readerFiled ? detailsSceneList.some((w) => sceneOwnPage(w) === 'details') : detailsSceneList.length > 0)),
      // 🔴 THE OWNER SAW THIS ONE: a Story tab on a seven-year-old's birthday.
      // The love story is wedding-by-nature — it asks how the two of them met,
      // and a type with no two people has no answer.
      // 📖 …and only once there is a chapter to land on (`storyTabHasChapter`):
      // open-browse no longer draws it empty — `{}` read as a story.
      // 📜 …and on Save the Date whenever it is on the page: `phasedBody` draws the stage's own body under the film
      // for EVERY event (2026-08-05), so Our Love Story is there with or without open browse — the bar lets Story
      // through as a jump mark (owner 2026-10-15, "Home · Story · Me on Save the Date").
      story:
        weddingOnly.love_story &&
        (bodyRenders || plan.body === 'save_the_date') &&
        storyTabHasChapter(event.love_story, storySceneShown) &&
        !storyOffHere,
      // "Gallery" = the live photo wall ON THE DAY (the livestream is a separate
      // concern) and the recap's own photo run AFTER it. Two different sections
      // in two different phases, one tab — which is what a guest coming back the
      // week after is looking for.
      gallery:
        dayOfPhase === 'live'
          ? plan.liveMediaVisible && Boolean(liveWall)
          : recapHasPhotos,
    };
    // The public widget nodes, factored so both the flag-off and open-browse
    // Details branches render the identical set (no duplication).
    // 🎬 Scroll · Scrub per section — the same scenes as the guest tree, so a
    // stranger following the link sees the page the couple arranged.
    const sceneNodes = (list: typeof detailsScenes) => (
      <HubScenes widgets={list} scrubAllowed={scrubAllowed} stageMarks={stageAutoplayOn}>
      {list.map((widget) => (
      /* One node per widget still (HubScenes pairs by position): the marker
         and the section travel together in one fragment. */
      <Fragment key={widget.widget_id}>
      {makerMark(`w:${widget.widget_type}`)}
      <PublicHideableWidget
        widget={widget}
        stage={pageStage}
        canvasMediaUrls={canvasMediaUrls}
        hubTheme={sceneTheme}
        artKit={artKit}
        ownClipPlays={isMakerCanvas}
        guestView={!isMakerCanvas}
        /* 👗 A host on their own Event Hub keeps every role; a visitor sees the Guests card (owner 2026-10-19). */
        dressCodeEveryRole={viewerIsHost && sampleViewer === null}
        makerEmpty={
          isMakerCanvas && makerDrawsEmpty(widget.widget_type) &&
          (openBrowseContent as Partial<Record<string, boolean>>)[widget.widget_type] === false
        }
        event={event}
        roleNames={roleNames}
        words={clientWords}
        scheduleBlocks={scheduleBlocks}
        scheduleUnreadable={scheduleUnreadable}
        isLive={dayOfPhase === 'live'}
        scheduleEstimated={
          isGuestNowTriggerEnabled() &&
          (dayOfPhase === 'pre' || dayOfPhase === 'inactive')
        }
        ourPhotoUrls={ourPhotoUrls}
      />
      </Fragment>
      ))}
      </HubScenes>
    );
    /* 🧭 STAGES CANVAS — EACH SCENE ON ITS OWN PAGE (`at`, the prototype's `TABS`): the Invitation's Welcome has
       scenes of its own (Countdown, Message), drawn in the prototype's order — reply card · countdown · greeting ·
       message · E-Gifts — so they lead the scenes the other pages keep. Empty for every guest. */
    const stagesLead = stagesPages && pageStage === 'rsvp' ? detailsSceneList.filter((w) => at(`w:${w.widget_type}`, 'details') === leadTab) : [];
    const stagesLeadCut = stagesLead.findIndex((w) => w.widget_type === 'special_message');
    const stagesAround = splitAroundEntourage(pageStage, detailsSceneList.filter((w) => !stagesLead.includes(w)));
    /** A run of scenes, one group per page of the Maker's list, the couple's order kept inside each. */
    const scenesByPage = (list: typeof detailsScenes, gap: 'mt-12' | 'mt-8') =>
      (stagesPages ?? []).map((p) => {
        const mine = list.filter((w) => at(`w:${w.widget_type}`, p) === p);
        return mine.length > 0 ? (
          <Fragment key={p}>{group(p, <div className={`sn-hub-cards ${gap} space-y-4`}>{sceneNodes(mine)}</div>)}</Fragment>
        ) : null;
      });
    /* 🎨 THE DAY'S OWN PARTS — the Maker's canvas only, never a guest: a
       stand-in for each part a guest meets as their own (their table, their
       photos) or only once it happens (a message, a stream), so the couple can
       tap it and pick its style. Same list, same order, same places as the
       navigator (`makerDayPartsOn`): before the stage's sections, right after
       them, or after the entourage. */
    /* 👁 …minus a part the couple hid on this stage ("What guests see" — `partsOff`), as the navigator's list drops it. */
    const dayPartHere = (part: Parameters<typeof fixedTileHidden>[0]) => !fixedTileHidden(part, partsOff);
    const makerDayStandIns = (place: MakerDayPartPlace) =>
      isMakerCanvas
        ? makerDayPartsOn(pageStage, place).filter(dayPartHere).map((part) => (
            <Fragment key={part}>
              {group(at(`f:${part}`, scenesTab), <>
              {sampleBlockMark(`f:${part}`)}
              {makerMark(`f:${part}`)}
              <MakerDayPartStandIn
                part={part as Exclude<FixedStyleScene, 'entourage'>}
                styleName={
                  sceneStylesOn(part, pageStage, event.event_type).find((st) => st.id === fixedStyle(part as FixedStyleScene))?.name ?? null
                }
                styleId={fixedStyle(part as FixedStyleScene)}
              />
              </>)}
            </Fragment>
          ))
        : null;
    // Task #13 — day-of-mode badge surfaces to public-landing viewers too so a
    // guest at the venue without a session cookie still sees "happening now".
    // ONE "Happening now" (owner 2026-10-05: it showed twice, overlapping the
    // card) — when the live spotlight card already says it, the masthead does not.
    // A pill as wide as its words: the masthead's column would stretch it to both sides.
    const dayOfBadge =
      dayOfPhase === 'live' && plan.spotlight?.kind !== 'watch_live' ? (
        <p className="inline-flex w-fit self-center justify-self-center items-center gap-2 rounded-full border border-terracotta px-3 py-1 font-mono text-xs uppercase tracking-[0.15em] text-terracotta">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-terracotta" />
          Happening now
        </p>
      ) : dayOfPhase === 'post' ? (
        <p className="inline-flex w-fit self-center justify-self-center rounded-full bg-ink/10 px-3 py-1 font-mono text-xs uppercase tracking-[0.15em] text-ink/70">
          {clientWords.solemn ? 'Thank you for being here' : 'Thank you for celebrating'}
        </p>
      ) : null;

    /* 🏠 THE DAY'S WELCOME, for a reader without a key: the couple's reminders
       and E-Gifts (a stranger has no look to dress by), and the seat finder
       for whoever may use it. */
    // 🔒 The reminders reach a reader without a key only as the page's own
    // anonymous fence would let them: a public-safe type, not set to "guests
    // only" (`lib/public-widget-allowlist.ts`, `openBrowseWidgetVisibleTo`).
    const dayRemindersPublic =
      PUBLIC_WIDGET_ALLOWLIST.includes('what_to_bring') && dayRemindersRow?.audience !== 'guests_only';
    /* 👑 THE HOST'S DAY DETAILS IS NEVER SHORTER THAN THEIR GUEST'S (owner 15 Dec 2026, "the couple is never shown
       less than their guest"; the day's Details tab, 26 Dec 2026). The host reading their own page gets what an
       invited guest's Details carries without a guest's own row: their own reminders even when set to "guests only"
       (they wrote them), the walking order and the ONE venue with directions. A stranger keeps the anonymous fence.
       The guest's look stays a guest's: the host has no role to dress by here. 🛡 the-host-sees-every-tab-a-guest-sees.test.ts */
    const hostReadsOwnDay = viewerIsHost && !isEditorCanvas;
    /** The couple's Venue scene is on the day's Details, where "Getting there" would repeat it (the guest tree's rule). */
    const hostVenueSceneOnDetails = makerPages !== null && detailsSceneList.some((w) => w.widget_type === 'venue_map' && sceneOwnPage(w) === 'home');
    const dayWelcome = welcomePartsOnTheDay({
      ...dayWelcomeFacts,
      identified: false,
      remindersOn: dayWelcomeFacts.remindersOn && (hostReadsOwnDay || dayRemindersPublic),
      march: hostReadsOwnDay && pageStage === 'event' && entourageShownOn(pageStage) && entourage.length > 0,
      venue: hostReadsOwnDay && pageStage === 'event' && dayVenues.length > 0 && !hostVenueSceneOnDetails,
    });
    /** The walking order is the host's Details on the day, as it is a guest's — so it is not drawn a second time below. */
    const hostMarchOnWelcome = dayWelcome.includes('march');
    const findSeatShown = Boolean(
      insideAllowed && !seatFinderOver && doorwayFacts?.seatingSurfaceEnabled && doorwayFacts?.seatingPublished,
    );
    const anonBar = resolveSiteNav({
        /*
          🔴 WHO IS ACTUALLY LOOKING — this was the literal `{ kind: 'public' }`.

          The owner opened his own wedding page while signed in and the
          bar's last tab said **"Join"** — a stranger's invitation to add
          themselves to the guest list — while the owner ribbon (removed
          2026-10-15) above it said "YOUR LIVE SITE". Two mechanisms on one
          screen, at one moment, disagreeing about who the reader is. He
          asked: *"story and join seems incorrect. is that correct?"* It
          was not.

          🔑 AND `resolveSiteNav` HAD THE ANSWER ALL ALONG. It carries a
          whole `isCouple` arm — "Manage", and the camera unconditionally
          because it is their wedding — that NO CALL SITE COULD EVER
          REACH: the only two callers passed these literals. Unreachable
          code that reads as shipped behaviour, which is this page's
          recurring disease in one line.

          ⚠ THE VENDOR ARM IS STILL UNREACHABLE AND I HAVE NOT FAKED IT.
          `{ kind: 'vendor' }` needs `kits`, and nothing on this page
          resolves them — `VendorCapability` carries the booking, not the
          specialisations. Passing `kits: []` would hand every booked
          supplier the label "Tools" on no evidence. A supplier still gets
          the public bar here; that is a known, stated gap, not a silent
          one, and it belongs to the supplier lane.
        */
        /* 🧭 In the Maker's canvas the bar is the one a GUEST holding their
           key sees (owner 2026-09-26: "show the actual guest bar for that
           stage") — Home · Details · RSVP · Story · Me on the Invitation.
           Since 2026-09-27 a stranger's bar is only Home · Details · Story,
           which is not the bar the couple is designing for. */
        viewer: ownerCapability && !isEditorCanvas ? { kind: 'couple' } : isEditorCanvas ? { kind: 'guest' } : { kind: 'public' },
        phase: navPhase,
        hostAllowsCamera: hostCameraOpen,
        anyChapterPublic: menuSections.gallery,
        // 🖼 Memories once there are photos (owner 2026-10-30) — the couple's and the canvas guest's bar.
        memoriesHasPhotos,
        // 🖼 After the day the recap is the page: Memories only where it draws photos for this reader (F2).
        // 👑 On the day the couple's page draws Memories only as the live wall (`wallShown` below, the same three
        // facts); where it draws none their Memories leaves for their own album (owner 15 Dec 2026: the host's bar is
        // never shorter than an invited guest's).
        galleryDrawn: recapBody
          ? recapGalleryAnchorId !== null
          : ownerCapability && !isEditorCanvas && dayOfPhase === 'live'
            ? Boolean(insideAllowed && plan.liveMediaVisible && (liveWall || liveWallUnreadable))
            : undefined,
        hasStory: menuSections.story,
        hasDetails: menuSections.details,
        hasSchedule: plan.publicSafeWidgets.some((w) => w.widget_type === 'schedule'),
        liveBroadcast: Boolean(plan.liveMediaVisible && watchLive),
        // 📖 After the day: Film and Suppliers, only where the recap drew them.
        postEvent: recapBar,
        destinations: {
          film: openUpHash('film'),
          suppliers: `#${POST_EVENT_SUPPLIERS_ANCHOR}`,
          // Carries the event so the guest camera's refusal screen can
          // send an unrecognised visitor BACK TO THIS INVITATION instead
          // of to Setnayan's homepage — which was the only way off it.
          camera: hostCameraOpen ? `/papic/guest?from=${event.slug}` : null,
          watch: `${publicEventPath(event.slug)}?tab=live`,
          join: `${publicEventPath(event.slug)}/invite`,
          // 👑 The couple's own album (owner 15 Dec 2026). Only the couple: a stranger and the Maker's canvas guest never.
          memories: ownerCapability && !isEditorCanvas ? routes.dashboard.memories(event.event_id) : null,
        },
        stageSlots: STAGE_BAR[pageStage].slots,
        // 🏠 The day's Welcome, when this reader has one (the reminders, E-Gifts,
        // the seat finder) — a tab with nothing behind it is not drawn.
        // 📱 Filed like the Maker (owner 2026-10-08): the day's venue, dress code and march are Welcome's, so
        // they make the tab; the seat finder is Me's — it asks for Welcome only from a reader with no Me.
        hasWelcome:
          dayWelcome.length > 0 ||
          (readerFiled
            ? detailsSceneList.some((w) => sceneOwnPage(w) === 'home') ||
              (entourageShownOn(pageStage) && (entourage.length > 0 || parentNames) && ownPage('f:entourage', scenesTab) === 'home') ||
              (findSeatShown && (ownPage('f:find_your_seat', 'home') === 'home' || !(ownerCapability || isEditorCanvas)))
            : findSeatShown),
        // 📱 Each tab its own page, on the Invitation and The Day.
        tabbed: barTabbed,
    });
    const tabs = pageTabsFor(anonBar);
    pageTabs = tabs;
    const { group } = tabs;
    /* 📱 A READER'S SCENES, EACH ON ITS OWN PAGE (owner 2026-10-08 — `at`, the one filing). Three runs, each in the
       couple's order: the Invitation's Welcome scenes (Countdown, Message — the prototype's Welcome), the scenes
       that stay with this page's sections (`hereScenes`), and those on another tab of this reader's bar
       (`awayScenes` — the day's venue on Welcome). On a page that is one scroll, and in the Stages canvas, every
       scene is `hereScenes`, as before. */
    const sceneTab = (w: { widget_type: string }) => at(`w:${w.widget_type}`, scenesTab);
    const hereTab = readerFiled ? hubTabFor(scenesTab, tabs.inPage) : scenesTab;
    const { lead: readerLead, here: hereScenes, away: awayScenes } = fileScenes({
      scenes: detailsSceneList,
      on: readerFiled,
      leadTab: pageStage === 'rsvp' ? leadTab : null,
      hereTab,
      tabOf: sceneTab,
      ownOf: sceneOwnPage,
    });
    /** A run of scenes, one group per tab of THIS reader's bar, the couple's order kept inside each. `mark`: the
     *  landing mark its first group carries. */
    const scenesByTab = (list: typeof detailsScenes, gap: 'mt-12' | 'mt-8', mark?: string) => {
      const first = tabs.inPage.find((p) => list.some((w) => sceneTab(w) === p));
      return tabs.inPage.map((p) => {
        const mine = list.filter((w) => sceneTab(w) === p);
        return mine.length > 0 ? (
          <Fragment key={p}>
            {group(p, <div id={p === first ? mark : undefined} className={`sn-hub-cards ${gap} space-y-4 scroll-mt-6`}>{sceneNodes(mine)}</div>)}
          </Fragment>
        ) : null;
      });
    };
    /** 🔗 `#site-details` KEEPS LANDING (the cover's own "the day, the place, the story ↓" names it): when the Details
     *  section has nothing of its own to draw, the Welcome's scenes carry the mark. */
    const detailsMarkOnLead = !plan.openBrowse && hereScenes.length === 0 ? SITE_MENU_ANCHORS.details : undefined;
    // 🎒 What to bring follows the entourage on the Invitation (owner 2026-10-07,
    // `splitAroundEntourage`) — drawn right after the entourage mount below.
    const detailsAround = splitAroundEntourage(pageStage, hereScenes);
    const publicWidgetNodes = sceneNodes(detailsAround.before);
    /* ── THE STRANGER'S ONE BUTTON (owner 2026-09-26/27) ─────────────────────
       General details above; ONE way in — "Confirm your Booking" (owner 2026-10-17, verbatim: *"Change the button to
       'Confirm your Booking'"*; it read "Get inside"): "Upload your QR · Sign in", or, for a signed-in account not on
       this list, "Ask to join". A stale or other-event key keeps its one explaining line above the same button.
       THE HOST'S OWN PAGE meets none: a stale or absent guest cookie says nothing about somebody whose host membership
       the database just confirmed (✂ no host strip since 2026-10-15 — the host's page is a guest's). 👁 See as › Signed
       out draws THE DOOR on the canvas — the same GetInside, with no join action bound (a sample viewer asks to join
       nothing). */
    const doorShown = !viewerIsHost && !(vendorCapability || (isEditorCanvas && sampleViewer !== 'signed-out'));
    const strangerDoor = (inFoot: boolean) => (
      <>
        {viewerIsHost ? (
          /* THE HOST'S OWN PAGE: no door (see above). */
          null
        ) : (
        <>
          {reason === 'invalid_invite' ? (
            <p className="mx-auto max-w-prose rounded-md border border-terracotta/30 bg-terracotta/10 px-4 py-3 text-sm text-terracotta-700">
              That invite link doesn&rsquo;t look right — it may have been replaced with a new
              one. Ask your host for your current QR or link; every guest has their own, and
              an old one stops working the moment it&rsquo;s replaced.
            </p>
          ) : reason === 'wrong_event' ? (
            <p className="mx-auto max-w-prose rounded-md border-l-2 border-ink/30 bg-paper-deep px-4 py-3 text-sm text-ink/75">
              You&rsquo;re signed in to a different event&rsquo;s invitation. Open your own
              QR or invite link to switch.
            </p>
          ) : null}
          {vendorCapability || (isEditorCanvas && sampleViewer !== 'signed-out') ? null : (
            <GetInside
              slug={event.slug}
              eventId={event.event_id}
              dock={!isEditorCanvas}
              inFoot={inFoot}
              signedInNotListed={anon.signedInNotListed}
              seatUnread={anon.seatUnread}
              theOrganizer={clientWords.theOrganizer}
              mayAskToJoin={anyoneMayAskToJoin(event.rsvp_ask_config)}
              joinAction={
                sampleViewer === null && oneQrLetsYouIn(event.rsvp_ask_config)
                  ? joinEventAction.bind(null, event.event_id, '')
                  : undefined
              }
            />
          )}
        </>
        )}
      </>
    );
    /* 🦶 THE COVER ALWAYS HAS A WAY ON (live on cale-ice 2026-10-17 — owner: *"where is the RSVP and swipe marker?"* ·
       *"the button shows after the cover?"*). Since the Cover Scene took the whole first screen (100svh), the door that
       stood under the cover was drawn BELOW the fold and the cover itself had no foot — a first screen that ended in
       nothing. So whenever a stranger's cover is drawn (the photo cover or the text one — the same test as the Maker's
       list, `lib/maker-scene-list.ts`), the door moves INTO its foot, where a guest's RSVP button stands, with the
       "Swipe up" hint under it, and is not drawn again below (never twice). A viewer who meets no door (the host, a
       booked supplier, the canvas seen as someone else) gets the RSVP button to the shipped reply door in its place
       (`coverRsvpOf`, the reply page asks a visitor without a key for the passcode first). With no cover drawn the
       door keeps its row below, as before. Held by `the-cover-always-has-a-way-on.test.ts`. */
    /* 📖 AFTER THE DAY THE STORY REPLACES THE INVITATION (owner 2026-11-13, "SIX CALLS SETTLED"; F-W2-53, the live walk
       after #7596): the story's Front Page is the cover, so the invitation's text cover — its "Swipe up" foot — and
       "Find your seat" are not drawn under it. The rest of the page below the story stays (the 2026-08-05 ruling in
       `phasedBody`): the door keeps its own row, the guest's photos and their notice stay reachable. */
    const storyLeads = plan.body === 'editorial';
    const coverHoldsDoor = !storyLeads && (plan.anonymousHeroBanner || !hasHeroMedia);
    const footDoor = coverHoldsDoor && doorShown ? strangerDoor(true) : null;
    /* 🧭 …AND THE HOST'S OWN PAGE HAS ITS RSVP PART (owner 2026-10-17, *"confirm attendance is not doing anything?"* —
       on cale-ice, signed in as its host). The host holds no guest pass, so the reply page sent them straight back to
       `/{slug}` (307) and the tap reloaded the cover. Their page is a guest's (owner 2026-10-15): the Reply card stands
       under the cover as a guest's does, the cover's button took them to it (since 2026-10-26 it opens the Reply
       straight), and the card's button opens the Reply
       as the host's own preview of it (`?preview=draft`, the Maker's "Preview the whole stage" door — verified host
       membership, a sample guest, never a real reply). A booked supplier has no reply to make: no button.
       🗳 …AND THAT PREVIEW WAS THE BUG (owner 2026-10-24, on cale-ice): the page said "Viewing as you", and its Reply
       greeted "Gabriel dela Peña" — the sample is named after a real guest — and asked the host to answer HIS RSVP.
       The card now opens the plain reply page, which replies as the host's OWN row (`readReplyIdentityForEvent`), and
       reads that row's real answer ("You're coming · 1 seat · Change my reply" for a groom already attending). A host
       with no row of their own keeps the card (the cover always has a way on — `the-cover-always-has-a-way-on`), and
       the reply page TELLS them they are not on the list (`NoReplyHere`) — never a sample.
       🛡 `the-reply-is-sent-as-who-the-hub-says.test.ts`.
       🙅 …AND A HOST WITH NO ROW OF THEIR OWN IS NEVER ASKED TO CONFIRM (owner walk 2026-11-27, MASTER-PLAN L3: a host
       on `/maria-and-jose` pressed "Confirm attendance" and met "You're not on this event's guest list"). The couple and
       the hosts do not get the guest's Confirm: the card and the cover's button are drawn only for a host who IS a
       guest here (`hostHasOwnReply`, a live row of their own). Without one, the cover's foot keeps its "Swipe up" hint.
       🛡 `app/[slug]/a-host-is-not-asked-to-confirm.test.ts`. */
    const hostReplyCard =
      viewerIsHost && hostHasOwnReply(hostOwnRsvp) && pageStage === 'rsvp' && plan.rsvpShouldRender && !isEditorCanvas
        ? replyCardOf({
            action: resolveArrivalAction({
              slug: event.slug ?? '',
              rsvpStatus: hostOwnRsvp ?? 'pending',
              eventDate: knownEventDay(event.event_date, event.event_date_precision),
              today: venueDayToday,
              hasPass: false,
              replyOpen: replyOpenHere,
            }),
            replyBy: null,
            seats: 1,
            solemn: clientWords.solemn,
            window: repliesWindow,
            organizer: clientWords.theOrganizer,
            listClosed: plan.guestListClosed,
          })
        : null;
    const strangerCoverRsvp = footDoor
      ? null
      : hostReplyCard
        ? coverRsvpOf({ card: hostReplyCard })
        : pageStage === 'rsvp' && plan.rsvpShouldRender && vendorCapability === null && !viewerIsHost
          ? // 📬 F-W3-25: a reader the page does not recognise is shown the window's own line when replies are shut —
            // never "Confirm attendance" into "Replies are not open yet".
            coverRsvpOf({
              card: null,
              visitorHref: replyDoor,
              window: repliesWindow,
              windowLine: replyWindowWords(repliesWindow, clientWords.theOrganizer)?.line,
            })
          : null;

    return (
      <>
        {/* ══ THE PAGE MOVES AS YOU READ IT ══════════════════════════════════
            `data-pahina-chapters` is the §6 scroll choreography's ONE opt-in
            marker (design 2026-07-25; mechanism in `pahina-motion.tsx`, rules in
            globals.css). Each direct child fades up 22px as the reader reaches
            it.

            🔴 WHY THIS IS HERE NOW: the marker existed on the GUEST tree only.
            So a guest opening their personal link got the choreography and the
            page everyone else sees — the anonymous one, which is what a shared
            link, a QR scan and the couple's own preview all render — got none of
            it. Same page, two behaviours, decided by whether the reader happened
            to hold a cookie.

            ⛔ IT WRAPS THE CONTENT, NOT THE CHROME. The fixed `SiteMenuBar`
            below stays OUTSIDE: it is pinned to the viewport, never scrolls into
            view, and an IntersectionObserver that never fires for it would leave
            the whole bottom bar at opacity 0 — the navigation gone, on a page
            that still looked fine above the fold.

            🔒 NO NEW SAFETY TO GET WRONG, deliberately: this adds a marker and
            nothing else, so it inherits `pahina-motion.tsx`'s fail-visible
            contract verbatim — no IntersectionObserver, reduced motion, or the
            2s self-heal each drop `.pahina-js` and every section is instantly
            visible and static. */}
        {/* 🧍 THE PAGE'S OWN HOLD (`hub-scenes.tsx` `HubPageHold`): on a page with a scene that Leaves by Scrub, the
            whole article — the cover too — stands still while a hand-over plays. With none (every page today)
            nothing is wrapped: the article is the fragment's child exactly as before. */}
        <HubPageHold holds={pageHolds}>
        <article data-pahina-chapters>
        {/* 📱 THE FIRST TAB'S TOP — the Invitation's Welcome, The Day's Live
            (`group`, a no-op on a page that is one scroll). */}
        {group(leadTab, <>
        {/* Menu-shell anchor targets (PR6). aria-hidden zero-height markers so
            the fixed SiteMenuBar's in-page links land on the right sections. */}
        {onePage ? null : <div id={SITE_MENU_ANCHORS.home} aria-hidden className="scroll-mt-6" />}
        {/* Open-browse Home spotlight (PR7). Null (byte-inert) unless
            event.website_open_browse is TRUE; identity-aware.
            ☝ ONE BUTTON (owner 2026-09-26/27): the stranger's "Find your
            invitation" card is a second way in beside "Get inside" — it is not
            drawn; "Get inside" is the one door. */}
        {plan.spotlight && plan.spotlight.kind !== 'find_invite' ? blockMark('spotlight') : null}
        {plan.spotlight && plan.spotlight.kind !== 'find_invite' ? makerMark('f:spotlight') : null}
        {plan.spotlight && plan.spotlight.kind !== 'find_invite' ? (
          <SpotlightCard spotlight={plan.spotlight} occasion={clientWords.occasion} replyHref={replyDoor} />
        ) : null}
        {/* When a hero photo/video is uploaded, render a full-bleed banner
            (normal body only — plan.anonymousHeroBanner). Otherwise fall back
            to the centered text-only treatment inside the normal branch. */}
        {/* 🎬 THE STRANGER'S PHOTO COVER HANDS OVER (hand-over zero, as the guest tree's does — `HubCoverHold`). It is
            the LAST thing in this group, so its rest box holds nothing: what arrives is the next block on the page
            (its door rides in its own foot since 2026-10-17, `footDoor`) — found by the engine, and because the door is the page's action row the
            block after it arrives with it (owner 2026-10-10: *"Together."*). The cover's marker goes in WITH it, so
            the Maker still finds the cover right after its marker.
            🔒 A cover that does not leave — every page today — is not wrapped: the marker and the masthead AS GIVEN. */}
        <HubCoverHold
          leaves={coverStoredToLeave && plan.anonymousHeroBanner}
          boxes={STRANGER_PHOTO_COVER_BOXES}
          cover={<>
        {plan.anonymousHeroBanner ? makerMark('f:hero') : null}
        {plan.anonymousHeroBanner ? (
          /* Pahina masthead (wave A PR-2) — typographic hero; the photo/video is
             demoted to the cover plate below the type (STRUCTURAL: was a
             text-over-scrim banner). Monogram mount + personalization unchanged. */
          <PahinaMasthead
            eyebrow={mastheadEyebrow(clientWords, pageStage === 'event')}
            displayName={event.display_name}
            {...heroElements}
            kitSlot={kitCover}
            twoPeople={clientWords.twoPeople}
            eventDate={event.event_date}
            datePrecision={event.event_date_precision}
            venueName={venueLine}
            badgeSlot={dayOfBadge}
            door={footDoor}
            rsvp={strangerCoverRsvp}
            monogramSlot={coverLogoOff ? null : (
              <HeroMonogram
                event={event}
                monogram={monogram}
                animatedMonogram={animatedMonogram}
                bespokeSvg={bespokeSvg}
                shadow
              />
            )}
            mediaSlot={<HeroBackgroundMedia videoUrl={heroVideoUrl} photoUrl={heroPhotoUrl} />}
            mediaCaption={venueLine}
          />
        ) : null}
          </>}
        />
        </>, { chapters: true })}
        {phasedBody(() => (
          <>
            {/* `data-pahina-first-screen`: this chapter IS the first screen (the
                masthead), so the scroll reveal never hides it — see globals.css. */}
            {group(leadTab, (
            <div data-pahina-first-screen="" className="space-y-6 text-center">
              {/* 🎬 THE STRANGER'S TEXT-ONLY COVER HANDS OVER (`HubCoverHold`): the masthead (its marker with it) in
                  the cover's box, and the rest of THIS wrapper — "Get tickets", the one door — in the rest box. The
                  door is the page's action row, so the block after it arrives with it (owner: *"Together."*).
                  🔒 Not wrapped unless the cover leaves: every page today is drawn exactly as before. */}
              <HubCoverHold
                leaves={coverStoredToLeave && !hasHeroMedia && !storyLeads}
                boxes={ticketUrl || coverHoldsDoor ? STRANGER_TEXT_COVER_BOXES : STRANGER_TEXT_COVER_BOXES_DOOR_FIRST}
                cover={<>
              {!hasHeroMedia && !storyLeads ? makerMark('f:hero') : null}
              {!hasHeroMedia && !storyLeads ? (
                /* Pahina masthead, text-only variant (wave A PR-2). */
                <PahinaMasthead
                  eyebrow={mastheadEyebrow(clientWords, pageStage === 'event')}
                  displayName={event.display_name}
                  {...heroElements}
                  kitSlot={kitCover}
                  card={coverCard ?? undefined}
                  /* 🔗 The link down names only what this viewer's page holds (`hubLinkWords`). */
                  linkWords={hubLinkWords({ place: openBrowseContent.venue_map && detailsSceneList.some((w) => w.widget_type === 'venue_map'), story: menuSections.story || (storySceneShown && openBrowseContent.our_love_story) })}
                  twoPeople={clientWords.twoPeople}
                  eventDate={event.event_date}
                  datePrecision={event.event_date_precision}
                  venueName={venueLine}
                  badgeSlot={dayOfBadge}
                  door={footDoor}
                  rsvp={strangerCoverRsvp}
                  monogramSlot={coverLogoOff ? null : (
                    <HeroMonogram
                      event={event}
                      monogram={monogram}
                      animatedMonogram={animatedMonogram}
                      bespokeSvg={bespokeSvg}
                    />
                  )}
                />
              ) : null}
                </>}
              >
              {/* 🎟 A PUBLIC event's "Get tickets" (owner 2026-09-29) — above the
                  door, for everyone who reads the general details, the host's
                  own view included, so they see what their visitors get. The
                  organizer sells the tickets; this only links to their page. */}
              <GetTickets url={ticketUrl} />
              {/* 🚪 The door's own row — only where no cover holds it (`coverHoldsDoor` above): never drawn twice.
                  🚪 `sn-door-row` (globals.css): the row draws no box of its own, so the door is the first screen's
                  own child and can dock above the bar. */}
              {coverHoldsDoor || viewerIsHost ? null : <div className="sn-door-row">{strangerDoor(false)}</div>}
              {/* 🧭 The host's RSVP part — the Reply card a guest meets here (see `hostReplyCard`). */}
              {hostReplyCard ? <ReplyCardRow card={hostReplyCard} partId={COVER_RSVP_PART} /> : null}
              </HubCoverHold>
              {/* 🪪 "This browser also holds <name>'s invitation. Viewing as you." (`heldPassSlot`) — the host / signed-in
                  stranger's page has no Me, so the line stands right under the cover. */}
              {heldPassSlot && !isEditorCanvas ? <div className="mx-auto mt-6 max-w-prose px-4">{heldPassSlot}</div> : null}
              {/* 📜 One page: Home lands after the cover and its one door (see the guest tree). */}
              {onePage ? <div id={SITE_MENU_ANCHORS.home} aria-hidden data-home-after-cover="" className={ONE_PAGE_HOME_MARK} /> : null}
            </div>
            ), { chapters: true })}

            {/* Public event-day bar (owner 2026-06-28) — gives the no-guest /
                host-preview view the same bottom chrome a real guest sees, so the
                three event-day views stop looking like different pages. Fixed-position
                and self-hiding: renders nothing outside the live/post window (both
                inputs fall to false/null). */}
            {/* The anonymous tree's own legacy bottom bar. Same retirement as
                GuestHubBar (PR11): it is `fixed bottom-0 z-40`, the menu is
                `z-30`, so wherever both render this one covers the menu whole.
                Its two bottom controls (camera · photos) are slots the menu
                resolves for every viewer, so they go. Its day-of "Live hub"
                chip went on 20 Nov 2026: `/hub` is this page's Live now. */}
            {isEditorCanvas ? null : (
            <PublicEventDayBar
              /* 🔒 Inside content — the camera, the photos, the day-of hub — is
                 handed to nobody without a key (`insideAllowed` above). With all
                 three withheld the bar draws nothing at all. */
              candidCameraActive={insideAllowed && publicCandidCameraActive}
              photosHref={insideAllowed ? publicAlbumHref : null}
              /* 🧭 No "Live hub" chip (20 Nov 2026, one bar per stage): `/hub` is no longer a second
                 screen — it sends a visitor here, to Live. */
              menuOn={menuOn}
            />
            )}

            {/* Find your seat — the FREE guest finder (seat-finding PR 1). Pure
                navigation on the public landing. A guest who scanned the shared
                venue QR taps this, types their name, and sees their table — no
                app, no login, no paid SKU. */}
            {/* 🪑 2026-09-30 (owner: "seat plan is only on the day"): shown only
                once guests may see their seats — the one rule
                (lib/guests-may-see-seats.ts, via `doorwayFacts.seatingPublished`),
                never a door to a "not yet" page. After The Day has closed it goes
                (`seatFinderOver`): there is no seat left to find. */}
            {/* 🏠 The day's Welcome begins here — the seat finder is its table.
                📱 For a reader whose bar has a Me the finder is Me's (owner 2026-10-08; prototype: Me · seats);
                the Stages canvas keeps it where it drew it. */}
            {pageStage === 'event' ? group('home', <div id={SITE_WELCOME_ANCHOR} aria-hidden className="scroll-mt-6" />, { quiet: true }) : null}
            {group(stagesPages ? 'home' : readerAt('f:find_your_seat', 'home'), <>{insideAllowed && !storyLeads && !seatFinderOver && doorwayFacts?.seatingSurfaceEnabled && doorwayFacts?.seatingPublished ? (
            <div className="mt-8 text-center">
              <Link
                href={`${publicEventPath(event.slug)}/find-seat`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink/15 bg-cream px-5 py-2.5 text-sm font-medium text-ink/75 shadow-sm hover:border-terracotta hover:text-terracotta-700"
              >
                <MapPin aria-hidden className="h-4 w-4" strokeWidth={1.75} />
                Find your seat
              </Link>
            </div>
            ) : null}</>)}

            {/* Panood Watch-Live — anonymous path FIRST: the remote relatives
                clicking the shared link from Messenger are exactly the cookie-less
                viewers this exists for. Follows the broadcast, not the calendar
                (owner-ruled 2026-09-02): `watchLive` is only ever set when the
                couple's links resolve, so no dayOfPhase gate is needed here. */}
            {/* 🎨 THE LIVE HUB'S STYLE — style A (no pick) draws the player and the
                wall exactly as before; Theatre / Wall first arrange the SAME two
                blocks together (`live-hub-styles.tsx`). */}
            {(() => {
              /* 🧱 The live hub's own Animate (`lib/block-looks.ts`; animate only — both pieces are dark cards): the
                 block's mark rides with EACH piece, right before its root, only when that piece is drawn. */
              const playerPart = (
                <>
                {plan.liveMediaVisible && watchLive ? (
                  <>
                  {/* 📺 The "Watch live" card's door lands HERE for a viewer with no ticket (#8907 review 1) — the
                      guest tree's group carries the same id; only one tree renders per request. */}
                  {blockMark('live_hub')}
                  <section id={SITE_WATCH_LIVE_ANCHOR} className="mt-10 scroll-mt-24">
                    <WatchLiveBlock watchLive={watchLive} slug={event.slug ?? ''} occasion={clientWords.occasion} />
                  </section>
                  </>
                ) : plan.liveMediaVisible && streamUnreadableNote ? (
                  <section id={SITE_WATCH_LIVE_ANCHOR} className="mt-10 scroll-mt-24">{streamUnreadableNote}</section>
                ) : null}
                </>
              );
              const wallPart = (
                <>
                {/* Live Photo Wall mirror — anonymous visitors at the venue (master-QR
                    scans without a guest cookie) get the live wall too during the
                    celebration window. Same screened feed as the projector. The id is the
                    anchor the event-day bar's "Photos" button scrolls to (publicAlbumHref
                    above) — scroll-margin keeps it clear of the fixed bottom bar. */}
                {/* 🔑 LAU-33 · THE MEASUREMENT REACHES THE RENDER. When the wall read
                    was attempted and FAILED, say so. Without this the section simply
                    was not there, which is byte-identical to "this couple does not
                    own LIVE_WALL" and to "they turned the guest mirror off" — so a
                    broken wall looked exactly like a setting, and nobody asked.
                    Same anchor id, so the event-day bar's "Photos" button still
                    lands somewhere that explains itself. */}
                {insideAllowed && dayOfPhase === 'live' && plan.liveMediaVisible && !liveWall && liveWallUnreadable ? (
                  <>
                  {blockMark('live_hub')}
                  <section id="live-photo-wall" className="mt-10 scroll-mt-6">
                    <p className="rounded-lg bg-ink/5 px-4 py-3 text-center text-sm text-ink/70">
                      {LIVE_WALL_UNREADABLE_LINE}
                    </p>
                  </section>
                  </>
                ) : null}

                {insideAllowed && dayOfPhase === 'live' && plan.liveMediaVisible && liveWall ? (
                  <>
                  {blockMark('live_hub')}
                  <section id="live-photo-wall" className="mt-10 scroll-mt-6">
                    <span id={SITE_MENU_ANCHORS.gallery} aria-hidden className="sr-only" />
                    <LiveWallBlock
                      slug={event.slug}
                      initialTiles={liveWall.tiles}
                      initialCount={liveWall.count}
                      initialCaption={liveWall.caption}
                      initialChallenge={liveWall.challenge}
                      initialChallengeMeasured={liveWall.challengeMeasured}
                      timeZone={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
                    />
                  </section>
                  </>
                ) : null}
                </>
              );
              // The same two gates the blocks above carry — an arrangement never
              // draws a frame around a block this visitor would not be shown.
              /* 📺 A failed stream read stands where the player would (#8907 review 2, B1): the same slot, every path. */
              const playerShown = Boolean(plan.liveMediaVisible && (watchLive || streamUnreadableNote));
              const wallShown = Boolean(
                insideAllowed && dayOfPhase === 'live' && plan.liveMediaVisible && (liveWall || liveWallUnreadable),
              );
              // 📱 Live is the stream (and the couple's arrangement of stream and
              // wall); on its own the wall is the Gallery's — everyone's photos.
              return liveHubArranged && (playerShown || wallShown) ? group('live', (
                <div className="mt-10">
                  {blockMark('live_hub')}
                  <LiveHubArrangement
                    sceneStyle={liveHubStyle}
                    player={playerShown ? playerPart : null}
                    wall={wallShown ? wallPart : null}
                  />
                </div>
              )) : (
                <>
                  {tabs.on ? (playerShown ? group('live', playerPart) : null) : playerPart}
                  {tabs.on ? (wallShown ? group('gallery', wallPart) : null) : wallPart}
                </>
              );
            })()}

            {/* Public widgets — owner directive 2026-05-23. Renders the
             *  host-configured hideable widgets that carry event-level data
             *  only (no guest-personalized fields), in the display order set
             *  via the widget editor at /dashboard/[eventId]/website. Only
             *  the PUBLIC_WIDGET_ALLOWLIST types pass the plan's fence —
             *  guest-personalized widgets (qr_card · rsvp · greeting ·
             *  event_details · your_photos) need a guest session to be
             *  meaningful and are excluded by construction. Each widget
             *  sub-component is reused from the guest tree — same visual
             *  treatment, just a thinner per-type dispatcher because the
             *  anonymous path doesn't have a guest object to pass. */}
            {/* 👤 The guest-link scenes, in place, in the Maker's canvas only
                ("Your guest" — `maker-guest-scenes.tsx`). Guests: nothing here. */}
            {/* 🧭 STAGES CANVAS: each of the three is ON ITS OWN PAGE (`at`) — measured 08 Oct, they stood outside
                every tab's group and were drawn on all of them. The Welcome's own scenes sit between them, in the
                prototype's order (reply card · countdown · greeting · message). */}
            {stagesPages ? (
              <>
                {plan.rsvpShouldRender
                  ? group(at('f:rsvp', 'home'), <MakerGuestScenes show={{ greeting: false, pass: false, rsvp: true }} when={greetingWhen(event.event_date, event.event_date_precision)} solemn={clientWords.solemn} mark={makerMark} />)
                  : null}
                {scenesByPage(stagesLeadCut < 0 ? stagesLead : stagesLead.slice(0, stagesLeadCut), 'mt-12')}
                {plan.greetingShouldRender
                  ? group(at('f:greeting', leadTab), <MakerGuestScenes show={{ greeting: true, pass: false, rsvp: false }} when={greetingWhen(event.event_date, event.event_date_precision)} solemn={clientWords.solemn} mark={makerMark} />)
                  : null}
                {scenesByPage(stagesLeadCut < 0 ? [] : stagesLead.slice(stagesLeadCut), 'mt-12')}
                {plan.qrCardShouldRender
                  ? group(at('f:pass', 'me'), <MakerGuestScenes show={{ greeting: false, pass: true, rsvp: false }} when={greetingWhen(event.event_date, event.event_date_precision)} solemn={clientWords.solemn} mark={guestSceneMark} />)
                  : null}
              </>
            ) : null}
            {/* 📱 A reader's Welcome scenes (Countdown · Message), where the canvas draws them above. */}
            {readerFiled ? scenesByTab(readerLead, 'mt-12', detailsMarkOnLead) : null}
            {isMakerCanvas ? (
              <MakerGuestScenes
                show={
                  stagesPages
                    ? { greeting: false, pass: false, rsvp: false }
                    : { greeting: plan.greetingShouldRender, pass: plan.qrCardShouldRender, rsvp: plan.rsvpShouldRender }
                }
                when={greetingWhen(event.event_date, event.event_date_precision)}
                solemn={clientWords.solemn}
                mark={guestSceneMark}
              />
            ) : null}
            {/* 🏠 WELCOME — after the reply, before Details (owner 2026-09-30).
                A stranger meets Reminders and E-Gifts here; the Maker's canvas
                draws all three places, each after its navigator marker. */}
            {welcomeRuns.map((parts) => (
              <Fragment key={parts.join()}>
              {group(stagesPages ? at(WELCOME_PART_CANVAS[parts[0]!], 'home') : 'home', (
              <div className="mt-12">
                <GuestWelcome
                  partLooks={welcomeLooks}
                  parts={parts}
                  artKit={artKit}
                  words={clientWords}
                  look={null}
                  reminders={
                    remindersScene ? (
                      <PublicHideableWidget
                        widget={remindersScene}
                        canvasMediaUrls={canvasMediaUrls}
                        hubTheme={sceneTheme}
                        artKit={artKit}
                        ownClipPlays={isMakerCanvas}
                        guestView={!isMakerCanvas}
                        makerEmpty={
                          isMakerCanvas &&
                          (openBrowseContent as Partial<Record<string, boolean>>).what_to_bring === false
                        }
                        event={event}
                        words={clientWords}
                        scheduleBlocks={scheduleBlocks}
                        scheduleUnreadable={scheduleUnreadable}
                        isLive={dayOfPhase === 'live'}
                        ourPhotoUrls={ourPhotoUrls}
                      />
                    ) : null
                  }
                  giftHref={doorways.pabuya}
                  /* 🧱 The canvas's samples of E-Gifts and What to wear stand behind their blocks' marks, then the
                     Maker's own marker (`guestSceneMark`): a look picked there is drawn by the rules a guest gets. */
                  mark={guestSceneMark}
                  giftWishes={doorways.wishes}
                  giftContent={giftPage}
                  maker={isMakerCanvas}
                />
              </div>
              ))}
              </Fragment>
            ))}
            {/* 🏠 THE DAY'S WELCOME (owner 2026-09-30, "THE DAY'S MENU HAS
                FIVE") — for a reader without a key, the couple's Reminders and
                E-Gifts. Never on the Maker's canvas (`welcomePartsOnTheDay`). */}
            {dayWelcome.length > 0 ? group('home', (
              <div className="mt-12">
                <GuestWelcome
                  partLooks={welcomeLooks}
                  parts={dayWelcome}
                  artKit={artKit}
                  words={clientWords}
                  look={null}
                  reminders={
                    dayRemindersRow ? (
                      <PublicHideableWidget
                        widget={dayRemindersRow}
                        canvasMediaUrls={canvasMediaUrls}
                        hubTheme={sceneTheme}
                        artKit={artKit}
                        ownClipPlays={isMakerCanvas}
                        guestView={!isMakerCanvas}
                        event={event}
                        words={clientWords}
                        scheduleBlocks={scheduleBlocks}
                        scheduleUnreadable={scheduleUnreadable}
                        isLive={dayOfPhase === 'live'}
                        ourPhotoUrls={ourPhotoUrls}
                      />
                    ) : null
                  }
                  giftHref={doorways.pabuya}
                  mark={giftsBlockMark}
                  giftWishes={doorways.wishes}
                  giftContent={giftPage}
                  march={hostMarchOnWelcome ? <>{blockMark('entourage')}{parentsBlock()}{entourageShownOn(pageStage) ? <EntourageSection groups={entourage} id="site-entourage" sceneStyle={entourageStyle} myGuestId={viewerIsHost && !isEditorCanvas && sampleViewer === null ? hostOwnGuestId : null} heading={entourageWord(clientWords.solemn).the} /> : null}</> : null}
                  venue={<DayDirections venues={dayVenues} />}
                />
              </div>
            )) : null}
            {makerDayStandIns('before')}
            {stagesPages ? (
              /* 🧭 STAGES CANVAS: "THE DETAILS · WHEN · WHERE" on its page, then each scene on its own (`at`) —
                 the Love Story never at the foot of Details, the day's venue and dress code on Welcome. */
              <>
                {plan.openBrowse ? group(at('f:details', scenesTab), (
                  <section id={SITE_MENU_ANCHORS.details} className="mt-12 space-y-8 scroll-mt-6">
                    {/* 📖 Never an empty plate under the story (F-W2-53): "No program was published…" after the day. */}
                    {detailsSceneList.length === 0 && !storyLeads ? (
                      <SectionEmptyPlate kind="details" pastTense={archiveTense} occasion={clientWords.occasion} />
                    ) : null}
                  </section>
                )) : null}
                {scenesByPage(stagesAround.before, 'mt-12')}
              </>
            ) : (
            <>
            {group(scenesTab, plan.openBrowse ? (
              // Open-browse Details — always present so the tab is never dead:
              // event-level facts (the anonymous event_details variant — §5.10),
              // the public widgets, then a teaser plate when nothing is filled.
              <section id={SITE_MENU_ANCHORS.details} className="mt-12 space-y-8 scroll-mt-6">
                <div className="sn-hub-cards space-y-4">{publicWidgetNodes}</div>
                {detailsSceneList.length === 0 && !storyLeads ? (
                  <SectionEmptyPlate kind="details" pastTense={archiveTense} occasion={clientWords.occasion} />
                ) : null}
              </section>
            ) : hereScenes.length > 0 ? (
              <section id={SITE_MENU_ANCHORS.details} className="mt-12 space-y-8 scroll-mt-6">
                <div className="sn-hub-cards space-y-4">{publicWidgetNodes}</div>
              </section>
            ) : null)}
            {/* 📱 …and the scenes whose page is another tab of this reader's bar (the day's venue on Welcome). */}
            {scenesByTab(awayScenes, 'mt-12')}
            </>
            )}

            {makerDayStandIns('after')}

            {/* THE ENTOURAGE — under Details, never a sixth tab (owner ruling
                2026-09-14). Its own anchor so the couple can link straight at
                it; no slot, so `_lib/site-nav.ts`'s five-slot budget is
                untouched. Draws nothing when nobody holds a role.

                No `previewHref` (owner, 2026-09-26: "same goes to the guest
                list" — it should not "see other [list]", it should extend as
                needed). Everyone shows inline; `/[slug]/everyone` keeps
                working for old links, it just isn't linked from here. */}
            {/* 📏 A4-B05 (c), approved drawing § 01: 24 px between the block above (the venue) and "The entourage" eyebrow —
                it sat flush. On the section itself (`gapAbove`; `group()` drops its own wrapper when the tabs are off), so
                nothing is drawn when the entourage is empty; the guest tree's own wrapper already pads it, so this tree only. */}
            {hostMarchOnWelcome ? null : group(at('f:entourage', scenesTab), <>{entourageShownOn(pageStage) ? blockMark('entourage') : null}{parentsBlock(true)}{entourageShownOn(pageStage) ? <EntourageSection groups={entourage} id="site-entourage" sceneStyle={entourageStyle} myGuestId={viewerIsHost && !isEditorCanvas && sampleViewer === null ? hostOwnGuestId : null} heading={entourageWord(clientWords.solemn).the} gapAbove /> : null}</>)}
            {stagesPages ? scenesByPage(stagesAround.after, 'mt-8') : detailsAround.after.length > 0 ? group(scenesTab, <div className="sn-hub-cards mt-8 space-y-4">{sceneNodes(detailsAround.after)}</div>) : null}

            {makerDayStandIns('last')}

            {/* Our Story — the couple's love story on the run-up paths (rsvp/event).
                The normal body only renders pre-event (STD + editorial are separate
                branches), so this naturally stays off the post-event Editorial.
                Under open-browse a teaser plate stands in when there's no story so
                the Story tab never lands on nothing. */}
            {group(at('w:our_love_story', 'story'), <>
            {/* 📱 On a tabbed page the "Our love story" scene is this tab's own
                page (it left Details above), in the couple's scene look. */}
            {storyScene ? (
              <div id={SITE_MENU_ANCHORS.story} className="sn-hub-cards mt-12 space-y-4 scroll-mt-6">
                {sceneNodes([storyScene])}
              </div>
            ) : null}
            <div id={storySceneShown ? undefined : SITE_MENU_ANCHORS.story} className="scroll-mt-6">
              {storySceneShown ? null : storyOffHere || !weddingOnly.love_story ? null : event.love_story ? (
                <OurStory loveStory={event.love_story} variant="full" />
              ) : plan.openBrowse && !storyLeads ? (
                <SectionEmptyPlate kind="story" pastTense={archiveTense} occasion={clientWords.occasion} />
              ) : null}
            </div>
            </>, { quiet: !storyScene && (storySceneShown || storyOffHere || !weddingOnly.love_story || !(event.love_story || plan.openBrowse)) })}
          </>
        ))}
        {/* Me tab — under open-browse a cookie-less visitor gets designed
            find-mode (§1.1); otherwise the account/claim affordance lives in the
            fixed PublicEventDayBar and this marker just gives the tab a landing. */}
        {group('me', <>{plan.openBrowse && viewerIsHost ? (
          /* The host half of the Me tab. `FindModeCard` asks "Have an
             invitation?" and offers "Open my invitation" — a dead end for the
             person who ISSUES the invitations, and the tab must still land
             somewhere, so it says what this page is instead of pointing them
             at a door that is not theirs. Copy only; no control moves here.
             📖 After the day (F-W2-53): the tab still lands here and says nothing — never "You don't need an
             invitation" under the story, and never the stranger's "Open my invitation" card either. */
          storyLeads ? <div id={SITE_MENU_ANCHORS.me} aria-hidden className="scroll-mt-6" /> : (
          <section id={SITE_MENU_ANCHORS.me} className="mt-12 scroll-mt-6">
            <div className="rounded-2xl border border-ink/10 bg-white/70 px-6 py-8 text-center shadow-sm">
              <p className="font-serif text-lg text-ink">You&rsquo;re the host</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-ink/70">
                You don&rsquo;t need an invitation to your own {watchLiveOccasion(clientWords.occasion)}. Guests
                who open their personal link see their greeting, seat and RSVP in this spot.
              </p>
            </div>
          </section>
          )
        ) : plan.openBrowse && archiveTense ? (
          /* ☝ Before the day a stranger's one door is "Get inside" (owner
             2026-09-26/27) — the "Open my invitation" card would be a second.
             After the day it asks something different ("Were you a guest? Claim
             your photos"), so it stays there. */
          <section id={SITE_MENU_ANCHORS.me} className="mt-12 scroll-mt-6">
            <FindModeCard slug={event.slug} reason={reason} pastTense={archiveTense} occasion={clientWords.occasion} />
          </section>
        ) : (
          <div id={SITE_MENU_ANCHORS.me} aria-hidden className="scroll-mt-6" />
        )}</>, { quiet: !(plan.openBrowse && (viewerIsHost || archiveTense)) })}
        {/* 🧭 Stages canvas: every page of the Maker's list has a page here (`rest`). Nothing for a guest. */}
        {tabs.rest()}
        {/* Open-browse menu shell (PR6) — fixed bottom tab bar of in-page
            anchors. Flag-dark (NEXT_PUBLIC_WEBSITE_MENU_ENABLED) + always on for
            the sample event. Coexists with PublicEventDayBar until PR11 retires
            the old bars. */}
        {/* The bar renders what the RULES resolved — it settles nothing itself.
            Papic's gate is the host's switch (owner 2026-08-03: "the papic service
            will always run but the host of the event has the power to allow use and
            not allow use"); closed ⇒ DRAWN AND LOCKED, never absent, because the
            camera is part of what the invitation promises. */}
        </article>
        </HubPageHold>
        {(() => {
          /* 🧭 ONE VALUE, TWO READERS: the tab bar a guest sees, and — in the
             Maker's canvas only — the navigator's tabs (`data-maker-bar`), so
             the two can never disagree (owner 2026-09-26: *"this depends on
             what menu they are looking at"*). */
          return (
            <>
              {isMakerCanvas && menuOn ? (
                <span hidden data-maker-bar={JSON.stringify(makerBarItems(anonBar))} />
              ) : null}
        {menuOn && showGuestBars ? (
          <SiteMenuBar
            slots={anonBar}
            onePage={onePage && tabs.on}
          />
        ) : null}
        {/* 📱 Each tab its own page — the hub shell's page frame shows one page
            at a time and keeps its address (`hub/hub-shell.tsx`); 📜 on a one-page
            stage that is the one page or Me (owner 2026-10-15). */}
        {menuOn && showGuestBars && tabs.on ? <HubShell frame="page" slots={anonBar} onePage={onePage} /> : null}
            </>
          );
        })()}
      </>
    );
  };

  /** The guest tree — verbatim the old InvitationSite body. */
  const guestTree = (g: GuestSiteIdentity) => {
    const {
      guest,
      guestLiveGallery,
      guestOwnShots,
      poolGalleryOpen,
      earlyOwnShots,
      supplierPageNotices,
      seatPassActive,
      needsFaceEnroll,
      guestHubData,
      seatMap,
      papicGuest,
      showClaimAccountCta,
      account,
      profileDetails,
      eventVendorCredits,
      hubFavorites,
      saveFlash,
      rsvpFlash,
      faceMode,
      faceTaggingAskable,
    } = g;
    /* 🧍‍♀️➡️🧍 THE ROLE THIS GUEST DRESSES AND ARRIVES AS (owner 2026-10-27: "giving them the role and dress code, call time,
       etc"). A proxy wears the role they stand in for — every reader below of a dress code, a call time or a role word
       takes `dressRole`, never `guest.role` (`effectiveRoleOf`, 🔒 lib/a-proxy-wears-the-role.test.ts). Everyone else's
       is their own role, so nothing moves for them. */
    const standIn = guest.stand_in ?? null;
    const dressRole = effectiveRoleOf(guest, standIn?.standingInFor);
    const guestAsRole = dressRole === guest.role ? guest : { ...guest, role: dressRole };

    // 🔒 A SIDE EXISTS ONLY WHERE TWO PEOPLE DO (2026-09-30). "Bride's side /
    // Groom's side / Both sides" was built for every event type, so a debut's
    // guest read "Side: Both sides". `side_labels` in lib/wedding-only-parts.ts
    // has always said which types may show it; nothing read it. Null = no side
    // rendered anywhere on this guest's page.
    const sideLabel: string | null = !weddingOnly.side_labels
      ? null
      : guest.side === 'both'
        ? 'Both sides'
        : guest.side === 'bride'
          ? "Bride's side"
          : "Groom's side";

    const isLimitedPlusOne =
      guest.plus_one_of_guest_id !== null && guest.plus_one_mode === 'limited';

    // Task #13 — when the wedding is live (T-1h .. T+8h), surface the schedule +
    // QR card prominently at the top so a guest at the venue with weak WiFi sees
    // the load-bearing information first; the rest of the page (RSVP, dress code,
    // photo moments) stays available below for offline-cached reads.
    const isLive = dayOfPhase === 'live';
    const isPost = dayOfPhase === 'post';

    /* 📅 THE DAY TEMPLATE (owner-approved 8 Dec 2026, "Approve, build it" — PR #8894 `PLAN.md`): on The Day, Live is
       what is on right now. Its first screen holds only the announcement (pinned by the layout), the ticket with the
       table as its one big value, My seat · Directions · E-Gifts, and Now · Next; the rest follows in the order the
       moment of the day asks for (`liveOrder`, lib/day-moment.ts). The moment is read by the ONE reader the program
       itself uses (`dayNowNext`), at this render's instant; the Now · Next block keeps reading it while open. */
    const dayTemplate = dayTemplateOn;
    const dayRenderedAt = Date.now();
    const dayClosesMs = theDayFor(event)?.closesMs ?? null;
    const dayEventTz = eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude);
    const dayNn = dayTemplate
      ? dayNowNext({ blocks: withoutBackstage(scheduleBlocks), eventTz: dayEventTz, nowMs: dayRenderedAt, nowTrigger: isGuestNowTriggerEnabled(), closesMs: dayClosesMs })
      : null;
    const dayMoment = dayNn ? dayMomentOf(dayNn) : 'none';
    /** 🎫 A guest who holds a ticket on the day sees the ticket first; a viewer with none, the stream (owner 8 Dec, Q4). */
    const dayTicketHolder = pageStage === 'event' && g.passCard === 'pass';
    /** 🍽 The course being served — only while its program moment is on (PLAN §5.2). */
    const dayCourse =
      dayNn && dayMoment === 'during' && Array.isArray(guestMenu) ? menuCourseNow(guestMenu, dayNn.ordered[dayNn.currentIndex]?.label) : null;
    /** 💬 The message door — ONE rule for Live and Me (review 1, item 4): only where Live's order carries it, so never
     *  after the last moment. Each place has its own anchor (`#day-message` on Live, `#me-day-message` on Me). */
    const dayMessageDoorTo =
      dayTemplate && dayMessageTo && liveOrder({ moment: dayMoment, ticketHolder: dayTicketHolder }).includes('message') ? dayMessageTo : null;

    /*
      ── ON THE DAY, THE INVITATION LEADS WITH THE ROOM (arrival board
         "5 · On the day"). What is happening now, the pass, the camera; the
         planning rows step back behind them.

      ⏱ THE ONE CLOCK DECIDES THE DAY (owner ruling, 10 Nov 2026). "Today" is
         `theDayCalendarDay` at the VENUE: a date is today from 06:00 on it to
         06:00 the next morning — the same two instants The Day opens and closes
         on — and is compared with `event_date` as `YYYY-MM-DD` STRINGS (never
         `new Date(event_date)`, which is midnight UTC). It used to be
         `manilaToday()`, midnight to midnight, so the lead rearranged the page
         at 00:00 on the wedding morning, six hours before The Day opened, and
         stepped back at midnight in the middle of the reception. See
         lib/day-of-lead.ts.
    */
    const dayOfLead = resolveDayOfLead({
      eventDate: knownEventDay(event.event_date, event.event_date_precision),
      today: theDayCalendarDay(eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)),
      rsvpStatus: guest.rsvp_status,
      hasPass: plan.qrCardShouldRender,
      hasSchedule: scheduleBlocks.length > 0,
      hasCamera: Boolean(papicGuest) || needsFaceEnroll,
    });

    // Open-browse MENU SHELL (PR6, flag-dark; always on for the sample event).
    // Mirrors anonymousTree, so a guest gets the SAME five-tab structure (§1.1).
    // The markers + the fixed bar render ONLY when the menu is enabled, so a
    // flag-off real event keeps its exact DOM (the PR7 flag-off goldens stay
    // byte-stable). Present-flags gate each middle tab to a section that
    // actually rendered on THIS guest page (no dead anchors — the council rule).
    const menuOn = siteMenuEnabled({
      flag: process.env.NEXT_PUBLIC_WEBSITE_MENU_ENABLED,
      isSample: Boolean(event.is_sample),
    });
    // Same guard as the anonymous tree: the guest's Details/Story anchors are
    // sr-only spans inside the normal body, so they are absent in the phases
    // `phasedBody` does not reach.
    const guestBodyRenders = browsableBodyRenders(plan);
    /* 🏠 THE WELCOME PAGE (owner 2026-09-30 — `lib/invitation-welcome.ts`):
       this guest's look · the couple's Reminders · E-Gifts, after the reply.
       Reminders LEAVES Details for it; the dress code stays on Details as the
       everyone view, and this guest's own half moves to Welcome. */
    /* 👤 INVITATION › ME — THE FOUR FOR-EACH-GUEST PARTS (owner 2026-10-06,
       `lib/guest-me-parts.ts`): List only · Guests reply, a guest on the list,
       and only the facts their own row carries. Drawn on the Invitation's Me
       tab (a tabbed page — Me is a page of its own there).
       👗 What to wear is the Dress code's own "you" half, so it keeps the Dress code's place on this stage: a couple who
       hid the Dress code here ("WHAT GUESTS SEE", DECISION_LOG 2026-10-10 — withheld at the source) hides this guest's
       Wear with it, exactly as the Welcome's look it replaced (`welcomeParts` needs `dress_code` among the scenes).
       Every guest has these parts since 2026-10-26 (owner: "EVERY GUEST GETS THE NEW GUEST SIDE"). */
    const meFactsHere = guestMeFacts({
      role: dressRole ?? null,
      dressCodeConfig: event.dress_code_config ?? null,
      rolePalette: event.role_palette,
      roleNames,
      comingWith,
      guestsArriveBy,
      person: { ...guestNamePartsOf(guest), attire: guestAttireOf(guest) },
    });
    const meParts =
      pageStage === 'rsvp' && tabsOn && !isMakerCanvas
        ? guestMePartsShown({
            getIn: readGuestsGetIn(event.rsvp_ask_config),
            listed: readerIsListed({ kind: 'guest', entrySource: (guest as { entry_source?: string | null }).entry_source ?? null }),
            saidNo: guest.rsvp_status === 'declined',
            facts: { ...meFactsHere, wear: meFactsHere.wear && plan.hideableInOrder.some((w) => w.widget_type === 'dress_code') },
          })
        : [];
    /* 💌 THE HOSTS' NOTE TO THIS GUEST (owner 2026-10-20, `guestMeNoteShown`): under Your role on Me, by the same gate
       as the four parts — and read from THIS reader's own row (`loadGuestOwnRow`), so it is only ever theirs. Never on
       the Maker's canvas (no real guest is reading it there). */
    /* 🪑👗 CHOOSE YOUR LOOK (seat plan step E, approved drawing v8) — this guest's look in the 3D seat plan, on Me
       under What to wear, by the same gate as the four parts (a guest on the list, List only · Guests reply; never the
       Maker's canvas). Its role and dress code come from the one place the room and the save read
       (`seatLookPlaceOfGuest`), from this guest's own row, so what they pick here is what the room draws. A stand-in
       picks within the role they stand in for (`dressRole`), as the save does. */
    // ⏸ Not drawn while the mannequin is not ready (`SEAT_MANNEQUIN_READY`, owner 2026-12-03): the sheet previews it.
    const seatLookPlace =
      SEAT_MANNEQUIN_READY && pageStage === 'rsvp' && tabsOn && !isMakerCanvas &&
      readGuestsGetIn(event.rsvp_ask_config) === 'list' &&
      readerIsListed({ kind: 'guest', entrySource: (guest as { entry_source?: string | null }).entry_source ?? null })
        ? seatLookPlaceOfGuest({
            role: dressRole,
            dressCodeConfig: event.dress_code_config ?? null,
            palette: resolveDisplayPalette(sanitizeRolePalette(event.role_palette)),
            person: { ...guestNamePartsOf(guest), attire: guestAttireOf(guest) },
          })
        : null;
    const lookDoor = seatLookPlace ? (
      <ChooseYourLook
        eventId={event.event_id}
        look={seatLookOf(seatLookPlace, savedSeatLooks?.byGuest.get(guest.guest_id))}
        code={seatLookPlace.code}
        codeLabel={seatLookPlace.codeLabel}
      />
    ) : null;
    const meNote =
      pageStage === 'rsvp' && tabsOn && !isMakerCanvas
        ? guestMeNoteShown({
            getIn: readGuestsGetIn(event.rsvp_ask_config),
            listed: readerIsListed({ kind: 'guest', entrySource: (guest as { entry_source?: string | null }).entry_source ?? null }),
            note: guest.host_note_for_guest ?? null,
            eventNames: event.display_name,
            theOrganizer: clientWords.theOrganizer,
          })
        : null;
    /* ✉ THE REPLY CARD (owner 2026-10-06) — the page's one action, in its three
       reply states, said as a card: under the names on Welcome and at the top
       of Me. Only where the reply sheet it opens is on the page. */
    const replyBy = plan.guestListClosed
      ? null
      : guestReplyBy({ deadline: event.guest_list_edit_deadline ?? null, today: todayYmd() });
    const replyCard =
      pageStage === 'rsvp' && plan.rsvpShouldRender && !isMakerCanvas
        ? replyCardOf({
            action: arrivalAction,
            replyBy: replyBy ? formatEventDateWithPrecision(replyBy.date, 'day') || null : null,
            seats: 1 + plusOneSeats(guest),
            solemn: clientWords.solemn,
            // 📬 Shut: "Replies open on …" / "Replies are closed." — no button (owner 2026-10-14).
            window: repliesWindow,
            organizer: clientWords.theOrganizer,
            /* ✉️ Coming, with the couple's switched-on questions still unanswered: "N more answers" — here, on Me, and
               on the cover's button (owner 2026-10-20). N is the key gate's own missing set (`moreAnswersOf`, page.tsx). */
            moreAnswers: g.moreAnswers,
            listClosed: plan.guestListClosed,
          })
        : null;
    /* ✉ ME'S ONE REPLY (owner 2026-10-24) — for EVERY guest on the Invitation: it replaces
       the ticket's "Reply to the invitation" and the "Change your reply" bar, which every guest had. A plus-one who has
       not replied is not asked here (their own link asks them — as the ticket's door never did either). */
    const meReplyCard = replyCard && !(guest.plus_one_of_guest_id && replyCard.kind === 'ask') ? replyCard : null;
    /* 👗 THIS GUEST'S OWN LOOK — read once, for the Welcome's "you" panel and
       for Me's parts (one home per fact: when Me draws them, the Welcome's
       look stands down — DECISION_LOG 2026-10-06 "'YOUR DETAILS' LIVES ON
       INVITATION › ME"). */
    const guestLook = {
      config: event.dress_code_config ?? null,
      ceremonyType: dressRiteOf(event),
      genderSeparation: (event as { gender_separation?: string | null }).gender_separation ?? null,
      guestRole: dressRole ?? null,
      guestAttire: guestAttireOf(guest),
      guestNameParts: guestNamePartsOf(guest),
      march: marchPlaceOf(entourage, guest.guest_id),
      rolePalette: event.role_palette,
      paletteLook: paletteLookOfRow(widgetByType(widgets, 'dress_code')),
      dosLook: dosLookOfRow(widgetByType(widgets, 'dress_code')),
      guestsArriveBy,
    };
    const welcome = welcomeParts({
      stage: pageStage,
      bodyNormal: plan.body === 'normal',
      scenes: plan.hideableInOrder.map((w) => w.widget_type),
      // 👁 A See as sample guest is identified — their own look, like any guest's.
      identified: !isMakerCanvas || sampleViewer !== null,
      reminders: event.what_to_bring,
      giftHref: doorways.pabuya,
      maker: false,
    });
    const detailsScenes = scenesLeftForDetails(plan.hideableInOrder, welcome);
    // 📱 On a tabbed page the "Our love story" scene is Our Love Story's page —
    // see the stranger's tree above. It moves; it is never drawn twice.
    const storyScene = tabsOn && !storyOffHere ? (detailsScenes.find((w) => w.widget_type === 'our_love_story') ?? null) : null;
    const detailsSceneList = storyScene ? detailsScenes.filter((w) => w !== storyScene) : detailsScenes;
    // 📖 The love story once — see the stranger's tree above.
    const storySceneShown = detailsScenes.some((w) => w.widget_type === 'our_love_story');
    // The day is behind us: the post-event window, the recap body, or a date
    // long past (`inactive` covers both "weeks before" and "weeks after").
    const eventIsBehind =
      dayOfPhase === 'post' ||
      lifecyclePhase === 'editorial' ||
      storyDayOver ||
      (dayOfPhase === 'inactive' && Date.parse(knownEventDay(event.event_date, event.event_date_precision) ?? '') < Date.now());
    const remindersScene = welcome.includes('reminders')
      ? (plan.hideableInOrder.find((w) => w.widget_type === 'what_to_bring') ?? null)
      : null;
    /** On the day the page's sections are Live's (owner 2026-09-30). */
    const scenesTab = pageStage === 'event' ? 'live' : 'details';
    /** The page each of the couple's scenes asks for: the prototype's, else this page's own sections tab. */
    const sceneOwnPage = (w: { widget_type: string }) => ownPage(`w:${w.widget_type}`, scenesTab);
    const menuSections = {
      // 📱 A tab is drawn only when something asks for it: with the Countdown and the Message on Welcome
      // (owner 2026-10-08), Details needs a scene of its OWN.
      details:
        guestBodyRenders &&
        (makerPages ? detailsSceneList.some((w) => sceneOwnPage(w) === 'details') : detailsSceneList.length > 0),
      // A type with no two people has no love story (same gate as the public page).
      // …and only once there is a chapter to land on (`storyTabHasChapter`).
      // 📜 On Save the Date the body is under the film for every event, so the story is on the page (see the stranger's tree).
      story: weddingOnly.love_story && (guestBodyRenders || plan.body === 'save_the_date') && storyTabHasChapter(event.love_story, storySceneShown) && !storyOffHere,
      // "Gallery" = the live photo wall on the day (mirrors the LiveWallBlock
      // gate below), the recap's photo run after it. A guest's own "photos of
      // you" strip is deliberately NOT a third answer: it closes with the
      // post-event grace (~a day after the wedding, by design — an account
      // keeps them forever in the Collection hub), so it cannot be what the tab
      // promises a week later.
      gallery: isLive ? Boolean(liveWall) : recapHasPhotos,
    };

    // AFTER-EVENT MEMENTO (design §11). The RSVPed keepsake returns as proof of
    // presence — "YOU WERE THERE" — once the wedding is behind them. Null for
    // every other body, and structurally unreachable for anonymous visitors
    // (this is inside `guestTree`, and the helper denies a non-guest tier
    // anyway). See lib/pahina-memento.ts for the two proof signals.
    const memento = buildAfterEventMemento({
      identityKind: identity.kind,
      body: plan.body,
      rsvpStatus: guest.rsvp_status,
      arrived: guestHubData.arrived,
    });

    /* ── THE TWO BLOCKS THE DAY REORDERS (arrival board "5 · On the day").
       Each is written ONCE here and mounted in one of two slots below, so the
       reorder is a move rather than a copy: a duplicated block would render
       the QR twice and give the page two elements with one id. */
    /* When the doors open — the FIRST block of the day, not the next one.
       A pass is read on arrival, and "next up" on a card in someone's pocket
       at 9pm would tell them to arrive at the send-off. Formatted in the
       event's own timezone, which the venue's coordinates resolve. */
    // ⏰ (2026-10-19) Since the Guests row got its call time, "when the doors open" is THE guests' arrival moment —
    // `guestsArriveBy` (`lib/guests-arrive.ts`), the one the invitation, Event Details and the Studio read. The note
    // below is why it is read as a wall clock (the shared resolver does exactly that).
    // 🔴 THE SCHEDULE STORES THE EVENT'S OWN WALL-CLOCK, NOT AN INSTANT.
    // `start_at` for a 1:30 PM arrival is `…T13:30:00+00` — the clock the
    // couple typed, parked in UTC. The programme reads it back with
    // `timeZone: 'UTC'` (`formatBlockTimeRange`, lib/schedule.ts). This line
    // used to format it in Asia/Manila, adding eight hours a second time, and
    // the pass told a real guest to "ARRIVE 9:30 PM" for a 1:30 PM arrival
    // (seen live 2026-09-21 as a test guest on /cale-ice). One formatter, the
    // programme's, so the pass and the run of show can never disagree.
    const firstScheduleTimeLabel = guestsArriveBy;

    /* 🎫 THE PASS IS NOT ON HOME ANY MORE — IT IS THE DIGITAL TICKET, ON ME
       (owner 2026-09-30, on `#site-pass`: "i thought this will be the digital
       ticket" — then: the ticket belongs on the guest's Me page only, not on
       Home/Details). `GuestTicket` (guest-ticket.tsx) is mounted into the Me
       section by page.tsx and carries `PASS_ANCHOR`, so the day-of "Show my
       QR" link still lands on it. Do NOT re-add a pass or QR block here:
       two would mean two elements with one id, and a second drawing of the
       ticket. Guarded by `the-hub-shows-the-ticket.test.ts`. */

    /* 🪪 WHO, AS WHAT, WHEN AND WHERE — THE TOP OF ME (owner 2026-10-24, approving the Me redraw: "we want 1 place
       for everything"; `lib/guest-greeting.ts`, `guest-greeting.tsx`): the guest's FORMAL name, their role, the date,
       Ceremony / Reception. It replaces the Welcome's "We'd love to celebrate with you on … You're joining us as …"
       paragraph — our own default copy, which no field held — and with it the word "celebrate". The role's colours are
       named in What to wear, never on this line (one place for the colour fact). */
    const meGreeting = guestGreetingOf({
      name: placeCardName(guest, eventNameStyle) ?? (guestFullName(guest, eventNameStyle) || null),
      roleCode: dressRole,
      roleWord: roleWordOfGuest(guestAsRole, roleNames),
      sideLabel,
      date: greetingDateLine(event.event_date, event.event_date_precision),
      venues: event.venues ?? null,
      venueName: event.venue_name ?? null,
      // 🧍 "Standing in for Mrs. Ma. Theresa Sacdalan-Tria" · "Maria Catherine Sacdalan is standing in for you".
      standIn: standIn?.standingInFor
        ? standingInWords(standIn.standingInFor.name, roleWordOfGuest(guestAsRole, roleNames))
        : standIn?.representedBy
          ? standsInForYouWords(standIn.representedBy.name)
          : null,
    });

    /* 🏠 THE DAY'S WELCOME (owner 2026-09-30, "THE DAY'S MENU HAS FIVE"):
       this guest's table (the seat block, drawn above), their look, the
       couple's reminders and E-Gifts. */
    /** The couple's Venue scene is on the day's Details, where "Getting there" would repeat it. */
    const venueSceneOnDetails = makerPages !== null && detailsSceneList.some((w) => w.widget_type === 'venue_map' && sceneOwnPage(w) === 'home');
    const dayWelcome = welcomePartsOnTheDay({
      ...dayWelcomeFacts,
      // 👁 A See as sample guest is identified — their own look, like any guest's.
      identified: !isMakerCanvas || sampleViewer !== null,
      // 🚶🗺 Scrolled, the day's Welcome carries the walking order and the ONE
      // venue (owner 2026-10-01, prototype the_day_guest_phone frame 2b).
      march: pageStage === 'event' && entourageShownOn(pageStage) && entourage.length > 0,
      // 🗺 …unless the couple's own Venue scene stands on the same page: it names the same place, address and directions,
      // and Details said them twice (guest walk, 25 Dec 2026).
      venue: pageStage === 'event' && dayVenues.length > 0 && !venueSceneOnDetails,
    });
    /** The walking order is Welcome's on the day — so it leaves the Live tab (one place). */
    const marchOnWelcome = dayWelcome.includes('march');
    /* 🫵 THE GUEST SEES THEIR PLACE (owner 2026-10-17, `entourage-you.tsx`): every look marks this guest's own name.
       Never on the Maker's canvas — See as and View as a role draw a stand-in, and no real name is marked there (the
       same rule as "You walk 5th" below, `marchPlace`). */
    const guestEntourage = entourageShownOn(pageStage) ? <>{parentsBlock()}<EntourageSection groups={entourage} id="site-entourage" sceneStyle={entourageStyle} myGuestId={isMakerCanvas ? null : guest.guest_id} heading={entourageWord(clientWords.solemn).the} /></> : null;
    /* Same resolver, guest viewer. The camera destination keeps the shipped
       precedence — a guest's OWN roll first, then the couple's shared camera,
       the same order GuestHubBar already uses; neither open ⇒ the resolver
       LOCKS the slot rather than hiding it. */
    /* 📸 The guest's camera, wherever it opens from — the bar's Camera and, before the
       day with early shooting on, the Gallery's "Take your first photo" (one address). */
    const guestCameraHref = papicGuest
      ? `/papic/me/${encodeURIComponent(guest.qr_token)}/session?next=guest&from=${event.slug ?? ''}`
      : hostCameraOpen
        ? `/papic/guest?from=${event.slug}`
        : null;
    const guestBar = resolveSiteNav({
      viewer: { kind: 'guest' },
      phase: navPhase,
      stageSlots: STAGE_BAR[pageStage].slots,
      // 🖼 Before the day with "Let guests shoot now" on: Gallery = their own shots (owner 2026-10-14).
      earlyOwnShots,
      // `papicGuest` is the guest's own roll (an object), not a flag —
      // coerce it, or the resolver receives a truthy non-boolean.
      hostAllowsCamera: Boolean(papicGuest) || hostCameraOpen,
      anyChapterPublic: menuSections.gallery,
      // 🖼 Memories once the event has a Papic shot or upload; none → no tab (owner 2026-10-30).
      memoriesHasPhotos,
      // 🖼 After the day the recap is the page: Memories only where it draws photos for this reader (F2).
      galleryDrawn: recapBody ? recapGalleryAnchorId !== null : undefined,
      hasStory: menuSections.story,
      hasDetails: menuSections.details,
      hasSchedule: plan.hideableInOrder.some((w) => w.widget_type === 'schedule'),
      liveBroadcast: Boolean(plan.liveMediaVisible && watchLive),
      // 🏠 The day's Welcome — their look, the reminders, the walk, the venue, E-Gifts.
      // 📱 Filed like the Maker (owner 2026-10-08): their table is Me's now, so it makes the Welcome tab
      // only on a page where the seat still asks for Welcome; a scene whose page is Welcome makes it too.
      hasWelcome:
        dayWelcome.length > 0 ||
        ((Boolean(seatMap) || seatPassActive) && ownPage('f:find_your_seat', 'home') === 'home') ||
        (makerPages !== null && detailsSceneList.some((w) => sceneOwnPage(w) === 'home')),
      // 📱 Each tab its own page, on the Invitation and The Day.
      tabbed: barTabbed,
      // 📖 After the day: Film and Suppliers, only where the recap drew them.
      postEvent: recapBar,
      destinations: {
        film: openUpHash('film'),
        suppliers: `#${POST_EVENT_SUPPLIERS_ANCHOR}`,
        // 📸 Straight to the camera — "the whole page is the camera" (prototype
        // frame 3b) — through the token→session bridge, carrying the event so
        // its × comes back here (`cameraHrefWithBack` adds the tab).
        // Same reason as the anonymous tree: the address carries the event so a
        // refusal can hand them back their invitation (`guestCameraHref`).
        camera: guestCameraHref,
        watch: `${publicEventPath(event.slug)}?tab=live`,
        join: `${publicEventPath(event.slug)}/invite`,
      },
    });
    const tabs = pageTabsFor(guestBar);
    pageTabs = tabs;
    /* 🔘 THE COVER'S RSVP BUTTON (owner 2026-10-16: *"Confirm Attendance is RSVP"*) — the Reply doorway drawn ON the cover,
       reading this guest's own state (`coverRsvpOf`). On the Maker's canvas: the doorway as a guest who has not replied
       meets it. 🧭 For a guest it TAKES them to the RSVP part (owner 2026-10-17, *"it is not going to the RSVP
       part?"*): the Welcome's own Reply card stands under the cover again, as the page's RSVP part
       (`COVER_RSVP_PART`), and the cover's button is an in-page link to it (`toPart`) — the cover lifts away, the page
       moves down to the card, and the card's own button opens the shipped Reply.
       🪪 …AND SINCE 2026-10-24 THE ONE REPLY IS ME'S (owner, approving the Me redraw: "one place for everything"): on a
       tabbed page the button is a mark on Me (`#me-reply`, `MeReply`) — the shell opens Me there (`hub-shell.tsx`, a
       mark on another tab), and the Welcome draws no Reply
       card of its own. A page that is one scroll keeps the card under the cover, as before.
       🎯 …AND SINCE 2026-10-26 THE BUTTON NO LONGER STOPS THERE (owner, verbatim: *"instead of jumping to will you join
       us? (REPLY) make it go directly to the RSVP Page"*): it opens the Reply card's own door — the reply page, the form
       itself — in every pressable state (Confirm attendance · You're coming ✓ · Change · N more answers · You can't make
       it · Change). Me's Reply and the card under the cover stay where they are, for a guest who goes there.
       `the-cover-rsvp-reaches-its-action.test.ts`. */
    const guestRsvp =
      pageStage !== 'rsvp'
        ? null
        : isMakerCanvas
          ? plan.rsvpShouldRender
            ? coverRsvpOf({ card: null, visitorHref: replyDoor })
            : null
          : coverRsvpOf({ card: replyCard });
    /* 🏛 THE GUEST'S EVENT HUB OPENS ON THE COVER ON THE SAVE THE DATE TOO (owner 1 Dec 2026, "Build all" on
       walkthrough 5 · item 1: *"The cover comes first, as it does for everyone else: monogram, names, date and the
       event stage"*). The guest's cover was drawn on the ordinary body only — a leftover from when the Save the Date
       film WAS the page — so an invited guest who had seen the film once met their own selfies and a countdown, and
       no names, while a stranger with the same link got the cover. Now the same cover on both bodies; never on the
       editorial (the after-the-day cover leads that page), and never in the Maker's canvas, where the Save the Date is
       laid out as its own slides (film → names → …) and stays as it was. `the-guests-save-the-date-opens-on-the-cover.test.ts`. */
    /* 📅 …AND NOT ON THE DAY TEMPLATE (#8907 review 1, 8 Dec 2026; drawing PR #8894 C2): on The Day Live opens on the
       ticket — the names ride on the ticket's top line ("Maria & Jose · Today"), so a cover above it was a screen of
       what the guest already knows between them and their table. */
    const guestCoverDrawn = !dayTemplate && (plan.body === 'normal' || (plan.body === 'save_the_date' && !isMakerCanvas)) && plan.heroShouldRender;
    /* 📬 "RSVP for the event" IS FOR A GUEST WHO STILL OWES A REPLY (guest walk, 24 Dec 2026): it stood under
       "You're coming ✓", and under "Replies are closed", as if nothing had been said — and led to a page with no form.
       The one reply reading (`replyCard`) decides; the Maker's canvas, which has no guest, still draws the block. */
    const rsvpCardIsSpent = plan.spotlight?.kind === 'rsvp' && !isMakerCanvas && replyCard?.kind !== 'ask';
    const guestSpotlight = dayTemplate || rsvpCardIsSpent ? null : plan.spotlight;
    /** The event stage, said on the cover (drawing: a quiet "Save the date" pill) — the Save the Date only: the
     *  Invitation's cover carries the RSVP button, and the day has its own banner. */
    const guestStageBadge =
      plan.body === 'save_the_date' ? (
        <p data-cover-stage="" className="mx-auto inline-flex w-fit rounded-full bg-ink/5 px-3 py-1 text-xs font-medium text-ink/70">
          Save the date
        </p>
      ) : null;
    const { group } = tabs;
    /** 📺 LIVE'S STREAM — the player (or the Theatre / Wall-first arrangement of player and wall), landing of the
     *  "Watch live" card. Built once, drawn in ONE place: in Live's order, or — for a guest with no ticket on the day
     *  (owner 8 Dec, question 4; #8907 review 1) — above the first screen, since they have no ticket to open on. */
    const streamLeads = dayTemplate && !dayTicketHolder && liveOrder({ moment: dayMoment, ticketHolder: false }).includes('watch');
    const liveWatchSection = group('live', liveHubArranged && (watchLive || (isLive && liveWall)) ? (
                <>
                {blockMark('live_hub')}
                <LiveHubArrangement
                  sceneStyle={liveHubStyle}
                  player={watchLive ? <WatchLiveBlock watchLive={watchLive} slug={event.slug ?? ''} occasion={clientWords.occasion} /> : streamUnreadableNote}
                  wall={
                    isLive && liveWall ? (
                      <LiveWallBlock
                        slug={event.slug}
                        initialTiles={liveWall.tiles}
                        initialCount={liveWall.count}
                        initialCaption={liveWall.caption}
                        timeZone={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
                      />
                    ) : null
                  }
                />
                </>
              ) : watchLive ? (
                <>
                {blockMark('live_hub')}
                <WatchLiveBlock watchLive={watchLive} slug={event.slug ?? ''} occasion={clientWords.occasion} />
                </>
              ) : streamUnreadableNote, { chapters: true, className: 'space-y-12 scroll-mt-24', id: SITE_WATCH_LIVE_ANCHOR });
    /** 📲 The phone-photo door once the galleries have left the page. The gate answers null before the day, past the 30
     *  days and for a put-away event, so nothing here counts a day (`lib/after-the-day-adds.ts`). */
    const laterPhoneDoor =
      !isLive && !isPost && papicGuest && guest.qr_token && guestCameraHref ? phoneDoorAfterTheDay(event, guestCameraHref) : null;
    /** 📸 …and "See your photos" stays when that door has closed: their photos are kept, only adding ends (27 Dec 2026). */
    const seesOwnPhotosLater =
      Boolean(laterPhoneDoor) || (!isLive && !isPost && eventIsBehind && Boolean(papicGuest && guest.qr_token) && !isMakerCanvas);
    /** 🖼 The guest's gallery block — Photos of you, Your shots, the supplier notice — as ONE mount, drawn in one of
     *  two places (on the day: where it always stood; before the day: after the stage's scenes). A function, so it is
     *  built where it is drawn, in the page's order. */
    const galleryPart = () => (group('gallery', <>{(isLive || isPost) && !partsOff.has('photosofyou') ? (
                <>
                {blockMark('photos_of_you')}
                <PhotosOfYouGallery
                  gallery={guestLiveGallery}
                  eventId={event.event_id}
                  isLive={isLive}
                  isPost={isPost}
                  keptUntil={isPost ? (fullSizeKeptUntil(knownEventDay(event.event_date, event.event_date_precision), event.event_end_date, Date.now())?.label ?? null) : null}
                  showClaimAccountCta={showClaimAccountCta}
                  occasion={clientWords.occasion}
                  eventWord={clientWords.eventWord}
                  timeZone={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
                  sceneStyle={fixedStyle('photos_of_you')}
                  selfieLine={guest.photo_source === 'selfie' ? SELFIE_LIFETIME_LINE : null}
                  qrToken={guest.qr_token || null}
                />
                </>
              ) : null}
              {/* 📸 YOUR SHOTS + EVERYONE'S (ONLY IF SHARED) — owner 2026-10-01,
                  DECISION_LOG "THE EVENT HUB IS FULL SCREEN WITH ONE EXIT…":
                  the Gallery is the guest's own shots + the photos they are
                  tagged in (above); everyone's only when the couple's shipped
                  "Shared gallery" switch is on (`events.pool_gallery_open`). */}
              {isLive || isPost ? (
                <YourShotsGallery
                  shots={guestOwnShots}
                  wallEventId={event.event_id}
                  qrToken={guest.qr_token || null}
                  cameraOn={Boolean(papicGuest)}
                  everyoneHref={poolGalleryOpen && guest.qr_token ? `/papic/me/${encodeURIComponent(guest.qr_token)}/session?next=pool` : null}
                  /* 📲 After the day, for 30 days: the way to add the day's photos from the phone (owner 20 Dec 2026).
                     Only a guest who has a camera here, and only while the ONE gate says so. */
                  addFromPhone={isPost && papicGuest && guest.qr_token && guestCameraHref ? phoneDoorAfterTheDay(event, guestCameraHref) : null}
                />
              ) : earlyOwnShots ? (
                /* 🖼 BEFORE THE DAY, EARLY SHOOTING ON (owner 2026-10-14, "Only their own
                   shots"): THEIR shots and nothing else — no "Photos of you", no door to
                   everyone's, no public chapter. No shots yet → the line and the Camera. */
                <YourShotsGallery
                  shots={guestOwnShots}
                  wallEventId={event.event_id}
                  qrToken={guest.qr_token || null}
                  cameraOn
                  everyoneHref={null}
                  cameraHref={guestCameraHref}
                  strip
                />
              ) : seesOwnPhotosLater ? (
                /* 📲 DAY 2 TO DAY 30 (owner 20 Dec 2026: "yes give guests 30 days for phone photos"). The galleries above
                   leave the page a day after the event, and this door left with them — so the hub offered it for one
                   day of the thirty. It stands on its own until the ONE gate closes it (guest walk, 24 Dec 2026). */
                <section aria-label="Your shots" data-your-shots="" className="space-y-3">
                  <p className="sn-eye text-ink/70">Your photos</p>
                  <a
                    href={`/papic/me/${encodeURIComponent(guest.qr_token)}`}
                    className="flex min-h-11 w-fit items-center gap-1.5 text-sn-lg font-medium text-ink underline underline-offset-4"
                  >
                    See your photos
                    <span aria-hidden>→</span>
                  </a>
                  {laterPhoneDoor ? <AddPhonePhotosLink href={laterPhoneDoor.href} untilWords={laterPhoneDoor.untilWords} /> : null}
                </section>
              ) : null}
              {/* 📣 THE 7-DAY GUEST NOTICE (owner 2026-10-03): a supplier at this event will show photos from it on its
                  own page — one quiet line per supplier, "See them", each photo with Remove. Not gated on the day: a
                  supplier may put a photo up months later, and the notice must reach the guest whenever it does. */}
              {supplierPageNotices && supplierPageNotices.length > 0 ? (
                <SupplierPageNoticeLine eventId={event.event_id} groups={supplierPageNotices} />
              ) : null}</>, { chapters: true, className: 'space-y-12', id: tabs.on ? SITE_MENU_ANCHORS.gallery : undefined }));
    /** After the day the photos stand with the story (`phasedBody`), so the body below draws no second gallery. */
    const galleryInBody = () => (recapBody ? null : galleryPart());
    /* ⚖ THE SCAN-TRAIL OPT-OUT — ONE SMALL LINE, WITH THE GUEST'S OWN THINGS (RA 10173: it may move, never
       vanish). Owner 2026-09-30 moved it off the page body into the "Your details" sheet; the sheet is no longer
       drawn for a guest (owner 2026-10-11, one reply form), so it now stands directly above "Sign out of this
       invitation" — on Me on a tabbed page, at the foot of a page that is one scroll. In the Maker's canvas the
       sheet still carries it (below), so there are exactly two mounts, complements of one expression. */
    /* 🃏 `card` — on a tabbed page this note is drawn on Me (below), where it is one of the stage's scene cards
       (guest_page_fixes_2_4, fix 2; `ScanTrailForm`); at the foot of a page that is one scroll it stays a line. */
    const scanTrail = replySheetDrawn ? null : (
      <ScanTrailNotice eventId={event.event_id} guestId={guest.guest_id} preview={isEditorCanvas} me={tabs.on} />
    );
    // 👁 A See as sample guest has no session to sign out of — no form at all.
    const signOut = sampleViewer !== null ? null : (tabs.on ? (
      /* 🔘 ON ME (owner 2026-10-24, the Me redraw): a small icon-and-word pill beside "Stop keeping a record" — still
         asking first (`SignOutOfInvitation`). Me's own hairline sits above the two. */
      <SignOutOfInvitation
        action={`${publicEventPath(event.slug)}/sign-out`}
        pill
        erases={
          guest.photo_source === 'selfie' ? (
            <p data-sign-out-erases-selfie="" className="mb-2 text-sm text-ink/70">{SIGN_OUT_ERASES_SELFIE}</p>
          ) : null
        }
      >
        Sign out of this invitation
      </SignOutOfInvitation>
    ) : (
      /* 🔎 LEGIBLE, AND NEVER BY ACCIDENT (a guest's walk 2026-10-11): this was 12px
         at 3.0:1, and one press signed the guest out. Now 14px at 5.4:1 with a
         44px press, and the first press asks (`SignOutOfInvitation`). */
      <section className="border-t border-ink/10 pt-6 text-center text-sm text-ink/70">
        <SignOutOfInvitation
          action={`${publicEventPath(event.slug)}/sign-out`}
          /* 🧽 Said BEFORE the tap (owner 2026-09-30): the sign-out route
             erases the face-tagging selfie; tags stay. */
          erases={
            guest.photo_source === 'selfie' ? (
              <p data-sign-out-erases-selfie="" className="mb-2">{SIGN_OUT_ERASES_SELFIE}</p>
            ) : null
          }
        >
          Sign out of this invitation
        </SignOutOfInvitation>
      </section>
    ));
    /* 📱 THIS GUEST'S PAGES, FILED LIKE THE MAKER'S (owner 2026-10-08 — `readerAt`, the one filing; a See as
       sample guest in the Maker's canvas is this same page, so it follows). The couple's scenes in three runs, each
       in the couple's order: the Invitation's Welcome scenes (Countdown, Message — the prototype's Welcome), the
       scenes that stay with this page's sections (`hereScenes`), and those on another tab of this guest's bar
       (`awayScenes` — the day's venue on Welcome). On a page that is one scroll every scene is `hereScenes`. */
    const sceneTab = (w: { widget_type: string }) => readerAt(`w:${w.widget_type}`, scenesTab);
    const hereTab = tabs.on ? hubTabFor(scenesTab, tabs.inPage) : scenesTab;
    const { lead: leadScenes, here: hereScenes, away: awayScenes } = fileScenes({
      /* 📸 NOT ON LIVE ON THE DAY (day template PLAN §6): Photo moments is the Camera's and photos of you is the
         Memories page — those two scenes leave Live; anywhere else they stand as filed. */
      scenes: dayTemplate
        ? detailsSceneList.filter((w) => !(DAY_SCENES_OFF_LIVE.includes(w.widget_type) && sceneTab(w) === 'live'))
        : detailsSceneList,
      on: tabs.on,
      leadTab: pageStage === 'rsvp' ? leadTab : null,
      hereTab,
      tabOf: sceneTab,
      ownOf: sceneOwnPage,
    });
    const leadCut = leadScenes.findIndex((w) => w.widget_type === 'special_message');
    /** 🪑 Their table is Me's (prototype: Me · seats) — drawn INSIDE Me, in Me's own column, when this guest's
     *  bar has it; otherwise where it stood. One block, two slots — never both. */
    const seatTab = readerAt('f:find_your_seat', 'home');
    const seatOnMe = tabs.on && seatTab === 'me';
    /** 👗 The Welcome's parts that are Me's (the guest's own look — prototype: Me · What to wear). */
    const welcomeOnMe = tabs.on ? welcome.filter((part) => readerAt(WELCOME_PART_CANVAS[part], 'home') === 'me') : [];
    const welcomeHere = welcome.filter((part) => !welcomeOnMe.includes(part));
    /** The walking order's tab — the day's Welcome (prototype), the Invitation's Details. */
    const marchTab = readerAt('f:entourage', scenesTab);
    /* 🧱 Its own look (`lib/block-looks.ts`): the mark rides WITH the block into whichever slot draws it, right
       before its root — and with no table there is no block and no mark (nothing stray for a rule to land on). */
    /** 🧭 "Your table"'s map is Your seat's — the walk from the entrance and the 3D room (`HubSeatPicture`). */
    const hubSeatPicture = seatMap?.picture ? (
      <HubSeatPicture picture={seatMap.picture} targetTableId={seatMap.targetTableId} plan={seatMap.plan} tableLabel={guestHubData.tableLabel ?? 'your table'} />
    ) : null;
    const seatBlock = seatMap ? (
          <>
            {blockMark('find_your_seat')}
            <YourSeatBlock
              tableLabel={guestHubData.tableLabel ?? 'your table'}
              venueName={receptionPlace ? receptionPlace.name : event.venue_name}
              plan={seatMap.plan}
              picture={hubSeatPicture}
              arrived={guestHubData.arrived}
              sceneStyle={fixedStyle('find_your_seat')}
              onMe={seatOnMe}
              /* 🪪 The Place card is a name card: the guest's FORMAL name, in the
                 event's Name style and the hero's Names look (owner 2026-09-30)
                 — never a bare first name. */
              formalName={placeCardName(guest, eventNameStyle)}
              nameStyle={hubElementInlineStyle(heroCanvas.elements?.names)}
            />
            {/* 🧭 "See the venue map →" — the walk from the door to this table (`/find-seat`; the old `/find-my-table` forwards
                there, owner 6 Dec). It lived only on
                `/[slug]/hub`'s seat tile; one bar per stage (20 Nov 2026) took that screen away, so the door moves
                here, beside the same table, rather than leaving the map unreachable. Not on the Maker's canvas, and
                only behind the seat rule (`seatPassActive` — `guestsMaySeeSeatsFor`), never a door to a "not yet" page. */}
            {isEditorCanvas || !seatPassActive ? null : (
              <p className="mt-2 text-center">
                <Link
                  href={`${publicEventPath(event.slug)}/find-seat`}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-ink/80 underline decoration-ink/30 underline-offset-4 hover:text-ink"
                >
                  See the venue map
                  <span aria-hidden>→</span>
                </Link>
              </p>
            )}
          </>
    ) : null;
    /** Where the seat block stands when it is not Me's: above the page's sections, and after the day at their foot. */
    const seatPlace = () => <>{seatOnMe ? null : group(seatTab, seatBlock, { chapters: true, className: 'space-y-12' })}</>;
    /** 🎒 What to bring follows the entourage on the Invitation (`splitAroundEntourage`). */
    const guestAround = splitAroundEntourage(pageStage, hereScenes);
    /** A run of the couple's scenes on one tab of this guest's bar (no stage marks: a tabbed page is never the
     *  Save the Date the autoplay walks). `mark`: the landing mark its first group carries. */
    const scenesOnTabs = (list: typeof detailsScenes, mark?: string) => {
      const first = tabs.inPage.find((p) => list.some((w) => sceneTab(w) === p));
      return tabs.inPage.map((p) => {
        const mine = list.filter((w) => sceneTab(w) === p);
        return mine.length > 0 ? (
          <Fragment key={p}>
            {group(p, (
              <div className="sn-hub-cards space-y-4">
                <HubScenes widgets={mine} scrubAllowed={scrubAllowed}>
                  {mine.map(renderScene)}
                </HubScenes>
              </div>
            ), { chapters: true, className: 'space-y-12', id: p === first ? mark : undefined })}
          </Fragment>
        ) : null;
      });
    };
    /** The prototype's Welcome order: reply card · countdown · greeting · message · E-Gifts. */
    const leadBefore = leadCut < 0 ? leadScenes : leadScenes.slice(0, leadCut);
    const leadAfter = leadCut < 0 ? [] : leadScenes.slice(leadCut);
    /** 🔗 `#site-details` KEEPS LANDING (the cover's own "the day, the place, the story ↓" names it): when this
     *  page's sections have nothing of their own to draw — no scene, no walking order — the Welcome's scenes
     *  carry the mark. */
    const detailsMarkOnLead =
      leadScenes.length > 0 &&
      hereScenes.length === 0 &&
      !(entourageShownOn(pageStage) && (entourage.length > 0 || parentNames) && !marchOnWelcome && marchTab === hereTab);
    /** One of the couple's scenes, as this guest reads it — for Details, and on
     *  a tabbed page for the love story scene on its own tab. */
    const renderScene = (widget: (typeof detailsScenes)[number]) => (
    <HideableWidgetRender
      key={widget.widget_id}
      widget={widget}
      photosHere={(isPost && !partsOff.has('photosofyou')) || seesOwnPhotosLater}
      /* 👗 DRESS WITH US SHOWS ONLY THE GUEST'S OWN ROLE (owner 2026-10-19): every role only for the couple / a host
         reading their own Event Hub as themselves — never a host who pressed "Open as <name>" (their guest is not
         their own row, `lib/pass-account-rule.ts`), never a See as sample. */
      dressCodeEveryRole={viewerIsHost && sampleViewer === null && guest.guest_id === hostOwnGuestId}
      stage={pageStage}
      canvasMediaUrls={canvasMediaUrls}
      hubTheme={sceneTheme}
      artKit={artKit}
      ownClipPlays={isMakerCanvas}
      guestView={!isMakerCanvas}
      /* 🔜 THE SAVE THE DATE SAYS WHAT COMES NEXT (owner 1 Dec 2026, walkthrough 5 · item 1): under the countdown, one
         line — nothing on this stage asks for a reply, so the guest is told where it will come. The guest's page
         only: a stranger holds no invitation. */
      countdownFoot={pageStage === 'save_the_date' ? 'Your invitation and RSVP come here' : null}
      event={event}
      roleNames={roleNames}
      guest={guest}
      sideLabel={sideLabel}
      scheduleBlocks={scheduleBlocks}
      scheduleUnreadable={scheduleUnreadable}
      invitationChapters={invitationChapters}
      isLive={isLive}
      scheduleEstimated={
        isGuestNowTriggerEnabled() &&
        (dayOfPhase === 'pre' || dayOfPhase === 'inactive')
      }
      isLimitedPlusOne={isLimitedPlusOne}
      ourPhotoUrls={ourPhotoUrls}
      words={clientWords}
      hostPitch={account ? hostPitchShows(account) : false}
      /* 🚶 "You walk 5th, with …" under the dress code's "You are <role>" —
         from the SAME built entourage the section below prints (owner
         2026-09-29). Never on the Maker canvas (no guest reads it there). */
      marchPlace={isMakerCanvas ? null : marchPlaceOf(entourage, guest?.guest_id)}
    />
    );

    return (
      <>
        {/* THE COORDINATOR'S ANNOUNCEMENT — first thing a guest sees during the
            live window, above the couple's own page. Guests only: an
            announcement is for the people in the room, and a stranger with the
            link has no business knowing the ceremony is running late. Null
            outside the live window, so nothing stale survives the day. */}
        {/* ⛔ THE ANNOUNCEMENT IS NOT MOUNTED HERE ANY MORE (2026-09-22).
            It lived here, and `SiteBody` is rendered by ONE of the guest
            tree's twelve pages — so eleven of them never showed the
            coordinator's words. It now mounts once in `[slug]/layout.tsx`,
            which wraps all twelve. Do NOT re-add it here: two mounts would
            double it on this page, and the layout's copy is the one that
            reaches a guest reading their seat card. */}
        {/* data-pahina-chapters: the ONE opt-in target for the §6 scroll
            reveal. Deliberately an explicit marker rather than a bare
            `article > *` selector — `article` is used liberally in this tree
            (guest columns, the editorial takeover, the hub), and a broad
            selector would hide THEIR children too, with no observer scoped to
            reveal them. */}
        {/* 📸 BACK FROM THE CAMERA (owner 2026-10-01, the P9 addendum: "with
            a 'N photos added · See them' note"). On every tab — it is about
            the visit, not a page — and only when shots really landed: the
            camera counts each one the server confirmed (`cameraExitHref`). */}
        {shotsAdded && !isMakerCanvas ? (
          <p
            data-shots-added=""
            role="status"
            className="mx-auto flex w-fit items-center gap-2 rounded-full border border-ink/10 bg-cream px-4 py-2 text-sm text-ink shadow-sm"
          >
            <span>
              {shotsAdded.toLocaleString('en-PH')} {shotsAdded === 1 ? 'photo' : 'photos'} added
            </span>
            <span aria-hidden className="text-ink/70">
              ·
            </span>
            <a href={hubTabHref('gallery')} className="font-medium underline underline-offset-4">
              See them
            </a>
          </p>
        ) : null}
        {/* 🧍 THE PAGE'S OWN HOLD — as on the stranger's tree above: the whole article stands still during a hand-over. */}
        <HubPageHold holds={pageHolds}>
        <article data-pahina-chapters className="space-y-12">
          {streamLeads ? liveWatchSection : null}
          {/* 📱 THE FIRST TAB'S TOP — the Invitation's Welcome, The Day's Live
              (`group`: a no-op on a page that is one scroll). */}
          {group(leadTab, <>
          {/* Menu-shell anchor target (PR6) — top-of-page "Home" landing. Gated
              on menuOn so the flag-off DOM is untouched. */}
          {menuOn && !onePage ? (
            <div id={SITE_MENU_ANCHORS.home} aria-hidden className="scroll-mt-6" />
          ) : null}
          {/* Open-browse Home spotlight (PR7). Null (byte-inert) unless
              event.website_open_browse is TRUE; identity-aware (guest → RSVP /
              event → Watch Live). */}

          {/* ✂ NO "LIVE NOW" BOX ON THE DAY (the day template, PLAN §6): the one line "Saved for offline · updated …"
              says what its paragraph said. After the day its thank-you stays. */}
          {isPost ? <DayOfBanner words={clientWords} kind="post" /> : null}

          {/* "DIDN'T REPLY · YOU'RE IN" (owner 2026-09-26 "yes to all" (b);
              2026-09-27: shown to the guest). The final count is locked and this
              guest never answered — they are inside anyway, and no headcount
              question is asked. `rsvpGate` decided it on the server. */}
          {g.didntReply ? (
            <p
              data-didnt-reply
              className="mx-auto w-fit border border-ink/20 px-3 py-1 text-xs font-medium uppercase tracking-[0.14em] text-ink/70"
            >
              Didn&rsquo;t reply · you&rsquo;re in
            </p>
          ) : null}

          {/* Hero. When the host uploads a banner photo/video via
              /dashboard/[eventId]/website/hero-photo + /site-chrome, render
              full-bleed with a soft overlay so the monogram + display name + date
              stay legible. Default falls back to the cream-on-cream monogram-only
              treatment. Gated on hero widget visibility — always-on by default
              (editor blocks hiding), but the gate exists so V1.1 can let
              exhibitions / private weddings drop the hero entirely if needed.
              (plan.body === 'normal' ≡ the old !showEditorialPlaceholder &&
              !showSaveTheDate pair.) */}
          {/* 🎬 THE COVER HANDS OVER (hand-over zero — owner: *"maria jose must build out and until we say i do
              should be where maria jose build out"*). When this page's cover is stored to leave by Scrub, AND is
              drawn (`leaves`, below), the masthead goes in one plain box and the rest of THIS GROUP — the reply
              card or the one action — in another: the reply card arrives where the cover leaves, and the page's
              later groups are held under it by the engine (`hub-scrub-engine.ts` `followers`). On a page a tab the
              cover is on the first tab alone, so its hand-over is too.
              🔒 A COVER THAT DOES NOT LEAVE — every page today — IS NOT WRAPPED: `HubCoverHold` returns the masthead
              and the row AS GIVEN, the same bytes as before it was here, and mounts nothing (held byte for byte
              by the real page's fixture render — its guards (2) and (6); the file may not be named in the app).
              `GUEST_COVER_BOXES`: what the three boxes must say so the wrapped page is still the page. */}
          <HubCoverHold
            leaves={coverStoredToLeave && plan.body === 'normal' && guestCoverDrawn}
            boxes={GUEST_COVER_BOXES}
            cover={
          guestCoverDrawn && hasHeroMedia ? (
            /* Pahina masthead (wave A PR-2) — typographic hero + cover plate
               (STRUCTURAL: was text-over-scrim). HeroMonogram mount unchanged. */
            <PahinaMasthead
              eyebrow={mastheadEyebrow(clientWords, pageStage === 'event')}
              displayName={event.display_name}
              {...heroElements}
              badgeSlot={guestStageBadge}
              rsvp={guestRsvp}
              switchLine={switchAccountName !== null && event.slug && !isEditorCanvas ? <NotYouSwitch slug={event.slug} account={{ firstName: switchAccountName }} /> : null}
              kitSlot={kitCover}
              twoPeople={clientWords.twoPeople}
              eventDate={event.event_date}
              datePrecision={event.event_date_precision}
              venueName={venueLine}
              monogramSlot={coverLogoOff ? null : (
                <HeroMonogram
                  event={event}
                  monogram={monogram}
                  animatedMonogram={animatedMonogram}
                  bespokeSvg={bespokeSvg}
                  shadow
                />
              )}
              mediaSlot={<HeroBackgroundMedia videoUrl={heroVideoUrl} photoUrl={heroPhotoUrl} />}
              mediaCaption={venueLine}
            />
          ) : guestCoverDrawn ? (
            <PahinaMasthead
              eyebrow={mastheadEyebrow(clientWords, pageStage === 'event')}
              displayName={event.display_name}
              {...heroElements}
              badgeSlot={guestStageBadge}
              rsvp={guestRsvp}
              switchLine={switchAccountName !== null && event.slug && !isEditorCanvas ? <NotYouSwitch slug={event.slug} account={{ firstName: switchAccountName }} /> : null}
              kitSlot={kitCover}
              card={coverCard ?? undefined}
              /* 🔗 The link down names only what this viewer's page holds (`hubLinkWords`). */
              linkWords={hubLinkWords({ place: openBrowseContent.venue_map && detailsSceneList.some((w) => w.widget_type === 'venue_map'), story: menuSections.story || (storySceneShown && openBrowseContent.our_love_story) })}
              twoPeople={clientWords.twoPeople}
              eventDate={event.event_date}
              datePrecision={event.event_date_precision}
              venueName={venueLine}
              monogramSlot={coverLogoOff ? null : (
                <HeroMonogram
                  event={event}
                  monogram={monogram}
                  animatedMonogram={animatedMonogram}
                  bespokeSvg={bespokeSvg}
                />
              )}
            />
          ) : null
            }
          >

          {/* ✉ AFTER THE INVITES WENT OUT (ruled 1 Nov, plan §9 #7): a chapter added since this guest replied asks
              one Yes / Can't make it; one they said yes to that left the invitation says so, once. Nothing at all
              when there is neither — and never on the Maker's canvas. */}
          {isMakerCanvas ? null : (
            <ChapterNotices
              action={submitRsvp.bind(null, event.event_id, guest.guest_id)}
              {...chapterNotices(invitationChapters ?? [], chapterReplies, guest.rsvp_status, removedChapterLabels ?? new Map())}
            />
          )}
          {replyCard && tabs.on ? (
            /* 🪪 ONE REPLY, ON ME (owner 2026-10-24): on a tabbed page the Welcome draws no Reply card — the cover's
               button opens Me at its Reply (`#me-reply`). */
            null
          ) : replyCard ? (
            <ReplyCardRow card={replyCard} partId={COVER_RSVP_PART} landed={Boolean(rsvpFlash && rsvpFlash.tone !== 'error')} kit={artKit ? <KitSlot kit={artKit} slot="reply" /> : null} />
          ) : (
          <ArrivalActionRow
            action={arrivalAction}
            landed={Boolean(rsvpFlash && rsvpFlash.tone !== 'error')}
            /* 🎫 THE TICKET STRIP (owner 2026-12-07, Q1; drawing C2): on the day, to a guest with a pass, Live
               opens on their name and table over "Show my QR". The ticket itself stays on Me. */
            strip={
              pageStage === 'event' && g.passCard === 'pass'
                ? {
                    name: guestHubData.displayName,
                    table: guestHubData.tableLabel,
                    tableUnreadable: Boolean(guestHubData.seatUnreadable),
                    extraSeats: plusOneSeats(guest),
                    /* 🎫 "Maria & Jose · Today" — the ticket's own top line (the day template): it carries the event. */
                    eventLine: event.display_name ? `${event.display_name} · Today` : 'Today',
                  }
                : null
            }
            /* 🎟 …and the stubs' strip under its tear line (tickets drawing frame E; the day template's tear line).
               No stubs: the ticket ends at "Show my QR". */
            stubs={ticketStubs}
          />
          )}
          </HubCoverHold>
          {/* 🧭 MY SEAT · DIRECTIONS · E-GIFTS, then NOW · NEXT — the rest of Live's first screen, straight under the
              ticket, at every moment of the day (owner 8 Dec 2026; PLAN §2). Each tile is absent when its data is not
              set; no program → no Now · Next. */}
          {dayTemplate ? (
            <div data-day-first-screen="" className="space-y-6">
              <DayQuickRow
                slug={event.slug ?? ''}
                table={guestHubData.tableLabel}
                seatUnreadable={Boolean(guestHubData.seatUnreadable)}
                venue={dayVenues[0] ?? null}
                eGiftsHref={doorways.pabuya}
                eGiftsUnreadable={Boolean(doorwayFacts?.egiftsUnreadable && doorwayFacts.pabuyaViewerAllowed && doorwayFacts.pabuyaRouteEnabled)}
              />
              {/* 📋 The program could not be read (#8907 review 1): said where Now · Next stands, with a Reload. */}
              {scheduleUnreadable ? <ProgramUnreadableLine /> : null}
              <DayNowNext
                blocks={scheduleBlocks}
                eventTz={dayEventTz}
                nowTrigger={isGuestNowTriggerEnabled()}
                renderedAtMs={dayRenderedAt}
                closesMs={dayClosesMs}
                thanks={clientWords.solemn ? 'Thank you for being here' : 'Thank you for coming'}
                photosHref={tabs.inPage.includes('gallery') ? hubTabHref('gallery') : null}
              />
            </div>
          ) : null}
          {/* 📜 ON THE ONE PAGE "HOME" JUMPS TO THE FIRST SECTION AFTER THE COVER (owner 2026-10-15, Q3 approved:
              Home lands on the welcome line, so the bar never re-hides itself; the cover is reached by scrolling
              up). Out of the group's rhythm (`!mt-0`); its height (under the top bar, enough that what follows
              clears the bar by 8 px) and its landing are `[data-home-after-cover]` in globals.css. */}
          {menuOn && onePage ? <div id={SITE_MENU_ANCHORS.home} aria-hidden data-home-after-cover="" className={ONE_PAGE_HOME_MARK} /> : null}
          </>, { chapters: true, className: 'space-y-12' })}

          {/* 📋 THE DAY'S DETAILS PAGE (owner 2026-12-07, Q6; drawing C3): on the day the second tab is "Details" and
              it opens on what it is. Only where the reader's bar has that page (`tabs.inPage`), so a page that is one
              scroll never grows a second title. `quiet`: a title alone does not make a page — with nothing else on
              Details, the hub's empty plate says so below (walk fault F3). */}
          {pageStage === 'event' && tabs.on && tabs.inPage.includes('home') && !isMakerCanvas
            ? group('home', <DayDetailsHeading />, { quiet: true, className: 'space-y-12' })
            : null}

          {group('home', <>

          {/* ── THE PAGE OPENS ON THE MARK (owner 2026-09-20).
              Until now an identified guest met a box about THEMSELVES — "Hi
              again, <name>" — and the couple's monogram sat a screen and a half
              below it. The owner, seeing his own invitation: "it starts with
              the logo like when you enter a place you see their logo on their
              building."
              So the hero runs FIRST and everything personal — the spotlight,
              the status card, the home-screen offer, the account prompt — moves
              below it. Nothing here is new or removed; only the order changed.
              A shared phone also stops announcing whose invitation it is before
              it says whose wedding it is.
              Guarded by `the-invitation-opens-on-the-mark.test.ts`. */}
          {/* ☑ "YOUR CHECKLIST" — the last 30 days (owner 2026-09-26/27):
              what to wear · motif colours · arrive by · venue + Maps · their
              table · their pass, each a tick saved to THIS guest (their own
              reply action, +0 routes). `g.checklist` is null outside the
              window; the page decided that on the server. */}
          {g.checklist && plan.body === 'normal' && !isMakerCanvas && !isLive && !isPost ? (
            <GuestChecklist
              items={guestChecklistItems({
                role: dressRole,
                person: { ...guestNamePartsOf(guest), attire: guestAttireOf(guest) },
                dressCodeConfig: event.dress_code_config ?? null,
                rolePalette: event.role_palette,
                arriveBy: firstScheduleTimeLabel,
                venueName: firstPlace ? firstPlace.name : event.venue_name,
                venueAddress: firstPlace ? firstPlace.address : event.venue_address,
                venueLatitude: firstPlace ? firstPlace.latitude : event.venue_latitude,
                venueLongitude: firstPlace ? firstPlace.longitude : event.venue_longitude,
                tableLabel: guestHubData.tableLabel,
                // The pass card, or no pass item at all for a guest who has none yet.
                passHref: g.passCard === null ? undefined : g.passCard === 'pass' ? PASS_CARD_ROUTE : null,
              })}
              initialTicks={g.checklist.ticks}
              readFailed={g.checklist.readFailed}
              save={submitRsvp.bind(null, event.event_id, guest.guest_id)}
              /* 🔢 The countdown's own rule (`daysToGo`): whole days of real
                 time left, so this never reads a day more than the countdown
                 tile beside it. On the eve and the day it draws no number. */
              daysLeft={(() => {
                const left = daysToGo(knownEventDay(event.event_date, event.event_date_precision), eventTzForDay, Date.now());
                return left?.kind === 'days' ? left.days : null;
              })()}
              dateLabel={eventDateWords(event.event_date, event.event_date_precision) || null}
              /* 🌙 The eve (owner 2026-12-07, C1): the same clock as the countdown, so the line and the number agree. */
              eve={daysToGo(knownEventDay(event.event_date, event.event_date_precision), eventTzForDay, Date.now())?.kind === 'tomorrow'}
              /* 🎟 Only promise a ticket Me will actually show: a guest still owing a reply gets the
                 reply card on Me, not the ticket (review of #8877, 2026-12-08), and the ticket
                 widget must be on. */
              hasTicket={g.passCard === 'pass' && meReplyCard?.kind !== 'ask' && widgetShouldRender(widgetByType(widgets, 'qr_card'))}
            />
          ) : null}
          </>, { chapters: true, className: 'space-y-12' })}
          {/* 📱 The "Happening now" card is Live's on the day (prototype: Live · Happening now). */}
          {/* 📅 Not on the day template (#8907 review 1): there Live's stream is its own section (`liveOrder`'s
              'watch'), so a "Happening now · Watch live" card under Now · Next was the same door twice. */}
          {group(readerAt('f:spotlight', 'home'), <>
          {guestSpotlight ? blockMark('spotlight') : null}
          {guestSpotlight ? makerMark('f:spotlight') : null}
          {guestSpotlight ? <SpotlightCard spotlight={guestSpotlight} occasion={clientWords.occasion} replyHref={replyDoor} /> : null}
          {/* 🎫 NO "HI AGAIN · YOUR INVITATION SUMMARY" CARD (owner 2026-09-30).
              Its reply, seat, meal and "coming up" were a second statement of
              what the top control, the Digital ticket on Me and the Your details
              sheet each already say. Its one door — the reply sheet — is the top
              control's Change, the Me tab, and the line in the reply section. */}

          {/* ⛔ NO "ADD TO HOME SCREEN" CARD ON THE EVENT HUB — owner, 2026-09-30,
              pointing at the "Keep it with you · Put … on your home screen" card
              that sat here: "remove this part on the website". The per-event
              manifest and the couple's icon still ship (app/[slug]/manifest.
              webmanifest · icon/[spec]), so a guest can still install from the
              browser's own menu — the page just no longer teaches it. Pinned by
              `lib/the-event-hub-has-no-home-screen-card.test.ts`. */}
          {/* ── "SAVE TO MY ACCOUNT" LIVES ON ME, ONCE (owner 2026-10-03, on the
              live hub: "too many buttons. too much going on" — each control has
              ONE place). The account card that stood here asked the same thing
              as Me's Save, in a second place on the same visit. Me carries every
              state it drew (offer · sign in · this seat · linked · held
              elsewhere) through the shared `SaveToAccount`. Pinned by
              `each-guest-page-has-one-main-action.test.ts`. */}
          </>, { chapters: true, className: 'space-y-12' })}

          {/* 🪑 Their table — Me's (drawn there, below); here only for a reader whose bar has no Me. After the day it is
              where they sat, not where to go: it closes the page instead (below). */}
          {recapBody ? null : seatPlace()}

          {/* Increment C (flag-dark): after the wedding, the body below the
              hero is replaced by the editorial stand-in. The hero (above) +
              footer sign-out (below) stay. Bypassed when the flag is off.
              The second argument is the After-Event memento — `null` on every
              body but the editorial one, and never passed by `anonymousTree`. */}
          {phasedBody(() => (
            <>
              {/* Greeting — always-on per the editor contract; gated here so V1.1
                  can decouple if a host wants the wedding page to skip the
                  personalized welcome. */}
              {/* 🗺 THE DAY'S LIVE LEADS WITH DIRECTIONS until the programme
                  begins (owner 2026-09-30, "THE DAY'S MENU HAS FIVE"). */}
              {/* 📱 The Welcome's own scenes (owner 2026-10-08), in the prototype's order: countdown · greeting · message. */}
              {scenesOnTabs(leadBefore, detailsMarkOnLead ? SITE_MENU_ANCHORS.details : undefined)}
              {scenesOnTabs(leadAfter, detailsMarkOnLead && leadBefore.length === 0 ? SITE_MENU_ANCHORS.details : undefined)}

              {/* Task #13 — day-of-mode promotes the schedule block to the top of
                  the article so a guest at the venue sees "happening now" before
                  scrolling past hero / greeting / QR. The same ScheduleWidget renders
                  in its default position below for non-live phases. */}
              {/* Panood Watch-Live — leads the live page: the loved ones who
                  couldn't fly home open the same link and watch the ceremony.
                  Spec §7.5: remote guests first. Follows the broadcast, not the
                  calendar (owner-ruled 2026-09-02) — `watchLive` is only ever set
                  when the couple's links resolve, so no `isLive` gate here. */}
              {/* 🎨 Theatre / Wall first draw the player AND the wall here, together;
                  style A keeps the wall in its own place further down. */}
              {/* 🧱 The live hub's own Animate (`lib/block-looks.ts`): its mark before the one arrangement, or before
                  each piece of Player and wall (the stream here, the wall further down), only where it is drawn. */}
              {/* 🧭 LIVE'S SECTIONS, IN THE ORDER OF THE MOMENT (the day template, owner-approved 8 Dec 2026 — PLAN §2's
                  table). Each section is drawn exactly as before; on The Day `liveOrder` decides their order (before ·
                  during · between · after, and the stream first for a viewer with no ticket). Off the day the order is
                  the shipped one. A section with nothing to draw is absent. */}
              {(() => {
                const liveSections: Record<LiveSection, React.ReactNode> = {
                  directions: <>
              {directionsOnTop ? group('live', <DayDirections venues={dayVenues} button={!dayTemplate} />, { chapters: true, className: 'space-y-12' }) : null}
              </>,
                  watch: streamLeads ? null : liveWatchSection,
                  program: <>
              {/* Pahina §7 · functional-color exile STARTS HERE: the day-of
                  promotion used to wrap the whole widget in an app-green box.
                  The emphasis now lives inside the programme rail — the live
                  row carries an accent left rule + veil wash + "Happening now"
                  tag. Same promotion, same gating, no green on a wedding page. */}
              {group('live', isLive && scheduleBlocks.length > 0 && dayOn('schedule', true) ? (
                <section aria-label="Day-of schedule">
                  <ScheduleWidget
                    blocks={scheduleBlocks}
                    eventTz={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
                    nowTrigger={isGuestNowTriggerEnabled()}
                    eventType={event.event_type}
                    /* 📋 Live lists what is left (the day template, PLAN §6). */
                    leftOnly={dayTemplate}
                    closesMs={dayClosesMs}
                  />
                  {/* 🎟 The guest's claim stubs stand under the ticket's tear line on the day (the day template), and in
                      full on Me. They are not drawn a second time here. */}
                </section>
              ) : null, { chapters: true, className: 'space-y-12' })}


              </>,
                  rite: <>
              {/* Chinese (Tsinoy) tea-ceremony card — static, guest-safe tradition copy
                  (no roster / no PII). Mirrors the public + identified-guest paths for
                  parity; gates on isChineseWedding (primary OR secondary rite). */}
              {group(pageStage === 'event' ? 'live' : 'details', isChineseWedding(event) ? <TeaCeremonyCard event={event} /> : null, { chapters: true, className: 'space-y-12' })}

              </>,
                  wall: <>
              {/* Live Photo Wall mirror — the venue wall on the guest's own phone
                  while the celebration runs (owner 2026-06-12: the wall + live
                  gallery belong ON the on-the-day page). Renders only when the
                  event owns LIVE_WALL and the live window is on; polls for fresh
                  tiles while the tab is visible. */}
              {/* 📸 THE WALL IS LIVE'S, NOT THE GALLERY'S (owner 2026-10-01,
                  DECISION_LOG "THE EVENT HUB IS FULL SCREEN WITH ONE EXIT…": the
                  guest's Gallery is their own shots + photos of them, and shows
                  everyone's only when the couple shares the whole gallery). The
                  venue wall the couple put up is Live's — prototype frame 1b:
                  "Now · Next · the couple's announcement · the stream · the
                  wall". (A Theatre / Wall first arrangement already draws it
                  with the stream, above; then it is not drawn twice.) */}
              {group('live', isLive && liveWall && !(tabs.on && liveHubArranged) ? (
                <>
                  {/* Menu-shell "Gallery" anchor (PR6) — lands on the live wall.
                      On a tabbed page the Gallery group itself carries it. */}
                  {menuOn && !tabs.on ? (
                    <span id={SITE_MENU_ANCHORS.gallery} aria-hidden className="sr-only" />
                  ) : null}
                  {liveHubArranged ? null : (
                    <>
                    {blockMark('live_hub')}
                    <LiveWallBlock
                      slug={event.slug}
                      initialTiles={liveWall.tiles}
                      initialCount={liveWall.count}
                      initialCaption={liveWall.caption}
                      timeZone={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
                    />
                    </>
                  )}
                </>
              ) : null, { chapters: true, className: 'space-y-12', id: tabs.on ? undefined : SITE_MENU_ANCHORS.gallery })}

              </>,
                  song: <>
              {/* Ask the band for a song (SUP-52) — the guest's end of the song
                  desk. Live window only, and only when a booked act can READ
                  the requests (the inbox is paid): a card on a band-less night
                  would say "sent" to nobody. Also folded into the couple's
                  "What do you ask your guests?" toggle (owner 2026-09-25) — its
                  own open/paused window stays a separate, second gate. */}
              {group('live', rsvpAsk.song_request && songRequestCardShows({ isLive, door: songRequestDoor }) ? (
                /* 🚪 On the day it is a one-line door into the Sheet (the day template, PLAN §3); `#song-request` stays. */
                dayTemplate ? <SongDoor paused={songRequestDoor === 'paused'} /> : <SongRequestCard paused={songRequestDoor === 'paused'} />
              ) : null, { chapters: true, className: 'space-y-12' })}

              </>,
                  /* 👗 Before the start: one door to the full dress code, on Details (PLAN §5.1). */
                  wear: dayTemplate && dayDressDoor ? group('live', (
                    <DayLinkDoor
                      door="wear"
                      href={`${hubTabHref('home')}#${DRESS_CODE_ANCHOR}`}
                      icon={<Shirt className="h-5 w-5" strokeWidth={1.9} />}
                      title="What to wear"
                    />
                  ), { chapters: true, className: 'space-y-12' }) : null,
                  /* 🍽 While a course is on: one door to it (PLAN §5.2). */
                  menu: dayCourse ? group('live', <MenuDoor course={dayCourse} detailsHref={hubTabHref('home')} />, { chapters: true, className: 'space-y-12' }) : null,
                  /* 💬 Message the coordinator — or, with none, the hosts (PLAN §5.3). Only for a guest the page knows. */
                  message: dayMessageDoorTo
                    ? group('live', <DayMessageDoor to={dayMessageDoorTo} eventId={event.event_id} id="day-message" />, { chapters: true, className: 'space-y-12' })
                    : null,
                };
                const order: LiveSection[] = dayTemplate
                  ? liveOrder({ moment: dayMoment, ticketHolder: dayTicketHolder })
                  : ['directions', 'watch', 'program', 'rite', 'wall', 'song'];
                return order.map((k) => <Fragment key={k}>{liveSections[k]}</Fragment>);
              })()}

              {/* ⛔ NO STATIC "ADD YOUR FACE" CARD ON THE EVENT HUB — owner,
                  2026-09-21: "so many text. we want the event hub to be
                  minimalist" … "should be a pop up on their first click on the
                  camera" … "not a static widget on event hub".
                  The face step now opens INSIDE the camera, once, straight after
                  the guest accepts its terms (papic-guest-capture.tsx), and stays
                  skippable there — biometric consent under RA 10173 must be freely
                  given, so it is never a condition of using the camera. The RSVP
                  sheet's optional selfie is unchanged. Pinned by
                  `the-face-step-waits-for-the-camera.test.ts`. */}

              {/* ✂ NO SECOND CAMERA ON LIVE (the day template, owner-approved 8 Dec 2026 — PLAN §6). The Camera page (the
                  bar's Camera, `/papic/…`) is its one home: the consent card, the viewfinder and the shots left all live
                  there. Before this it was also drawn here as an inline card (`PapicGuestCapture embedded`). */}
              {/* Per-guest LIVE gallery — "photos of you, so far". The personalized
                  half of the on-the-day gallery pair (the wall mirror above is the
                  shared half): this guest's clean-screened tagged photos, arriving
                  through the day. Personalization no competitor has. */}
              {/* THE SECTION RENDERS FOR THE WHOLE WINDOW NOW (2026-08-05).
                  It used to be gated on `guestLiveGallery` being truthy, and
                  the loader returned the SAME null for "nobody has tagged you
                  yet" and "the read broke" — so a guest photographed all
                  evening opened her page and found no "Photos of you" area at
                  all. Not an empty one, not an error: nothing, where it should
                  have been. She has no way to tell whether the photographers
                  missed her or the page did.

                  An empty list is now a real result and null means only that
                  the read failed, so the three states can finally be told
                  apart. */}
              {/* ── THE SALUTATION, STEPPED BACK (arrival board "5 · On the day").
                  On the day it renders HERE, behind what the guest needs in the
                  room. Off the day it renders in its ordinary place above.
                  One block, two slots — never both. */}

              {/* 🧱 Its own Animate (`lib/block-looks.ts`; owner 2026-10-10: "animate only"): the block's hidden mark
                  rides WITH the gallery, right before its one root — on The Day and after it, this same mount —
                  and is served only when a motion is kept. */}
              {/* 👁 …and not on a stage the couple hid Photos of you on (`partsOff`): withholding the gallery would read as
                  "the read failed", so the section itself stands down. */}
              {/* 📸 THE GALLERY'S ONE MOUNT (`galleryPart`, below the guest's cover): here on the day and after it; before
                  the day it is drawn under the stage's own scenes instead (owner 1 Dec 2026). */}
              {isLive || isPost ? galleryInBody() : null}

              {/* (The "Keep this event for good" note that stood here folded into the
                  one account card near the top, which says the same thing while
                  the photo window is closing — `photosClosing`.) */}

              {/* Invite/Join v2 — "vendors who made this day": the couple's booked
                  marketplace vendors, savable to a guest's OWN account so they carry to
                  the guest's future planning (the growth loop). RSVP / Event / Editorial
                  only (never Save the Date), and only when there are credited vendors. */}
              {/* A solemn event renders no vendor-save pitch: "Loved a vendor?
                  Keep them… when you plan your own celebration" is marketing on
                  a memorial page. The suppliers who served are still reachable
                  through the marketplace; only the pitch is withheld. */}
              {/* 🕰 ONLY AFTER THE DAY (guest text audit 2026-09-30). "Suppliers
                  who made this day" is past tense — before the event it thanked
                  people for a day that had not happened, and asked guests to
                  shop in the middle of an invitation. And "supplier", never
                  "vendor", on a guest's screen. */}
              {group('home', <>{!clientWords.solemn &&
              eventIsBehind &&
              eventVendorCredits.length > 0 ? (
                <HubSuppliersMadeThisDay
                  credits={eventVendorCredits}
                  favorites={hubFavorites}
                  accountNeeded={showClaimAccountCta}
                  flash={saveFlash}
                  eventId={event.event_id}
                  slug={event.slug ?? ''}
                />
              ) : null}</>, { chapters: true, className: 'space-y-12' })}


              {/* RSVP — always-on per the editor contract. The wedding's
                  load-bearing form: the editor blocks hiding it, but the gate
                  below is the runtime enforcement point.

                  RSVPed FORK (design §11 · build plan §4): once THIS guest has
                  replied "attending", the ask stops shouting and the keepsake
                  ticket takes its place. This is a per-GUEST render fork inside
                  the existing `rsvp` phase — NOT a new LifecyclePhase, and
                  `plan.rsvpShouldRender` (the golden-locked plan) is untouched.
                  Anonymous visitors have no guest identity, so the fork is
                  structurally unreachable for them.

                  ── THE REPLY IS A SHEET NOW (canvas board 2, 2026-09-20) ────
                  What stays HERE, in the page's flow, is what a guest READS:
                  the keepsake they earned, or the line that says they were
                  heard, and one quiet control. The FORM moved into
                  `<RsvpSheet>`, rendered further down as a SIBLING of this
                  <article> — it cannot live inside these chapters, because the
                  §6 reveal both transforms and hides them (the whole reason is
                  written out on rsvp-sheet.tsx).

                  The `<details>` drawer this replaces is gone: the sheet IS the
                  disclosure now, and its control carries the same words for the
                  same #4683 reason — a drawer whose label advertises only the
                  reply gives a guest wanting to fix a phone number no reason to
                  open it.

                  ⚠ The design says the ask is "gone" once answered. Taken
                  literally that would DROP the guest's ability to change their
                  reply, meal preference or dietary notes — a functional
                  regression the reskin-never-drop rule forbids. Nothing they
                  could do before is lost; it is one tap away instead of one
                  scroll away. */}
              {group('home', <>{plan.rsvpShouldRender ? (
                <section className="space-y-4">
                  {/* 🎫 NO "YOUR KEEPSAKE" FOR A GUEST WHO IS COMING (owner
                      2026-09-30). It restated the name, the seat, where and when —
                      everything the Digital ticket on Me now carries. The AFTER
                      memento (same component, "You were there") is untouched. */}
                  {guest.rsvp_status === 'declined' ? (
                    /* Declined: a quiet line, never a keepsake — the ticket is
                       for people who are coming (design §11). */
                    <div>
                      <p className="font-pahina text-xl font-light italic leading-snug text-ink/80">
                        We&rsquo;ll miss you.
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink/70">
                        Thank you for letting us know.
                      </p>
                    </div>
                  ) : null}

                  {/* 🔴 AN "OK" OUTCOME IS SHOWN HERE, WHERE THE GUEST IS. The
                      flash renders at the TOP OF THE FORM, and the form now
                      sits behind a sheet that starts closed — so without this
                      line a guest who had just saved would land on a page that
                      said nothing at all about it. An ERROR outcome reopens the
                      sheet instead (`sheetOpensOnLoad`), because the form is
                      where it is fixed. Every outcome reaches a pixel. */}
                  {rsvpFlash ? (
                    <p
                      role={rsvpFlash.tone === 'error' ? 'alert' : 'status'}
                      className={`text-sm font-medium ${rsvpFlash.tone === 'error' ? 'text-terracotta-700' : 'text-ink/80'}`}
                    >
                      {rsvpFlash.text}
                    </p>
                  ) : null}

                  {/* THE ONE CONTROL THAT OPENS THE SHEET — and the reason it is
                      a plain fragment link rather than a button: with the bundle
                      dead it scrolls to the panel, which renders as the ordinary
                      section it has always been. Quiet on purpose; the accented
                      control on this screen is the arrival action under the
                      mark, and one accent per screen is the point of that slice. */}
                  {/* …UNLESS THE TOP CONTROL ALREADY OPENS IT (owner 2026-09-30).
                      "You're going · Change" under the mark links the same sheet
                      (`#your-details` is the arrival action's href now, RSVP_SHEET_ANCHORS), so a
                      second "Need to change your reply…" was the same door twice.
                      Keyed on the action HAVING a Change, not on its words: on
                      the day, or for a guest still owed a reply, it has none and
                      this line is the way in. */}
                  {/* ☝ ONE DOOR TO THE SHEET (owner 2026-10-03). Not when the
                      action under the mark already opens it, and not for a
                      guest who replied on a tabbed page — Me carries "Change
                      your reply" there. A guest still owed a reply on the day
                      keeps this line: it is their only way in. */}
                  {/* 📬 THE WINDOW IS SHUT and no Reply card says so on this page (owner 2026-10-14): the same
                      words, where the door to the reply would have been. */}
                  {!replyOpenHere && !replyCard ? <ReplyWindowNote window={repliesWindow} organizer={clientWords.theOrganizer} /> : null}
                  {!replyOpenHere || actionOpensReply(arrivalAction) ||
                  (tabs.on && (guest.rsvp_status === 'attending' || guest.rsvp_status === 'declined')) ? null : (
                  <a
                    href={replyDoor}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 text-sm text-ink/80 underline-offset-4 transition-colors hover:text-ink hover:underline"
                  >
                    {
                      rsvpSheetTrigger({
                        status: guest.rsvp_status,
                        guestListClosed: plan.guestListClosed,
                      }).label
                    }
                    <span aria-hidden className="shrink-0 text-ink/70">
                      &rarr;
                    </span>
                  </a>
                  )}
                </section>
              ) : null}</>, { chapters: true, className: 'space-y-12' })}

              {/* 🏠 WELCOME — after the reply: this guest's look · Reminders ·
                  E-Gifts (owner 2026-09-30). One self-contained section; what
                  it holds is `welcomeParts`' answer above, nothing decided here.
                  Guarded by `lib/welcome-is-the-guests-own.test.ts`. */}
              {tabs.on && welcomeHere.length === 0 ? null : group('home', (
              <GuestWelcome
                partLooks={welcomeLooks}
                parts={welcomeHere}
                artKit={artKit}
                words={clientWords}
                /* 🏠 One home per fact: once Me draws this guest's role and
                   outfit (`meParts`), the Welcome's look stands down. */
                look={meParts.length > 0 ? null : guestLook}
                /* 🧱 What to wear's own look rides with the guest's own panel (`lib/block-looks.ts`). */
                lookMark={blockMark('look')}
                reminders={
                  remindersScene ? (
                    <HideableWidgetRender
                      widget={remindersScene}
                      canvasMediaUrls={canvasMediaUrls}
                      hubTheme={sceneTheme}
                      artKit={artKit}
                      ownClipPlays={isMakerCanvas}
                      guestView={!isMakerCanvas}
                      event={event}
                      guest={guest}
                      sideLabel={sideLabel}
                      scheduleBlocks={scheduleBlocks}
                      scheduleUnreadable={scheduleUnreadable}
                      invitationChapters={invitationChapters}
                      isLive={isLive}
                      isLimitedPlusOne={isLimitedPlusOne}
                      ourPhotoUrls={ourPhotoUrls}
                      words={clientWords}
                    />
                  ) : null
                }
                giftHref={doorways.pabuya}
                mark={giftsBlockMark}
                giftWishes={doorways.wishes}
                giftContent={giftPage}
              />
              ), { chapters: true, className: 'space-y-12' })}

              {/* 🏠 THE DAY'S WELCOME (owner 2026-09-30, "THE DAY'S MENU HAS
                  FIVE"): after their table (the seat block above), this guest's
                  look, the couple's Reminders and E-Gifts — the Invitation's
                  Welcome, on the day. `welcomePartsOnTheDay` decides; nothing
                  empty is drawn. */}
              {group('home', dayWelcome.length > 0 ? (
                <GuestWelcome
                  partLooks={welcomeLooks}
                  parts={dayWelcome}
                  artKit={artKit}
                  words={clientWords}
                  lookMark={blockMark('look')}
                  look={{
                    config: event.dress_code_config ?? null,
                    ceremonyType: dressRiteOf(event),
                    genderSeparation: (event as { gender_separation?: string | null }).gender_separation ?? null,
                    guestRole: dressRole ?? null,
                    guestAttire: guestAttireOf(guest),
      guestNameParts: guestNamePartsOf(guest),
                    march: marchPlaceOf(entourage, guest.guest_id),
                    rolePalette: event.role_palette,
                  }}
                  reminders={
                    dayRemindersRow ? (
                      <HideableWidgetRender
                        widget={dayRemindersRow}
                        canvasMediaUrls={canvasMediaUrls}
                        hubTheme={sceneTheme}
                        artKit={artKit}
                        ownClipPlays={isMakerCanvas}
                        guestView={!isMakerCanvas}
                        event={event}
                        guest={guest}
                        sideLabel={sideLabel}
                        scheduleBlocks={scheduleBlocks}
                        scheduleUnreadable={scheduleUnreadable}
                        invitationChapters={invitationChapters}
                        isLive={isLive}
                        isLimitedPlusOne={isLimitedPlusOne}
                        ourPhotoUrls={ourPhotoUrls}
                        words={clientWords}
                      />
                    ) : null
                  }
                  march={marchOnWelcome ? guestEntourage : null}
                  venue={<DayDirections venues={dayVenues} />}
                  giftHref={doorways.pabuya}
                  mark={giftsBlockMark}
                  giftWishes={doorways.wishes}
                  giftContent={giftPage}
                />
              ) : null, { chapters: true, className: 'space-y-12' })}

              {/* 👗 THE FULL DRESS CODE ON THE DAY (day template, owner 8 Dec 2026, PLAN §3 Details + §5.1): under the
                  guest's own look, the Avatar door beside What to wear, then every role's guide — the couple's own
                  Dress code scene (`dressCodeEveryRole`: Ladies · Gentlemen · Please avoid). `STAGE_SCENES.event` still
                  leaves the scene out of the day's scene list (`DAY_WELCOME_SCENES`), so it is drawn here, once.
                  Dress code not set, or hidden for The Day: no section, no door. */}
              {group('home', dayTemplate && dayDressRow ? (
                <div data-day-dress-guide="" className="space-y-4">
                  {guestAvatarsEnabled() ? (
                    <DayLinkDoor
                      door="avatar"
                      href={routes.guest.avatar(event.slug ?? '')}
                      icon={<Shirt className="h-5 w-5" strokeWidth={1.9} />}
                      title="Make your avatar"
                      line="See yourself in the colours"
                    />
                  ) : null}
                  <HideableWidgetRender
                    widget={dayDressRow}
                    canvasMediaUrls={canvasMediaUrls}
                    hubTheme={sceneTheme}
                    artKit={artKit}
                    ownClipPlays={isMakerCanvas}
                    guestView
                    dressCodeEveryRole
                    event={event}
                    guest={guest}
                    sideLabel={sideLabel}
                    scheduleBlocks={scheduleBlocks}
                    scheduleUnreadable={scheduleUnreadable}
                    invitationChapters={invitationChapters}
                    isLive={isLive}
                    isLimitedPlusOne={isLimitedPlusOne}
                    ourPhotoUrls={ourPhotoUrls}
                    words={clientWords}
                  />
                </div>
              ) : null, { chapters: true, className: 'space-y-12' })}

              {/* 🍽 THE MENU, WHOLE (day template, PLAN §5.2): the couple's own print menu (`events.print_details.menu`,
                  `loadGuestMenu`), every course with its dishes. No dishes: nothing. A failed read says so. Hidden for
                  The Day (Maker part `menu`): not read at all. */}
              {group('home', dayTemplate && guestMenu ? <DayMenu menu={guestMenu} /> : null, { chapters: true, className: 'space-y-12' })}

              {/* 🙂 The face-data controls (blur · receipt · remove) are Me's on a
                  tabbed page, beside the Face tagging row (owner 2026-10-03:
                  each thing in one place; Welcome is the guest's look,
                  reminders and E-Gifts). One scroll: here, as before. */}
              {tabs.on ? null : group('home', guest.photo_source === 'selfie' ? (
                <FaceDataNotice eventId={event.event_id} guestId={guest.guest_id} />
              ) : null, { chapters: true, className: 'space-y-12' })}

              {/* The scan-trail switch — UNGATED on purpose. Every recognised
                  guest leaves a scan trail whether or not they ever gave a
                  selfie, so this cannot hide behind the selfie test above.
                  See scan-trail-notice.tsx. */}
              {/* Hideable widgets render here in display_order. The host
                  controls visibility + order via the widget editor at
                  /dashboard/[eventId]/website/widgets — invitation_widgets
                  table column display_order governs the order; is_visible
                  governs which widgets render at all. */}
              {/* Menu-shell "Details" anchor (PR6) — the couple's detail widgets
                  (schedule · dress code · FAQ · registry · …). Present only when
                  at least one such widget rendered, matching menuSections.details. */}
              {menuOn && !tabs.on && detailsSceneList.length > 0 ? (
                <span id={SITE_MENU_ANCHORS.details} aria-hidden className="sr-only" />
              ) : null}
              {/* 🪑 "Your seat · Table 3 →" — the Details scene's seat line (owner
                  2026-09-27, "FIND YOUR SEAT, REDESIGNED" (4): no new bar slot;
                  Details carries it, Me repeats it). Same two facts the pass
                  card's link asks: this kind seats people, the plan is posted. */}
              {/* 📱 …and on a tabbed page it is the guest's own Welcome's: their table. */}
              {/* …but not under the floor plan that already names it: with
                  `seatMap` drawn, the table is on Welcome once (one place per
                  fact on a page — owner 2026-10-02). */}
              {/* 📱 …and Me's since 2026-10-08 (prototype: Me · seats). Me already carries this very line
                  (`page.tsx` `meSlotFor`), so where the seat is Me's and Me is drawn by the page, that ONE
                  line is it — never the same line twice on one page. */}
              {seatOnMe && typeof meSection === 'function' ? null : group(seatTab, <>{seatPassActive && !isMakerCanvas && !seatMap ? (
                <SeatDoorLine slug={event.slug ?? ''} tableLabel={guestHubData.tableLabel} unreadable={guestHubData.seatUnreadable} dayOver={seatFinderOver} />
              ) : null}</>, { chapters: true, className: 'space-y-12' })}
              {/* 🎬 Scroll · Scrub per section (owner 2026-09-24). Byte-identical
                  children unless a section scrubs AND the event owns Event
                  Pro (`proWatermarkHidden` is that read). See hub-scenes.tsx. */}
              {group(scenesTab, <>
              <div className="sn-hub-cards space-y-4">
              <HubScenes widgets={guestAround.before} scrubAllowed={scrubAllowed} stageMarks={stageAutoplayOn}>
              {guestAround.before.map(renderScene)}
              </HubScenes>
              </div>

              {/* The same entourage, for the guest tree. TWO MOUNTS, ONE
                  SECTION: the anonymous and guest trees are separate subtrees
                  and a single mount above the fork would land outside Details
                  in one of them. `the-entourage-is-mounted-in-both-trees.test.ts`
                  fails if either disappears.

                  No `previewHref` here either — see the anonymous mount above. */}
              {marchOnWelcome || marchTab !== hereTab ? null : guestEntourage}
              {/* 🎒 What to bring, after the entourage (owner 2026-10-07). No stage
                  marks: only the Invitation splits, and the marks are the Save the Date's. */}
              {guestAround.after.length > 0 ? (
                <div className="sn-hub-cards space-y-4">
                  <HubScenes widgets={guestAround.after} scrubAllowed={scrubAllowed}>
                    {guestAround.after.map(renderScene)}
                  </HubScenes>
                </div>
              ) : null}
              </>, { chapters: true, className: 'space-y-12', id: pageStage === 'event' || detailsMarkOnLead ? undefined : SITE_MENU_ANCHORS.details })}
              {/* 📸 BEFORE THE DAY THE GUEST'S SHOTS COME AFTER THE STAGE'S SCENES (owner 1 Dec 2026, walkthrough 5 · item 1:
                  *"Then the countdown … The guest's shots become one row of four … under the countdown"*). On the Save
                  the Date the countdown is one of these scenes, and the gallery's mount above it put fourteen selfies
                  first. The same one mount (`galleryPart`), drawn here instead — never both. */}
              {isLive || isPost ? null : galleryInBody()}
              {/* 📱 The scenes whose page is another tab of this guest's bar (the day's venue on Welcome), and
                  the walking order when its tab is not this one. */}
              {scenesOnTabs(awayScenes)}
              {marchOnWelcome || marchTab === hereTab ? null : group(marchTab, guestEntourage, { chapters: true, className: 'space-y-12' })}

              {group('home', isLimitedPlusOne ? (
                <section className="rounded-xl border-l-2 border-ink/30 bg-paper-deep p-5 text-sm text-ink/75">
                  You&rsquo;re joining as a +1. Photos taken of you will appear in your inviter&rsquo;s
                  Memories — ask them to share. In-app features like Shutter
                  require a full Setnayan account, which {clientWords.theOrganizer} hasn&rsquo;t
                  enabled for +1s on this {clientWords.eventWord}.
                </section>
              ) : null, { chapters: true, className: 'space-y-12' })}

              {/* Our Story — the couple's love story on the run-up paths (rsvp/event).
                  The normal body only renders pre-event (STD + editorial are separate
                  branches), so this naturally stays off the post-event Editorial. */}
              {/* Menu-shell "Story" anchor (PR6) — present only when a love story
                  exists (OurStory renders nothing otherwise), matching
                  menuSections.story. */}
              {menuOn && !tabs.on && event.love_story && !storySceneShown && !storyOffHere ? (
                <span id={SITE_MENU_ANCHORS.story} aria-hidden className="sr-only" />
              ) : null}
              {/* 📱 On a tabbed page this is Our Love Story's own page: the
                  couple's scene of it (moved off Details above), or the prose
                  when there is no scene. One page, drawn once. */}
              {group('story', <>
              {storyScene ? (
                <div className="sn-hub-cards space-y-4">
                  {/* No stage marks: a tabbed page is never the Save the Date the autoplay walks. */}
                  <HubScenes widgets={[storyScene]} scrubAllowed={scrubAllowed}>
                    {[storyScene].map(renderScene)}
                  </HubScenes>
                </div>
              ) : null}
              {storySceneShown ? null : storyOffHere ? null : <OurStory loveStory={event.love_story} variant="full" />}
              </>, { chapters: true, className: 'space-y-12', id: SITE_MENU_ANCHORS.story })}
              {/* ✍ GUEST COLUMNS ARE NOT ON THE WELCOME ANY MORE (owner 2026-10-04,
                  DECISION_LOG "STORY-TAB PLACEMENT CORRECTED AND APPROVED"):
                  "Write a column" is in the Camera on the day
                  (`app/papic/guest/page.tsx`) and in the Recap after it (the
                  second argument below) — one place per stage, never here. */}
            </>
          ), recapBody ? (<>
          {memento ? (
            /* Design §11, After Event column: the reply-card ticket returns as
               the memento — the stamp reads "You were there", and its copy
               points the guest at the gallery on this same page. Same component,
               same stock, same Nº as the ticket they screenshotted while the
               wedding was still ahead of them; only `variant` differs. */
            <PahinaKeepsake
              variant={memento.variant}
              displayName={guestHubData.displayName}
              guestId={guest.guest_id}
              tableLabel={guestHubData.tableLabel}
              venueName={venueLine}
              eventDate={event.event_date}
              datePrecision={event.event_date_precision}
              photosHere={isLive || isPost}
            />
          ) : null}
          {/* ✍ "WRITE A COLUMN" IN THE RECAP (owner 2026-10-04, DECISION_LOG
              "STORY-TAB PLACEMENT CORRECTED AND APPROVED"). After the day the
              guest's column card sits in the Recap, under the story — the paper
              of approved columns, and the form in its closed state (the card
              itself mirrors the editorial cutoff). Guest-session tree only;
              GUEST_COLUMNS_ENABLED + the `guest_columns` DPO control, or null.
              🙈 HIDDEN IN THE APP UNTIL THE OWNER SAYS SO (31 Oct, "hide this for now") — the constant is asked FIRST,
              before the card's own env gate. Bring-back steps: lib/hidden-guest-extras.ts. */}
          {WRITE_A_COLUMN_SHOWN_IN_APP ? (
            <GuestColumnCard
              eventId={event.event_id}
              guestId={guest.guest_id}
              eventDate={event.event_date}
              datePrecision={event.event_date_precision}
              eventTz={eventTimezoneFromCoords(event.venue_latitude, event.venue_longitude)}
              eventEndDate={(event as { event_end_date?: string | null }).event_end_date ?? null}
            />
          ) : null}
          </>) : null, [...leadScenes, ...hereScenes].some((w) => w.widget_type === 'countdown'), recapBody ? galleryPart() : null)}
          {recapBody ? seatPlace() : null}

          {/* Menu-shell "Me" anchor (PR6) — used to be an EMPTY div, so a guest
              who tapped Me scrolled to nothing and the real affordance (their
              personal QR) sat on the GuestHubBar that was covering the menu.
              PR11: GuestHubBar renders the real `#site-me` section under the
              same `menuOn` condition, so this marker would now be a second
              element with the same id — and the first one wins. Removed. */}
          {/* Footer with the scan-trail line and the sign-out — on a tabbed page they are Me's (below).
              📐 ON A FULL-BLEED STAGE (the Save the Date's film) THE SHELL DRAWS NO COLUMN, and this foot sits
              outside the film's page column — so the record note ran from the glass's left edge to its right
              (a guest's walk 2026-10-11, at 320 · 375 · 390 · 768; the sign-out beside it only looked right
              because it is centred). There it takes the page's own column (`PAGE_COLUMN`); everywhere else the
              shell's column already holds it, and a second gutter would be a double one. */}
          {tabs.on ? null : (
            <div data-guest-foot="" className={plan.fullBleed ? `${PAGE_COLUMN} space-y-6` : 'space-y-6'}>
              {scanTrail}
              {signOut}
            </div>
          )}
          {/* 🚪 "Leave this event" sits after the foot, OUTSIDE it: the opt-out and the sign-out above render for every
              guest, unconditionally (a-guest-can-decline-the-scan-trail); only this pill is conditional. */}
          {tabs.on || !leaveSlot ? null : (
            <div className={plan.fullBleed ? `${PAGE_COLUMN} mt-6 text-center` : 'mt-6 text-center'} data-guest-leave="">
              {leaveSlot}
            </div>
          )}
        </article>
        </HubPageHold>
        {/* 👤 ME, ON A TABBED PAGE (owner 2026-09-30: *"Me = the Digital
            ticket"*) — the guest's own section, handed in by page.tsx, then the
            sign-out. A SIBLING of the chapters article, like the reply sheet
            below, so nothing inside it sits under the §6 reveal's transform. */}
        {/* 📐 THE SAME SIDE GUTTER AS EVERY OTHER GUEST STAGE (`px-4`, inside the
            `PLATE` column) — Me was the one stage drawn edge to edge: the name,
            "Not you? Switch", the Save bar and "Photos of you" sat flush on the
            glass (owner walk-through 2026-10-01).
            🎫 ME OPENS ON THE TICKET, SHEET CLOSED. `#site-me` no longer raises the
            reply sheet (rsvp-sheet-state.ts); a guest who has replied changes it
            with this button, which points at the sheet's own anchor. Gated on the
            sheet's own gate (`plan.rsvpShouldRender`) so the button and its
            destination can never disagree about existing — and drawn only when
            the action under the mark does NOT already open the sheet (before the
            day "You're going" is that door; owner 2026-10-03, one place each). */}
        {/* 👁 …and in the Maker's canvas for a See as sample guest (PR-10):
            Me drawn for a sample guest — its ticket from the guest page's own
            GuestTicket (page.tsx), never a Maker-only twin. */}
        {tabs.on || sampleViewer !== null ? group('me', (
          <div data-me-stage="" className={`relative isolate mx-auto w-full ${PLATE} px-4 py-8 text-center [&>*+*]:mt-10 [&>*+*]:border-t [&>*+*]:border-ink/10 [&>*+*]:pt-10 before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:bg-[rgb(var(--color-cream)/0.62)] before:backdrop-blur-[2px] before:content-[''] before:[mask-image:linear-gradient(to_right,transparent,#000_10%,#000_90%,transparent)]`}>
            {/* 🪪 INVITATION › ME — THE ONE PLACE FOR EVERYTHING ABOUT THE GUEST (owner 2026-10-24: "Approve the corrected
                Me redesign. Build it." — `Setnayan/prototypes/me_tab_redraw_2026-10-24_fable.html`). One centred axis, top
                to bottom: the host's slim bar (when a host is viewing as this guest) · who, as what, when and where
                (`MeGreeting`) · their details as quiet sections with hairlines between, no boxes (Your place · What to
                wear · Arrive by · Coming with you · their table and ticket) · the ONE Reply (`MeReply`, `#me-reply`, where
                the cover's button lands) · the record line with its ⓘ and the two small pills. Words read on paper
                through Me's own feathered veil (the stage's `before:` layer: the page's paper behind the column, fading at its
                edges — no box), so nothing sits straight on the couple's photo.
                REMOVED as second doors to the same Reply (one place): the Reply card that stood at the top of Me after a
                reply, the ticket's "Reply to the invitation" bar and the "Change your reply" bar. */}
            {heldPassSlot && !isEditorCanvas ? <div data-me-host-bar="">{heldPassSlot}</div> : null}
            {plan.greetingShouldRender ? <MeGreeting greeting={meGreeting} /> : null}
            {/* 🪪 Keep this invitation — the FIRST thing Me offers an unlinked guest (owner 2026-10-24); once saved, one
                line. Its one place: `GuestMe plain` draws no Save of its own. */}
            {meSave ? <div data-me-save-slot="">{meSave}</div> : null}
            {/* 👤 Your place · A note from the couple · What to wear · Arrive by · Coming with you. */}
            {meParts.length > 0 || meNote || lookDoor ? (
              <GuestMeParts
                note={meNote}
                lookDoor={lookDoor}
                partLooks={meLooks}
                parts={meParts}
                words={clientWords}
                look={{ ...guestLook, roleNames }}
                comingWith={comingWith}
                fullGuideAnchor={DRESS_CODE_ANCHOR}
                wearMark={blockMark('look')}
              />
            ) : null}
            {/* 📱 ME'S OWN, FILED LIKE THE MAKER'S (owner 2026-10-08): this guest's look where Welcome drew it before
                (only while Me's parts above do not already say it), then their table, then the ticket (after a Yes —
                the ticket never carries a Reply of its own any more: Me's one Reply is below). */}
            {(() => {
              const mine = typeof meSection === 'function' ? meSection({ replyHref: null, inMe: true, replyOwed: meReplyCard?.kind === 'ask' }) : meSection;
              const lookOnMe = welcomeOnMe.length > 0 && meParts.length === 0;
              const tableOnMe = seatOnMe && seatBlock !== null;
              if (!lookOnMe && !tableOnMe) return mine;
              return (
                <div data-me-filed="" className="flex flex-col gap-12">
                  {lookOnMe ? (
                    <GuestWelcome partLooks={welcomeLooks} parts={welcomeOnMe} words={clientWords} look={guestLook} reminders={null} giftHref={null} lookMark={blockMark('look')} />
                  ) : null}
                  {tableOnMe ? seatBlock : null}
                  {mine}
                </div>
              );
            })()}
            {/* 💬 Message the coordinator on Me too (PLAN §4, the Me table: "same sheet as on Live") — by Live's own rule. */}
            {dayMessageDoorTo ? (
              <div data-me-day-message="">
                <DayMessageDoor to={dayMessageDoorTo} eventId={event.event_id} id="me-day-message" />
              </div>
            ) : null}
            {guest.photo_source === 'selfie' ? (
              <FaceDataNotice eventId={event.event_id} guestId={guest.guest_id} />
            ) : null}
            {/* ✉ THE ONE REPLY — the shipped Reply card's question and button (`replyCardOf`), at Me's foot. */}
            {meReplyCard ? (
              <MeReply ask={greetingAskOf(meReplyCard)!} landed={Boolean(rsvpFlash && rsvpFlash.tone !== 'error')} kit={artKit ? <KitSlot kit={artKit} slot="reply" /> : null} />
            ) : null}
            {scanTrail || signOut || leaveSlot ? (
              <div data-me-foot="">
                {scanTrail}
                {signOut}
                {leaveSlot}
              </div>
            ) : null}
          </div>
        )) : null}
        {/* ── THE REPLY SHEET (canvas board 2 · rsvp-sheet.tsx) ─────────────
            🪤 A SIBLING OF THE ARTICLE, NEVER A CHILD OF IT — measured in a
            browser, not reasoned. The §6 reveal puts a `transform` on every
            direct child of `[data-pahina-chapters]`, and a transform (identity
            included) is the containing block for any `position: fixed`
            descendant. One 812px viewport, same panel:
              · sibling of the article → bottom = 812, flush to the viewport
              · inside the article     → bottom = 853, 41px below the fold
            The bottom 41px of this sheet is its Save button, and nothing throws.
            The full reasoning, including the `opacity: 0` half, is on
            rsvp-sheet.tsx.

            Gated on the SAME `plan.rsvpShouldRender` as the control above, so
            the trigger and its destination can never disagree about existing —
            which is the whole of `the-reply-card-can-be-reached.test.ts`. */}
        {replySheetDrawn ? (
          <RsvpSheet
            heading={rsvpSheetHeading({
              status: guest.rsvp_status,
              guestListClosed: plan.guestListClosed,
              solemn: clientWords.solemn,
            })}
            privacyLine={`Only ${clientWords.theOrganizer} sees your reply.`}
            flash={rsvpFlash}
          >
            {/* ONE MOUNT, ONE MECHANISM. This used to be two — the ask, and the
                same card again inside the "change your reply" drawer — with
                byte-identical props, which is a drift hazard that only ever
                cost. The sheet serves both readings, so there is now exactly one
                reply card in the guest tree and `<div data-rsvp-form>` is what
                pins it: a condition wrapped around this mount would hide the
                meal, the allergy box and the selfie along with the answer, which
                is the defect `only-the-answer-freezes.test.ts` was written for. */}
            <div data-rsvp-form>
              <RsvpWidget
                words={clientWords}
                guest={guest}
                eventId={event.event_id}
                eventPublicId={event.public_id}
                faceMode={faceMode}
                /* 🏷 THE QUESTION ONLY — never the camera (owner 2026-09-30,
                   "THE TAGGING QUESTION IS ASKED AT RSVP; THE SELFIE IS TAKEN
                   ON THE DAY"). This card used to draw the selfie and enrol a
                   face weeks early; the day-of catch takes it now. Asked only
                   where Papic is active and open and face tagging runs
                   (`resolveFaceTagging`, lib/face-tagging-gate.ts). */
                askTagging={faceTaggingAskable}
                flash={rsvpFlash}
                replyLocked={plan.guestListClosed}
                profileDetails={profileDetails}
                hostPitch={account ? hostPitchShows(account) : false}
                ask={rsvpAsk}
                /* "Ask one question at a time" — the SAME stored value the RSVP
                   page reads (owner 2026-09-27: "this is not one question per
                   screen"). In the Maker's canvas `event` is the couple's DRAFT,
                   so the switch shows here before Apply. */
                oneAtATime={askOneAtATime(event.rsvp_ask_config)}
                answerWords={readRsvpWords(event.rsvp_ask_config)}
                /* 🎨 The reply card's style — the RSVP row's `canvas.style`. */
                /* ✉ The invitation's chapters and this guest's answers (Step 5) — the same reads the reply page uses. */
                chapters={invitationChapters}
                chapterReplies={chapterReplies}
                sceneStyle={sceneStyleOfRow(
                  widgets.find((w) => w.widget_type === 'rsvp'),
                  pageStage,
                  event.event_type,
                )}
                /* 🧱 The card's lines in the couple's order, the lines they added and their groups — the SAME list
                   the invitation's reply page draws (`rsvpScreenLayout`, the one strict reader), from the config
                   this page already holds. Null for a couple who arranged nothing: the card as it always was. */
                lines={rsvpScreenLayout(readRsvpLook(event.rsvp_ask_config), 'rsvp')}
                pictures={rsvpPictures}
              />
              {/* 🎨 EACH LINE'S LOOK REACHES THIS SHEET TOO (2026-10-10 — a dead setting until now: a Font, a Colour,
                  a Size, a Build in set on the Maker's RSVP stage showed on the invitation's reply page and never
                  here, where a guest changes a reply). The same one `<style>` the reply page carries, from the same
                  reader; NOTHING AT ALL for an event that set none — not an empty tag. After the card, inside the
                  card's own box, so nothing on this page is spaced by it. `surface="sheet"`: the card's Background
                  means this sheet's paper here, and its Build in is not drawn (`rsvpCardGroundOn`, lib/rsvp-look.ts). */}
              <RsvpLookStyle config={event.rsvp_ask_config} board={celebrationColours(boardSwatches(event.role_palette))} parts={RSVP_SHEET_PARTS} surface="sheet" />
            </div>
            {/* ⚖ THE SCAN-TRAIL OPT-OUT, unchanged, as one small line at the
                foot of "Your details" (owner 2026-09-30) — where a guest goes
                to change what we hold about them. RA 10173: moved, never gone. */}
            <div data-scan-trail-in-details className="mt-6 border-t border-ink/10 pt-4">
              <ScanTrailNotice eventId={event.event_id} guestId={guest.guest_id} preview={isEditorCanvas} />
            </div>
          </RsvpSheet>
        ) : null}
        {/* 🧭 A GUEST'S first-visit tour — never in the Maker's canvas or its
            stage preview (`isEditorCanvas`: both `?editor=1` and
            `?preview=draft`). Seen live 2026-09-27: "You're invited · STEP 1
            OF 3" mounted inside the Maker's RSVP-page preview and covered it.
            Decided here, on the server — the couple is not a guest arriving. */}
        {isEditorCanvas ? null : <GuestGuidedTour tourKey="guest_welcome_v1" tour={guidedTourView('guest_welcome_v1')} />}
        {/* Open-browse menu shell (PR6) — fixed bottom tab bar of in-page
            anchors, SAME structure as anonymousTree. Flag-dark
            (NEXT_PUBLIC_WEBSITE_MENU_ENABLED) + always on for the sample event.
            Coexists with the GuestHubBar (page.tsx) until PR11 retires the old
            bars. */}
        {/* Same resolver, guest viewer. The camera destination keeps the shipped
            precedence — a guest's OWN roll first, then the couple's shared camera,
            the same order GuestHubBar already uses; neither open ⇒ the resolver
            LOCKS the slot rather than hiding it. */}
        {/* 🧭 Stages canvas (a See as sample guest): every page of the Maker's list has a page (`rest`) — after
            Me above, so a page is only a stand-in when nothing at all was filed on it. Nothing for a guest. */}
        {tabs.rest()}
        {menuOn && showGuestBars ? (
          <SiteMenuBar
            slots={guestBar}
            onePage={onePage && tabs.on}
          />
        ) : null}
        {/* 📱 Each tab its own page — the hub shell's page frame shows one page
            at a time and keeps its address (`hub/hub-shell.tsx`); 📜 on a one-page
            stage that is the one page or Me (owner 2026-10-15). */}
        {menuOn && showGuestBars && tabs.on ? <HubShell frame="page" slots={guestBar} onePage={onePage} /> : null}
      </>
    );
  };

  /*
    THE EVENT HUB'S THEME — the one the couple already chose for their invite
    door (owner 2026-09-22). `resolveHubTheme` owns the gating, so this is the
    only opinion on the page about which theme is live; a Pro theme whose unlock
    lapsed comes back as House here exactly as it does on the door.

    ⚠ ONLY THE THEME'S NAME TRAVELS. The palette, the art direction, the Pro
    colours and face, and the theme's attribute are worn ONCE by
    `[slug]/layout.tsx` for every page of the tree (owner 2026-09-25) — the
    shell needs the name only to leave its paper off a themed ground. The Pro
    gate inside is `cache()`d, so this costs no second order lookup.
  */
  /* 🎟 THE STUBS ON THE GUEST'S TICKET (owner 2026-12-08, tickets drawing frame E): on the day, a guest with a pass
     sees the stubs' strip under "Show my QR". The page's ONE stubs read (`cache()`d),
     run beside the theme's read. A press lands on Your stubs, on Me (the day template draws the list only there). */
  const stubsMe = guestMePath(event.slug ?? '');
  const stubsHref = stubsMe ? `${stubsMe}#${STUB_YOUR_STUBS_ID}` : null;
  const [hubLook, dayTicketStubs] = await Promise.all([
    resolveHubTheme(event),
    identity.kind === 'guest' &&
    pageStage === 'event' &&
    identity.passCard === 'pass' &&
    !isEditorCanvas &&
    stubsHref &&
    identity.guest.guest_id !== SIMULATED_GUEST_ID
      ? readGuestClaimStubs(event.event_id, identity.guest.guest_id, eventTzForDay)
      : null,
  ]);
  const dayTicketStrip = dayTicketStubs && stubsHref ? stubStrip(sortedStubViews(dayTicketStubs, Date.now())) : null;
  const ticketStubs: TicketStubStrip | null = dayTicketStrip && stubsHref ? { strip: dayTicketStrip, href: stubsHref } : null;

  return (
    <InvitationShell
      monogramText={event.monogram_text}
      hubTheme={hubLook.theme}
      /* 🌈 An ombré is painted by the layout's paper (draft-overlaid for the
         host's canvas, since `event` is the overlaid row) — the shell leaves
         its opaque paper off for it, Classic included — and for any Main
         background layer (a moving background of ours can sit under
         Classic since 2026-10-05), or that layer would be painted over. */
      ownGround={isOmbreValue(event.site_bg_color) || mainGroundLayer !== null}
      backdrop={backdrop}
      fullBleed={plan.fullBleed}
      editorCanvas={!showGuestBars}
      stageLabel={STAGE_BAR[pageStage].label}
      hideWatermark={proWatermarkHidden}
      setnayanMark={setnayanMark}
      magicTraveller={magicTraveller}
      /* ✕ One exit, top-left, back to Setnayan — never in a Maker preview,
         which carries its own way back (`makerWayBack`). */
      exitHref={makerWayBack || isMakerCanvas ? null : '/'}
      /* 🕯 The Closing is a part of the Maker (owner 2026-10-17): its marker, right before the footer. */
      closingMark={makerMark('f:closing')}
      /* 🕯 …and its line — the couple's words for "See you soon." and their look, on the hero row's canvas
         (`lib/closing-line.ts`, owner 2026-10-17). Draft-overlaid on the Maker's canvas like every cover word. */
      closingLine={heroCanvas.elements?.closing ?? null}
      /* 🕯 After the day the default "See you soon." is not drawn (guest walk round 2, 20 Dec 2026) — the page's own
         "is the day over" (`storyDayOver`: 06:00 the morning after the last day, at the venue). Nor for a guest who
         said they cannot come (guest walk, 24 Dec 2026): nobody will see them soon. The couple's own words stay. */
      closingDayOver={storyDayOver || (identity.kind === 'guest' && identity.guest.rsvp_status === 'declined')}
      /* 🕯 The art kit's closing — the couple's OWN cover photo (`heroPhotoUrl`, signed for this event) or their mark.
         Drawn when the Closing's Accent is on (the oval), AND on a kit look whose Closing picked None (owner
         2026-10-17: None keeps "See you soon." and the band, without the oval — `KitClosing` draws no oval then). */
      kitClosing={
        artKit && (artKit.look || artKit.pieces.closing?.length)
          ? {
              kit: artKit,
              names: event.display_name,
              date: eventDateWords(event.event_date, event.event_date_precision) || null,
              photoUrl: heroPhotoUrl ?? null,
              mark: hubLook.monogram,
              twoPeople: clientWords.twoPeople,
            }
          : null
      }
    >
      {/* THE EVENT'S OWN WORDS — mounted once, wrapping every child of the
          shell, which is both identity trees and every lifecycle phase.
          Five surfaces below are client components (the video greeting, the
          selfie capture, the face opt-in, the photo wall, the guest column
          form) and several sit layers under the component that knows the event
          type, so they read the noun from here rather than having one string
          threaded through files with nothing else to do with it.
          ⚠ INSIDE the shell, not outside it, and that is not cosmetic:
          `doorways-before-the-day.test.ts` anchors on the exact text
          `return (\n    <InvitationShell` to prove the doorway strip sits
          outside both trees. Wrapping the shell broke that anchor and the
          guard said so — "the shell return moved, this scan is now blind".
          It was right, so the mount moved rather than its anchor. */}
      <EventWordsProvider words={clientWords}>
      {mainGroundLayer}
      {/* 🕯 The art kit's one stylesheet and its on-screen marker — only where a kit is drawn. */}
      {artKit ? <KitStyle kit={artKit} /> : null}
      {artKit ? <ArtKitMotion /> : null}
      {/* 🖼 The root layout's own floating notices (cookie consent, a stale
          tab) are client components this page cannot un-mount, so in the
          Maker's canvas they are hidden by the one attribute they carry. */}
      {isEditorCanvas ? <style>{EDITOR_CANVAS_HIDES_APP_CHROME}</style> : null}
      {/* 🧱 The fixed blocks' own motion, as ONE `<style>` — nothing at all for an event that set none. */}
      {blockCss || isEditorCanvas ? <style {...{ [BLOCK_LOOKS_STYLE_ATTR]: '' }}>{blockCss}</style> : null}
      {/* 🖼 ONE SCENE ALONE (Maker's Hero page, `?only=hero`) — host canvas only,
          hides everything but that scene. See `_lib/editor-canvas.ts`. */}
      {isEditorCanvas && canvasOnly ? <style>{canvasOnlyCss(canvasOnly)}</style> : null}
      <GuestPreload eventSlug={event.slug} />
      {/* 🚫 NO HOST STRIP (owner 2026-10-15, on the live Event Hub: "Remove it"). A signed-in host's page looks
          exactly like a guest's — the "Your Event Hub — as a guest sees it" ribbon, its Edit link and its Preview ▾
          are gone. Editing is from the dashboard (Home's "Edit your Event Hub"); previews are the Maker's (hold ▶,
          See as ▾ beside "Exit preview"). `the-host-page-has-no-host-strip.test.ts` holds it. */}
      {/* ↩ THE WAY BACK TO THE MAKER — the preview tab only (DECISION_LOG
          2026-09-28). A sibling of both trees: never inside the
          chapters article, where a transform breaks `position: fixed`. */}
      {isStagePreview && makerWayBack ? <PreviewWayBack href={makerWayBack} /> : null}
      {/* THE SUPPLIER'S RIBBON — mounted here, a sibling ABOVE both identity trees (one mount point serves the
          guest tree, the anonymous tree and every lifecycle phase), and for one reason of its own: in the Save-the-Date phase the film covers the viewport at
          z-50 with the veil at z-60, and the supplier's strip renders in
          ordinary flow underneath both. A booked supplier signing in to check
          the address got a wedding film and no visible way to their call sheet,
          for every one of the ~9 months a booking spends more than 90 days out.
          The design puts the door above the film for exactly this. It renders
          in no other phase: everywhere else the strip below IS the top of the
          page for a supplier. */}
      {vendorCapability && !isEditorCanvas && plan.body === 'save_the_date' ? (
        <SupplierRibbon
          businessName={vendorCapability.businessName}
          when={supplierDesk?.countdown ?? supplierDesk?.eventDateLabel ?? null}
          hasDesk={supplierDesk != null}
        />
      ) : null}
      {/* Share and Report live in a footer at the very END of the page now —
          mounted by page.tsx, after the guest's own section, because this
          component is not the last thing on a guest's page. */}
      {plan.stdViewBeacon ? <StdViewBeacon slug={event.slug} /> : null}
      {/* 👀 WHO'S HERE (owner 2026-10-29): one count of this open for the event's team, after the page has drawn and at
          most once per device per half hour — never on the Maker's canvas or a sample, and never a live connection.
          The team's own looks are dropped by the route (`app/api/hub/seen/route.ts`). */}
      {!isEditorCanvas && !event.is_sample && hubViewsEnabled() ? <HubSeenBeacon slug={event.slug} /> : null}
      <RevealOverlayServer
        /* 🎬 The opening is the preview tab's and the guests' — never the
           Maker's canvas, where it replayed on every reload (a Guest bars tap
           among them) and hid the scene being edited. */
        enabled={plan.revealEnabled && !isMakerCanvas}
        monogram={revealMonogram(event.display_name)}
        markSvg={revealMarkSvg(event)}
        /* 🔴 The art kit's wax seal on the veil, the couple's mark in its centre — its tap is the veil's own. */
        kitSeal={artKit ? <KitSeal kit={artKit} mark={hubLook.monogram} /> : null}
        waxColor={revealWaxColor(event.role_palette)}
        sealConfig={revealSealConfig(event)}
        sealFallbackSeed={fallbackSeedFromPublicId(event.public_id)}
        veilColor={revealVeilColor(event.role_palette)}
        /* 🎭 THE THEME'S OPENING (Maker Phase 6): the couple's own choice wins
           (incl. "No reveal"); with none, the theme's default opening — the
           invite door already reads it this way — dressed in the theme's
           materials. Pro gating is unchanged: `revealAllowedFor` downstream. */
        eventTemplate={
          coerceRevealTemplate(event.std_reveal_template) ??
          (hubLook.theme === 'house' ? null : coerceRevealTemplate(INVITE_THEMES[hubLook.theme].opening))
        }
        materials={revealMaterialsFor(hubLook.theme)}
        /* The host's own Maker preview plays a drafted opening before Pro is
           bought (try then pay) — the canvas and the ▶ preview tab; a guest render
           is never `isEditorCanvas`. */
        hostTrial={isEditorCanvas}
        /* 🎭 Off the Save the Date the opening belongs to the hero scene — the
           first page — and is gone after it (owner 2026-09-25). */
        firstPageOnly={revealOnlyOnTheFirstPage(lifecyclePhase)}
        eventEffects={resolveRevealEffects(event.std_reveal_effects)}
        eventId={event.event_id}
        /* ONE REVEAL ON THE WAY IN (owner Q6 = B, 2026-09-11). The SECOND half:
           a guest who has just lifted this couple's veil on the invite door does
           not meet it again on this visit. A later visit is a new session and
           plays as usual — and standing aside still starts the Save-the-Date
           film, because a deferred overlay never sets `__stdRevealActive` and
           the film's own 700 ms grace start takes over. See
           lib/reveal-once-per-visit.ts. */
        oncePerVisit="defer"
      />
      {/* Couple's opt-in background-music player — NOT during the Save-the-Date
          phase: the STD film owns audio there, and this floating speaker control
          would otherwise bleed through / over the veil reveal. (owner 2026-06-19)
          ⚠ Since 2026-08-29 the reveal ALSO plays over the invitation, and this
          is deliberately NOT widened to match. That ruling is about the FILM
          owning audio in its own phase, not about the veil: over the invitation
          the veil (z-60) sits above this control (z-50), so it is hidden until
          the veil lifts, and the music never autoplays — it starts only on a
          tap. Suppressing it here would silence a paid Event Pro feature
          for the whole invitation phase to solve a clash that cannot happen. */}
      {/* 🖼 Not in the Maker's canvas — the song is set in the inspector. */}
      {plan.backgroundMusic && bgMusicUrl && !isEditorCanvas ? <BackgroundMusic src={bgMusicUrl} design={hubMusicButton(heroRow?.config_json)} /> : null}
      {/* THE SUPPLIER DOORWAY. Rendered here, above the tier fork, because a
          booked supplier can arrive as EITHER tier — as a guest if the couple
          also invited them, or anonymously with just the link. Gating it inside
          one tree would hide it from the other half of real suppliers.
          `vendorCapability` is null for everyone else, so nothing renders. */}
      {vendorCapability && !isEditorCanvas ? (
        <VendorDoorway
          capability={vendorCapability}
          desk={supplierDesk ?? null}
          words={clientWords}
        />
      ) : null}
      {/* 📖 THE STORY OPENS AFTER THE DAY (the live walk after #7596): `/{slug}/recap` sent a visitor here
          before the day with nothing said. The page's own body is the one answer — the story shows once it is the
          page (`plan.body === 'editorial'`), and until then this one line says so. Never on the Maker's canvas. */}
      {storyAsked && plan.body !== 'editorial' && !isEditorCanvas ? (
        <p role="status" data-story-later="" className="mx-auto mt-4 max-w-prose px-4 text-center text-sm text-ink/75">
          {storyLaterWords(storyDayOver)}
        </p>
      ) : null}
      {identity.kind === 'anonymous' ? anonymousTree(identity) : guestTree(identity)}
      {/* THE GUEST DOORWAY STRIP — two finished pages and one sentence about the
          broadcast, on the page every guest already has.

          ── WHY IT IS OUTSIDE BOTH TREES ────────────────────────────────────
          The relative watching from abroad almost always arrives with a SHARED
          link and no cookie, so they render through the anonymous tree; the
          invited cousin renders through the guest tree. All three of these
          belong to both, and gating inside one tree would hide them from half
          the people who need them. Same reasoning as `VendorDoorway`.

          ── WHY BELOW THE BODY AND NOT ABOVE IT ─────────────────────────────
          The supplier doorway sits ABOVE the fork, before the hero, because it
          is addressed to someone who is not a guest and is not here for the
          invitation. These are for guests, and an invitation has to open with
          the invitation — a stack of utility cards before the couple's names
          would be the first thing every visitor saw on every wedding page. At
          the foot they land where a reader has finished the invitation and the
          practical part of the page begins, right where the bottom bar already
          is. They clear the fixed bar: the shell's sign-off footer renders
          below them and is taller than the bar it stands in.

          ⛔ NOT on the full-bleed Save-the-Date film, which owns the whole
          screen. Cards under it would be debris, and the film runs months
          ahead — the seating plan is not published and nothing here is what a
          guest came for at that moment. */}
      {/* 🫙 THE DAY'S DETAILS WITH NOTHING ON IT SAYS SO (walk fault F3, 8 Dec 2026): the trees above ran, and
          nothing that makes a page was filed on Details — one honest line instead of a title over a blank page. */}
      {pageStage === 'event' && pageTabs.on && pageTabs.inPage.includes('home') && !pageTabs.has('home') &&
      chaptersOnThisDay.length === 0 && !isMakerCanvas && !isEditorCanvas ? (
        <div {...pageTabs.attrs('home')} data-day-details-empty="" className="mx-auto mt-6 w-full max-w-md px-4">
          <SectionEmptyPlate kind="day_details" occasion={clientWords.occasion} />
        </div>
      ) : null}
      {plan.fullBleed || isEditorCanvas ? null : (
        <GuestDoorwayStrip words={clientWords}
          /* 📱 On a tabbed page these doors are the Welcome's. */
          tabAttrs={pageTabs.attrs('home')}
          /* 🪑 "Walk the room in 3D" — on The Day's Welcome only (owner
             2026-10-04, DECISION_LOG "STORY-TAB PLACEMENT CORRECTED AND
             APPROVED"), one quiet line. `doorways.venueWalk` is null unless
             the ONE seat rule opens the room (lib/guests-may-see-seats.ts). */
          venueWalk={pageStage === 'event' ? doorways.venueWalk : null}
          /* 👥 "Everyone who will be there" — The Day, a guest only (day template, owner 8 Dec 2026). */
          everyone={pageStage === 'event' && identity.kind === 'guest' && !isMakerCanvas ? routes.guest.everyone(event.slug ?? '') : null}
          /* 🏠 On the Invitation the gift door is on the Welcome page instead
             (owner 2026-09-30) — one door per page, never two. */
          pabuya={
            welcomeCarriesGifts({ stage: pageStage, bodyNormal: plan.body === 'normal', giftHref: doorways.pabuya, maker: false })
              ? null
              : doorways.pabuya
          }
          wishes={doorways.wishes}
          broadcast={broadcastNotice}
          // "…on <the day>" — with a month or a year the sentence stands without it.
          dateLabel={eventDateWords(knownEventDay(event.event_date, event.event_date_precision), 'day') || null}
        />
      )}
      {/* STORIES ABOUT THIS DAY — the surface the middle privacy answer needed.
          Owner 2026-08-20: a chapter can be shared with "all in that event
          only", and until now there was nowhere for such a chapter to be read.

          🔒 The page does NOT decide who may see this. `chaptersOnThisDay`
          arrives EMPTY for anybody the event does not recognise, decided in
          page.tsx against the database — host, booked supplier, guest with a
          pass, or a signed-in seat-holder. On a public event a passer-by gets
          an empty array and this renders nothing at all.

          ── WHY OUTSIDE BOTH TIER TREES ─────────────────────────────────────
          Same reason as the supplier doorway and the guest strip: a host and a
          supplier both render through the ANONYMOUS tree (identity comes from a
          guest cookie they do not carry), so gating this inside the guest tree
          would hide it from most of the people it is for. */}
      {chaptersOnThisDay.length > 0 && !isEditorCanvas ? (
        <section {...pageTabs.attrs('home')} className={`mx-auto mt-10 w-full ${PLATE} px-4`}>
          <h2 className="m-serif text-lg text-ink">Stories about this day</h2>
          <p className="mt-1 text-[13px] text-ink/70">
            Written by the people who were here.
          </p>
          <ul className="mt-4 space-y-3">
            {chaptersOnThisDay.map((c) => (
              <li key={c.publicId} className="rounded-tile border border-ink/10 p-3">
                <p className="text-sm font-semibold text-ink">
                  {/* A link ONLY when the chapter's own page would really open —
                      an event-only piece has no public page, and offering one
                      would be a dead end dressed as a story. */}
                  {c.href ? (
                    <a href={c.href} className="hover:underline">
                      {c.title}
                    </a>
                  ) : (
                    c.title
                  )}
                </p>
                <p className="mt-0.5 text-[12px] text-ink/70">
                  by {c.authorName}
                  {c.day ? ` · ${c.day}` : ''}
                  {c.isPublic ? '' : ' · shared with the people of this day'}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {/* Unified Website Editor (PR-1) — the click-to-edit bridge for the
          editor's preview iframe. `editorMode` is TRUE only for a verified host
          who passed `?editor=1`; for every guest/anonymous visitor this renders
          nothing, so their HTML is byte-identical to before. */}
      {isEditorCanvas && editorBridge && !themeTile ? <EditorBridge /> : null}
      {/* 🎬 ▶ on the Cover Scene plays the guests' own veil (`CoverPlayOpening`) — the same dress the overlay above wears. */}
      {isEditorCanvas && editorBridge && !themeTile ? (
        <CoverPlayOpeningServer
          monogram={revealMonogram(event.display_name)}
          kitSeal={artKit ? <KitSeal kit={artKit} mark={hubLook.monogram} /> : null}
          veilColor={revealVeilColor(event.role_palette)}
          eventEffects={resolveRevealEffects(event.std_reveal_effects)}
        />
      ) : null}
      {/* 👁 See as: the sample viewer touches nothing (sample-viewer-inert.tsx). */}
      {sampleViewer !== null ? <SampleViewerInert canvas={isEditorCanvas} /> : null}
      {sceneRunsOnPage ? <HubSceneRuns /> : null}
      </EventWordsProvider>
    </InvitationShell>
  );
}
