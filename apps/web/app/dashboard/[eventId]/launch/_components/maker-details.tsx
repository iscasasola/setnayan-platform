import type { ReactNode } from 'react';
import {
  Armchair,
  BookOpen,
  Bookmark,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Signpost,
  PenLine,
  Share,
  FileText,
  Gift,
  Gem,
  Hand,
  Grid3x3,
  Heart,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  Mail,
  MailCheck,
  Music,
  Paintbrush,
  MessageSquareText,
  MailOpen,
  PanelTop,
  Palette,
  QrCode,
  Quote,
  Settings,
  Reply,
  ScrollText,
  Ticket,
  UtensilsCrossed,
  Users,
} from 'lucide-react';
import { InfoTip } from '@/app/_components/info-tip';
import type { MenuMoment, PrintSetKey, StoredPrintDetails } from '@/lib/print-pieces';
import { PRINT_PIECES, PRINT_SET_KEYS } from '@/lib/print-pieces';
import { HubSavesImmediately } from '../../website/_components/hub-draft-field';
import { OpeningLineField } from './opening-line-field';
import { SoftPost } from './soft-post';
import { AddressField, SlugField } from '../../invitation/_components/slug-field';
import { siteOrigin } from '@/lib/site-origin';
import { publicEventPath } from '@/lib/public-event-url';
import { PaidMark } from '@/app/_components/paid-mark';
import { makerProMark, paidMarkLabel } from '@/lib/paid-mark';
import type { StoredQrStyle } from '@/lib/qr-look';
import { MiniTour } from '@/app/_components/mini-tour';
import { ThemePickProvider } from './maker-theme-picker';
import { ThemeSetBody, ThemeSetCards, ThemeSetProvider } from './maker-theme-set';
import type { ThemeSetLabDoors } from '@/lib/theme-set';
import type { ThemeTile } from '@/lib/maker-theme-tiles';
import type { UpdateQrStyleResult } from '../qr-look-actions';
import {
  DAY_POSTER_ITEM,
  DIGITAL_TICKET_ITEM,
  EVERY_PRINT_ITEM,
  LOOK_ITEM_KEYS,
  LOOK_SECTION_ITEM_KEYS,
  RSVP_PIECES,
  STORY_ITEM_KEYS,
  WORDS_ITEM_KEYS,
  detailsItemHref,
  detailsNavigatorKeys,
  detailsSwitchesFor,
  wordsAndPlansItem,
  type AnswerItemKey,
  type DetailsItemContext,
  type DetailsItemKey,
  type DetailsItemModel,
  type EventItemKey,
  type LookItemKey,
  type LookSectionItemKey,
  type StoryItemKey,
  type WordsItemKey,
} from '@/lib/maker-details-items';
import { LOVE_STORY_CHAPTERS, LOVE_STORY_CHAPTER_LABEL } from '@/lib/love-story-moments';
import type { LoveStoryBlob } from '../../website/our-story/_components/story-fields';
import { StoryPanel } from '../../website/editor/_components/authoring-panels';
import { updateOurStory } from '../../website/our-story/actions';
import { InMakerLiveStoryPanel } from '../../website/our-story/_components/in-maker-return-to';

// ⚡ Opened on a tap — the Look editors load with the Details pieces (`details-lazy.tsx`).
import { DetailsLookBody, DetailsLookEditor, DetailsLookPageBody, DetailsLookPieces, LookPanel } from './details-lazy';
/* ⚡ Each piece's editor and picture load when Details is opened — never with the
   Maker (`details-lazy.tsx`; held by `details-pieces-are-lazy.test.ts`). */
import {
  LoveStoryPieceFocus,
  PabuyaMessageEditor,
  ParentCards,
  QrLookControls,
  ScheduleSlots,
  SpecialMessageField,
} from './details-lazy';
import { LOOK_ITEM_SECTIONS, type LookPart } from '@/lib/maker-look-sections';
/* 🧭 The new Maker's Studio tools (`studio`) — lazy, so the shipped Maker's first load carries none of them. */
import { StudioTool } from './details-lazy';
import { freePrints } from '@/lib/free-prints';
import { DEFAULT_NAME_STYLE } from '@/lib/name-style';
import type { StudioHubFacts } from './studio-tools';
import type { HubMainGround } from '@/lib/hub-canvas';
import type { MainColourDraft } from '@/lib/main-colours';
import type { ManagerMethod } from '../../pabuya/_components/pabuya-manager';
import { studioDetailsGroups, studioFullScreenCss, STUDIO_FORM_HEADS, STUDIO_SUPPLIERS_LINE } from '@/lib/studio-details';
import { guestsSettingsHref } from '@/lib/event-settings-record';
import { PRINT_KINDLY_REPLY_TIP, PRINT_SCHEDULE_TIP } from '@/lib/studio-prints-six';
import type { StudioParent } from './studio-prints-six';
import { GIFTS_OFF_LINE, GIFTS_OFF_TITLE, studioWishIsGot, type StudioWishList } from '@/lib/wish-list-studio';
import { MoodBoardPieces } from '../../studio/mood-board/_components/mood-board-parts';
import { ItemPieces } from './details-piece';
import { DetailsGoTo } from './details-go';
import { yourEventParts, type YourEventInput } from './details-your-event-parts';
import { PUBLIC_STAGE_LABELS } from '@/lib/public-site-stage-labels';
import { VENUE_ROLE_LABEL } from '@/lib/event-venues';
import { SeatPlanSlot } from '../../seating/_components/seat-plan-slots';
import { DetailsWorkspace, type DetailsNavGroup } from './details-workspace';
import { PlanMyselfBody, PlanMyselfSwitch } from './plan-myself';
import { PLAN_MYSELF_LABEL, planMyselfSub } from '@/lib/plan-myself';
import { answerParts, coverAnswer, logoAnswer, type AnswersInput } from './details-answers-parts';
import type { DetailsGuide } from './details-guide';
import {
  buildGuidedPlan,
  oneCountPlan,
  firstOpenScreen,
  guidedItemDone,
  stepOfItem,
  wordsAndPlansInputFrom,
  type GuideAddress,
  type GuidedDoneFacts,
  type GuidedScreen,
  type GuidedPlan,
} from '@/lib/details-guided-flow';
import { parentsOffered } from '@/lib/details-your-event';
import { hubSetupRound, type HubSetupFacts } from '@/lib/hub-setup-steps';
import { previewCarriesPlace } from '@/lib/maker-preview-way-back';
import {
  DayPosterBody,
  DayPosterEditor,
  DigitalTicketEditor,
  PassCardsPanel,
  PrintEverythingStudio,
  PrintPieceBody,
  PrintPieceEditor,
  PrintSetBody,
  PrintSetDownloads,
  SeatPlan3dNote,
  freePrintParts,
  studioChartInput,
  type PrintsInput,
} from './maker-prints';
import { PRINT_SETTINGS_HEADS, PRINT_SETTINGS_LABEL, PRINT_SETTINGS_LINE, PRINT_SETTINGS_SIZES_LINE } from '@/lib/studio-prints-settings';
import { DEFAULT_ENTRANCE_CHART_SIZE, ENTRANCE_CHART_LAYOUTS, ENTRANCE_CHART_LAYOUT_LABELS } from '@/lib/print-entrance-chart';

/**
 * DETAILS — the Event Hub Maker's one fill-in area (owner 2026-09-28,
 * DECISION_LOG "DETAILS IS THE ONE FILL-IN AREA…"), drawn as the Maker's own
 * three columns (DECISION_LOG "THE DETAILS PAGE WEARS THE MAKER'S THREE
 * COLUMNS") from the approved prototype
 * `Setnayan/prototypes/details_themes_page_2026-09-28.html`:
 *
 *   Theme                 — the first choice: the sample gallery (`maker-theme-picker.tsx`)
 *   Your Event Hub        — the address and its QR
 *   Invitation set        — every piece (Prints & Tickets FOLDED IN, owner:
 *                           *"1 fold prints and tickets into details"*)
 *   For the day           — the free prints
 *   Download              — the whole set
 *
 * Each item: its picture in the body, its editor on the right
 * (`details-workspace.tsx`). `DETAILS_ITEM_GROUPS` takes each part's items as rows.
 *
 * ✍ WORDS · STORY & PLANS (Details part 2b):
 *   Words          — Special message · Thank-you · Opening line · Kindly reply:
 *                    the SAME editors part 1 mounted under the print switches,
 *                    now also each an item of its own (one field, two doors —
 *                    `same-field.ts` keeps both doors one value);
 *   Story & plans  — Love Story (the scrapbook page as the picture, its words —
 *                    the Story row's `StoryPanel` — as the editor) · Schedule
 *                    (the shipped Schedule page, whole: it is its own editor) ·
 *                    RSVP (the guest's RSVP as the picture, the shipped
 *                    `MakerRsvpSettings` as the editor). Moved whole, never
 *                    re-drawn; their old addresses land on their items.
 *   🎉 Which items an event type gets is asked of its words
 *   (`detailsItemApplies`, `EventWords`) — a birthday has no Love Story.
 *   🗝 `detailsFactEditors` builds the editors a fact tapped on a stage opens
 *   too — ONE set, handed to Details and to the stage, never a copy.
 *
 * 🔑 NOTHING IS RE-ENTERED. Each switch names a source that already has a home
 * and reads it from there; a text-carrying switch shows the SAME field under
 * it, saving through its own shipped path (owner: *"NO 'GO EDIT IT OVER THERE'
 * LINKS — EDIT IT WHERE YOU ARE"*):
 *   · the thank-you message → `PabuyaMessageEditor` (`events.pabuya_message`,
 *     the E-Gifts page's own column), live;
 *   · the special message → its drafted form (`updateSpecialMessage`), the same
 *     column the Maker's words editor drafts;
 *   · parents → each parent's own guest card (`GuestCardBody`, which posts every
 *     column), live;
 *   · the opening line and "Kindly reply" — print-only (`events.print_details`),
 *     typed here, and tappable on the card itself.
 *
 * 📮 THE PRINT WORDS ARE ONE FORM, IN MANY ITEMS. `/api/hub-print/words` writes
 * the whole `print_details` from one post, so its switches and lines — spread
 * over the Invitation, The Finer Details, the pass, the QR and the seat plan —
 * are joined to ONE `<form>` by `form=` (`WORDS_FORM`), and every item's editor
 * stays mounted (hidden when not showing), so a Save anywhere posts them all.
 *
 * Saves: the address, the print words, the thank-you and a parent's card
 * write live and say "Saves immediately"; the theme, the QR's look (since
 * #6113) and the special message are drafted
 * (`every-maker-form-drafts-or-says-so.test.ts`).
 */

/** The one print-words form every item's switches post through. */
const WORDS_FORM = 'details-print-words';

