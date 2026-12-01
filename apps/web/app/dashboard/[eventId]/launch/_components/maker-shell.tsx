'use client';

import { PickMenu } from '../../website/editor/_components/pick-menu';
import { createPortal } from 'react-dom';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { MakerLate } from '@/lib/maker-late';
import { HUB_TOOLS_STUDIO } from '@/lib/event-hub-tools';
import { MakerLateBridge } from './maker-late';
import { TimelineRowsLoading } from '@/app/_components/timeline-states';
import { Check, Eye } from 'lucide-react';
import { useChromeAway } from '@/app/_components/nav/use-chrome-away';
import type { TourKey } from '@/lib/tours';
import { SPOTLIGHT_REPLAY_EVENT } from '@/app/_components/spotlight-mount';
import { HOST_PAGE_TOURS } from '@/lib/host-page-tours';
import type { TourSlideView } from '@/app/_components/tour-slide-view';
import { useIsDesktop } from '@/lib/use-responsive';
import type { LifecyclePhase } from '@/lib/invitation-widgets';
import {
  MAKER_DETAILS_LABEL,
  MAKER_LOOK_LABEL,
  MAKER_PRINTS_LABEL,
  MAKER_TOUR_KEY,
  isMakerDevice,
  isMakerShellPage,
  lookVisitTaker,
  isStagePhase,
  makerOpenTool,
  makerPageAction,
  makerPageMenu,
  makerPagePick,
  makerPressDoor,
  makerShownDevice,
  makerViewToggle,
  type MakerDoor,
} from './maker-bar';
import {
  MakerContext,
  MAKER_MORE_ROWS_ID,
  MAKER_OPEN_GUESTS_SEE_EVENT,
  type MakerAddScene,
  type MakerDevice,
  type MakerDraftDoor,
  type MakerGuestPagesReport,
  type MakerLookPages,
  type MakerPageJump,
  type MakerSelection,
  type MakerState,
  type MakerVenuePictures,
} from './maker-context';
import { DETAILS_FIRST_ITEM, DETAILS_LT_SECTION_FIRST, detailsLtSection, isDetailsItemKey, isPrintsItem, movedPageItem, type DetailsItemKey, type DetailsLtSection } from '@/lib/maker-details-items';
import { makerCameBackToItself, makerDoorLanding, makerDoorNeedsTiles, makerLoadNow, makerResumeKey, noteMakerResume, takeMakerResume } from '@/lib/maker-resume';
import { makerGuestPages } from '@/lib/maker-guest-pages';
import { SEE_AS, SEE_AS_EDITING, type SeeAs, type SeeAsRoleRow } from '@/lib/see-as';
import { MAKER_PLAY_SCENE_EVENT, OpenLivePageLink, PreviewStageLink } from './maker-play-menu';
import { MAKER_OPEN_RESET_EVENT } from '../../website/_components/maker-open-reset';
import { MakerPage } from './maker-page';
import { registerLiveLoveStory } from './maker-tools';
import { MakerPreloadLine, useMakerPreload } from './maker-preload-line';
import dynamic from 'next/dynamic';

/**
 * ⚡ THE INSTANT LOVE STORY (`love-story-live.tsx`) — its scrapbook and its
 * words, loaded the first time Love Story is opened, in a chunk of its own
 * imported from HERE ONLY — unnamed on purpose: a chunk NAME is one more entry
 * in the runtime's name map (measured: the named version was 9 bytes over). This file is the launch page's
 * alone, so the chunk has one parent — and everything it builds on (the moment
 * sheet, the chapter list, the Maker's save queue) is already on that page.
 * Imported from anywhere else (Details' stand-ins are also the editor's and the
 * dev lab's), it would need those pieces listed in the webpack runtime every
 * page downloads — measured: +139 bytes over a shared bundle with none spare.
 * The Love Story page and Details' editor reach them through the context.
 * 🧰 Handed to the Maker's tool registry (`maker-tools.tsx`) so the idle
 * preload warms them with every other tool — the registry never imports them.
 */
const LiveLoveStoryBook = dynamic(() => import('../../website/our-story/_components/love-story-live').then((m) => m.LiveLoveStoryBook));
const LiveStoryPanel = dynamic(() => import('../../website/our-story/_components/love-story-live').then((m) => m.LiveStoryPanel));
registerLiveLoveStory(LiveLoveStoryBook, LiveStoryPanel);
import { PUBLIC_STAGE_LABELS } from '@/lib/public-site-stage-labels';
import { HUB_DRAFT_FIELD } from '@/lib/hub-draft';
import { MAKER_BAR_ICON, MAKER_BAR_PHONE } from '@/lib/maker-phone-room';
import { makerAddShowsOn } from '@/lib/maker-selection';
import { previewCarriesPlace } from '@/lib/maker-preview-way-back';
import { MAKER_STAY_FIELD, makerStayReturn } from '@/lib/maker-stay';
import { announceUnheldWrite } from '@/lib/maker-refresh';
import { makerRendered } from '@/lib/maker-draft-store';
import { VIEW_AS_FREE_LABEL } from '@/lib/view-as-free';
import { ViewAsFreeKeeper, ViewAsFreeStrip, useViewAsFreeToggle } from './view-as-free';
import { OneOpenScope, useOneOpen } from '@/lib/one-open';
import { IconPill } from './icon-pill';
import { LOWER_THIRD_GLOBAL_ICON, MakerLowerThird, type LowerThirdPick, type LowerThirdTile } from './maker-lower-third';
import { MAKER_LT_HEIGHT } from '@/lib/maker-phone-room';
import { MAKER_PAGE_STAGES, makerStageLabel } from './maker-bar';
import { RSVP_STAGE_KEY } from '@/lib/rsvp-stage-shared';
import { needsLandingStage } from '@/lib/event-needs';
import { PRINTS_PAGE_LABEL, printsPageHref } from '@/lib/prints-page-href';
import { usePrintsForward } from './prints-forward';
import { MAKER_OPEN_LOOK_EVENT, MAKER_PREVIEW_EVENT, type MakerEventBar, type MakerProLine, type MakerTool } from './maker-context';
import { useBackCloses } from '@/lib/use-back-closes';
import type { MakerSide } from './maker-bar';
import { PickSheetContext, type PickSheet } from '../../website/editor/_components/pick-menu-place';
/* 🧭 The new Maker's own chrome — lazy, so the shipped Maker's first load carries none of it. */
import { EditorFieldFocus, HubDeskDoors, HubSettingsGear, HubShareButton, HubToolsSheet, HubViewButton, LowerThirdGrab, MakerLeave, MakerSheet, MakerTour, MakerUpdating, PrintsPageDesk, StageSwitch, StageTools, StudioTool } from './details-lazy';
import { MAKER_IN_THE_APP_CSS, MAKER_LT_HALF } from '@/lib/maker-phone-room';
import { detailsItemLayout } from '@/lib/maker-details-items';
import type { LookSection } from '@/lib/maker-look-sections';
import { studioTileItem, studioTileOfItem, type StudioTileKey } from '@/lib/studio-tile-defs';
import type { StudioTileModel } from '@/lib/studio-tiles';
import { BookOpen, ClipboardList, Info, PanelsTopLeft, RotateCcw, Undo, Users } from 'lucide-react';
import { keyboardIsOpen, readKeyboard, subscribeKeyboard } from '@/lib/keyboard-ride';

/**
 * THE EVENT HUB MAKER — the full-screen shell (Phase 1 of
 * `EVENT_HUB_MAKER_BUILD_PLAN_2026-09-25.md`; drawing
 * `prototypes/event_hub_editor_FINAL_2026-09-24.html`).
 *
 * Four regions, and only four (owner 2026-09-24: *"a main editing screen, a
 * scrollable navigation, and editing tools each"* · *"we can opt to not have
 * the sidebar and top nav. we can have a button to exit editor"*):
 *
 *   1 · the toolbar — ● Stage ▾ · ↶ Undo · ✓ Apply · ⚙ — or, while a scene's editor is risen, ✕ · its name · ↶ · ✓
 *       (`maker-bar.ts` `MAKER_TOOLBAR_STAGES_STUDIO`; a desktop adds 👁 Preview). Studio's half retired 2026-11-10.
 *       ONE Maker for every viewer on every width (owner 2026-10-25) — the old
 *       bar (Page ▾ · Look · Event Details) and its chrome are deleted.
 *   2 · the navigator  ┐
 *   3 · the canvas     ├ the work area — `children`, built by the editor page
 *   4 · the inspector  ┘ with every panel and its own bound action
 *
 * 🔑 CHROMELESS WITHOUT A NEW PAGE. The event layout cannot skip its rail by
 * segment (a layout is handed `params`, never the path), so instead of a +1
 * route this shell covers the viewport: `fixed inset-0` above the rail, the
 * top bar and the phone's bottom nav, with the document scroll locked while it
 * is open. The menu key `launch` and its route are unchanged (owner 2026-09-25:
 * "label change only").
 *
 * ⛔ NO DEAD BUTTONS. Every bar item does something — and a control with no
 * build is not drawn at all (never a "coming in the next build" line; App
 * Review rejects "coming soon", 2026-09-28).
 *
 * 📱 PHONE FIRST, ONE STRUCTURE (owner 2026-09-25: *"99% of the viewers will use
 * the phone"*). The bar is ONE flex row on every width; a desktop lays the
 * same tree out in three columns (`maker-desk.tsx`).
 *
 * 🧩 THE DRAFT BAR MOUNTS HERE, ONCE (`applySlot`,
 * `website/_components/hub-draft-bar.tsx`): it draws Undo and Apply, and the
 * shell's Preview menu between them (`MakerState.previewMenu`). One mount — so
 * one draft bar listens for Page ▾'s "Reset this stage…" (`maker-open-reset.ts`)
 * and registers Restore for Page ▾ (`MakerState.draft`).
 */
/** One stable empty set, so the context keeps its identity when none is handed in. */
const NO_FACT_EDITORS: Partial<Record<DetailsItemKey, ReactNode>> = {};

/** ▁ The Maker's one bottom sheet, handed to every `PickMenu` inside it (`PickSheetContext`). */
const makerPickSheet: PickSheet = ({ label, onClose, children }) =>
  typeof document === 'undefined'
    ? null
    : createPortal(
        <MakerSheet label={label} onClose={onClose}>
          {children}
        </MakerSheet>,
        document.body,
      );

const NO_ROLE_ROWS: readonly SeeAsRoleRow[] = [];