export type MakerDetailsProps = {
  /**
   * 🧭 THE NEW MAKER'S STUDIO (`stagesStudio`, the one Maker since 2026-10-25, decided once by the
   * launch page; plan `EVENT_HUB_MAKER_STAGES_STUDIO_BUILD_PLAN_2026-10-06.md`
   * PR 4): the Studio tools redrawn to the prototype over the SAME editors —
   * Info is one form (Date and Venue read-only, from Suppliers; Your Event Hub;
   * the quiet rows), E-Gifts and Prints are forms of their own. Null/absent —
   * every couple today — draws Details exactly as shipped.
   */
  studio?: {
    /** Your Event Hub's facts; null = they could not be read (said, never guessed). */
    hub: StudioHubFacts | null;
    /** Every E-Gifts method, as the manager reads them; null = could not be read. */
    egiftMethods: ManagerMethod[] | null;
    /** Why this seat reads the methods and changes none (`egiftMethodsRefusal`); null = it changes them. */
    egiftsReadOnlyWhy: string | null;
    /** Why this seat reads the wish list and changes none of it; null = it changes it. */
    wishesReadOnlyWhy: string | null;
    /** The registry link is saved live by the hosts alone; another seat sees it under What guests see. */
    mayTypeRegistry: boolean;
    /** What to bring (`events.what_to_bring`, drafted over live). */
    whatToBring: string | null;
    /**
     * ✍ The Photos scene's heading (`config_json.photos_heading` on the `our_photos` row, drafted over live; owner
     * 2026-10-15). Undefined = the row could not be read — its field is then not drawn, never a guessed blank.
     */
    photosHeading?: string | null;
    /** The live address's path (`publicEventPath`) — the QR's Copy · Share · Download. */
    livePath: string | null;
    /**
     * 🧱 THE MISSING FIELDS (owner 2026-10-07, "approve all"): the registry link
     * (undefined = could not be read — its field is then not drawn), the event QR
     * on/off (draft over live), the main background's extras (the drafted main
     * background over live) and the five main colours (draft over live; null =
     * could not be read) with the slots already drafted.
     */
    registryUrl?: string | null;
    /**
     * 🎁 E-Gifts › Wish list (owner 2026-10-08): every wish with what guests say
     * they sent toward it. `{ read: false }` = it could not be read — the section
     * then says so, never "No wishes yet". Absent = no wish list is drawn at all.
     */
    wishList?: StudioWishList;
    qrShown?: boolean;
    main?: HubMainGround | null;
    mainColours?: string[] | null;
    mainColourDraft?: MainColourDraft;
  } | null;
  eventId: string;
  slug: string | null;
  /** `updateEventSlug` bound to this event (the one writer, `findSlugConflict` behind it). */
  slugAction: (formData: FormData) => Promise<void>;
  /** 💎 The address part by part (`AddressField`) — absent: the shipped field. */
  address?: { owns: boolean; renamed: boolean; pricePhp: number | null; drafted: string | null; storeShell: boolean };
  /** The QR's look choices (lib/qr-look.server.ts qrLookChoicesFromRow). */
  qr: { ownsPro: boolean; style: StoredQrStyle; inks: string[]; storeShell: boolean };
  /** `updateQrStyle` bound to this event. */
  qrStyleAction: (patch: StoredQrStyle) => Promise<UpdateQrStyleResult>;
  /** 🎨 The theme (null = not offered). */
  theme: {
    themes: ThemeTile[];
    current: string;
    ownsPro: boolean;
    storeShell: boolean;
    suggested: string | null;
    sampleVersion: string | null;
    /** Each theme's saved poster, resolved (`INVITE_THEMES[id].media.poster`). */
    posters: Record<string, string | null>;
    /** Mount the first-visit tours (off on the Maker's own first visit). */
    tour: boolean;
    /** The couple has chosen a theme (saved or drafted) — the item's "done". */
    chosen: boolean;
    /** They wear their own page colour, button colour or typeface (`hasOwnLook`) — re-tapping the current theme hands it back. */
    ownLook?: boolean;
    /** 🎨 Every theme's colours as a palette — only while the Mood Board has none (`ThemePickProvider`). */
    seeds?: Record<string, unknown> | null;
    /** 🎨 The palette the gallery's samples wear (`sampleBoardQuery`). */
    samplePalette?: string | null;
    /** 🧪 A lab's own doors for the theme set's pieces (no sample event there). Never set by the Maker. */
    setLab?: ThemeSetLabDoors | null;
  };
  /** The couple's own prints, in the theme being edited. */
  prints: PrintsInput;
  menu: { saved: MenuMoment[]; caterer: MenuMoment[]; suggestions: string[]; flash: 'saved' | 'error' | null };
  stored: StoredPrintDetails;
  hosts: Array<{ moderatorId: string; label: string; contact: string | null }>;
  /** The parents on the invitation, each with their own guest card. */
  parents: Array<{ guestId: string | null; name: string; side?: StudioParent['side'] }>;
  pabuyaMessage: string | null;
  specialMessage: string | null;
  hasPalette: boolean;
  hasGifts: boolean;
  /**
   * 🎁 The E-Gifts page's own manager — where gifts are received, with their
   * complete details — drawn under "Accept gifts?" in the Your event form (owner
   * 2026-10-06). Built by the launch page; absent in the lab.
   */
  egiftManager?: ReactNode;
  /** ✍ `detailsFactEditors(…)` — the SAME nodes the stage's inspector shows for a tapped fact. */
  facts: Partial<Record<DetailsItemKey, ReactNode>>;
  /** 💌 Love Story, moved whole: the scrapbook page (its picture). Null = not this type. `moments` null = unread. */
  loveStory?: { book: ReactNode; moments: number | null } | null;
  /** 🗓 The shipped Schedule page (the rail is the picture; its own inspector is
   *  drawn into the right column). `moments` null = unread; `pieces` = its
   *  top-level moments then Announce (`schedulePieces`). */
  schedule?: { page: ReactNode; moments: number | null; pieces: ReadonlyArray<{ key: string; label: string; sub?: string }> } | null;
  /** 🗳 RSVP, moved whole: the guest's RSVP (its picture) and its settings (its editor). */
  rsvp?: { page: ReactNode; settings: ReactNode } | null;
  flash: 'saved' | 'error' | null;
  /** Changes on every server render, so a new QR look shows at once. */
  stamp: string;
  initialItem: DetailsItemKey;
  /**
   * 🎨 THE LOOK AFTER THEME (Details part 3) — Mood Board · Logo · Hero ·
   * Reveal, the shipped pages moved in whole. `moodBoard` is the Mood Board
   * studio, built by the launch page; Logo, Hero and Reveal are the work
   * area's own (`details-look-pages.tsx`). What "done" and "used on" say is
   * read from data that already exists. Null = not offered (the lab).
   */
  look?: {
    /** The Mood Board's middle (its picked part) and right (that part's controls). */
    moodBoard: ReactNode;
    moodBoardControls: ReactNode;
    logoDone: boolean;
    heroDone: boolean;
    /** Undefined: the reveal always plays something (the theme's own opening) — "done" means nothing for it. */
    revealDone?: boolean;
    /** The stages the reveal plays on, in their own words. */
    revealOn: string[];
    /** The stages the hero leads, in their own words. */
    heroOn: string[];
  } | null;
  /** The celebration's type — which items and switches it gets (`detailsNavigatorKeys`, `detailsSwitchesFor`). */
  eventContext: DetailsItemContext;
  /** 🗓 Details part 2a — "Your event" (Names · Date · Venues · Parents & hosts · the march); null = not offered. */
  yourEvent?: YourEventInput | null;
  /**
   * 🪑 Details part 4 — the Seat plan: the shipped seating page, drawn in the
   * Maker (`seating/page.tsx` with `maker=1`) — its plan is the middle, and
   * the editor draws its place's elements and its guests into the two slots
   * this page puts in the navigator and the right column. The counts are the
   * launch page's reads; null = could not be read (never "0"). Null = not
   * offered (a type with no seat plan, the lab).
   */
  seatPlan?: { page: ReactNode; tables: number | null; seated: number | null; open: boolean | null } | null;
  /**
   * 🪜 Details part 5 — the guided "What's left" (`lib/details-guided-flow.ts`).
   * Its steps and their ✓ / ○ are built HERE from the navigator's own rows, so
   * a step's "done" is its item's done — never a second opinion. Null = no flow
   * (the lab without `?guide`).
   */
  /** 🖼 The couple's cover photo (drafted over live, signed) — the guided cover step shows it. */
  coverUrl?: string | null;
  guide?: {
    /** Open on the flow (an unfinished event with nothing else named, or `?guide=`). */
    open: boolean;
    /**
     * What `?guide=` named (`parseGuideParam`): the stage picker (`1`), a stage's
     * Before we start, its walk, or its Ready screen — null when the address
     * named no screen (a plain landing on an unfinished event opens the picker).
     */
    address: GuideAddress;
    /** The address named an item (`?item=`) — open on its step, or in All items. */
    itemNamed: boolean;
    /** The address named the flow itself (`?guide=`). */
    guideNamed: boolean;
    /** The flow's first-visit tour (a `MiniTour`), or null. */
    tour?: ReactNode;
    /**
     * 🧭 "Finish your Event Hub" (the setup, B — `lib/hub-setup-steps.ts`): its
     * facts, read by the launch page through the same derivation Home reads.
     * Given → the setup's steps come first in What's left. Null/absent = no setup.
     */
    setup?: HubSetupFacts | null;
    /** Where the setup's guests' names open (the Guest list's template import). */
    guestsHref?: string;
    /**
     * 🔢 ONE COUNT (owner 2026-10-05: the stage picker said "10 of 18" while
     * Event Details said "9 of 18"): the saved facts Home and Event Details
     * count from (`guidedFactsFrom`, the launch page's own read). Given → every
     * step's done is `guidedItemDone` over these — the SAME function those
     * pages ask — so the three doors say the same numbers.
     */
    doneFacts?: GuidedDoneFacts;
    /**
     * 🔢 The plan Home and Event Details count from (`readGuidedPlan`, read by
     * the launch page) — given, the walk is THAT plan's steps, links and states
     * (`oneCountPlan`), so the picker, the Ready screen and Event Details say
     * the same numbers, totals included.
     */
    shared?: GuidedPlan | null;
  } | null;
  /**
   * 🗂 THE ONBOARDING'S ANSWERS, CHANGED HERE (owner 2026-10-02, DECISION_LOG
   * "EVERY ANSWER ABOUT AN EVENT LIVES IN EVENT DETAILS ("YOUR INFO")"): Photos
   * from guests · Gifts (rows of Your event) and the logo / event-photo answers
   * (on the Logo and Hero items) — each its own column, as the couple is
   * editing it (the draft over live). Null/absent = not offered (the lab).
   */
  answers?: AnswersInput | null;
  /**
   * 🙋 "Plan it myself" (owner 2026-10-02, tracker d4) — the one free switch
   * for the automatic help, the last row of Your event. `on` is
   * `events.planning_mode === 'manual'`; null = the read failed. Absent = not
   * offered (the lab).
   */
  planMyself?: { on: boolean | null } | null;
};

const PIECE_ICON: Record<PrintSetKey, ReactNode> = {
  invitation: <Mail aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  entourage: <Users aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  details: <ScrollText aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  menu: <UtensilsCrossed aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  pass: <Ticket aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  poster: <ImageIcon aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'story-poster': <BookOpen aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  card: <Bookmark aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
};
const FREE_ICON: Record<string, ReactNode> = {
  'guest-registry': <ClipboardList aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'qr-codes': <Grid3x3 aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'seat-plan': <LayoutGrid aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'seating-pack': <FileText aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'seating-chart': <Signpost aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'blank-seating': <PenLine aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  caterer: <CalendarDays aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'event-qr': <QrCode aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
};

const WORDS_ICON: Record<WordsItemKey, ReactNode> = {
  'special-message': <MessageSquareText aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'thank-you': <Gift aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'opening-line': <Quote aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  'kindly-reply': <Reply aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
};
const STORY_ICON: Record<StoryItemKey, ReactNode> = {
  'love-story': <Heart aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  schedule: <CalendarClock aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
  rsvp: <MailCheck aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
};

/**
 * ✍ THE EDITORS A FACT OPENS — in Details, AND when the couple taps that fact
 * on a stage (DECISION_LOG "DETAILS IS THE ONE FILL-IN AREA; STAGES ARE LOOK
 * AND MOTION; TAP IS A SHORTCUT": *"tapping a fact on a stage opens the SAME
 * Details field on the right, never a copy"*). Built ONCE by the launch page and
 * handed to both `MakerDetails` (`facts`) and the Maker shell (`factEditors`),
 * so the stage's inspector draws the very nodes the Details item draws.
 *
 * Only self-contained editors are here — each posts its own save. The opening
 * line and "Kindly reply" post through the print words form, which exists only
 * in Details (they are print-only: no stage shows them).
 */
export function detailsFactEditors(input: {
  eventId: string;
  specialMessage: string | null;
  specialMessageAction: (formData: FormData) => Promise<void>;
  pabuyaMessage: string | null;
  /** The Love Story's words (drafted over live) and whether a sixth moment may be added; null = no Love Story here. */
  loveStory: { story: LoveStoryBlob; ownsPro: boolean } | null;
}): Partial<Record<DetailsItemKey, ReactNode>> {
  const { eventId } = input;
  return {
    /* ── Special message → events.special_message, drafted like the Maker's other words ── */
    'special-message': (
      <SpecialMessageField
        action={input.specialMessageAction}
        initial={input.specialMessage}
        back={detailsItemHref(eventId, 'special-message')}
      />
    ),
    /* ── The thank-you message: ONE source, `events.pabuya_message` — the E-Gifts page reads the same column ── */
    'thank-you': (
      <div data-details-thank-you="" className="flex flex-col gap-1">
        {/* ⏳ Drafted since 2026-10-08 ("draft 1-3") — no "Guests see this right away". */}
        <PabuyaMessageEditor eventId={eventId} initialMessage={input.pabuyaMessage} />
      </div>
    ),
    /* ── The Love Story's words — the Story row's own panel (its chapters, their
       moments and their questions), drafted as they are typed. ── */
    ...(input.loveStory
      ? {
          'love-story': (
            /* ⚡ In the Maker every answer saves as it is typed and is on the
               scrapbook at once (`love-story-live.tsx`, handed down by the
               Maker) — no Save button, no render. Without the Maker around it
               (the dev lab) the Story row's own form, as it was. */
            <InMakerLiveStoryPanel panel={{ eventId, story: input.loveStory.story, ownsPro: input.loveStory.ownsPro }}>
              <StoryPanel
                action={updateOurStory.bind(null, eventId)}
                eventId={eventId}
                story={input.loveStory.story}
                ownsPro={input.loveStory.ownsPro}
              />
            </InMakerLiveStoryPanel>
          ),
        }
      : {}),
  };
}

/* ── 🌐 YOUR EVENT HUB'S ADDRESS — the one place it is edited (owner: "Add the slug to details"). The shipped
   SlugField: 3–32 characters, live availability, old links forward. ── */
function addressEditor(props: Pick<MakerDetailsProps, 'eventId' | 'slug' | 'slugAction' | 'address'>, { compact = false }: { compact?: boolean } = {}): ReactNode {
  const { eventId, slug, slugAction, address: addressPart } = props;
  /* ⚙ The Hub's ⚙ draws it on ONE row (owner 2026-10-30 "Redraw to prototype"): the same field, the same save. */
  if (compact) {
    return addressPart && slug ? (
      <AddressField compact eventId={eventId} slug={slug} saveAction={slugAction} {...addressPart} />
    ) : (
      <SlugField compact eventId={eventId} initialSlug={slug ?? ''} saveAction={slugAction} />
    );
  }
  return (
    <section data-details-address="" className="flex flex-col gap-2">
      {addressPart && slug ? (
        /* 💎 Owner 2026-10-22: the free address is shown; "Pick your own ◆" is tried in the draft, paid at ✓ Apply. */
        <AddressField eventId={eventId} slug={slug} saveAction={slugAction} {...addressPart} />
      ) : (
        <>
          <SlugField eventId={eventId} initialSlug={slug ?? ''} saveAction={slugAction} />
          <HubSavesImmediately className="mt-1" />
        </>
      )}
    </section>
  );
}

/**
 * ⚙ YOUR EVENT HUB — the address · Go live · who can view · which version · the Event Bar · the event QR (its on/off,
 * its look, Copy · Share · Download): Studio › Info's "More for guests" fold (`StudioHubSettings`), built by THIS one
 * function wherever it is drawn — in that fold, and OPEN in the Hub's ⚙ Event Hub settings (owner 2026-10-30, DECISION_LOG
 * "EVENT PRO (look redesign)"; 2026-10-27 "INFO SPLITS BY WHAT IT IS ABOUT": the Hub's address stays in Event Hub ⚙).
 * The launch page hands the ⚙'s copy to the Maker with its late panels (`MakerLate.hubSettings`). Null without Studio.
 */
export function hubSettingsEditor(
  props: Pick<MakerDetailsProps, 'eventId' | 'slug' | 'slugAction' | 'address' | 'qr' | 'qrStyleAction' | 'studio'>,
  { bare }: { bare: boolean },
): ReactNode {
  const st = props.studio;
  if (!st) return null;
  const { eventId, slug, qr, qrStyleAction } = props;
  return (
    <StudioTool
      part="hub"
      eventId={eventId}
      slug={slug}
      hub={st.hub}
      address={addressEditor(props, { compact: bare })}
      /* 🔳 On or off first (owner 2026-10-07) — off, the event QR leaves the prints and the guest page. */
      qrShown={st.qrShown !== false}
      qrLook={<QrLookControls eventId={eventId} ownsPro={qr.ownsPro} storeShell={qr.storeShell} style={qr.style} inks={qr.inks} action={qrStyleAction} />}
      livePath={st.livePath}
      bare={bare}
    />
  );
}