export function MakerShell({
  eventId,
  slug,
  liveStage,
  initialStage,
  initialSelection = null,
  opensOnGuide = false,
  storeShell,
  tourSlides,
  firstVisit,
  tourHint = false,
  completeTourAction,
  renderStamp,
  more,
  applySlot = null,
  details: detailsGiven = null,
  rsvpStage: rsvpStageGiven = null,
  factEditors: factEditorsGiven = NO_FACT_EDITORS,
  venuePictures: venuePicturesGiven = null,
  late = null,
  hasWork,
  viewAsFree = null,
  theHost = 'the host',
  postEventTour = null,
  deskTitle = null,
  proLine = null,
  studio: studioGiven = null,
  hubSettings: hubSettingsGiven = null,
  seeAsRoles = NO_ROLE_ROWS,
  hiddenStages,
  printsPage = false,
  hubFace = null,
  hubToolServices: hubToolServicesGiven = null,
  children,
}: {
  /** 🧰 Hub › Tools' services — the lab's; a real event's arrive with `late` (`MakerLate.hubToolServices`). */
  hubToolServices?: MakerLate['hubToolServices'];
  /**
   * 🏠 THE HUB'S FACE (owner 1 Dec 2026, simpler event dashboard; drawing frames H1–H4): the live page's address, for
   * 👁 View › "Open the live page" and ⇪ Share, and Event services' door, for Tools. Null: none drawn (a lab).
   */
  hubFace?: { livePath: string | null; eventServicesHref: string | null; printsHref: string | null } | null;
  /**
   * 🖨 THE PRINTS PAGE (R8, owner 2026-10-27 "PRINTS LEAVES STUDIO" — `lib/prints-page.ts`): this shell draws Prints
   * ALONE, at `/dashboard/<id>/prints` — the shipped Prints workspace whole (the swipe carousel, ⚙ Print settings,
   * Download ▾, View as ▾, every save), full screen as the Studio tile drew it. The top bar keeps ↶ · ✓ (Event Pro dropped
   * ✕ — the app's own nav is the way out) and names the page "Prints" where the stage pill stands; there is no Studio home, no lower third and no stage. An item that is
   * not a print opens the Maker (`detailsItemHref`); in the Maker, a print opens this page.
   */
  printsPage?: boolean;
  /** 🎭 See as · Role ▾'s rows — this event's guest-list roles (`lib/preview-role.ts`, built on the server). */
  seeAsRoles?: readonly SeeAsRoleRow[];
  /**
   * 🚪 THE STAGES THIS EVENT DOES NOT NEED (owner 2026-10-08, Level 1 — `needsHidesStage` in
   * lib/event-needs.ts): absent from Page ▾ and the stage lists. Cover + photos only = The Day alone;
   * no guest list = no Save the Date and no RSVP stage. Empty = every stage (yesterday's Maker).
   */
  hiddenStages?: readonly string[];
  /** 🖥 The event's name, for the desktop's top bar (`MakerDesk` draws it). */
  deskTitle?: string | null;
  /** 💎 The quiet "₱X more unlocks everything" line's facts (`MakerProLine`) — null in the store shell. */
  proLine?: MakerProLine | null;
  /** ⚙ "Your Event Hub" for the ⚙ sheet (`hubSettingsEditor`) — the lab's; a real event's arrives with `late`. */
  hubSettings?: ReactNode;
  /** 🗂 Studio's tiles (`lib/studio-tiles.ts`), built on the server — null when they could not be built. */
  studio?: { tiles: readonly StudioTileModel[] } | null;
  /** Who the Maker's work is for, in the event type's words (`EventWords.theHost`). */
  theHost?: string;
  /** 👁 "View as a free couple" — internal (§10a) viewers only; null draws
   *  nothing. `on` is the server's reading of this request (`asViewed`). */
  viewAsFree?: { on: boolean } | null;
  eventId: string;
  slug: string | null;
  /** The stage guests meet today — Page ▾'s red dot. Null when unmeasured. */
  liveStage: LifecyclePhase | null;
  initialStage: LifecyclePhase;
  initialSelection?: MakerSelection;
  /**
   * 🪜 Details opened because this event is unfinished (its guided "What's
   * left", Details part 5) — NOT because the address named it. What the couple
   * last had open in this tab then wins, so a stage they went to stays theirs.
   */
  opensOnGuide?: boolean;
  storeShell: boolean;
  /** The tour's slides, drawn on the server (`maker-tour-slides.tsx`) — Page ▾ › About the Maker plays them. */
  tourSlides: TourSlideView[];
  /** Never toured here: a first visit shows ONE quiet line instead (the Maker in 4). */
  firstVisit: boolean;
  /** 🔦 The Maker's spotlight is due (`customer_event_hub_maker_v2`): the quiet line is its stop 1, so it shows. */
  tourHint?: boolean;
  completeTourAction: (tourKey: TourKey) => Promise<void>;
  renderStamp: string;
  /** The "Your Event Hub" sheet (Page ▾ › the address · who can view): who and when, and the doors the controller kept. */
  more: ReactNode;
  /** Phase 2's draft bar — Undo · Apply (and Reset's confirm). */
  applySlot?: ReactNode;
  /** Details as a PAGE (Look, Details and Page ▾ › Prints): `page` is what the details feed —
   *  the address and its QR, and the printed cards they fill — and `controls`
   *  the fields (what the prints include, and every line of wording). */
  details?: { page: ReactNode; controls: ReactNode } | null;
  /** 🗳 The RSVP stage (Page ▾ › RSVP) — its scenes, canvas and
   *  controls, one lazy node built by the launch page; null = not offered. */
  rsvpStage?: ReactNode;
  /** ✍ The Details items' own editors a fact tapped on a stage opens
   *  (`detailsFactEditors`) — the SAME nodes Details draws. RSVP and Love Story
   *  moved into Details whole (part 2b); their pages are Details items now. */
  factEditors?: Partial<Record<DetailsItemKey, ReactNode>>;
  /** 📱 The venue cards' Picture ▾ for the new Maker's Venue scene › Edit — `MakerState.venuePictures`. */
  venuePictures?: MakerVenuePictures | null;
  /** ⚡ Details · RSVP · the fact editors · the venue pictures · Studio's tiles and the guided door, ON THEIR
   *  WAY (`lib/maker-late.ts`): once in, they replace the four props above and `studio`. Until then every
   *  panel says it is loading — never "could not be loaded". */
  late?: Promise<MakerLate> | null;
  /** False when the work area is not the editor (a coordinator, or an event
   *  type with no Event Hub): the doors then have nothing to open. */
  hasWork: boolean;
  /** 📖 Post Event's own first-visit hint — mounted only once the couple is ON
   *  Post Event, never on opening the Maker (its last slide names Pro). */
  postEventTour?: ReactNode;
  children: ReactNode;
}) {
  /* ↺ A MAKER RENDER LANDED: after ↺ · Restore · Reset · ✓ Apply it is the truth for every panel's copy of a scene
     (`lib/maker-draft-store.ts` — the only pick of a visit undone was written back by the next one). Told while the
     shell renders, before any panel under it reads; the same stamp again is nothing. */
  makerRendered(renderStamp);
  /* ⚡ The panels that arrive behind the Maker (`late`) — the props above until they are in. */
  const [lateValue, setLateValue] = useState<MakerLate | null>(null);
  const latePending = late != null && lateValue === null;
  const details = lateValue ? lateValue.details : detailsGiven;
  const rsvpStage = lateValue ? lateValue.rsvpStage : rsvpStageGiven;
  const factEditors = lateValue ? lateValue.factEditors : factEditorsGiven;
  const venuePictures = lateValue ? lateValue.venuePictures : venuePicturesGiven;
  const studio = lateValue ? lateValue.studio : studioGiven;
  const hubSettings = lateValue ? lateValue.hubSettings : hubSettingsGiven;
  const hubToolServices = lateValue ? lateValue.hubToolServices : hubToolServicesGiven;
  /* 📷 The camera drawing's credits chip — the count arrives with the panels; none until then (the chip says the word). */
  const papicCreditsLeft = lateValue ? lateValue.papicCreditsLeft : null;
  const [stage, setStage] = useState<LifecyclePhase>(initialStage);
  const [device, setDevice] = useState<MakerDevice>('desktop');
  /* 🖥📱 Both needs 1024 px (`makerViewOptions`); narrower, it is drawn as
     Desktop and the pick is kept (`makerShownDevice`). */
  const wide = useIsDesktop('lg');
  const shownDevice = makerShownDevice(device, wide);
  const [navOpen, setNavOpen] = useState(true);
  /* 🧭 A page that moved into Details (Logo · Hero · Reveal, part 3) opens
     Details on its item — from the address, from memory, or from a door in
     the Maker (`movedSelection`). */
  const [detailsItem, setDetailsItem] = useState<DetailsItemKey | null>(() => movedSelection(initialSelection).item);
  /* 📱 Each door press opens the item's editor sheet on a phone (`MakerState.detailsDoor`). The Prints page IS a door
     pressed (R8): its workspace mounts with the editor up — the carousel lives in it — as the Studio tile opened it. */
  const [detailsDoor, setDetailsDoor] = useState(printsPage ? 1 : 0);
  /* 🎨 Each time Look is opened — a door press, or Theme picked in the lower third. */
  const [lookVisit, setLookVisit] = useState(0);
  const takeLookVisit = useMemo(() => lookVisitTaker(), []);
  /* 🗓 Each door that names ONE item (a schedule moment tapped, the couple's mark,
     Page ▾'s story) — Details opens ON it, never on the guided flow's stage list. */
  const [itemVisit, setItemVisit] = useState(0);
  const takeItemVisit = useMemo(() => lookVisitTaker(), []);
  const openDetailsItem = useCallback((key: DetailsItemKey) => {
    setDetailsItem(key);
    setItemVisit((n) => n + 1);
  }, []);
  /* 🏷 The guided flow's one title while it is on screen (`MakerState.guideTitle`). */
  const [guideTitle, setGuideTitle] = useState<string | null>(null);
  /* 🧰 …and whether that flow is on a screen of its own (the picker, a Ready screen) — the lower third is then only its menu. */
  const [guideBare, setGuideBare] = useState(false);
  const [selection, setSelection] = useState<MakerSelection>(() => movedSelection(initialSelection).selection);
  const [lookPages, setLookPages] = useState<MakerLookPages | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  /* ⚙ Where the work area draws "Your Event Hub"'s rows — the ⚙ sheet's body, there only while it is open. */
  const [moreHost, setMoreHost] = useState<HTMLElement | null>(null);
  /* 🧰 THE LOWER THIRD (phone): the tool open in it, its navigator's slot, the
     canvas's Event Bar as the work area registered it, and Settings picked. */
  const [tool, setTool] = useState<MakerTool | null>(null);
  const [ltSlot, setLtSlot] = useState<HTMLElement | null>(null);
  const [eventBar, setEventBar] = useState<MakerEventBar | null>(null);
  const [postEventStory, setPostEventStory] = useState<ReactNode | null>(null);
  const [settingsOn, setSettingsOn] = useState(false);
  const phone = !wide;
  /* ══ 🧭 THE MAKER — on every width, for every viewer ══
     (owner 2026-10-25: *"delete that old event hub maker"* — no flag, no role and no failed read picks another;
     `lib/there-is-one-maker.test.ts`). STUDIO IS GONE (Build 6 Lane F, owner 2026-11-10: *"Studio technically is gone
     since the pages there will be inside the different scenes it covers"*): `side` is 'stages' on a stage, and
     'studio' only while a scene's editor is risen over it — Look (in the lower third — it must show the page), or an
     editor drawn full screen. There is no Studio home any more; ✕ in the bar goes back to the scene. */
  const [side, setSide] = useState<MakerSide>(printsPage ? 'studio' : 'stages');
  const [studioAt, setStudioAt] = useState<StudioTileKey | 'home'>('home');
  /* ↕ The lower third's height, dragged (px) — null: its default. */
  const [ltPx, setLtPx] = useState<number | null>(null);
  const studioOn = side === 'studio';
  const studioTile = studioOn && studioAt !== 'home' ? (studio?.tiles.find((t) => t.key === studioAt) ?? null) : null;
  /** A Studio tool full screen — every one but Look (owner: "No lower-third toolbar in Studio except Look"). */
  const studioFull = printsPage || (studioTile !== null && studioTile.key !== 'look');
  /** A full-screen editor covers the page and the lower third. */
  const studioCovers = studioFull;
  /* 🖨 ONE DOOR EACH WAY (R8): a print opened here loads the Prints page; anything else on the Prints page loads the Maker —
     never a switch (`./prints-forward.ts`). */
  usePrintsForward(eventId, { hasWork, printsPage, detailsItem });
  /* 🎓 About the Maker (Page ▾) replays the short tour — never on a first open. */
  const [tour, setTour] = useState(false);
  /* 🔦 …and where the Maker's spotlight is mounted (the page's own tour, `lib/host-page-tours.ts`), About the Maker
     replays THAT — the same three stops, never the old slides beside them. */
  const aboutTheMaker = useCallback(() => {
    if (document.documentElement.getAttribute('data-spotlight-page') === HOST_PAGE_TOURS.maker) {
      window.dispatchEvent(new CustomEvent(SPOTLIGHT_REPLAY_EVENT, { detail: { tourKey: HOST_PAGE_TOURS.maker } }));
    } else setTour(true);
  }, []);
  /* 👁 SEE AS ▾ (PR-10) — the canvas as a sample guest, or null for the couple's
     own editing canvas. Kept across stages (a guest is a guest on every stage);
     never written anywhere — not the draft, not the tab's memory. */
  const [seeAs, setSeeAs] = useState<SeeAs | null>(null);
  /* 🎭 Role ▾ — which wedding role that sample guest stands in (null: any guest). Same posture as See as. */
  const [seeAsRole, setSeeAsRole] = useState<string | null>(null);
  /* 📄 Page ▾ — what the work area reports, and the pick waiting for its stage. */
  const [guestPages, setGuestPages] = useState<MakerGuestPagesReport | null>(null);
  const [pageJump, setPageJump] = useState<MakerPageJump | null>(null);
  const clearPageJump = useCallback(() => setPageJump(null), []);
  /* ↺ Restore, as the draft bar registered it (Page ▾ › Restore). */
  const [draft, setDraft] = useState<MakerDraftDoor | null>(null);

  /*
    🪤 MEASURED IN THE BROWSER: EVERY SAVE REMOUNTS THIS SHELL. Each panel
    posts to an action that redirects back here with a new query (`?scene=`,
    `?saved=1`), and the App Router keys a page by its search params — so the
    whole Maker mounts fresh after each write, and the stage, the device and
    the open navigator all snapped back to their defaults. What the couple was
    looking at is kept for the tab in sessionStorage and put back on mount (a
    convenience only: every fact the Maker shows is re-read from the server).
    ✅ 2026-09-28: a Maker save no longer remounts it at all — the submit
    listener below lands every save on the address the couple is already on
    (`lib/maker-stay.ts`). The memory stays for a real reload and a fresh visit.
  */
  /* 🖨 The Prints page keeps its own memory — it never puts the Maker back on a stage, nor the Maker on a print. */
  const memoryKey = printsPage ? `sn-maker-prints:${eventId}` : `sn-maker:${eventId}`;
  const restored = useRef(false);
  /** 🔁 Where the Maker was before this page reloaded itself (`lib/maker-resume.ts`) — read once, by the rule below. */
  const cameBack = useRef<{ side: MakerSide; at: string; until: number } | null>(null);
  /** The address named what to open — memory then never moves Details' item. */
  const addressNamed = useRef(initialSelection !== null && !opensOnGuide);
  const openedOnGuide = useRef(opensOnGuide);
  /** This tab remembered a place in the Maker (`memoryKey`) — it wins over the guided door, as it always did. */
  const rememberedPlace = useRef(false);
  /** The couple has already pressed something — a door that lands later never moves them. */
  const touched = useRef(false);
  useEffect(() => {
    const on = () => {
      touched.current = true;
    };
    window.addEventListener('pointerdown', on, { capture: true, once: true });
    window.addEventListener('keydown', on, { capture: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', on, { capture: true });
      window.removeEventListener('keydown', on, { capture: true });
    };
  }, []);
  /* 🪜 THE GUIDED DOOR, ARRIVING WITH THE PANELS (`late.opensOnGuide`): an unfinished event whose address names no
     place opens on What's left — as it did when the page waited for the panels — unless the couple pressed
     something first or this tab remembered where it was. */
  const lateOpensOnGuide = lateValue?.opensOnGuide === true;
  useEffect(() => {
    if (!lateOpensOnGuide || touched.current || rememberedPlace.current || addressNamed.current) return;
    openedOnGuide.current = true;
    const moved = movedSelection({ kind: 'tool', key: 'details' });
    setSelection((cur) => cur ?? moved.selection);
    if (moved.item) setDetailsItem((d) => d ?? moved.item);
  }, [lateOpensOnGuide]);
  useEffect(() => {
    let saved: { stage?: string; device?: string; navOpen?: boolean; selection?: MakerSelection } | null = null;
    try {
      saved = JSON.parse(window.sessionStorage.getItem(memoryKey) ?? 'null');
    } catch {
      saved = null;
    }
    if (saved && isStagePhase(saved.stage)) setStage(saved.stage);
    if (isMakerDevice(saved?.device)) setDevice(saved.device);
    else setDevice('phone');
    if (typeof saved?.navOpen === 'boolean') setNavOpen(saved.navOpen);
    rememberedPlace.current = Boolean(saved && 'selection' in saved);
    // An address that names what to open (a save's `?scene=`) wins over memory.
    if (openedOnGuide.current && saved && 'selection' in saved) {
      // 🪜 Opened on What's left by default: the tab's own last place wins — a stage included.
      const moved = movedSelection(saved.selection ?? null);
      setSelection(moved.selection);
      if (moved.item) setDetailsItem(moved.item);
    } else if (saved?.selection) {
      const moved = movedSelection(saved.selection);
      setSelection((cur) => cur ?? moved.selection);
      if (moved.item && !addressNamed.current) setDetailsItem((d) => d ?? moved.item);
    }
    /* 🔁 THIS PAGE RELOADED ITSELF (a new version arriving under an open Maker — `lib/maker-resume.ts`): it opens
       where it was, not on a cold door's landing. The note is one-shot and only this tab's; from anywhere else
       it is thrown away. Kept a moment for the rule below, which decides where a Details selection lands. */
    const back = takeMakerResume(window.sessionStorage, makerResumeKey(memoryKey), makerCameBackToItself(makerLoadNow()));
    if (back) {
      cameBack.current = { ...back, until: Date.now() + 3000 };
      /* 🖨 …but never across the Prints page's line: a print is put back only there, anything else only in the Maker. */
      if (isDetailsItemKey(back.item) && isPrintsItem(back.item) === printsPage) setDetailsItem(back.item);
    }
    restored.current = true;
  }, [memoryKey, printsPage]);
  useEffect(() => {
    if (!restored.current) return;
    try {
      window.sessionStorage.setItem(memoryKey, JSON.stringify({ stage, device, navOpen, selection }));
    } catch {
      /* private mode / blocked storage: the Maker simply opens on its defaults */
    }
  }, [memoryKey, stage, device, navOpen, selection]);

  /* ⚡ THE MAKER DOWNLOADS ALL ITS TOOLS RIGHT AFTER IT OPENS (owner 2026-10-02).
     No tool panel is in the Maker's first load; once the Maker has loaded and
     the phone is idle, every one (`MAKER_TOOLS`) is fetched and warmed, so the
     first tap on any tool draws it at once. Shown as a thin line under the top
     bar; nothing at all with Save-Data on. Only where there is work: a
     coordinator has no tools to open. */
  const preload = useMakerPreload(hasWork);

  /* The document under the Maker must not scroll behind it. */
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('sn-maker-open');
    return () => root.classList.remove('sn-maker-open');
  }, []);

  /* 📱 THE KEYBOARD NEVER COVERS A FIELD (owner 2026-09-25: *"99% of the viewers
     will use the phone"*). A phone's on-screen keyboard shrinks the VISUAL
     viewport only, so a `fixed inset-0` shell kept its full height and the
     keyboard sat over the controls strip at its foot. While the keyboard is up
     (visual viewport shorter than the layout one, at scale 1 — never a pinch)
     the shell is sized to what is visible. */
  const shellRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = shellRef.current;
    if (!el || !readKeyboard().present) return;
    /* The one keyboard reading (`lib/keyboard-ride.ts`) — the viewport's own rule, as before (never the iOS app's
       event: there the WebView itself shrinks, and the shell is already the visible height). */
    return subscribeKeyboard(
      (k) => {
        const keyboard = keyboardIsOpen(k.scale, k.height, window.innerHeight);
        /* Under the app's top bar, as at rest (`useTheAppsRoom`): the keyboard takes the nav's place, never the bar's. */
        const appTop = parseFloat(el.style.getPropertyValue('--maker-app-top')) || 0;
        el.style.height = keyboard ? `${Math.max(0, Math.round(k.height - appTop))}px` : '';
        el.style.top = keyboard ? `${Math.round(k.offsetTop + appTop)}px` : '';
        el.style.bottom = keyboard ? 'auto' : '';
      },
      { now: true },
    );
  }, []);
  useTheAppsRoom(shellRef);
  /* 🫥 THE MAKER IS FULL SCREEN (owner 20 Nov 2026 — *"chat goes full screen. same to event hub"* · *"or hide everything
     and use the full screen?"*; DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR, FULL SCREEN, APPROVED" (6), amending 30 Oct's
     "THE APP'S NAV STAYS"): while the Maker is open the app's top bar and bottom nav step away — the app's one mechanism
     (`useChromeAway`, the picked client's), never a second. The shell still sits in the room they leave
     (`useTheAppsRoom` follows them as they slide), so it fills the screen; ‹ on the bar is the way out. */
  useChromeAway(true);

  /* 🧷 A MAKER SAVE NEVER REMOUNTS THE MAKER (owner 2026-09-28: *"a lot of
     times. it reloads the whole page. which shouldn't"*). Every Maker panel
     posts to an action that redirects to its `return_to` + `?saved=1`; a new
     query is a new page key, so the App Router swapped the whole Maker for the
     launch route's grid skeleton and mounted it fresh. Here, in the CAPTURE
     phase — before React reads the form into its action — a Maker form is
     pointed back at the address the couple is already on, verbatim
     (`lib/maker-stay.ts`). Nothing remounts; only the data changes. Every form
     is also announced as a write the canvas did not draw (its hold is
     dropped), unless the form says the bridge drew it (`data-maker-held`). */
  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const onSubmit = (e: Event) => {
      const form = e.target;
      if (!(form instanceof HTMLFormElement)) return;
      const here = `${window.location.pathname}${window.location.search}`;
      const returnTo = form.querySelector<HTMLInputElement>('input[name="return_to"]');
      const next = makerStayReturn({
        eventId,
        here,
        returnTo: returnTo?.value ?? null,
        drafts: Boolean(form.querySelector(`input[name="${HUB_DRAFT_FIELD}"]`)),
        /* A React action form carries NO method attribute (a client-rendered
           one reads `form.method` as 'get'); only an explicit GET is a search. */
        method: form.getAttribute('method') ?? 'post',
      });
      if (next) {
        setHiddenField(form, 'return_to', next);
        setHiddenField(form, MAKER_STAY_FIELD, '1');
      }
      if ((form.getAttribute('method') ?? 'post').toLowerCase() !== 'get' && form.dataset.makerHeld !== '1') {
        announceUnheldWrite();
      }
    };
    el.addEventListener('submit', onSubmit, true);
    return () => el.removeEventListener('submit', onSubmit, true);
  }, [eventId]);

  /*
    👋 THE FIRST OPEN IS THE PAGE ITSELF (owner 2026-10-02, "SIMPLIFY FIRST, THEN
    TOUR"; FIRST_TIMER_TEST fix 6). No slides and no Pro pitch before the first
    tap — ONE quiet line on the canvas, gone at the couple's first touch, and
    that touch is what records the Maker's tour as seen. A tap inside the canvas
    lands in its frame, which blurs this window — that counts too. Pro is met
    where it is tried: a Pro thing tapped wears ◆ PRO, and Apply asks.
  */
  const [hint, setHint] = useState((firstVisit || tourHint) && hasWork);
  const recordedHint = useRef(false);
  useEffect(() => {
    if (!hint) return;
    const el = shellRef.current;
    const done = () => {
      setHint(false);
      if (!recordedHint.current) {
        recordedHint.current = true;
        completeTourAction(MAKER_TOUR_KEY).catch(() => {
          /* unrecorded: the line simply shows once more next time */
        });
      }
    };
    el?.addEventListener('pointerdown', done, true);
    window.addEventListener('blur', done);
    window.addEventListener('keydown', done);
    return () => {
      el?.removeEventListener('pointerdown', done, true);
      window.removeEventListener('blur', done);
      window.removeEventListener('keydown', done);
    };
  }, [hint, completeTourAction]);


  const select = useCallback((next: MakerSelection) => {
    const moved = movedSelection(next);
    if (moved.item) openDetailsItem(moved.item);
    setSelection(moved.selection);
  }, [openDetailsItem]);
  /* ＋ ADD A SCENE — registered by the work area (`MakerAddScene`); Page ▾'s row is
     drawn from it below. */
  const [addScene, setAddScene] = useState<MakerAddScene | null>(null);

  /* 👁 PREVIEW — the bar's eye (owner 2026-10-04, on the ⋯ beside Apply: *"that
     can be a preview icon?"*). One menu of how the page is SEEN: See as ·
     Phone / Desktop · Both · Scenes · Play this scene · Preview the stage
     (`previewRows`, below). Drawn by the draft bar between Undo and Apply
     (`MakerState.previewMenu`), or alone by a viewer with no draft. Its rows
     are read when it opens, so they are always this render's. */
  const previewTool = (
    <ToolMenu label="Preview" tool="preview" align="end" icon={<Eye aria-hidden className="h-5 w-5" strokeWidth={1.75} />}>
      {(close) => previewRows(close)}
    </ToolMenu>
  );
  /* 👁 THE ONE PREVIEW, ON A PHONE TOO (owner 20 Nov 2026, DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR" (5): ‹ · Stage ▾ ·
     👁 · ✓ Apply · ⚙ — it replaces holding ▶). A phone's eye shows the page as a guest gets it, with "See as" and "Exit
     preview" (`stage-tools.tsx`, `MAKER_PREVIEW_EVENT`); a desktop keeps its menu of how the page is seen. */
  /* 🏠 THE HUB'S FACE (owner 1 Dec 2026, drawing H1/H4): on a phone the one eye opens 👁 View — "Preview as a guest"
     (the same `MAKER_PREVIEW_EVENT`) or "Open the live page" — and ⇪ Share sits beside it (H3). A desktop keeps its
     Preview menu (which gains the live page) and Share carries its word. Lazy (`hub-face.tsx`). */
  const hubDoors = hasWork && !printsPage && hubFace;
  const previewMenu = (
    <>
      <span className="contents max-lg:hidden">{previewTool}</span>
      {side === 'stages' ? (
        hubDoors ? (
          <span className="contents lg:hidden" data-maker-preview-phone="" data-hub-view-slot="">
            <HubViewButton livePath={hubFace.livePath} storeShell={storeShell} />
          </span>
        ) : (
          <button
            type="button"
            aria-label="Preview as a guest"
            data-maker-preview-phone=""
            onClick={() => window.dispatchEvent(new Event(MAKER_PREVIEW_EVENT))}
            className={`${MAKER_BAR_ICON} lg:hidden`}
          >
            <Eye aria-hidden className="h-5 w-5" strokeWidth={1.75} />
          </button>
        )
      ) : null}
      {hubDoors && side === 'stages' ? (
        <span className="contents lg:hidden">
          <HubShareButton slug={slug} livePath={hubFace.livePath} />
        </span>
      ) : null}
    </>
  );

  const openDoor = selection?.kind === 'tool' ? makerOpenTool(selection.key, detailsItem) : null;
  /* 🧰 THE LOWER THIRD'S PICK (phone) — one of the menu's two groups: a stage,
     or Theme · Settings · Details (Look · Event Details · Prints are those). */
  /* The door the open Details page is on IS its item's (`makerDoorOf`): a jump to
     another item (Look → the address) moves the pick with it. */
  const doorShown: MakerDoor | null =
    selection?.kind === 'tool' && selection.key === 'details' && (openDoor === 'look' || openDoor === 'details' || openDoor === 'prints')
      ? openDoor
      : null;
  /* 🗂 Event Details' parts, as the menu names them (owner 2026-10-06): Look ·
     Story & plans · Your event · Prints — the list's own groups, in its order. */
  const ltPick: LowerThirdPick =
    selection?.kind === 'tool' && selection.key === 'rsvp-stage'
      ? RSVP_STAGE_KEY
      : doorShown
        ? LT_PICK_OF_SECTION[detailsLtSection(detailsItem ?? DETAILS_FIRST_ITEM)]
        : settingsOn
          ? 'settings'
          : stage;
  /* The navigator's slot is handed to the layer on screen — none for Settings'
     own rows (the lower third draws them), except Prints, whose pieces follow;
     none on a desktop (its columns). */
  const ltNav = phone && ltPick !== 'settings' ? ltSlot : null;
  /* Settings stays the pick only while nothing else is: a scene, a part or a
     stage picked (on the page or anywhere) leaves it. */
  useEffect(() => {
    if (selection && !(selection.kind === 'tool' && selection.key === 'details')) setSettingsOn(false);
  }, [selection]);
  useEffect(() => setSettingsOn(false), [stage]);
  /* 🗳 THE RSVP STAGE, DROPPED WHILE IT IS OPEN (owner 9 Nov 2026: "the RSVP stage only when they have RSVP") — a
     refresh that brings `hiddenStages` with it (guests no longer reply) closes the layer and lands on the
     Invitation beside it (`needsLandingStage`), never a blank work area. */
  const rsvpStageOpen = selection?.kind === 'tool' && selection.key === 'rsvp-stage';
  const rsvpStageHidden = hiddenStages?.includes(RSVP_STAGE_KEY) ?? false;
  useEffect(() => {
    if (!rsvpStageOpen || !rsvpStageHidden) return;
    select(null);
    const land = needsLandingStage(RSVP_STAGE_KEY, hiddenStages ?? []);
    setStage(isStagePhase(land) ? land : 'event');
  }, [rsvpStageOpen, rsvpStageHidden, hiddenStages, select]);
  /* The part on screen, as the layer on screen says it ("RSVP form", "Names"). */
  const [ltWhere, setLtWhere] = useState<string | null>(null);

  const value = useMemo<MakerState>(
    () => ({
      eventId,
      stage,
      setStage,
      device: shownDevice,
      navOpen,
      selection,
      select,
      moreOpen,
      moreHost,
      renderStamp,
      storeShell,
      papicCreditsLeft,
      seeAs,
      setSeeAs,
      seeAsRole,
      setSeeAsRole,
      seeAsRoles,
      addScene,
      setAddScene,
      detailsItem,
      setDetailsItem,
      detailsDoor,
      lookVisit,
      takeLookVisit,
      openDetailsItem,
      itemVisit,
      takeItemVisit,
      guideTitle,
      setGuideTitle,
      setGuideBare,
      lookPages,
      setLookPages,
      factEditors,
      venuePictures,
      liveLoveStoryBook: LiveLoveStoryBook as ComponentType<Record<string, unknown>>,
      liveStoryPanel: LiveStoryPanel as ComponentType<Record<string, unknown>>,
      guestPages,
      setGuestPages,
      pageJump,
      clearPageJump,
      previewMenu,
      draft,
      setDraft,
      tool,
      setTool,
      /* 🧭 A Studio tool full screen is not a lower-third tool: its editor opens at once, beside nothing. */
      /* 🖥 A desktop's tools column IS the lower third: its tools say they are open, as on a phone. */
      lowerThird: !studioCovers,
      ltNav: studioCovers ? null : ltNav,
      eventBar,
      setEventBar,
      postEventStory,
      setPostEventStory,
      setLtWhere,
      /* 🧭 Inside the Maker — and there is one Maker (`lib/there-is-one-maker.test.ts`). Outside it there is no context. */
      stagesStudio: true,
      deskTitle,
      proLine,
    }),
    // `previewMenu` is a fresh node each render — its rows are read when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [eventId, stage, shownDevice, navOpen, selection, select, moreOpen, moreHost, renderStamp, storeShell, papicCreditsLeft, seeAs, seeAsRole, seeAsRoles, addScene, detailsItem, detailsDoor, lookVisit, itemVisit, guideTitle, lookPages, factEditors, venuePictures, guestPages, pageJump, clearPageJump, draft, tool, ltNav, eventBar, postEventStory, studioCovers, deskTitle, proLine],
  );

  /* 🚪 LOOK · DETAILS · PAGE ▾ › PRINTS — three doors into the one Details page
     (`makerPressDoor`). Exactly one wears the highlight (`makerOpenTool`), and
     pressing the open one closes it: the page under it comes back. */
  const pressDoor = (key: MakerDoor) => {
    if (!hasWork) return;
    if (openDoor === key) {
      select(null);
      return;
    }
    setDetailsItem(makerPressDoor({ detailsItem }, key).detailsItem);
    if (key === 'look') setLookVisit((n) => n + 1);
    setDetailsDoor((n) => n + 1);
    select({ kind: 'tool', key: 'details' });
  };

  /* 📄 PAGE ▾ — the stages, each with its guest pages (`makerPageMenu`). The
     stage on screen lists what the work area reported (its empty pages say
     so); every other stage lists its guest bar's pages (`makerGuestPages`). */
  const hasStory = guestPages?.hasStory ?? true;
  const page = makerPageMenu({
    stage,
    rsvpOpen: selection?.kind === 'tool' && selection.key === 'rsvp-stage',
    liveStage,
    pagesOf: (s) =>
      guestPages?.stage === s ? guestPages.pages : makerGuestPages(s, [], hasStory).map((p) => ({ key: p.key, label: p.label })),
    shownPage: guestPages?.stage === stage ? guestPages.shown : null,
    hasWork,
    theHost,
    /* 📍 Look · Event Details · Prints cover the stage: Page ▾ names that page. */
    openPage: openDoor === 'look' ? MAKER_LOOK_LABEL : openDoor === 'details' ? MAKER_DETAILS_LABEL : openDoor === 'prints' ? MAKER_PRINTS_LABEL : null,
    hiddenStages,
  });
  /* ＋ Add a scene is a STAGE tool — never on a page (owner 2026-09-28: *"cannot
     see the scenes. and it should only show on stages."*). */
  const stageAdd = makerAddShowsOn(selection) ? addScene : null;

  const pickPage = (key: string) => {
    /* 📄 A row that moved here from ⋯ (`makerPageActions`) runs its act. */
    const act = makerPageAction(key);
    if (act) {
      if (act === 'addScene') {
        if (stageAdd?.kind === 'ready') stageAdd.open();
      } else if (act === 'reset') window.dispatchEvent(new Event(MAKER_OPEN_RESET_EVENT));
      else if (act === 'restore') {
        if (draft?.canRestore) draft.restore();
      } else if (act === 'about') aboutTheMaker();
      else setMoreOpen(true);
      return;
    }
    const pick = makerPagePick(key);
    if (!pick) return;
    if (pick.kind === 'rsvp') {
      if (hasWork) select({ kind: 'tool', key: 'rsvp-stage' });
      return;
    }
    // A page closes any open door — the canvas is the page.
    if (selection?.kind === 'tool') select(null);
    setPageJump((j) => ({ stage: pick.stage, key: pick.page, n: (j?.n ?? 0) + 1, sameStage: pick.stage === stage }));
    setStage(pick.stage);
  };

  /* ══ 🧰 THE LOWER THIRD (phone) — the menu, the pick, the navigator ══
     (owner 2026-10-05, "approve": `maker_lower_third_interactive_2026-10-05_fable.html`). */
  /* 🗂 GLOBAL SETTINGS MIRRORS EVENT DETAILS (owner 2026-10-06): its parts, in the
     list's order — Look · Story & plans · Your event · Prints — then Settings. A
     pick opens Event Details on that part; its items are the navigator's tiles. */
  const ltGlobal = [
    ...(hasWork
      ? [
          { key: 'theme', label: 'Look', icon: LOWER_THIRD_GLOBAL_ICON.theme },
          { key: 'story', label: 'Story & plans', icon: <BookOpen aria-hidden className="h-5 w-5" strokeWidth={1.75} /> },
          { key: 'details', label: 'Your event', icon: <ClipboardList aria-hidden className="h-5 w-5" strokeWidth={1.75} /> },
          /* 🖨 No Prints here (R8): Prints is its own page, opened from Home's Prints line. */
        ]
      : []),
    { key: 'settings', label: 'Settings', icon: LOWER_THIRD_GLOBAL_ICON.settings },
  ];
  /* Open Event Details on one part — on the item the couple is on when it is that part's. */
  const openSection = (sec: DetailsLtSection) => {
    if (!hasWork) return;
    const at = detailsItem && detailsLtSection(detailsItem) === sec ? detailsItem : DETAILS_LT_SECTION_FIRST[sec];
    setDetailsItem(at);
    if (sec === 'look') setLookVisit((n) => n + 1);
    select({ kind: 'tool', key: 'details' });
  };
  const ltStages = MAKER_PAGE_STAGES.filter((s) => (hasWork || s !== RSVP_STAGE_KEY) && !hiddenStages?.includes(s)).map((s) => ({
    key: s,
    label: makerStageLabel(s),
    ...(s === liveStage ? { dot: true } : {}),
  }));
  const ltPickLabel = ltGlobal.find((g) => g.key === ltPick)?.label ?? makerStageLabel(ltPick as LifecyclePhase | typeof RSVP_STAGE_KEY);
  const onLtPick = (key: string) => {
    if (key === 'settings') {
      setSettingsOn(true);
      if (selection?.kind === 'tool') select(null);
      return;
    }
    setSettingsOn(false);
    const sec = SECTION_OF_LT_PICK[key];
    if (sec) return openSection(sec);
    if (key === RSVP_STAGE_KEY) {
      if (hasWork) select({ kind: 'tool', key: 'rsvp-stage' });
      return;
    }
    if (isStagePhase(key)) {
      if (selection) select(null);
      setStage(key);
    }
  };
  /* ══ 🧭 A scene's editor ══ */
  /** A scene's editor (a page Studio used to hold) rises: Look in the lower third, every other the shipped Event Details
      item, full screen. Opened from its scene (a tap, or the part's "Open <page>" row) and from the ⚙. */
  const openStudio = (key: StudioTileKey, from?: { label: string; focus: string | null }) => {
    const tile = studio?.tiles.find((t) => t.key === key);
    if (!tile || !hasWork) return;
    /* 🎯 Opened from a scene: where to come back to, and the field to land on. From the ⚙ or a link it opens fresh — and
       rises from the foot of the screen (no scene was noted). */
    setStudioFrom(from ?? null);
    setSide('studio');
    setStudioAt(key);
    /* 🎨 Look opens a Look SECTION — never the Logo (or another Look-group item) the couple last had open. */
    if (key === 'look') {
      setDetailsItem(studioTileItem('look', detailsItem));
      setLookVisit((n) => n + 1);
      select({ kind: 'tool', key: 'details' });
      return;
    }
    openDetailsItem(studioTileItem(key, detailsItem));
    setDetailsDoor((n) => n + 1);
    select({ kind: 'tool', key: 'details' });
  };
  const openStudioRef = useRef(openStudio);
  openStudioRef.current = openStudio;
  /* ⚙ LOOK, FROM THE HUB'S ⚙ (owner 2026-10-30 — DECISION_LOG 2026-10-27 "LOOK MOVES TO EVENT HUB SETTINGS"): the shipped
     Look editor, opened on the section picked — the same page its Studio card opened (`openStudio('look')`), on that
     section rather than the one last seen. */
  const openLook = (section: LookSection) => {
    if (!hasWork) return;
    setStudioFrom(null);
    setSide('studio');
    setStudioAt('look');
    setDetailsItem(section);
    setLookVisit((n) => n + 1);
    select({ kind: 'tool', key: 'details' });
  };
  /** E-Gifts' Studio card (its line "2 ways to give") — the ⚙'s Ways to give row; none where the event draws no E-Gifts. */
  const giftsTile = studio?.tiles.find((t) => t.key === 'gifts') ?? null;
  /* 🧭 STAGES ALWAYS SHOWS THE PAGE (DECISION_LOG 2026-10-07 rule 3): the retired guided "Which stage do you
     want ready?" — and every door into Event Details (`?tool=details`, `?guide=`, Home's next-step card, the
     tab's remembered tool) — never covers the Stages side. Such a door lands on Studio's home instead. */
  useEffect(() => {
    if (side !== 'stages' || selection?.kind !== 'tool' || selection.key !== 'details') return;
    /* 🔁 …EXCEPT THE PAGE'S OWN RELOAD (owner 08 Oct, live: *"clicking on music reset the maker and reloaded"* — a
       new version had arrived; the reload was treated as a door and dropped him on Studio's tiles). A page that
       came back to itself is put back where it was: on the stage, or in the Studio tool it had open. One-shot. */
    const back = cameBack.current && Date.now() < cameBack.current.until ? cameBack.current : null;
    /* ⏳ A door that names an editor waits for the tiles (`late`) — decided on `[]` it fell to the stage. `studio` is in
       the deps, so this runs again the moment they land (`makerDoorNeedsTiles`, Mood Board door 1 Dec 2026). */
    if (latePending && makerDoorNeedsTiles(back, studioTileOfItem(new URLSearchParams(window.location.search).get('item') ?? detailsItem))) return;
    cameBack.current = null;
    /* 🧭 Studio is gone (2026-11-10): an old door that names a page's item lands on that page's editor, risen; any other
       lands on the stage — never on a Studio home (`makerDoorLanding`). The item is the ADDRESS's (`?item=`, written by
       `detailsItemHref` for notifications, Home's cards and `/studio/mood-board`): the page hands it to Details, not to
       this shell, so it is read here — and only a key some page owns can match (`studioTileOfItem`). */
    const named = back ? null : new URLSearchParams(window.location.search).get('item');
    const land = makerDoorLanding(back, studio?.tiles.map((t) => t.key) ?? [], back ? null : studioTileOfItem(named ?? detailsItem));
    if (land.side === 'studio') setSide('studio');
    setStudioAt(land.at as StudioTileKey | 'home');
    // A tool put back opens as its tile opens it (`openStudio`): Look on its controls, any other with its editor up.
    if (!land.keep) select(null);
    else {
      /* A cold door opens the item it named (a reload already has it). */
      if (!back && named && isDetailsItemKey(named)) setDetailsItem(named);
      if (land.at !== 'look') setDetailsDoor((n) => n + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the item is read once, at the door; a later pick is not a door
  }, [side, selection, select, studio, latePending]);
  /* 🔁 …and the note that makes it possible: where the Maker is, kept as it changes (this tab only). */
  useEffect(() => {
    if (!restored.current) return;
    noteMakerResume(window.sessionStorage, makerResumeKey(memoryKey), { side, at: studioAt, item: detailsItem });
  }, [memoryKey, side, studioAt, detailsItem]);
  /* 🎯 THE STYLE BAR'S JUMP (owner 2026-10-07: *"opens to the exact place where to edit it"* · *"if we did a jump,
     we need a way to apply and return to where we were editing"*): the field is brought into view and focused
     once the editor has drawn it; "✓ Done · back to <part>" returns to the same stage and part (the edit stays
     in the draft — the top ✓ still publishes). ⚡ The focusing and the button are `StudioBackToPart`, in the lazy
     chunk (`details-lazy.tsx`) — they exist only after a Style-bar jump, so they never ride the Maker's first load. */
  const [studioFrom, setStudioFrom] = useState<{ label: string; focus: string | null } | null>(null);
  const backToPart = () => {
    setStudioFrom(null);
    pickSide('stages');
  };

  /* 🔒 A RISEN EDITOR HOLDS THE SELECTION (Build 6 Lane F). A tap on a scene rises its editor AND reaches the work area,
     which selects the same part (its own sheet) in the same moment — measured on the Maker lab 2026-11-11: the bar read
     "✕ Logo" over the mark's own sheet, and the Logo Maker never showed. While a full-screen editor is up, any other
     selection is put back to it; ✕ (`backToPart`) leaves the side first, so it is never held against. */
  useEffect(() => {
    if (!studioFull || printsPage || !studioTile) return;
    if (selection?.kind === 'tool' && selection.key === 'details') return;
    select({ kind: 'tool', key: 'details' });
  }, [studioFull, printsPage, studioTile, selection, select]);
  /* ← BACK CLOSES EXPAND FIRST (owner 20 Nov 2026, DECISION_LOG "MAKER · WAY BACK + BUILT-IN GUEST PAGES": *"phone Back
     (closes Expand first, then the toolbar)"*). The risen editor takes over the toolbar's history entry (the app's one
     mechanism, `useBackCloses`), so one Back returns to the part with its toolbar up, and the next lets the part go. */
  useBackCloses(studioOn && !printsPage && !wide, () => {
    setStudioFrom(null);
    pickSide('stages');
  });
  /* 🎨 LOOK ON THE RESTING BAR (20 Nov) — the Whole Event Hub: the shipped Look editor (theme, colours, font, buttons,
     background, music), the same page ⚙ › Look opens. */
  useEffect(() => {
    const on = () => openStudioRef.current('look');
    window.addEventListener(MAKER_OPEN_LOOK_EVENT, on);
    return () => window.removeEventListener(MAKER_OPEN_LOOK_EVENT, on);
  }, []);
  /** Back to the stage (✕, a stage picked). Nothing leads to a Studio side of its own any more — an editor opens from
      its scene (`openStudio`). */
  const pickSide = (next: MakerSide) => {
    if (selection && side === 'studio') select(null);
    setSide(next);
  };
  /** The lower third's ONE item ▾ (owner 2026-10-06): the five stages — or, in Studio › Look, the eleven tools. */
  const ltItemMenu = studioOn ? (
    /* Look (opened from the ⚙) is one page: its name, no list of other pages — those are their scenes' editors now. */
    <span data-lt-item-menu="" className="inline-flex h-11 shrink-0 items-center rounded-full bg-ink/[0.05] px-3 text-[13.5px] font-semibold text-ink ring-1 ring-ink/10">
      {studioTile?.label ?? 'Look'}
    </span>
  ) : (
    <PickMenu
      label="Stage"
      dataAttr="data-lt-item-menu"
      value={ltPick}
      buttonText={ltPickLabel}
      options={ltStages}
      onPick={onLtPick}
      className="!min-h-11 shrink-0 ring-1 ring-ink/10"
    />
  );

  /* The pick's own tiles: a stage's PAGES (the guest bar's, as Page ▾ listed
     them), or Settings' rows — the hub-wide switches and acts that lived in Page ▾. */
  const ltParts: LowerThirdTile[] =
    ltPick === 'settings'
      ? [
          ...(eventBar
            ? [{ key: 'event-bar', label: 'Event Bar', icon: <PanelsTopLeft aria-hidden className="h-5 w-5" strokeWidth={1.75} />, toggle: true, on: eventBar.on, onPick: eventBar.toggle }]
            : []),
          { key: 'who', label: 'Who can view', icon: <Users aria-hidden className="h-5 w-5" strokeWidth={1.75} />, on: moreOpen, onPick: () => setMoreOpen(true) },
          ...(draft
            ? [{
                key: 'restore',
                label: 'Restore what guests see',
                icon: <Undo aria-hidden className="h-5 w-5" strokeWidth={1.75} />,
                on: false,
                disabled: !draft.canRestore,
                note: draft.canRestore ? undefined : 'Guests already see this.',
                onPick: () => draft.canRestore && draft.restore(),
              }]
            : []),
          ...(hasWork && applySlot !== null
            ? [{ key: 'reset', label: 'Reset this stage…', icon: <RotateCcw aria-hidden className="h-5 w-5" strokeWidth={1.75} />, on: false, onPick: () => window.dispatchEvent(new Event(MAKER_OPEN_RESET_EVENT)) }]
            : []),
          { key: 'about', label: 'About the Maker', icon: <Info aria-hidden className="h-5 w-5" strokeWidth={1.75} />, on: tour, onPick: aboutTheMaker },
        ]
      : isStagePhase(ltPick)
        ? page.options
            .filter((o) => {
              const pk = makerPagePick(o.key);
              return pk?.kind === 'page' && pk.stage === stage;
            })
            .map((o) => {
              /* 📖 AN EMPTY LOVE STORY OPENS ITS EDITOR, in place (owner 2026-10-05,
                 live: "Our Love Story" could not be pressed) — Details' Love Story,
                 the same item its tap on the page opens. Nothing is written. */
              const pk = makerPagePick(o.key);
              const storyEditor = hasWork && Boolean(o.disabledNote) && pk?.kind === 'page' && pk.page === 'story';
              return {
                key: o.key,
                label: o.label,
                on: o.key === page.value,
                disabled: Boolean(o.disabledNote) && !storyEditor,
                note: storyEditor ? undefined : o.disabledNote,
                onPick: storyEditor
                  ? () => {
                      openDetailsItem('love-story');
                      setDetailsDoor((n) => n + 1);
                      select({ kind: 'tool', key: 'details' });
                    }
                  : () => pickPage(o.key),
              };
            })
        : [];
  /* "Where you are": the part on screen — the page of a stage, or what the layer says. */
  const ltWhereWords = isStagePhase(ltPick) ? page.pageText : ltPick === 'settings' ? 'Your Event Hub' : (ltWhere ?? ltPickLabel);
  /* ▶ The stage as guests meet it — page-only, with the host's DRAFT
     (`?preview=draft`, host-verified on the page; `app/[slug]/_lib/editor-canvas.ts`). */
  const playHref = slug ? `/${slug}?phase=${stage}&preview=draft` : null;
  /* ▶ Play this scene — a scene (or a fixed section) is selected, or the Hero /
     Reveal, which play in their frame inside Details (`details-look-pages.tsx`). */
  const sceneSelected =
    selection?.kind === 'scene' ||
    (selection?.kind === 'tool' && ['hero', 'reveal', 'post-event'].includes(selection.key)) ||
    (selection?.kind === 'tool' && selection.key === 'details' && (detailsItem === 'hero' || detailsItem === 'reveal'));

  /* 👁 PREVIEW'S ROWS — how the page is SEEN (owner 2026-10-04): See as ·
     Phone / Desktop · Both · Scenes · Play this scene · Preview the stage. What
     ⋯ held besides moved to Page ▾ (`makerPageActions`) — nothing is lost
     (`the-toolbar-is-the-maker-in-four.test.ts`). */
  /* 👁 ON A SETUP SCREEN THE PREVIEW IS SEEN (owner 2026-10-05: the eye "did
     nothing" there). Event Details and the RSVP stage COVER the canvas, so a
     view picked under them changed a page nobody could see: a pick that changes
     how the page is seen (See as · Phone / Desktop · Both) also puts the stage
     back on screen, drawn that way. */
  const coveringPage = selection?.kind === 'tool' && isMakerShellPage(selection.key);
  const seeTheStage = () => {
    if (coveringPage) select(null);
  };
  const previewRows = (close: () => void) => (
        <>
          {/* 👁 SEE AS ▾ (PR-10, owner 2026-10-04 — it was "See it as…", a role's
              door): the canvas as a SAMPLE guest who hasn't replied, replied Yes,
              declined or is signed out (`SEE_AS`). On a phone these rows; on a
              desktop the same pick is the one dropdown above the preview
              (editor-shell.tsx `data-maker-see-as`), so each width has one. */}
          {hasWork ? (
            <div className="contents lg:hidden" data-maker-see-as-rows="">
              <MenuHeading>See as</MenuHeading>
              <MenuItem on={seeAs === null} onClick={() => { setSeeAs(null); seeTheStage(); close(); }}>
                {SEE_AS_EDITING.label}
              </MenuItem>
              {SEE_AS.map((s) => (
                <MenuItem key={s.key} on={seeAs === s.key} note={s.note ?? undefined} onClick={() => { setSeeAs(s.key); seeTheStage(); close(); }}>
                  {s.label}
                </MenuItem>
              ))}
            </div>
          ) : null}
          {/* 👁 Internal accounts only — see `view-as-free.tsx`. */}
          {viewAsFree ? <ViewAsFreeRow on={viewAsFree.on} close={close} /> : null}
          {/* 🖥📱 Phone / Desktop — one toggle (`makerViewToggle`). */}
          <MenuItem on={shownDevice === 'phone'} onClick={() => { setDevice(makerViewToggle(shownDevice)); seeTheStage(); close(); }}>
            <span data-maker-tool-row="view">{shownDevice === 'phone' ? 'Phone — tap for the desktop' : 'Show it on a phone'}</span>
          </MenuItem>
          {/* ↗ OPEN THE LIVE PAGE (1 Dec 2026, drawing H4 — Today's "View Event Hub" moved here): what guests see now, a
              new tab. A phone has it in its View sheet (`HubViewButton`). */}
          {hubFace?.livePath && hasWork && !printsPage ? (
            <OpenLivePageLink href={hubFace.livePath} storeShell={storeShell} onPicked={close} className={`${MENU_ITEM} max-lg:hidden`} />
          ) : null}
          {/* ▶ PLAY (owner 2026-09-25: *"play scene will play on the scene
              editor only. play stage will open a new page"*). */}
          {playHref ? (
            <>
              <MenuItem
                disabled={!sceneSelected}
                note={sceneSelected ? undefined : 'Tap a scene first.'}
                onClick={() => {
                  close();
                  window.dispatchEvent(new Event(MAKER_PLAY_SCENE_EVENT));
                }}
              >
                Play this scene
              </MenuItem>
              <PreviewStageLink
                href={previewCarriesPlace(playHref, selection)}
                stageLabel={PUBLIC_STAGE_LABELS[stage]}
                storeShell={storeShell}
                className={MENU_ITEM}
                onPicked={close}
              />
            </>
          ) : null}
        </>
  );

  return (
    <MakerContext.Provider value={value}>
      {/* ▁ The Maker's one bottom sheet for every PickMenu inside it. */}
      <PickSheetContext.Provider value={makerPickSheet}>
      {/* An inline <style>, not a CSS import: unit tests load these modules.
          ① The scroll lock. ② 🪤 MEASURED IN THE BROWSER: the layout's
          `.sn-vt-page` carries `view-transition-name`, which makes it a
          STACKING CONTEXT — so this shell's z-index was trapped inside it and
          the app's sticky top bar (z-20, outside it) painted over the Maker's
          toolbar. While the Maker is on the page that name is dropped, so the
          shell's z-index is the page's. `:has()` applies it from the first
          server paint; the class is the fallback once hydrated.
          ③ 🧭 THE HUB KEEPS THE APP'S NAV (owner 2026-10-30, DECISION_LOG "EVENT PRO (look redesign) — THE
          APP'S NAV STAYS"): the shell sits in the room the app's top bar, rail and bottom nav leave
          (`MAKER_IN_THE_APP_CSS`, `useTheAppsRoom`), never over them. */}
      <style>
        {'html.sn-maker-open,html.sn-maker-open body,html:has([data-maker-shell]),html:has([data-maker-shell]) body{overflow:hidden}' +
          'html.sn-maker-open .sn-vt-page,.sn-vt-page:has([data-maker-shell]){view-transition-name:none}' +
          MAKER_IN_THE_APP_CSS +
          /* 🧭 A Studio tool full screen: its editor takes the whole width — no lower-third column beside it. */
          '@media (max-width:1023.98px){[data-maker-studio-full] [data-phone-chrome="panel"]{left:4px}}' +
          /* ⤢ AN EXPANDED EDITOR'S BAR IS ITS OWN HEAD (20 Nov (2), the drawing's full screen): its name and ✓ Done — ‹, ✓ Apply
             and ⚙ step aside until it is minimized (they never move; they are the same bar's). */
          '@media (max-width:1023.98px){[data-maker-expanded] [data-maker-toolbar]>:is([data-maker-tool="leave"],[data-maker-apply-slot],[data-maker-tool="settings"]){display:none}}' +
          /* ✓ ONE MAIN BUTTON WHILE AN EDITOR IS UP (owner walk 2026-11-27, MASTER-PLAN B7: "an orange Done sits next to a
             grey ✓ with no name"). The risen editor's head is its name and ✓ Done; the draft's ✓ Apply — an icon with
             no word beside it — steps aside on every width until Done, as it already did for an expanded editor. */
          '[data-maker-editor-up] [data-maker-toolbar]>[data-maker-apply-slot]{display:none}'}
      </style>
      <div
        ref={shellRef}
        /* 📱 Sized to the VISIBLE room (owner 2026-10-02, in a mobile browser: Safari's and Chrome's own bars take a
           lot of it) — between the app's top bar and its bottom nav (owner 2026-10-30), its top · left · bottom set by
           `MAKER_IN_THE_APP_CSS`, never `100vh`/`inset-0`'s full height; the keyboard is `visualViewport`'s (the
           effect above). 🥞 z-40: over the app's top bar (20) and bottom nav (30) only where a Maker layer is drawn
           over the whole screen (▶ held), under every sheet on <body> (50 — the app's bell and account panels
           included). Held by lib/the-maker-keeps-the-page-on-a-phone.test.ts. */
        className="fixed z-[40] flex flex-col bg-cream text-ink"
        data-maker-shell=""
        data-maker-studio-full={studioFull ? '' : undefined}
        data-maker-expanded={studioFull && !printsPage && studioTile ? '' : undefined}
        /* ✓ An editor's head (its name · ⤡ · ✓ Done) stands in the bar — Done is the bar's one main button. */
        data-maker-editor-up={studioOn && studioTile && !printsPage ? '' : undefined}
        /* 🧰 The lower third's height — every phone tool is sized from it (`MAKER_LT_TOOL`).
           🧭 The new Maker: as dragged (↕), and half the screen for a Studio tool's editor. */
        style={{ ['--maker-lt-h' as string]: studioFull ? MAKER_LT_HALF : ltPx !== null ? `${ltPx}px` : MAKER_LT_HEIGHT }}
        aria-label="Event Hub Maker"
        role="region"
      >
        {/* ══ 1 · THE TOOLBAR — THE HUB'S PINNED ROW ══ (`MAKER_TOOLBAR_STAGES_STUDIO`, maker-bar.ts)
              [ Stages ▾ | Studio ▾ ] · ↶ Undo · 👁 Preview (a desktop's) · ✓ Apply · ⚙ — under the app's own top bar
              (owner 2026-10-30), as Guests' and Suppliers' rows sit under it.
            ONE flex row on every width (owner 2026-10-02: on a phone the bar
            wrapped and Apply dropped to a second row) — on a phone each item
            declares its width (`MAKER_BAR_PHONE`). ⛔ Nothing else sits here: the
            old bar's Page ▾ · Look · Event Details went with the old Maker
            (owner 2026-10-25); their acts are the lower third's and Studio's. */}
        <header
          data-maker-toolbar=""
          /* 📱 On a phone: ● Stage ▾ · ↶ · ✓N · ⚙ — one row of 44 px
             icons (`MAKER_BAR_PHONE`, lib/maker-phone-room.ts). A status says
             itself OVER the canvas there. */
          data-phone-chrome="bar"
          data-phone-chrome-name="the toolbar"
          className="sn-glass-bare relative z-20 flex shrink-0 flex-nowrap items-center gap-x-1 px-2 py-1 max-lg:h-[52px] lg:gap-1.5 lg:px-2.5"
        >
          {/* ✕ EXIT IS DROPPED (owner 2026-10-30, "yes" to call (1) of DECISION_LOG "EVENT PRO (look redesign)"):
              the app's own nav — the top bar, the rail, the bottom nav with Hub lit — is the way out, as on Home ·
              Guests · Suppliers. Amends Maker_Two_Bars_LOCKED's "✕ left everywhere" for the Hub tab. Unapplied
              changes stay in the draft whichever way the couple leaves (they always did — the ✕ was a plain link). */}
          {/* 🧭 THE STAGE PILL where the screen's name was (Build 6 Lane F, 2026-11-10 — the Studio half is gone): ● the
              stage ▾ opens the five stages' one list; while a scene's editor is risen the same place reads ✕ · its
              name, and ✕ falls back into the scene (`StageSwitch`). A desktop shows it too (`maker-desk.tsx`). */}
          {/* ‹ THE WAY OUT (owner 20 Nov 2026, DECISION_LOG "EVENT HUB MAKER — ONE TOOLBAR, FULL SCREEN" (6)): the app's
              bars step away while the Maker is open, so the bar leads out itself — to the event's Home, the door the
              bottom nav's Home tab opened. The draft stays as it is (every edit is already saved to it). */}
          <span data-maker-tool="leave" data-bar-item="Leave" className={`inline-flex h-11 w-11 shrink-0 ${MAKER_BAR_PHONE.leave}`}>
            <MakerLeave eventId={eventId} />
          </span>
          {printsPage ? (
            /* 🖨 The Prints page names itself where the stage pill stands — it has no stage to switch to. */
            <h1 data-maker-tool="side" data-bar-item="Prints" data-bar-fill="" data-prints-page-title="" className={`flex min-w-0 flex-1 items-center justify-center truncate text-[16px] font-semibold text-ink ${MAKER_BAR_PHONE.side}`}>
              {PRINTS_PAGE_LABEL}
              {/* 🖥 …and a desktop still wears the Maker's columns, which the switch mounts everywhere else. */}
              <PrintsPageDesk />
            </h1>
          ) : (
          <div data-maker-tool="side" data-bar-item="Stages or Studio" data-bar-fill="" className={`flex min-w-0 flex-1 ${MAKER_BAR_PHONE.side}`}>
            <StageSwitch
              side={side}
              stage={ltPick}
              options={page.options}
              onStage={(key) => {
                /* A stage picked while an editor is risen: back to the stages, at that stage. */
                if (studioOn) backToPart();
                pickPage(key);
              }}
              /* ⤴ The editor rises from its scene and ✕ falls back into it — the motion is the pill's (lazy), never the
                 first load's (`lib/maker-editor-rise.ts`). */
              editor={studioOn && studioTile ? { key: studioTile.key, label: studioFrom?.label ?? studioTile.label, full: studioFull } : null}
              onClose={backToPart}
            />
          </div>
          )}

          {/* The desktop's gap between the side switch and the draft (a phone has no room for one). */}
          <i aria-hidden className="hidden flex-1 lg:block" />
          {/* 🖥 ⇪ Share · 🧰 Tools with their words — a desktop has no resting bar (1 Dec 2026, the drawing's desktop frame). */}
          {hubDoors && side === 'stages' ? (
            <span className="hidden lg:contents">
              <HubDeskDoors slug={slug} livePath={hubFace.livePath} />
            </span>
          ) : null}

          {/* 💾 ↶ UNDO · 👁 PREVIEW · ✓ APPLY — the draft bar (`applySlot`), mounted
              once, draws the Preview menu between its two (owner 2026-10-04).
              Its root is `display: contents`, so each is an item of THIS row. */}
          {applySlot ? (
            <div className="contents" data-maker-apply-slot="">
              {applySlot}
            </div>
          ) : (
            <IconPill label="Preview">{previewMenu}</IconPill>
          )}
          {/* ⚙ EVENT HUB SETTINGS — the Hub's ONE ⚙, at the right end of its pinned row (owner 2026-10-30: [Stage ▾ |
              Studio ▾] · ↺ · ✓ · ⚙; the 26 Oct "EACH MENU HAS ITS OWN SETTINGS" door, `lib/menu-settings.ts`). Its
              sheet is "Your Event Hub" — the rows the work area draws into it (`MAKER_MORE_ROWS_ID`: Go live · who can
              view · which version · open browsing, the QR) and what the page hands it. The lower third's
              Settings › Who can view opens the same sheet. Only where there is a Hub to set (a coordinator has none).
              ⚡ The house door (`MenuSettingsButton menu="hub"`) is mounted in `hub-settings.tsx`, through the lazy
              stand-in — not in the Maker's first load.
            🖨 ON THE PRINTS PAGE THE ⚙ IS PRINT SETTINGS (owner 2026-10-31, relayed: *"the ⚙ on Prints opens Prints' own
              settings, if there is a real Prints setting"*): Event Hub settings change nothing on a print, so the page's one ⚙,
              in the same spot, opens the ONE print settings sheet (`StudioPrintSettingsDoor` → `StudioPrintSettings`, the same
              store the slides' ⚙ used), through the same lazy door (`StudioTool`). The Hub's ⚙ is not drawn there. */}
          {printsPage ? (
            <span data-maker-tool="settings" data-bar-item="Settings" data-prints-gear="" className={`inline-flex h-11 min-w-11 shrink-0 [&>[data-lazy-slot]]:hidden ${MAKER_BAR_PHONE.settings}`}>
              <StudioTool part="print-settings-door" />
            </span>
          ) : hasWork ? (
            <span data-maker-tool="settings" data-bar-item="Settings" className={`inline-flex shrink-0 ${MAKER_BAR_PHONE.settings}`}>
              <HubSettingsGear
                open={moreOpen}
                onOpenChange={setMoreOpen}
                eventId={eventId}
                doors={{
                  look: openLook,
                  hub: hubSettings,
                  pending: latePending,
                  guestsSee: () => window.dispatchEvent(new Event(MAKER_OPEN_GUESTS_SEE_EVENT)),
                  gifts: giftsTile ? { line: giftsTile.status, open: () => openStudio('gifts') } : null,
                  /* 🎨 Event info's Mood Board row opens the board here, in place — never a link under a mounted Maker. */
                  mood: studio?.tiles.some((t) => t.key === 'mood') ? () => openStudio('mood') : null,
                  /* 🖨 Prints left the ⚙ for Hub › Tools (1 Dec 2026, drawing H1 "Hub ⚙ loses … Prints → Tools"): one door. */
                  prints: hubFace ? null : { href: printsPageHref(eventId) },
                  /* ↺ History moved in from the bar (20 Nov) — the draft bar registered it (`MakerDraftDoor.history`). */
                  history: draft?.history ?? null,
                }}
              >
                {/* The work area's own extras for Your Event Hub (the Event Pro line), and what the page hands in. */}
                <div id={MAKER_MORE_ROWS_ID} ref={setMoreHost} className="flex flex-col gap-2 pt-3 empty:hidden" />
                {more}
              </HubSettingsGear>
            </span>
          ) : null}
          {/* ➖ The tools' download, as a thin line along the bar's foot (owner 2026-10-02). */}
          <MakerPreloadLine progress={preload} />
        </header>

        {/* 👁 While the switch is on it is SAID, on every width, until stopped. */}
        {viewAsFree?.on ? <ViewAsFreeStrip /> : null}
        {/* ⏱ The switch ends when the Maker does (unmount · pagehide). */}
        {viewAsFree?.on ? <ViewAsFreeKeeper /> : null}

        {/* ══ 2 · 3 · 4 · THE WORK AREA ══ */}
        <div className="relative min-h-0 flex-1">
          {children}
          {/* 👋 The first open's one quiet line — never a dialog, never a tap target. */}
          {hint ? (
            <p
              role="status"
              data-maker-first-hint=""
              data-tour="maker-hint"
              className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-raised/90 px-3.5 py-1.5 text-[13px] font-semibold text-ink/75 shadow-sm ring-1 ring-ink/10"
            >
              Tap anything to change it
            </p>
          ) : null}
          {/* 🖼 DETAILS IS A PAGE (owner 2026-09-25: *"we do not want a pop up for
              details, logo, hero, reveal and love story"*): what the details
              feed is the body, the fields sit where a stage's controls sit. It
              covers the work area — the editor keeps its state underneath — as
              a page in the body, never a dialog. Look, Details and Page ▾ › Prints
              all open THIS one page, on their own part. */}
          {hasWork && selection?.kind === 'tool' && selection.key === 'details' ? (
            <div className="absolute inset-0 z-30 flex bg-cream" data-maker-details-layer="">
              <MakerPage
                pageKey="details"
                page={
                  details?.page ??
                  (latePending ? (
                    /* ⚡ Still on its way (`late`) — said as loading, never as a failure. */
                    <div className="m-auto w-full max-w-md px-4" data-maker-late-pending="details">
                      <TimelineRowsLoading label="Loading your details" rows={4} />
                    </div>
                  ) : (
                    /* A read that failed is SAID, never an empty page. */
                    <p role="alert" className="m-auto max-w-sm px-4 text-center text-sm text-terracotta-700">
                      Your details could not be loaded just now. Nothing was changed — please reopen this in a moment.
                    </p>
                  ))
                }
                controls={details?.controls ?? null}
              />
            </div>
          ) : null}
          {/* 🗳 THE RSVP STAGE — Page ▾ › RSVP (owner 2026-09-30 re-plan), drawn
              like Details: it covers the work area, the editor keeps its state
              underneath. Picking another page puts that stage back. */}
          {hasWork && selection?.kind === 'tool' && selection.key === 'rsvp-stage' ? (
            <div className="absolute inset-0 z-30 flex bg-cream" data-maker-rsvp-layer="">
              {rsvpStage ??
                (latePending ? (
                  <div className="m-auto w-full max-w-md px-4" data-maker-late-pending="rsvp">
                    <TimelineRowsLoading label="Loading your RSVP" rows={3} />
                  </div>
                ) : (
                  <p role="alert" className="m-auto max-w-sm px-4 text-center text-sm text-terracotta-700">
                    Your RSVP could not be loaded just now. Nothing was changed — please reopen this in a moment.
                  </p>
                ))}
            </div>
          ) : null}
        </div>

        {/* 🎯 Opened from a part's Style bar: the way back, in the thumb's reach, just above the editor. */}
        {studioFrom && studioOn ? <EditorFieldFocus focus={studioFrom.focus} at={studioAt} /> : null}
        {/* ══ 🧰 THE LOWER THIRD ══ (phone) — where you are · the navigator; a tool
            open folds them into the left column and takes the rest. It REPLACES
            the bottom bar (Page ▾ · Look · Event Details) and the canvas's
            floating Event Bar switch (owner 2026-10-05, "approve"). */}
        {/* 🧭 Studio's home and a full-screen Studio tool draw no lower third — the tool's editor
            rests at half the screen instead (room kept for it below), the Logo studio carries its own. */}
        {studioCovers ? (
          studioFull && (printsPage || (studioTile && detailsItemLayout(studioTile.item) !== 'whole')) ? (
            <div aria-hidden data-maker-studio-room="" className="h-[calc(var(--maker-lt-h)+var(--maker-safe-b,env(safe-area-inset-bottom)))] shrink-0 lg:hidden" />
          ) : null
        ) : (
        <MakerLowerThird
          itemMenu={ltItemMenu}
          /* 🎬 Stages: the stage ▾ · Style | Text | Animate · ▶ panel takes the lower third (`stage-tools.tsx`). */
          grab={side === 'stages' ? <StageTools stage={stage} rsvpOpen={ltPick === RSVP_STAGE_KEY} options={page.options} value={page.value} onPickPage={pickPage} onOpenStudio={openStudio} suppliersHref={`/dashboard/${eventId}/vendors`} onPx={setLtPx} tools={Boolean(hubDoors)} /> : <LowerThirdGrab px={ltPx} onPx={setLtPx} />}
          pick={ltPick}
          pickLabel={ltPickLabel}
          where={ltWhereWords}
          global={ltGlobal}
          stages={ltStages}
          onPick={onLtPick}
          parts={ltParts}
          tool={phone ? tool : null}
          /* The guided flow's own screen is on the page: nothing of an item's below it. */
          bare={phone && guideBare && (openDoor === 'look' || openDoor === 'details')}
          setNav={setLtSlot}
          stepTiles={ltNav !== null}
        />
        )}


        {/* 📖 Post Event's own hint — only once the couple is on Post Event, and
            never over the first open's line. */}
        {stage === 'editorial' && !hint ? postEventTour : null}

        {/* 🔁 Says "Updating Setnayan…" before the page reloads itself (a new version arriving mid-session). */}
        <MakerUpdating />
        {/* 🧰 HUB › TOOLS (1 Dec 2026, drawing H2) — the resting bar's third chip opens it (`MAKER_OPEN_TOOLS_EVENT`). */}
        {hubDoors ? (
          <HubToolsSheet
            tools={{
              studio: HUB_TOOLS_STUDIO.flatMap((key) => {
                const t = studio?.tiles.find((x) => x.key === key);
                return t ? [{ key, label: t.label, status: t.status }] : [];
              }),
              openStudio: (key) => openStudio(key),
              printsHref: hubFace.printsHref,
              services: latePending ? 'pending' : hubToolServices,
              gifts: giftsTile ? { line: giftsTile.status, open: () => openStudio('gifts') } : null,
              eventServicesHref: hubFace.eventServicesHref,
            }}
          />
        ) : null}
        {tour ? (
          <MakerTour
            slides={tourSlides}
            record={false}
            completeAction={completeTourAction}
            onClose={() => setTour(false)}
            onStart={() => {
              setTour(false);
              // 🎨 The tour ends on Look — theme, background, font and colours (2026-10-02).
              if (hasWork) pressDoor('look');
            }}
          />
        ) : null}
      </div>
      {/* ⚡ The panels arriving behind the Maker (`lib/maker-late.ts`) — appended last, in a boundary of its own,
          so waiting for them suspends nothing on screen. */}
      {late ? (
        <Suspense fallback={null}>
          <MakerLateBridge late={late} onLate={setLateValue} />
        </Suspense>
      ) : null}
      </PickSheetContext.Provider>
    </MakerContext.Provider>
  );
}

/**
 * 🧭 THE ROOM THE APP'S CHROME LEAVES (owner 2026-10-30 — the Hub keeps the app's top bar, rail and bottom nav;
 * `MAKER_IN_THE_APP_CSS`, lib/maker-phone-room.ts): measured, and said on the shell as `--maker-app-top` (the top
 * bar's foot) · `--maker-app-left` (the content column's left edge — the rail's width from 701) · `--maker-app-bottom`
 * (the bottom nav's whole height — the Maker's tools read it as `--maker-safe-b` · `--maker-lift`). Read again whenever one
 * of them moves: a resize, the top bar sliding, the nav sliding for the keyboard.
 */
function useTheAppsRoom(shellRef: { current: HTMLDivElement | null }) {
  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const bar = document.querySelector<HTMLElement>('.shell-topbar');
    const dock = document.querySelector<HTMLElement>('[data-bottom-dock]');
    const column = el.closest('main') ?? el.parentElement;
    let raf = 0;
    const read = () => {
      raf = 0;
      const top = bar && bar.getClientRects().length > 0 ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
      const left = column ? Math.max(0, Math.round(column.getBoundingClientRect().left)) : 0;
      const dockAt = dock && dock.getClientRects().length > 0 ? dock.getBoundingClientRect() : null;
      const nav = dockAt && dockAt.height > 0 ? Math.max(0, Math.round(window.innerHeight - dockAt.top)) : 0;
      el.style.setProperty('--maker-app-top', `${top}px`);
      el.style.setProperty('--maker-app-left', `${left}px`);
      /* The nav's whole height, its home-indicator padding included: the shell ends ON the nav's top, never over it
         (owner 2026-10-31, "bottom nav of event hub is not fixed" — `MAKER_IN_THE_APP_CSS`'s 🔑). */
      el.style.setProperty('--maker-app-bottom', `${nav}px`);
    };
    const later = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(later);
    for (const x of [bar, dock, column]) if (x) ro?.observe(x);
    const mo = new MutationObserver(later);
    for (const x of [bar, dock]) if (x) mo.observe(x, { attributes: true, attributeFilter: ['data-hidden', 'style', 'class'] });
    /* 🫥 …and the chrome stepping away or back (`useChromeAway`, 20 Nov) — an attribute on <html>, whose slide moves the
       bar's WRAPPER (`.fd-topwrap`), not the bar. */
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-chrome-away', 'data-chrome-back'] });
    /* A bar's slide ends where it rests — read once it has (the two bars' own slides, or a box that carries one). */
    const slid = (e: Event) => {
      const t = e.target;
      if (t === bar || t === dock || (t instanceof Node && ((bar && t.contains(bar)) || (dock && t.contains(dock))))) later();
    };
    window.addEventListener('resize', later);
    document.addEventListener('transitionend', slid, true);
    return () => {
      ro?.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', later);
      document.removeEventListener('transitionend', slid, true);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [shellRef]);
}

/** The lower third's menu row for each part of Event Details' list, and back. */
const LT_PICK_OF_SECTION: Record<DetailsLtSection, string> = { look: 'theme', story: 'story', event: 'details', prints: 'prints' };
const SECTION_OF_LT_PICK: Record<string, DetailsLtSection | undefined> = { theme: 'look', story: 'story', details: 'event', prints: 'prints' };

/**
 * ▾ THE BAR'S ONE MENU — 👁 Preview (2026-10-04; it was ⋯). A 44 px icon named by its label; the list opens under it, stays
 * on screen (placed against the viewport, like `ComingNext`), and closes on a
 * pick, a click outside and Escape. `children` is handed `close`.
 */
function ToolMenu({
  label,
  tool,
  icon,
  align = 'start',
  children,
}: {
  label: string;
  tool: string;
  icon: ReactNode;
  align?: 'start' | 'end';
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLSpanElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const oneOpenId = useOneOpen(open, setOpen); // one open at a time — lib/one-open.ts
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <span ref={ref} className="relative inline-flex shrink-0">
      <button
        ref={btnRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        data-maker-tool={tool}
        data-bar-item={label}
        onClick={() => {
          const r = btnRef.current?.getBoundingClientRect();
          if (r) {
            const width = Math.min(260, window.innerWidth - 16);
            const left = align === 'end' ? r.right - width : r.left;
            setAt({ top: r.bottom + 6, left: Math.max(8, Math.min(left, window.innerWidth - width - 8)) });
          }
          setOpen((o) => !o);
        }}
        className={`${MAKER_BAR_ICON} ${MAKER_BAR_PHONE.preview}`}
      >
        {icon}
      </button>
      {open && at ? (
        <span
          role="menu"
          aria-label={label}
          data-maker-tool-menu={tool}
          style={{ position: 'fixed', top: at.top, left: at.left, width: Math.min(260, typeof window === 'undefined' ? 260 : window.innerWidth - 16) }}
          className="z-50 flex max-h-[70dvh] flex-col overflow-y-auto rounded-xl bg-raised p-1 ring-1 ring-ink/10 shadow-[0_24px_48px_-20px_rgba(30,26,18,.45)]"
        >
          <OneOpenScope id={oneOpenId}>{children(close)}</OneOpenScope>
        </span>
      ) : null}
    </span>
  );
}

/** One row of 👁 Preview — a menu item, or the Preview link drawn as one. */
const MENU_ITEM =
  'sn-press flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-[14px] text-ink transition-colors duration-sn-control ease-sn hover:bg-ink/5 lg:min-h-9';

function MenuItem({
  on,
  disabled = false,
  note,
  onClick,
  className = '',
  children,
}: {
  /** A radio item that is the current choice (a tick). */
  on?: boolean;
  disabled?: boolean;
  /** Why it is off, or what it will be — said on the item, never a dead row. */
  note?: string;
  onClick?: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role={on === undefined ? 'menuitem' : 'menuitemradio'}
      aria-checked={on === undefined ? undefined : on}
      aria-disabled={disabled || undefined}
      onClick={disabled ? undefined : onClick}
      className={`${MENU_ITEM} ${disabled ? 'cursor-default text-ink/45 hover:bg-transparent' : ''} ${on ? 'font-semibold' : ''} ${className}`}
    >
      <span className="min-w-0 flex-1">
        {children}
        {note ? <small className="block text-[11px] font-normal text-ink/50">{note}</small> : null}
      </span>
      {on ? <Check aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2.4} /> : null}
    </button>
  );
}

/** Set (or add) one hidden field on a form, before React reads it. */
function setHiddenField(form: HTMLFormElement, name: string, value: string) {
  const existing = form.querySelector<HTMLInputElement>(`input[name="${name}"]`);
  if (existing) {
    existing.value = value;
    return;
  }
  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = name;
  input.value = value;
  form.appendChild(input);
}

/** 👁 The "View as a free couple" row — its own component so the router hook
 *  it needs mounts only for an internal viewer, inside the open menu. */
function ViewAsFreeRow({ on, close }: { on: boolean; close: () => void }) {
  const setViewAsFree = useViewAsFreeToggle();
  return (
    <MenuItem on={on} onClick={() => { close(); setViewAsFree(!on); }}>
      <span data-maker-view-as-free-row="">{VIEW_AS_FREE_LABEL}</span>
    </MenuItem>
  );
}

function MenuHeading({ children }: { children: ReactNode }) {
  return <span className="px-3 pb-1 pt-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-ink/45">{children}</span>;
}

/**
 * 🧭 A selection of a page that moved into Details (DECISION_LOG 2026-09-28
 * "OPTION B — EVERYTHING MADE ONCE LIVES IN DETAILS") is Details, open on that
 * page's item — so every door that still says `{ kind: 'tool', key: 'hero' }`
 * (a scene's "Open the hero", an old address, the tab's memory) lands there.
 * A page whose item has not landed yet (`movedPageItem` → null) opens as before.
 */
function movedSelection(next: MakerSelection): { selection: MakerSelection; item: DetailsItemKey | null } {
  const item = next?.kind === 'tool' ? movedPageItem(next.key) : null;
  return item ? { selection: { kind: 'tool', key: 'details' }, item } : { selection: next, item: null };
}