export function MakerDetails(props: MakerDetailsProps) {
  const { eventId, slug, slugAction, address: addressPart, qr, qrStyleAction, theme, prints, menu, stored, hosts, parents } = props;
  const { pabuyaMessage, specialMessage, hasPalette, hasGifts, flash, stamp, initialItem, eventContext } = props;
  const { facts, loveStory = null, schedule = null, rsvp = null } = props;
  const seatPlan = props.seatPlan ?? null;
  const switches = detailsSwitchesFor(eventContext);
  const look = props.look ?? null;
  const PRINT_WORDS_ENDPOINT = '/api/hub-print/words';
  const inc = stored.include;
  const replyChoice = stored.rsvp?.kind === 'host' ? `host:${stored.rsvp.moderatorId}` : stored.rsvp?.kind === 'manual' ? 'manual' : '';
  const base = `/dashboard/${eventId}`;
  const address = slug ? `${siteOrigin().replace(/^https?:\/\//, '')}${publicEventPath(slug)}` : null;
  // `draft=1`: the QR look the couple is trying (host-only, never cached — #6113);
  // `v=` the render stamp, so a changed look shows at once.
  const qrSrc = slug ? `/api/website/qr/${encodeURIComponent(slug)}?draft=1&v=${encodeURIComponent(stamp)}` : null;
  const qrMark = makerProMark({ owns: qr.ownsPro, storeShell: qr.storeShell });
  // ⭕ The plate follows the code (owner 2026-09-30): a round code sits on a round plate.
  // The plate WRAPS the picture rather than clipping it, so a code drawn square still shows whole.
  const qrPlate = qr.style.shape === 'circle' ? ' rounded-full' : '';
  const free = freePrintParts(eventId, slug, prints);
  /* 🧭 Studio › Prints: the same prints for the day, drawn as rows of its one list (blurb · small Saves). */
  const freeStudio = props.studio ? freePrintParts(eventId, slug, prints, true) : null;
  /* 🧭 Studio › Prints has NO Save (owner 2026-10-21, *"why is there a save here? when any press changes it right away?"*): every press
     posts the print words form itself (`SoftPost autosave`, below). The shipped Maker keeps its own Save. */
  const save = props.studio ? null : <SaveWords />;
  /* 🧭 …and each include switch is the Form row's switch (`part="include-switch"`) — the SAME fields, the SAME form, only drawn by the template. */
  const IncludeSwitch = (p: Parameters<typeof Toggle>[0]) => (props.studio ? <StudioTool part="include-switch" {...p} /> : <Toggle {...p} />);
  /* 🗓 Your event (part 2a) — its rows, bodies and editors (`details-your-event-parts.tsx`). */
  const ye = props.yourEvent ? yourEventParts({ eventId, input: props.yourEvent, prints, parents, hosts }) : null;
  /* 📍 Studio › Info names the place "Venue" — "Venues" only when there are several (owner 2026-10-07). */
  if (props.studio && ye?.rows.venues && (props.yourEvent?.venues.resolved.filter((v) => v.name).length ?? 0) <= 1) {
    ye.rows.venues = { ...ye.rows.venues, label: 'Venue' };
  }
  /* 🗂 Your info's answers (`details-answers-parts.tsx`). */
  const ap = answerParts({ eventId, answers: props.answers ?? null, studio: Boolean(props.studio) });
  const logoA = props.answers ? logoAnswer(eventId, props.answers) : null;
  const coverA = props.answers ? coverAnswer(eventId, props.answers) : null;

  /* ══ THE NAVIGATOR — groups are data (`DETAILS_ITEM_GROUPS`) ══ */
  /* Each item's model (`DetailsItemModel`): done and used-on are derived from
     data that already exists — part 1 fills them for its own items. */
  const menuDone = menu.saved.some((m) => m.dishes.length > 0) || menu.caterer.some((m) => m.dishes.length > 0);
  const labelOf = (k: DetailsItemKey): Omit<DetailsItemModel, 'key' | 'group'> & { icon: ReactNode; panelLabel?: string } => {
    const yeRow = ye?.rows[k as EventItemKey];
    if (yeRow) return yeRow;
    const apRow = ap.rows[k as AnswerItemKey];
    /* 🎁 In the Your event form the gifts field is "E-Gifts" (owner 2026-10-06); the question is its picker's label. */
    if (apRow) return k === 'gifts' ? { ...apRow, label: 'E-Gifts' } : apRow;
    if (k === 'seating') return seatPlanRow(seatPlan);
    if (k === 'plan-myself') {
      return { label: PLAN_MYSELF_LABEL, sub: planMyselfSub(props.planMyself?.on ?? null), icon: <Hand aria-hidden className="h-4 w-4" strokeWidth={1.75} /> };
    }
    if (look && (LOOK_ITEM_KEYS as readonly string[]).includes(k)) {
      const row = lookLabel(k as LookItemKey, look, hasPalette);
      /* 🗂 The row says what was answered (the stored answer; nothing when it was never asked). */
      if (k === 'logo' && logoA?.sub) return { ...row, sub: logoA.sub };
      if (k === 'hero' && coverA?.sub) return { ...row, sub: coverA.sub };
      return row;
    }
    if ((LOOK_SECTION_ITEM_KEYS as readonly string[]).includes(k)) {
      /* 🎨 Background · Elements · Music — each the Look panel on its own
         section (owner 2026-10-06, "EVENT DETAILS IS REBUILT"; three since 2026-10-08). */
      return lookSectionRow(k as LookSectionItemKey, theme.chosen);
    }
    if (k === 'theme') {
      /* 🎨 The Look item (its key stays `theme` — addresses and the guided flow
         name it; the couple never reads it): Background · Font · Colours ·
         Buttons, no theme to pick since 2026-10-05. */
      return {
        label: 'Look',
        sub: 'Background · elements · music',
        panelLabel: 'Look',
        done: theme.chosen,
        usedOn: ['every stage', 'every print'],
        icon: <Palette aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
      };
    }
    if (k === 'address') {
      return { label: 'Event Hub address', sub: address ?? 'Not set yet', done: Boolean(slug), usedOn: ['every print', 'every pass'], icon: <Link2 aria-hidden className="h-4 w-4" strokeWidth={1.75} /> };
    }
    if (k === 'qr') return { label: 'QR code', done: Boolean(slug), usedOn: ['every print', 'every pass'], icon: <QrCode aria-hidden className="h-4 w-4" strokeWidth={1.75} /> };
    if (k === 'download') return { label: 'Download the set', sub: 'PDF · every pass', icon: <Share aria-hidden className="h-4 w-4" strokeWidth={1.75} /> };
    /* 🖨 Studio › Prints' head (owner 2026-10-16): the QR line and the NFC spot, once for the whole set. */
    /* ⚙ …Print settings since 2026-10-17: every switch and field of every piece, in one sheet. */
    if (k === EVERY_PRINT_ITEM) return { label: PRINT_SETTINGS_LABEL, sub: PRINT_SETTINGS_LINE, icon: <Settings aria-hidden className="h-4 w-4" strokeWidth={1.75} /> };
    /* 🎫 The Digital ticket — the PNG each guest saves (2026-10-17, Studio only). */
    if (k === DIGITAL_TICKET_ITEM) return { label: 'Digital ticket', sub: 'PNG · what each guest saves', icon: <Ticket aria-hidden className="h-4 w-4" strokeWidth={1.75} /> };
    /* 🖼 The Our Day poster (owner 2026-11-13) — done once it is finalized. */
    if (k === DAY_POSTER_ITEM) return { label: PRINT_PIECES['day-poster'].label, sub: PRINT_PIECES['day-poster'].size, done: Boolean(prints.dayPoster?.finalizedAt), icon: <ImageIcon aria-hidden className="h-4 w-4" strokeWidth={1.75} /> };
    if ((WORDS_ITEM_KEYS as readonly string[]).includes(k) || (STORY_ITEM_KEYS as readonly string[]).includes(k)) {
      const w = k as WordsItemKey | StoryItemKey;
      return {
        /* ONE builder of this input (`wordsAndPlansInputFrom`) — the launch
           page and Home read "done" through the very same one. */
        ...wordsAndPlansItem(
          w,
          wordsAndPlansInputFrom({
            specialMessage,
            pabuyaMessage,
            stored,
            loveStoryMoments: loveStory ? loveStory.moments : 0,
            scheduleMoments: schedule?.moments ?? null,
          }),
        ),
        icon: (WORDS_ICON as Record<string, ReactNode>)[w] ?? (STORY_ICON as Record<string, ReactNode>)[w],
      };
    }
    if ((PRINT_SET_KEYS as readonly string[]).includes(k)) {
      const p = k as PrintSetKey;
      // A piece is "done" once it would print — the Menu only with a dish (it is never printed blank).
      return { label: PRINT_PIECES[p].label, sub: PRINT_PIECES[p].size, done: p === 'menu' ? menuDone : p === 'story-poster' ? !prints.storyEmpty : undefined, icon: PIECE_ICON[p] };
    }
    const fp = free.find((f) => f.key === k);
    return { label: fp?.label ?? k, icon: FREE_ICON[k] ?? <FileText aria-hidden className="h-4 w-4" strokeWidth={1.75} /> };
  };
  /* Story & plans: each page is drawn only where it was read; which items this
     event type gets is `detailsNavigatorKeys`' (a birthday has no Love Story). */
  const storyPresent: StoryItemKey[] = [
    ...(loveStory ? (['love-story'] as const) : []),
    ...(schedule ? (['schedule'] as const) : []),
    ...(rsvp ? (['rsvp'] as const) : []),
  ];
  const present = new Set<DetailsItemKey>(['theme', ...LOOK_SECTION_ITEM_KEYS, ...(look ? LOOK_ITEM_KEYS : []), ...(ye?.keys ?? []), ...ap.keys, ...(seatPlan ? (['seating'] as const) : []), ...(props.planMyself ? (['plan-myself'] as const) : []), 'address', 'qr', 'download', ...WORDS_ITEM_KEYS, ...storyPresent, ...(props.studio ? [EVERY_PRINT_ITEM, DIGITAL_TICKET_ITEM] : []), ...PRINT_SET_KEYS, DAY_POSTER_ITEM, ...free.map((f) => f.key)]);
  /* 👪 Where the type prints no parents (a birthday, a wake), "Hosts" has no march to
     live in — it is the last field of the Your event form instead (review 2026-10-06). */
  const hostsInForm = props.yourEvent ? !parentsOffered(props.yourEvent.kind) : !switches.parents;
  const groups: DetailsNavGroup[] = detailsNavigatorKeys(eventContext, present).map((g) => {
    const keys =
      hostsInForm && g.group === 'event' && present.has('parents')
        ? [...g.keys, 'parents' as const]
        : hostsInForm && g.group === 'elsewhere'
          ? g.keys.filter((k) => k !== 'parents')
          : g.keys;
    return {
      key: g.group,
      label: g.label,
      items: keys.map((k) => ({ key: k, group: g.group, ...labelOf(k) })),
      ...(g.form ? { form: true as const } : {}),
      ...(g.hidden ? { hidden: true as const } : {}),
    };
  });

  /* ══ 🪜 WHAT'S LEFT — the guided flow over these very rows ══ */
  const doneFacts = props.guide?.doneFacts ?? null;
  const rawPlan = props.guide
    ? buildGuidedPlan(
        groups.flatMap((g) => g.items).map((i) => (doneFacts ? { ...i, done: guidedItemDone(i.key, doneFacts) ?? i.done } : i)),
        { solemn: eventContext.solemn, parentsOffered: props.yourEvent ? parentsOffered(props.yourEvent.kind) : switches.parents },
        // 🧭 The setup round over these very rows (built here, on the server).
        props.guide.setup ? hubSetupRound(props.guide.setup, new Set(groups.flatMap((g) => g.items.map((i) => i.key)))) : null,
      )
    : null;
  /* 🔢 One count: the plan Home and Event Details count from (`readGuidedPlan`) —
     its steps AND its states, so the totals are its totals too (`oneCountPlan`). */
  const plan = rawPlan ? oneCountPlan(props.guide?.shared, rawPlan) : null;
  /* 🗂 WHERE THE FLOW OPENS (PR-2, by stage): every door — Home's card, the
     once-offer, What's left, a plain landing on an unfinished event — opens
     "Which stage do you want ready?"; an address that names a stage opens that
     stage's screen, and a walk opens on the item it names, else on the stage's
     first step still to do. */
  const guideAt = props.guide?.address ?? null;
  const entry: GuidedScreen | null = (() => {
    if (!props.guide || !plan || !props.guide.open) return null;
    if (!guideAt || guideAt.kind === 'stages') return { kind: 'stages' };
    if (guideAt.kind !== 'walk') return { kind: guideAt.kind, round: guideAt.round };
    const named = props.guide.itemNamed ? stepOfItem(plan, initialItem, guideAt.round) : null;
    return named && named.stages.includes(guideAt.round) ? { kind: 'step', step: named.key, round: guideAt.round } : firstOpenScreen(plan, guideAt.round);
  })();
  const openingStep = entry?.kind === 'step' ? plan!.steps.find((s) => s.key === entry.step) : undefined;
  /* A walk opens on its step's item still not done (a named item stays). */
  const startItem: DetailsItemKey =
    openingStep && !openingStep.items.includes(initialItem) ? (openingStep.left[0] ?? openingStep.items[0]!) : initialItem;
  const guide: DetailsGuide | null =
    props.guide && plan
      ? {
          plan,
          open: props.guide.open,
          entry,
          addressed: props.guide.itemNamed || props.guide.guideNamed,
          actions: {
            // The Save the Date as guests meet it, the draft — its way back lands on Details.
            previewHref: slug ? previewCarriesPlace(`/${slug}?phase=save_the_date&preview=draft`, { kind: 'tool', key: 'details' }) : null,
            shareUrl: slug ? `${siteOrigin()}${publicEventPath(slug)}` : null,
            // The Guest list's own invite run, one by one (`/guests/send`) — the Guests ⚙ no longer holds an Invitations row
            // (R4 slice 11; was `?settings=1&row=invitations`).
            sendHref: `${base}/guests/send`,
            ...(props.guide.guestsHref ? { guestsHref: props.guide.guestsHref } : {}),
            // 🗂 R1 — the reply settings' links open Guests ⚙ on their row (`guidedLinkHref`).
            guestsSettingsHref: guestsSettingsHref(eventId),
            // 🗂 R4 — the march's and the seat plan's links open their Guests view.
            guestsViewsHref: `${base}/guests`,
          },
          tour: props.guide.tour ?? null,
        }
      : null;

  /* ══ BODIES — each item's picture ══ */
  const bodies: Partial<Record<DetailsItemKey, ReactNode>> = {
    /* 🖼 Look's body is the couple's own page (every Look change shows on it).
       No theme gallery since 2026-10-05 — a couple no longer picks a theme
       (DECISION_LOG "THEMES ARE REPLACED BY THREE DIRECT GLOBAL SETTINGS"). */
    theme: <DetailsLookPageBody />,
    address: (
      <section
        data-details-page-address=""
        className="flex flex-col items-center gap-3 rounded-md bg-raised/80 p-4 text-center shadow-[0_1px_2px_rgba(40,34,24,.06)] sm:flex-row sm:text-left"
      >
        {qrSrc ? (
          <span className={`shrink-0 bg-white p-1${qrPlate}`} data-qr-plate="">
            {/* eslint-disable-next-line @next/next/no-img-element -- our own QR route, a PNG */}
            <img src={qrSrc} alt="QR code for your Event Hub address" width={176} height={176} className="block h-[152px] w-[152px] sm:h-[168px] sm:w-[168px]" />
          </span>
        ) : null}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">Your Event Hub address</p>
          {address ? (
            <p className="mt-1 break-all font-serif text-xl text-ink" data-details-page-url="">
              {address}
            </p>
          ) : (
            <p className="mt-1 text-sm text-ink/70">No address yet — choose one in the editor.</p>
          )}
          <p className="mt-2 text-[12.5px] text-ink/60">Every printed piece and every guest pass carries this address and its QR.</p>
        </div>
      </section>
    ),
    /* ── Your QR (owner 2026-09-27): large, with Shape · Pattern · Colour right
       under it — each ONE dropdown, ◆ PRO until owned (never a padlock).
       DRAFTED since 2026-09-29 (owner: "yes to all 3", #6113): tried by every
       couple, drawn here from the draft (`?draft=1`), put live by Apply — only
       with Pro. ── */
    qr: (
      <section data-details-qr="" className="flex flex-col items-center gap-4">
        {qrSrc ? (
          <span className={`bg-white p-2 shadow-[0_1px_2px_rgba(40,34,24,.08)]${qrPlate}`} data-qr-plate="">
            {/* eslint-disable-next-line @next/next/no-img-element -- our own QR route, a PNG; `v` is the render stamp so a new look shows at once */}
            <img src={qrSrc} alt="Your Event Hub QR code" width={240} height={240} className="block h-52 w-52" />
          </span>
        ) : (
          <p className="text-sm text-ink/70">Set your Event Hub address first — the QR opens it.</p>
        )}
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          Your QR code
          {qrMark ? <PaidMark state={qrMark} word="PLUS" label={paidMarkLabel(qrMark, 'the full Event Hub')} text="Full Event Hub" size="xs" /> : null}
        </p>
        {theme.tour ? <MiniTour tourKey="customer_pro_qr_v1" storeShell={qr.storeShell} /> : null}
      </section>
    ),
    download: <PrintSetBody input={prints} />,
    /* ── Words: how each one reads. The print-only two show the card they
       print on — tap the words on it to edit them on the right. ── */
    'special-message': <WordsCard text={specialMessage} note="How it reads on your Event Hub." live="special_message" />,
    'thank-you': <WordsCard text={pabuyaMessage} note="Your guests read this on your E-Gifts page." />,
    'opening-line': <PrintPieceBody input={prints} piece="invitation" priority={initialItem === 'opening-line'} menu={menu} tappable />,
    'kindly-reply': <PrintPieceBody input={prints} piece="details" priority={initialItem === 'kindly-reply'} menu={menu} tappable />,
    /* ── Story & plans: each page as it shipped. Keyed: React's dev check
       otherwise flags a page handed through Details as a child without a key. ── */
    ...(loveStory
      ? {
          'love-story': (
            <div key="love-story" data-details-love-story-book="" data-maker-love-story-book="">
              <LoveStoryPieceFocus />
              {loveStory.book}
            </div>
          ),
        }
      : {}),
    /* The Schedule's picture is its rail (the shipped page); the picked
       moment's fields are the right column's (`ScheduleSlots`). The guest's RSVP
       is a live page that fills the body ('fill'), its settings on the right. */
    ...(schedule ? { schedule: <div key="schedule" data-details-schedule-page="">{schedule.page}</div> } : {}),
    ...(rsvp ? { rsvp: <div key="rsvp" data-details-rsvp-page="" className="flex min-h-0 flex-1 flex-col">{rsvp.page}</div> } : {}),
  };
  for (const k of PRINT_SET_KEYS) {
    bodies[k] = (
      <>
        <PrintPieceBody input={prints} piece={k} priority={k === initialItem} menu={menu} tappable={k === 'invitation' || k === 'details'} />
        {k === 'invitation' || k === 'details' ? (
          <p className="text-center text-xs text-ink/55">Tap your words on the card to edit them.</p>
        ) : null}
      </>
    );
  }
  // The Menu's first-visit tour (it lived on Prints & Tickets): what it is and where its dishes come from.
  bodies.menu = (
    <>
      {bodies.menu}
      {theme.tour ? <MiniTour tourKey="customer_print_menu_v1" storeShell={theme.storeShell} /> : null}
    </>
  );
  // …and the Our Story poster's, once the Menu's is seen — never two at once.
  bodies['story-poster'] = (
    <>
      {bodies['story-poster']}
      {theme.tour ? <MiniTour tourKey="customer_print_story_poster_v1" after="customer_print_menu_v1" storeShell={theme.storeShell} /> : null}
    </>
  );
  /* 🖼 The Our Day poster's picture — its saved record, drawn by the route; the builder rises from its row. */
  bodies[DAY_POSTER_ITEM] = <DayPosterBody input={prints} />;
  for (const f of free) bodies[f.key] = f.body;
  /* 🪧 Studio: the entrance chart's picture follows the row's By table | A to Z and size (`StudioChartBody`, owner 2026-10-14). */
  const chartPrint = props.studio ? freePrints(eventId, slug).find((x) => x.key === 'seating-chart') : undefined;
  if (chartPrint) bodies['seating-chart'] = <StudioTool part="chart-body" chart={studioChartInput(eventId, slug, chartPrint)} />;
  if (ye) Object.assign(bodies, ye.bodies);
  Object.assign(bodies, ap.bodies);
  /* 🪑 The seat plan — the shipped editor fills the middle part ('fill'). */
  if (seatPlan) {
    bodies.seating = (
      <div key="seating" data-details-seat-plan-page="" className="flex min-h-0 flex-1 flex-col">
        {seatPlan.page}
      </div>
    );
  }
  /* 🎨 THE LOOK — each shipped page moved in whole, in the split it shipped
     with (`detailsItemLayout`): the Mood Board and the Logo studio carry their
     own tools; the Hero and the Reveal are a live page with their controls on
     the right. */
  if (look) {
    bodies['mood-board'] = (
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 sm:px-6" data-details-mood-board="">
        {look.moodBoard}
      </div>
    );
    /* ✏ NO GATE (owner 2026-10-08, LOGO_MAKER_REPLOT L1: *"no more asking do you want a logo? this is
       direct edit already"*): the Logo studio IS the item — no "Do you want a logo?" strip over it. The
       answer is still Event Details' row (`logoAnswer`, the record editor) and, in the shipped Maker's
       guided flow, the Logo step's field (`editors.logo`, below). */
    bodies.logo = <DetailsLookBody item="logo" />;
    bodies.hero = <DetailsLookBody item="hero" />;
    bodies.reveal = <DetailsLookBody item="reveal" />;
  }

  /* ══ EDITORS — each item's controls; every one stays mounted ══ */
  const qrAlways = props.studio ? (
    <StudioTool part="fact" label="Event Hub QR code" value="Always printed" line="" data="qr-always" />
  ) : (
    <div data-include="qr-always" className="flex min-h-11 items-center justify-between gap-3 border-b border-ink/5 py-2">
      <span className="text-sm text-ink">Event Hub QR code</span>
      <span className="text-xs font-medium text-ink/60">Always printed</span>
    </div>
  );
  /* 🖨 In Studio the QR line is said ONCE, in "On every print" (owner 2026-10-16) — never under each piece. */
  const qrPerPiece = props.studio ? null : qrAlways;
  /* ✍ The two print-only words — each ONE field in two doors (its Words item
     and its print's switch), posting through the print words form. */
  const openingLine = <OpeningLineField initial={stored.openingLine} form={WORDS_FORM} titled={false} />;
  /* 🧭 Studio › Prints (owner "approved" 2026-10-13): the dropdown + the typed row (kinds 2 and 6), the SAME two fields — both doors. */
  const kindlyReply = props.studio ? (
    <StudioTool part="kindly-reply" form={WORDS_FORM} hosts={hosts} choice={replyChoice} manual={stored.rsvp?.kind === 'manual' ? stored.rsvp.text : ''} />
  ) : (
    <KindlyReplyField hosts={hosts} choice={replyChoice} manual={stored.rsvp?.kind === 'manual' ? stored.rsvp.text : ''} />
  );
  /* The NFC spot rides the print words form — ONE switch, drawn under the QR (or, in the new Maker's
     Studio, among the Finer Details switches: Info's QR is the Event Hub's, Prints holds what prints). */
  const nfcToggle = (
    <IncludeSwitch
      form={WORDS_FORM}
      name="inc_nfc"
      label="Add an NFC sticker spot"
      on={inc.nfc}
      tip="Use 25 mm round NFC stickers (NTAG213/215). Write your Event Hub link to them first. The spot prints beside the QR — on the calling card it takes the corner; where a format has no room for both, the QR stays and the spot is left off."
    />
  );
  /* 🧭 The new Maker's Studio keeps helper text behind ⓘ — this line is the shipped Details' only. */
  const printsOn = (piece: PrintSetKey) => props.studio ? null : (
    <p className="text-xs text-ink/60">
      Prints on {PRINT_PIECES[piece].label} while its switch is on.
    </p>
  );
  /* ↪ An editor decided further down (E-Gifts' is finished in the Studio block below), drawn
     in place from another item — `LateEditor` reads it when it renders, after this returns. */
  const late: Partial<Record<DetailsItemKey, ReactNode>> = {};
  /* 🖨 WHAT A PRINT INCLUDES — each include switch ONCE, with its fields. The shipped Details draws them inside their piece's editor;
     the new Maker's Studio gathers every one into ⚙ Print settings (owner 2026-10-17 — `editors[EVERY_PRINT_ITEM]` below). The SAME
     switches posting the SAME print words form either way (`studio-prints-posts-the-same.test.ts`). */
  const parentsSwitch = switches.parents ? (
    <IncludeSwitch
      form={WORDS_FORM}
      name="inc_parents"
      label="Parents on the invitation"
      on={inc.parents}
      tip="Guests whose role on your guest list is a parent's. Parents are optional — with none, the card leaves that part out."
    >
      {props.studio ? (
        /* 🧭 Studio › Prints: list rows → the shipped guest card as a sheet; ＋ Add a parent (owner "approved" 2026-10-13). */
        <StudioTool part="parents" eventId={eventId} parents={parents.map((p) => ({ ...p, side: p.side ?? null }))} />
      ) : (
        <ParentCards eventId={eventId} parents={parents} />
      )}
    </IncludeSwitch>
  ) : null;
  const openingSwitch = (
    <IncludeSwitch form={WORDS_FORM} name="inc_opening_line" label="Opening line" on={inc.openingLine}>
      {openingLine}
    </IncludeSwitch>
  );
  const detailsSwitches = (
    <>
      <IncludeSwitch
        form={WORDS_FORM}
        name="inc_gift_details"
        label="E-Gifts — gift details"
        on={inc.giftDetails && hasGifts}
        disabled={!hasGifts}
        note={hasGifts ? null : (
          /* ↪ E-Gifts' own editor opens HERE, never a link out (owner 2026-10-08, studio round 3). */
          <OpenInPlace open="Set up E-Gifts" back="Prints" data="gifts">
            <LateEditor from={late} item="gifts" />
          </OpenInPlace>
        )}
        tip="Account numbers print masked (•••• 1234)."
      />
      <IncludeSwitch form={WORDS_FORM} name="inc_thank_you" label="E-Gifts — thank-you message" on={inc.thankYou}>
        {/* The Words › Thank-you editor — one field, two doors. */}
        {facts['thank-you']}
      </IncludeSwitch>
      <IncludeSwitch form={WORDS_FORM} name="inc_love_story" label="Love Story" on={inc.loveStory !== 'none'} tip="A short excerpt of your story on the Finer Details card." />
      <IncludeSwitch form={WORDS_FORM} name="inc_schedule" label="Schedule — the program" on={inc.schedule} tip={props.studio ? PRINT_SCHEDULE_TIP : 'Only the moments your guests can see.'}>
        {props.studio ? (
          <p data-print-schedule-everyone="" className="text-[12.5px] text-ink/65">
            Prints the moments for <b className="font-semibold text-ink">Everyone</b> only.
          </p>
        ) : null}
      </IncludeSwitch>
      <IncludeSwitch
        form={WORDS_FORM}
        name="inc_mood_board"
        label="Mood Board — our colours"
        on={inc.moodBoard && hasPalette}
        disabled={!hasPalette}
        note={hasPalette ? null : (
          /* The Mood Board is an item of Details now — opened here, not linked out to. */
          <DetailsGoTo item="mood-board">Build your Mood Board first</DetailsGoTo>
        )}
      />
      <IncludeSwitch form={WORDS_FORM} name="inc_special_message" label="Special message" on={inc.specialMessage}>
        {/* The Words › Special message editor — one field, two doors. */}
        {facts['special-message']}
      </IncludeSwitch>
      <IncludeSwitch form={WORDS_FORM} name="inc_rsvp" label="Kindly reply" on={inc.rsvp} tip={props.studio ? PRINT_KINDLY_REPLY_TIP : 'A host or your coordinator, read from their account — or type it in.'}>
        {kindlyReply}
      </IncludeSwitch>
    </>
  );
  const guestNamesSwitch = <IncludeSwitch form={WORDS_FORM} name="inc_guest_names" label="Guest list — names on passes" on={inc.guestNames} />;
  /* ✂ The passes' corners — rounded (the card standard) or square, for a couple cutting straight with a trimmer or scissors. */
  const cornerOptions: Array<[string, string]> = [['rounded', 'Rounded'], ['square', 'Square']];
  const passCornersPick = props.studio ? (
    <StudioTool part="seat-kind" form={WORDS_FORM} name="pass_corners" value={inc.passCorners} options={cornerOptions} label="Corners" dataAttr="data-pass-corners" />
  ) : (
    <div data-pass-corners="" className="flex items-center justify-between gap-3">
      <span className="text-sm text-ink/80">Pass corners</span>
      <Segmented form={WORDS_FORM} name="pass_corners" value={inc.passCorners} options={cornerOptions} />
    </div>
  );
  const seatPlanSwitch = (
    <IncludeSwitch form={WORDS_FORM} name="inc_seat_plan" label="Offer a seat plan with the set" on={inc.seatPlan !== 'none'} tip="Prints your seating chart from the Seat plan you already made.">
      {props.studio ? (
        <StudioTool part="seat-kind" form={WORDS_FORM} name="seat_plan_kind" value={inc.seatPlan === 'none' ? 'list' : inc.seatPlan} options={[['3d', '3D'], ['2d', '2D'], ['list', 'List']]} />
      ) : (
        <Segmented form={WORDS_FORM} name="seat_plan_kind" value={inc.seatPlan === 'none' ? 'list' : inc.seatPlan} options={[['3d', '3D'], ['2d', '2D'], ['list', 'List']]} />
      )}
    </IncludeSwitch>
  );
  const editors: Partial<Record<DetailsItemKey, ReactNode>> = {
    /* 🎨 LOOK IS ONE PANEL — Background · Elements · Music (`lib/maker-look-sections.ts`, owner 2026-10-08). */
    theme: <LookPanel item="theme" />,
    background: <LookPanel sections={LOOK_ITEM_SECTIONS.background} item="background" />,
    elements: <LookPanel sections={LOOK_ITEM_SECTIONS.elements} item="elements" />,
    music: <LookPanel sections={LOOK_ITEM_SECTIONS.music} item="music" />,
    /* ── Your Event Hub address — the one place it is edited (owner: "Add the
       slug to details"). The shipped SlugField: 3–32 characters, live
       availability, old links forward. ── */
    address: addressEditor(props),
    qr: (
      <div className="flex flex-col gap-1">
        {/* 🗂 QR Code settings — Shape · Pattern · Colour, a field of the Your event form (owner 2026-10-06). */}
        <QrLookControls eventId={eventId} ownsPro={qr.ownsPro} storeShell={qr.storeShell} style={qr.style} inks={qr.inks} action={qrStyleAction} />
        <p className="text-xs text-ink/60">
          {qr.ownsPro
            ? 'Your logo sits in the centre of every guest QR. Its shape, pattern and colour are under the code.'
            : qr.storeShell
              ? /* 🍎 The iPhone app names no paid extra — and draws no QR look controls (`QrLookControls`). */
                'Every guest QR carries the Setnayan mark in the centre.'
              : 'Every guest QR carries the Setnayan mark in the centre. Try your logo, shape, pattern and colour here — they go live when you tap Done with Event Pro.'}
        </p>
        {qrAlways}
        {nfcToggle}
        {save}
      </div>
    ),
    /* 🧭 Studio: the row is picture · size ▾ · Download — what it includes is in ⚙ Print settings (owner 2026-10-17). */
    invitation: (
      <PrintPieceEditor input={prints} piece="invitation" studio={Boolean(props.studio)}>
        {props.studio ? null : (
          <>
            {parentsSwitch}
            {openingSwitch}
            {qrPerPiece}
            {save}
          </>
        )}
      </PrintPieceEditor>
    ),
    details: (
      <PrintPieceEditor input={prints} piece="details" studio={Boolean(props.studio)}>
        {props.studio ? null : (
          <>
            {detailsSwitches}
            {qrPerPiece}
            {save}
          </>
        )}
      </PrintPieceEditor>
    ),
    pass: props.studio ? (
      <PrintPieceEditor input={prints} piece="pass" studio />
    ) : (
      <>
        <PrintPieceEditor input={prints} piece="pass">
          {guestNamesSwitch}
          {passCornersPick}
          {qrPerPiece}
          {save}
        </PrintPieceEditor>
        {/* 🎫 The pass guests save — its look (one dropdown) and its two outputs. */}
        <PassCardsPanel input={prints} />
      </>
    ),
    entourage: <PrintPieceEditor input={prints} piece="entourage" studio={Boolean(props.studio)} />,
    menu: <PrintPieceEditor input={prints} piece="menu" studio={Boolean(props.studio)} menu={menu} />,
    poster: <PrintPieceEditor input={prints} piece="poster" studio={Boolean(props.studio)} />,
    'story-poster': <PrintPieceEditor input={prints} piece="story-poster" studio={Boolean(props.studio)} />,
    [DAY_POSTER_ITEM]: <DayPosterEditor input={prints} studio={Boolean(props.studio)} />,
    card: <PrintPieceEditor input={prints} piece="card" studio={Boolean(props.studio)} />,
    /* 🗂 Studio: Everything ◆ — one file of every piece (owner 2026-10-17); the shipped Details keeps Download the set. */
    download: props.studio ? <PrintEverythingStudio input={prints} /> : <PrintSetDownloads input={prints} />,
    /* ── Words ── */
    'special-message': facts['special-message'],
    'thank-you': facts['thank-you'],
    'opening-line': (
      <div className="flex flex-col gap-2" data-details-words="opening-line">
        {openingLine}
        {printsOn('invitation')}
        {save}
      </div>
    ),
    'kindly-reply': (
      <div className="flex flex-col gap-2" data-details-words="kindly-reply">
        <p className="text-sm text-ink/80">Who guests reply to</p>
        {kindlyReply}
        {printsOn('details')}
        {save}
      </div>
    ),
    /* ── Story & plans — each tool's picked piece's controls ── */
    ...(loveStory
      ? {
          'love-story': facts['love-story'] ?? (
            /* An unread story is SAID — never a words form that would save it empty. */
            <p role="alert" className="text-sm text-terracotta-700">
              Your story’s words could not be read just now. Nothing was changed — please reopen this in a moment.
            </p>
          ),
        }
      : {}),
    ...(schedule ? { schedule: <ScheduleSlots /> } : {}),
    ...(rsvp ? { rsvp: rsvp.settings } : {}),
    ...(look
      ? {
          'mood-board': look.moodBoardControls,
          /* 🗂 "Event photo" — Upload a photo / a theme picture for now — above the Hero's own controls. */
          hero: coverA ? (
            <div className="flex flex-col gap-4">
              {coverA.node}
              <DetailsLookEditor item="hero" />
            </div>
          ) : (
            <DetailsLookEditor item="hero" />
          ),
          reveal: <DetailsLookEditor item="reveal" />,
        }
      : {}),
  };
  /* Studio › Prints draws the same saves as rows of its list (`freeStudio`). */
  const freeEditor = (f: (typeof free)[number]) => freeStudio?.find((x) => x.key === f.key)?.editor ?? f.editor;
  for (const f of free) {
    editors[f.key] =
      f.key === 'seat-plan' ? (
        /* 🧭 In Studio the row names itself (its head, with its picture) — the form's own heading steps aside (`data-print-studio`). */
        props.studio ? (
          /* 🧭 Studio: Colours ▾ + Download — "Offer a seat plan with the set" is in ⚙ Print settings (owner 2026-10-17). */
          freeEditor(f)
        ) : (
          <div className="flex flex-col gap-3">
            {freeEditor(f)}
            {seatPlanSwitch}
            {inc.seatPlan === '3d' ? <SeatPlan3dNote eventId={eventId} /> : null}
            {save}
          </div>
        )
      ) : (
        freeEditor(f)
      );
  }
  /* 🗂 The Logo's step field — "Do you want a logo?" — in the step's sheet like
     every other step's (owner 2026-10-05). The studio is the logo's picture. */
  if (logoA) editors.logo = logoA.node;
  if (ye) Object.assign(editors, ye.editors);
  Object.assign(editors, ap.editors);
  /* 🎁 E-Gifts: the answer, then where gifts are received and their details — in place, never a link. */
  if (editors.gifts && props.egiftManager) {
    editors.gifts = (
      <div className="flex flex-col gap-3" data-details-egifts="">
        {editors.gifts}
        <div data-details-egift-manager="">{props.egiftManager}</div>
      </div>
    );
  }
  /* ══ 🧭 THE NEW MAKER'S STUDIO (`studio`) — Info · E-Gifts · Prints as the prototype draws them,
     over the SAME editors (owner 2026-10-06; plan PR 4). Nothing here writes anything new. ══ */
  if (props.studio) {
    const st = props.studio;
    const yeIn = props.yourEvent ?? null;
    /* 🎁 "Accept gifts?" answered No (drafted over live, like every answer here). */
    const giftsOff = props.answers?.gifts.offered === true && props.answers.gifts.value === false;
    /* 📍 The Date is read-only — set in Suppliers (DECISION_LOG "DATE AND VENUE LIVE IN SUPPLIERS"); the Venue's pin is not, below. */
    if (yeIn && editors.date) {
      editors.date = <StudioTool part="fact" label="Date" value={yeIn.date.dateDisplay} line={STUDIO_SUPPLIERS_LINE} data="date" />;
    }
    if (yeIn && editors.venues) {
      const two = yeIn.venues.resolved.length > 1;
      const names = yeIn.venues.resolved
        .filter((v) => v.name)
        .map((v) => (two ? `${VENUE_ROLE_LABEL[v.role]} · ${v.name}` : v.name!))
        .join('\n');
      /* 📍 …but a venue's PIN is set here when it is the couple's (owner 2026-10-22, DECISION_LOG "A MANUAL VENUE TAKES
         THE COUPLE'S PIN; A SHOP'S VENUE TAKES THE SHOP'S"): a manual or unbooked venue opens the shipped
         AddressPinField; a shop's venue stays one quiet row that follows the shop's pin (`studio-venues.tsx`). */
      editors.venues = yeIn.venues.slots.length
        ? <StudioTool part="venues" eventId={eventId} slots={yeIn.venues.slots} />
        : <StudioTool part="fact" label={ye?.rows.venues?.label ?? 'Venue'} value={names || null} line={STUDIO_SUPPLIERS_LINE} data="venues" />;
    }
    /* 🏷 Event name · Maria & Jose — ONE row that opens the two people + Name style ▾ in place
       (owner 2026-10-07 "yes"). The same NamesEditor / NameStylePicker; a one-person event
       (`oneName`) and a whole-form event keep their own field. */
    if (yeIn?.names && !yeIn.oneName && !yeIn.names.wholeForm && editors.names !== undefined) {
      editors.names = (
        <StudioTool
          part="event-name"
          eventId={eventId}
          people={yeIn.names.people}
          initial={yeIn.names.initial}
          storedName={yeIn.names.storedName}
          nameStyle={yeIn.nameStyle ?? DEFAULT_NAME_STYLE}
        />
      );
    }
    /* ✍ THE WORDS A COUPLE TYPES, AS FORM ROWS (owner 2026-10-08, the Info redesign): each a pill that opens its
       field; each kept answer ONE drafted write (`studio-info.tsx`).
       · The opening line no longer posts the print-words form from here (its black Save is gone): it is drafted on
         its own. The form's own field stays in the page, HIDDEN and AFTER the row (a jump from Stages lands on the
         row's pill, the first door in the page), so a Prints save still carries the line. */
    if (editors['opening-line'] !== undefined) {
      editors['opening-line'] = (
        <>
          <StudioTool part="opening-line" eventId={eventId} value={stored.openingLine} />
          <div hidden data-studio-words-form-field="opening_line">
            {openingLine}
          </div>
        </>
      );
    }
    /* · The special message and What to bring (its own drafted column, the Event Hub's Reminders box). */
    if (editors['special-message'] !== undefined) {
      editors['special-message'] = (
        <>
          <StudioTool part="words" eventId={eventId} fact="special_message" value={specialMessage} />
          <StudioTool part="words" eventId={eventId} fact="what_to_bring" value={st.whatToBring} />
          {/* ✍ The Photos heading (owner 2026-10-15) — undefined: its row could not be read, so it is not drawn. */}
          {st.photosHeading !== undefined ? <StudioTool part="photos-heading" eventId={eventId} value={st.photosHeading} /> : null}
        </>
      );
    }
    /* 🌐 "More for guests" — ONE fold under what must be typed (owner: "prioritize only what they need to input
       here"): the address, Go live · Who can view · Which version guests see · Event Bar, and the event QR with its
       look and its Copy · Share · Download. Each is its shipped editor; the fold only gathers them. */
    editors.address = hubSettingsEditor(props, { bare: false });
    /* The form's quiet rows — Restore · Reset… · About — stay last, outside the fold. */
    editors.qr = <StudioTool part="quiet" />;
    /* ⚙ PRINT SETTINGS (owner 2026-10-17, DECISION_LOG "PRINTS: ONE SETTINGS SHEET, ONE DOWNLOAD PER PIECE…"; prototype
       `prints_settings_and_downloads_2026-10-17.html`): the head of the Prints form is ONE row that opens ONE sheet — every switch and
       field that sat inside a piece row, under the prototype's headings. The SAME switches, posting the SAME print words form by
       `form=` — on every press since 2026-10-21 (no Save); the sheet is hidden while shut, never unmounted, so every post sends every field. */
    const chartFree = free.find((f) => f.key === 'seating-chart');
    editors[EVERY_PRINT_ITEM] = (
      <div data-print-studio="" data-print-every="" className="flex flex-col">
        <StudioTool
          part="print-settings"
          form={WORDS_FORM}
          /* 🎨 Which look the pieces are drawn in — ◆ your Event Hub's (Pro), else the door (owner 2026-10-21, `StudioHubLookRow`): the
             sheet's FIRST row since the carousel (prototype `prints_carousel_2026-10-26` — a setting of every print, not a print). */
          lead={<StudioTool part="hub-look" eventId={eventId} ownsPro={prints.ownsPro} storeShell={prints.storeShell} />}
          sections={[
            {
              key: 'every',
              ...PRINT_SETTINGS_HEADS.every,
              body: (
                <>
                  {qrAlways}
                  {nfcToggle}
                  <StudioTool part="fact" label="Bleed, crop marks, cut lines" value="On every print-ready file" line="" data="bleed" />
                  <p className="py-2.5 text-[12.5px] text-ink/60">{PRINT_SETTINGS_SIZES_LINE}</p>
                </>
              ),
            },
            ...(parentsSwitch || openingSwitch ? [{ key: 'invitation', ...PRINT_SETTINGS_HEADS.invitation, body: <>{parentsSwitch}{openingSwitch}</> }] : []),
            { key: 'details', ...PRINT_SETTINGS_HEADS.details, body: detailsSwitches },
            {
              key: 'passes',
              ...PRINT_SETTINGS_HEADS.passes,
              body: (
                <>
                  {guestNamesSwitch}
                  {passCornersPick}
                  {/* 🎫 Ticket style left this sheet for the Digital ticket's slide (owner 2026-10-26: *"The 3 designs for the digital
                      ticket should be on the carousel and not on settings."*) — one place, no duplicate. */}
                </>
              ),
            },
            ...(prints.storyEmpty
              ? []
              : [
                  {
                    key: 'story',
                    ...PRINT_SETTINGS_HEADS.story,
                    body: (
                      <StudioTool
                        part="poster-photo"
                        eventId={eventId}
                        saved={prints.posterPhoto ?? null}
                        thumb={prints.posterPhoto ? `/api/hub-print/story-poster?event=${eventId}&mode=screen&theme=${prints.theme}` : null}
                      />
                    ),
                  },
                ]),
            {
              key: 'seating',
              ...PRINT_SETTINGS_HEADS.seating,
              body: (
                <>
                  {seatPlanSwitch}
                  {inc.seatPlan === '3d' ? <SeatPlan3dNote eventId={eventId} /> : null}
                  {chartFree ? (
                    <StudioTool
                      part="chart-layout"
                      eventId={eventId}
                      defaultSize={DEFAULT_ENTRANCE_CHART_SIZE}
                      layouts={ENTRANCE_CHART_LAYOUTS.map((l) => ({ key: l, label: ENTRANCE_CHART_LAYOUT_LABELS[l] }))}
                    />
                  ) : null}
                </>
              ),
            },
          ]}
        />
      </div>
    );
    /* 🎫 The Digital ticket's row — View as ▾ · Download · All guests ◆ (owner 2026-10-17). */
    editors[DIGITAL_TICKET_ITEM] = <DigitalTicketEditor input={prints} />;
    /* 🌄 Look — ONE bar over the three sections (Background · Elements · Music, owner 2026-10-08), the same editors under it.
       What the Studio adds rides under the part it belongs to (`LookPanel` `extras`): the main background's extras — Pattern ·
       Focus · Blur · Shade — under the main background, and 🎨 the five main colours, one at a time, under Elements › Colours
       (owner 2026-10-07). */
    const lookExtras: Partial<Record<LookSectionItemKey, Partial<Record<LookPart, ReactNode>>>> = {
      background: st.main !== undefined ? { background: <StudioTool part="main-extras" eventId={eventId} main={st.main ?? null} /> } : undefined,
      elements: st.mainColours
        ? { colours: <StudioTool part="main-colours" eventId={eventId} colours={st.mainColours} drafted={st.mainColourDraft ?? {}} /> }
        : undefined,
    };
    for (const k of LOOK_SECTION_ITEM_KEYS) {
      editors[k] = (
        <>
          <StudioTool part="look" item={k} />
          <LookPanel sections={LOOK_ITEM_SECTIONS[k]} item={k} extras={lookExtras[k]} />
        </>
      );
    }
    /* 🎬 LOOK › THEME — the whole Event Hub's one theme, shown as the moving set (owner 23 Nov 2026, *"animated yes"*;
       DECISION_LOG "THEMES ARE SHOWN AS THE ANIMATED SET — APPROVED", built with Maker parts 4–6). Its body is the set
       (the five shipped pieces in the theme being tried); its sheet is the theme cards, "Play again" and "Use <theme>". */
    bodies.background = <DetailsLookPageBody />;
    bodies.theme = <ThemeSetBody />;
    editors.theme = (
      <>
        <StudioTool part="look" item="theme" />
        <ThemeSetCards themes={theme.themes} posters={theme.posters} ownsPro={theme.ownsPro} storeShell={theme.storeShell} />
      </>
    );
    /* 🎁 E-Gifts — the answer, then one switch per way to give with its field (the manager's own writes). */
    if (editors.gifts && giftsOff) {
      /* 🎁 "Accept gifts? — No" (owner 2026-10-08, wish list frame 10): nothing below the answer —
         the ways to give, the wish list and the gifts are KEPT, and said so. */
      editors.gifts = (
        <div className="flex flex-col gap-3" data-details-egifts="off">
          {ap.editors.gifts}
          <p data-details-egifts-off="" className="px-1.5 pt-4 text-center text-[14px] text-ink">
            {GIFTS_OFF_TITLE}
          </p>
          <p className="px-1.5 text-center text-[12px] text-ink/50">{GIFTS_OFF_LINE}</p>
        </div>
      );
    } else if (editors.gifts && st.egiftMethods) {
      const wishList = st.wishList;
      editors.gifts = (
        /* 🎁 While the wish list shows "Gifts sent to you" it is a screen of its own: everything
           else in this wrapper stands down — by one rule in globals.css keyed on
           `data-details-egifts` (wish list 5/5; no script here, nothing unmounted). */
        <div className="flex flex-col gap-3" data-details-egifts="">
          {ap.editors.gifts}
          <StudioTool
            part="gifts"
            eventId={eventId}
            methods={st.egiftMethods}
            readOnlyWhy={st.egiftsReadOnlyWhy}
            mayTypeRegistry={st.mayTypeRegistry}
            registryUrl={st.registryUrl}
            openWishes={wishList?.read ? wishList.wishes.filter((w) => !studioWishIsGot(w)).length : undefined}
          />
          {/* 🎁 The wish list — between the ways to give and the thank-you words, under the SAME
              "Guests see this right away" line (it saves live, like the rows above it). */}
          {wishList ? <StudioTool part="wish-list" eventId={eventId} methods={st.egiftMethods} list={wishList} readOnlyWhy={st.wishesReadOnlyWhy} /> : null}
          {wishList && theme.tour ? <MiniTour tourKey="customer_wish_list_v1" storeShell={theme.storeShell} /> : null}
        </div>
      );
    }
  }
  late.gifts = editors.gifts ?? null;
  /* 🪑 The seat plan's right part is its guests — the editor draws them here. */
  if (seatPlan) editors.seating = <SeatPlanSlot name="guests" className="flex flex-col" />;
  /* 🙋 Plan it myself — what the help is (middle), the one switch (right). */
  if (props.planMyself) {
    bodies['plan-myself'] = <PlanMyselfBody on={props.planMyself.on} />;
    editors['plan-myself'] = <PlanMyselfSwitch eventId={eventId} on={props.planMyself.on} />;
  }

  return (
    <ThemePickProvider
      eventId={eventId}
      current={theme.current}
      ownLook={theme.ownLook ?? false}
      seeds={theme.seeds ?? null}
      samplePalette={theme.samplePalette ?? null}
    >
      <ThemeSetProvider board={theme.samplePalette ?? null} version={theme.sampleVersion} lab={theme.setLab ?? null}>
      <DetailsWorkspace
        /* 🧭 The new Maker's Studio: Info · E-Gifts · Prints are forms of their own (`lib/studio-details.ts`). */
        /* 🎁 Accept gifts? — No: the thank-you words fold away with everything else of E-Gifts (kept, not shown). */
        groups={
          props.studio
            ? studioDetailsGroups(
                props.answers?.gifts.offered === true && props.answers.gifts.value === false
                  ? groups.map((g) => ({ ...g, items: g.items.filter((i) => i.key !== 'thank-you') }))
                  : groups,
              )
            : groups
        }
        bodies={bodies}
        editors={editors}
        initial={startItem}
        guide={guide}
        coverUrl={props.coverUrl ?? null}
        /* 🖼 Background · Elements · Music show the ONE page the whole Look shows. */
        /* 🎬 In the Maker the theme's own tab shows the set, and Background · Elements · Music share Background's page. */
        bodyAlias={props.studio ? { elements: 'background', music: 'background' } : { background: 'theme', elements: 'theme', music: 'theme' }}
        /* 🗂 The new Maker's Studio forms, grouped as the prototype draws them (`.gh`). */
        formHeads={
          props.studio
            ? Object.fromEntries(
                Object.entries(STUDIO_FORM_HEADS).map(([key, head]) => [
                  key,
                  /* Drawn HERE, on the server — the workspace (first load) only places it. */
                  <p key={key} data-details-form-group={key} className="flex items-baseline gap-2 pt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-ink/55">
                    {head.title}
                    {head.line ? <small className="ml-auto text-[11px] font-medium normal-case tracking-normal text-ink/50">{head.line}</small> : null}
                  </p>,
                ]),
              )
            : undefined
        }
        /* 🧩 Each moved tool's pieces, in the navigator (DECISION_LOG "A TOOL
           MOVED INTO THE MAKER IS REBUILT INTO THE THREE PARTS"). */
        pieces={{
          ...(look
            ? {
                'mood-board': <MoodBoardPieces />,
                hero: <DetailsLookPieces item="hero" />,
                reveal: <DetailsLookPieces item="reveal" />,
              }
            : {}),
          /* Part 2b: Love Story's chapters, the Schedule's moments, RSVP's settings. */
          ...(loveStory
            ? { 'love-story': <ItemPieces item="love-story" pieces={LOVE_STORY_CHAPTERS.map((c) => ({ key: c, label: LOVE_STORY_CHAPTER_LABEL[c] }))} /> }
            : {}),
          ...(schedule?.pieces.length ? { schedule: <ItemPieces item="schedule" pieces={schedule.pieces} /> } : {}),
          ...(rsvp ? { rsvp: <ItemPieces item="rsvp" pieces={RSVP_PIECES} /> } : {}),
          /* Part 2a: the Wedding March's sections and lines, the parents and hosts. */
          ...(ye?.pieces ?? {}),
          /* Part 4: the place's elements — the seating editor draws its rows here. */
          ...(seatPlan
            ? { seating: <SeatPlanSlot name="place" className="contents lg:flex lg:flex-col lg:gap-0.5" /> }
            : {}),
        }}
        persistent={
          <>
            {/* 📱 The new Maker's Studio tools fill the phone's screen (`studioFullScreenCss`) — CSS, no script. */}
            {props.studio ? <style>{studioFullScreenCss()}</style> : null}
            {flash === 'saved' ? (
              <p role="status" className="rounded-md border border-success-300/60 bg-success-50 px-4 py-2 text-sm text-success-800">
                Saved.
              </p>
            ) : flash === 'error' ? (
              <p role="alert" className="rounded-md border border-danger-300/60 bg-danger-50 px-4 py-2 text-sm text-danger-800">
                That did not save. Nothing changed — please try again.
              </p>
            ) : null}
            {/* The print words form: its switches and lines sit in the items
                above (`form=`); this is the one post they all go through. */}
            <form id={WORDS_FORM} action={PRINT_WORDS_ENDPOINT} method="post" data-details-include="" className="mt-2">
              {/* Said BESIDE every Save that posts this form (`SaveWords`), not
                  under every editor: under a drafted one (the special message,
                  the Love Story, every Look control) it read as a contradiction.
                  `hidden`, not `sr-only` (2026-10-08): this form is drawn under WHICHEVER
                  editor is open, so a screen reader — and anything that reads the page's
                  text — heard "Guests see this right away" under Look's drafted Buttons
                  and Music. The mark stays in the form; nobody is told it where it is false. */}
              <HubSavesImmediately className="!hidden" />
              <input type="hidden" name="event_id" value={eventId} />
              {/* ⏳ The opening line on this form goes into the DRAFT (owner 2026-10-08, "draft 1-3"); the switches stay live. */}
              <input type="hidden" name="opening_line_to_draft" value="1" />
              {/* The include marker: a posted form ALWAYS carries it, so an
                  all-off form still saves "off" instead of looking like no answer. */}
              <input type="hidden" name="include_form" value="1" />
              {/* 🧷 Saves in place — never a whole-page reload (owner 2026-09-28). In the Studio it saves on every press — there is no Save. */}
              <SoftPost autosave={Boolean(props.studio)} />
            </form>
          </>
        }
      />
      </ThemeSetProvider>
    </ThemePickProvider>
  );
}

/**
 * A Look item as the navigator draws it — plain words that fit every kind of
 * event (DECISION_LOG 2026-09-29 "THE PLAN ADAPTS TO EVERY EVENT TYPE"): no
 * item here names a wedding, a couple or a bride. "Used on" names the stages
 * in their one vocabulary (`PUBLIC_STAGE_LABELS`, handed in) and the prints.
 */
function lookLabel(
  k: LookItemKey,
  look: NonNullable<MakerDetailsProps['look']>,
  hasPalette: boolean,
): Omit<DetailsItemModel, 'key' | 'group'> & { icon: ReactNode } {
  switch (k) {
    case 'mood-board':
      return {
        label: 'Mood Board',
        sub: 'Your colours',
        done: hasPalette,
        usedOn: ['The Finer Details', 'QR code colours', 'Your suppliers'],
        icon: <Palette aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
      };
    case 'logo':
      return {
        label: 'Logo',
        done: look.logoDone,
        usedOn: ['Hero', 'QR code'],
        icon: <Gem aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
      };
    case 'hero':
      return {
        /* "Cover page" (owner 2026-10-06) — the guest's first screen; never "Hero". */
        label: 'Cover page',
        done: look.heroDone,
        usedOn: look.heroOn,
        icon: <PanelTop aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
      };
    case 'reveal':
      return {
        label: 'Reveal',
        done: look.revealDone,
        usedOn: look.revealOn,
        icon: <MailOpen aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
      };
  }
}

/** 🎨 A Look section's row (owner 2026-10-06): plain words, its own small glyph. */
function lookSectionRow(k: LookSectionItemKey, chosen: boolean): Omit<DetailsItemModel, 'key' | 'group'> & { icon: ReactNode } {
  const icon = { className: 'h-4 w-4', strokeWidth: 1.75, 'aria-hidden': true } as const;
  switch (k) {
    case 'background':
      return { label: 'Background', sub: 'A colour, a moving background, your own photo or video', done: chosen, usedOn: ['every stage'], icon: <ImageIcon {...icon} /> };
    case 'elements':
      return { label: 'Elements', sub: 'Colours · font · buttons', usedOn: ['every stage', 'every print'], icon: <Paintbrush {...icon} /> };
    case 'music':
      return { label: 'Music', sub: 'On or off · the song', usedOn: ['every stage'], icon: <Music {...icon} /> };
  }
}

/** Save for the print words form — every item that has switches shows one. */
function SaveWords() {
  return (
    <div className="flex items-center gap-3 pt-1" data-save-words="">
      <button type="submit" form={WORDS_FORM} className="button-primary text-sm">
        Save
      </button>
      <span className="text-xs text-ink/55" data-save-words-note="">The card redraws.</span>
      <HubSavesImmediately />
    </div>
  );
}

/**
 * One include item: its name on the left, an ⓘ when it needs one, a single-knob
 * switch on the right (owner: "toggles are better"). Its field shows under it
 * only while it is ON — CSS alone (`group-has`), so it works before hydration.
 * `form` joins it to the print words form wherever it is drawn.
 */
export function Toggle({
  form,
  name,
  label,
  on,
  tip,
  disabled = false,
  note = null,
  children,
}: {
  form: string;
  name: string;
  label: string;
  on: boolean;
  tip?: string;
  disabled?: boolean;
  note?: ReactNode;
  children?: ReactNode;
}) {
  // 🔒 A LABEL CONTROLS ITS FIRST LABELABLE DESCENDANT unless `for` names one.
  // The ⓘ (InfoTip) is a <button> and comes first, so without `htmlFor` a tap on
  // the row opened the tip and the switch never moved (owner, live: "why can't i
  // toggle them?"). A server component has no useId — the field name is unique
  // on the Details page, so the id is derived from it.
  // Held by lib/a-label-controls-its-switch.test.ts.
  const id = `maker-inc-${name}`;
  return (
    <div className="group/inc flex flex-col gap-2 border-b border-ink/5 py-2.5 last:border-0" data-include={name}>
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
        <span className="flex items-center gap-1.5 text-sm text-ink">
          {/* InfoTip prints its own label beside the ⓘ — one name, never two. */}
          {tip ? (
            <InfoTip label={label} align="start">
              {tip}
            </InfoTip>
          ) : (
            label
          )}
        </span>
        <input id={id} form={form} type="checkbox" role="switch" name={name} defaultChecked={on} disabled={disabled} className="peer sr-only" />
        <span
          aria-hidden
          className="sn-switch sn-press-ring relative h-6 w-11 shrink-0 rounded-full after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-raised after:shadow after:transition-transform peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-mulberry peer-disabled:opacity-40"
        />
      </label>
      {note ? <div className="text-xs text-ink/60">{note}</div> : null}
      {children ? (
        <div className="hidden flex-col gap-2 pl-1 group-has-[[role=switch]:checked]/inc:flex">{children}</div>
      ) : null}
    </div>
  );
}

/* ⚖ Studio round 3's in-place door loads through the ONE lazy `StudioTool` door (the Maker's first load, 507 KB). */
function OpenInPlace(props: { open: string; back: string; data: string; children: ReactNode }) {
  return <StudioTool part="open-in-place" {...props} />;
}

/** ↪ An item's editor as `MakerDetails` finally composed it — read at render, after the composition. */
function LateEditor({ from, item }: { from: Partial<Record<DetailsItemKey, ReactNode>>; item: DetailsItemKey }) {
  return <>{from[item] ?? null}</>;
}

/** A small segmented choice (radio buttons that look like one control). */
function Segmented({ form, name, value, options }: { form: string; name: string; value: string; options: Array<[string, string]> }) {
  return (
    <div role="radiogroup" className="inline-flex w-fit rounded-full bg-ink/5 p-0.5">
      {options.map(([v, label]) => (
        <label key={v} className="cursor-pointer">
          <input form={form} type="radio" name={name} value={v} defaultChecked={value === v} className="peer sr-only" />
          <span className="inline-flex min-h-9 items-center rounded-full px-3 text-[13px] font-medium text-ink/65 peer-checked:bg-raised peer-checked:text-ink peer-checked:shadow-sm">
            {label}
          </span>
        </label>
      ))}
    </div>
  );
}

/**
 * "Kindly reply" — who guests reply to: a host or the coordinator, read from
 * their own account at print time, or the couple's own typed line. One field in
 * two doors (Words › Kindly reply and The Finer Details' switch), so each part
 * carries `data-same-field`.
 */
function KindlyReplyField({
  hosts,
  choice,
  manual,
}: {
  hosts: Array<{ moderatorId: string; label: string; contact: string | null }>;
  choice: string;
  manual: string;
}) {
  return (
    <>
      <select
        form={WORDS_FORM}
        name="rsvp_choice"
        data-same-field="rsvp_choice"
        defaultValue={choice}
        aria-label="Who guests reply to"
        className="rounded-md border border-ink/15 bg-raised px-3 py-2 text-sm text-ink"
      >
        <option value="">Choose…</option>
        {hosts.map((h) => (
          <option key={h.moderatorId} value={`host:${h.moderatorId}`}>
            {h.label}
            {h.contact ? ` — ${h.contact}` : ' — no number on their account'}
          </option>
        ))}
        <option value="manual">Type it in…</option>
      </select>
      <input
        form={WORDS_FORM}
        name="rsvp_manual"
        data-same-field="rsvp_manual"
        defaultValue={manual}
        maxLength={160}
        aria-label="Reply line, typed in"
        placeholder="If you chose “Type it in”"
        className="rounded-md border border-ink/15 bg-raised px-3 py-2 text-sm text-ink"
      />
    </>
  );
}

/** A Words item's picture: the words as guests read them, or an honest empty line. */
function WordsCard({ text, note, live }: { text: string | null; note: string; live?: string }) {
  const words = text?.trim() ?? '';
  if (live) {
    /* ⚡ Its editor types INTO this card as it saves (`special-message-field.tsx`):
       both lines are always drawn, one hidden, so the words can arrive. */
    return (
      <section data-details-words-card="" data-live-words={live} className="flex flex-col items-center gap-3 rounded-md bg-raised/80 px-5 py-8 text-center shadow-[0_1px_2px_rgba(40,34,24,.06)]">
        <p data-live-words-text="" hidden={!words} className="max-w-prose whitespace-pre-line font-serif text-xl leading-relaxed text-ink">
          {words}
        </p>
        <p data-live-words-empty="" hidden={Boolean(words)} className="text-sm text-ink/60">
          Not written yet — type it on the right.
        </p>
        <p className="text-xs text-ink/55">{note}</p>
      </section>
    );
  }
  return (
    <section data-details-words-card="" className="flex flex-col items-center gap-3 rounded-md bg-raised/80 px-5 py-8 text-center shadow-[0_1px_2px_rgba(40,34,24,.06)]">
      {words ? (
        <p className="max-w-prose whitespace-pre-line font-serif text-xl leading-relaxed text-ink">{words}</p>
      ) : (
        <p className="text-sm text-ink/60">Not written yet — type it on the right.</p>
      )}
      <p className="text-xs text-ink/55">{note}</p>
    </section>
  );
}

/**
 * 🪑 The Seat plan as the navigator draws it — how many tables, how many are
 * seated, and whether guests see it yet. Its "done" is ARRANGED (a guest is
 * seated), never visibility: seats open by themselves on the event's day, so a
 * visibility "done" could never be finished before it. Plain words for every
 * kind of event; a count that could not be read is SAID.
 */
function seatPlanRow(
  seatPlan: { tables: number | null; seated: number | null; open: boolean | null } | null,
): Omit<DetailsItemModel, 'key' | 'group'> & { icon: ReactNode; panelLabel: string } {
  const t = seatPlan?.tables ?? null;
  const n = seatPlan?.seated ?? null;
  const sub =
    t === null || n === null
      ? 'Could not be read just now'
      : t === 0
        ? 'No tables yet'
        : `${t} ${t === 1 ? 'table' : 'tables'} · ${n} seated${seatPlan?.open ? ' · guests see it' : seatPlan?.open === false ? ' · guests see it on the day' : ''}`;
  return {
    label: 'Seat plan',
    sub,
    done: n === null ? undefined : n > 0,
    usedOn: [PUBLIC_STAGE_LABELS.event, 'Table signs', 'Passes', 'Find your seat'],
    icon: <Armchair aria-hidden className="h-4 w-4" strokeWidth={1.75} />,
    panelLabel: 'Guests',
  };
}
