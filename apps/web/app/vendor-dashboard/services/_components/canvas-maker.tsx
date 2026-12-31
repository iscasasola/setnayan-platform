'use client';

import { HallsUsesField } from './halls-uses-pick';
import { useActionState, useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  EyeOff,
  Info,
  List,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';

import { ChosenRow, FORM_PILL_CLASS, FORM_PILL_WIDTH, FormRow, FormRows, FormRowsReadOnly, OpensRow, PillWords, TypedRow } from '@/app/_components/form-row';
import { FormCounter } from '@/app/_components/form-counter';
import { SubmitButton } from '@/app/_components/submit-button';
import { Fold } from '@/app/_components/fold';
import { InfoTip } from '@/app/_components/info-tip';
import { SWITCH_BUTTON, SWITCH_TRACK, SwitchTrack } from '@/app/_components/switch-track';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { ActionButton } from '@/components/action-button';
import { ReturnInPlace } from '@/app/_components/chat/chat-back';
import { SupplierThumbRow } from '@/app/vendor-dashboard/_components/supplier-thumb-row';
import { SupplierSubmit } from '@/app/vendor-dashboard/_components/supplier-submit';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { allowedEventOptions, droppedEventTypes } from '@/lib/coverage-allowed-events';
import { packageAuthoringEnabled } from '@/lib/package-authoring-flag';
import {
  EMPTY_CANVAS_SNAPSHOT,
  canvasSnapshotKey,
  readCanvasFormSnapshot,
  type CanvasFormSnapshot,
} from '@/lib/canvas-form-snapshot';
import { Sk } from '@/components/skeletons';
import { readSnapshot, type Snapshot } from '@/lib/service-card-snapshot';
import { audienceGroups, type AudienceOption } from '@/lib/canvas-audience-groups';
import type { CanvasInitial } from '@/lib/canvas-initial';
import { inclusionsUntouched, startingInclusions, type IncludedTemplate } from '@/lib/included-templates';
import { loadIncludedTemplatesForService } from '@/lib/included-templates-read';
import { canonicalServiceForVendorCategory } from '@/lib/service-customization-draft';
import { createClient as createBrowserSupabase } from '@/lib/supabase/client';
import { clipPillLabel } from '@/lib/clip-duration-label';
import { coverageServesKey } from '@/lib/coverage-serves-key';
import { PROPOSE_CATEGORY_HREF } from '@/lib/service-picker-anchor';
import { useTellUs } from '../requests/_components/tell-us-host';
import { rankTradeMatches, type TradeMatch } from '@/lib/kind-search-trades';
import { isTradeSearchMiss, collectiblePhraseFor } from '@/lib/collected-trade-phrase';
import {
  KEEP_VERSION,
  keepAgeLabel,
  keepStorageKey,
  readKeep,
  serializeKeep,
  type CanvasKeep,
} from '@/lib/canvas-draft-keep';
import {
  SUPPLIER_TYPE_WORD,
  coverageAskLine,
  makerDefaultsFor,
  makerStatus,
  supplierTypeForKind,
  type SupplierType,
} from '@/lib/service-card-maker';
import type { ScheduleItemDraft } from '@/lib/vendor-service-payment-schedules';
import type { VendorServiceTimeSlot } from '@/lib/vendor-time-slots';
import { formatSlotTime } from '@/lib/vendor-time-slots';

export type { AudienceOption };

import { PricingBasisEditor, IncludedFlags, PRICING_BASIS_OPTIONS, type Basis } from './pricing-basis-editor';
import {
  InclusionsEditor,
  DiscountsEditor,
  PriceBracketsEditor,
} from './service-list-editors';
import { ShowcaseClipField } from './showcase-media-fields';
import { CARD_PHOTOS_TIP, CardPhotoGallery, cardPhotosFullTip } from './card-photo-gallery';
import { cardPhotoLimit, cardPhotoOrder } from '@/lib/card-photos';
import { CardStart } from './card-start';
import { CustomizationStep } from './customization-step';
import { CustomFormAsk } from './custom-form-ask';
import { AddonsEditor, type AddonDraft } from './addons-editor';
import { PaymentScheduleEditor } from './payment-schedule-editor';
import type { CardMakerLibrary } from '@/lib/card-maker-library';
import { DESCRIPTION_MAX, VIDEO_URL_MAX, videoUrlProblem } from '@/lib/card-about';
import { ServiceCardFace } from './service-card-face';
import { needsBiggerPlan, needsBiggerPlanLine, type PlanRoom } from '@/lib/plan-room';
import { LockExplainer } from '@/app/_components/lock/locked-feature';
import { CARD_EDIT_UNREAD, CARD_IN_USE_LOCK, openBookingLines, type CardEditLock } from '@/lib/card-edit-lock';
import { commitVendorService, deleteVendorService } from '../actions';
import { CopyToBranch } from './copy-to-branch';
import { branchCopyTargets } from '@/lib/branch-copy';
import { canPublishService, inclusionsAreSet } from '@/lib/service-publish-gate';
import { priceWaitsFor, priceWaitsLine } from '@/lib/price-waits';
import { BOOKED_PRICE_STAYS_SUPPLIER, saysBookedPriceStays } from '@/lib/booked-price-words';
import {
  addCoverageForCard,
  updateCoverageServesInPlace,
  type CoverageServesResult,
} from '../coverage-actions';
import { formatCount } from '@/lib/format-number';
import { DAILY_CAPACITY_MAX } from '@/lib/vendor-tier-caps';
import { avReads, type AvTemplate } from '@/lib/toolkit-templates';
import {
  AVAILABILITY_NOT_SET,
  AVAILABILITY_STYLES,
  CARD_STYLES_COMING_SOON,
  availabilityName,
  availabilityReads,
  bookingTermsLine,
  cardCountHasNoCap,
  cardCountQuestion,
  cardIsNeverCounted,
  isCardPickableStyle,
  type AvailabilityStyle,
} from '@/lib/availability-styles';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';
import { markReturnAsNext, returnMovesOn } from '@/lib/return-moves-on';
import { revealFold } from '@/lib/reveal-sweep';
import { GiftPickRow } from '@/app/_components/gift-pick';
import { CardShopOffers } from './card-shop-offers';
import { GIFT_SETNAYAN, coupleCardPackLine, giftPickOf, type GiftPick } from '@/lib/gift-pick';
import type { FreeByKind, ShopGiftPack } from '@/lib/shop-gifts';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';
import { cardCheckInputKey, EMPTY_CARD_CHECK_INPUT, readCardCheckInput, type CardCheckInput } from '@/lib/service-card-checks';
import {
  CardChecksSummary,
  FairNote,
  PhotoCheckNotes,
  ServiceMismatchNote,
  useCardChecks,
  type MakerCheckRules,
  type PhotoCheckAsk,
} from './card-checks';
import { SHEET_LABEL } from '@/app/_components/sheet-label';
import { NOT_THROUGH, notThroughAction, notThroughWith } from '@/lib/not-through';
import type { AddCoverageForCardResult } from '@/lib/vendor-coverage-write';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';
import { typedPesos } from '@/lib/read-pesos';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * THE SERVICE CARD MAKER — the simpler supplier dashboard, step 3 (2026-10-14)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Translates `prototypes/supplier_easy_dashboard_2026-10-14_fable.html`, moments "2 · Putting up a service" and
 * "2 · The service card · every field" (owner ✅ APPROVE 2026-10-14):
 *
 *   · the shipped card face (`ServiceCardFace`) ON TOP, painting itself from the live form;
 *   · ONE status line under it — "Hidden until: a cover photo · a price · what's included" — asked of the publish
 *     gate, never of a list of its own (`makerStatus` → `unmetPublishRequirements`);
 *   · the FIRST QUESTIONS only: What you offer · Name (written for you) · Photos (one cover is enough) · Price
 *     ("from") · What's included (one line is enough) · Schedule (its own / shares one);
 *   · EVERY other field (the 92 of the 2026-10-08 truth table) under "More settings", in folds that open with the
 *     defaults for this supplier type (`makerDefaultsFor`) — and nothing pre-filled that governs money;
 *   · ONE Create (owner 2026-10-08 Q3): live when the three are in, else saved "not shown yet" — and an existing
 *     card is the SAME screen with Save (Q2: its name editable).
 *
 * ── WHAT IS KEPT FROM THE CANVAS (Rule 0) ───────────────────────────────────
 * The one `<form action={commitVendorService}>` with the shipped field names; the shipped editors, mounted whole;
 * the kind list with the shop's own words first, every live trade searchable and a refused kind disabled with its
 * reason; the half-finished card kept on the device and OFFERED back; the name written for them; the couple-seeded
 * card whose price waits; the audience as a sibling form that saves in place.
 *
 * 🔴 WHY THE FIELDS LEFT THE SHEETS. Since 2026-09-07 (a1e6887ceb) every sheet portalled to `<body>` to escape a
 * transformed ancestor — and the photo, price, gift, what's-included, discount, crew and lead-time inputs lived in
 * those sheets. A portalled input is OUTSIDE the `<form>` in the DOM, so `new FormData(form)` never saw it: the
 * card never painted a price, Publish never opened, and a draft saved kind + name + coverage only. Measured in the
 * lab 2026-10-14 (controller-2026-10-12/supplier-easy-3/shots/before-portal-proof.png). Every field now lives in an
 * in-page fold (`Fold` keeps a shut fold's fields mounted), and a sheet carries only choices that write a hidden
 * input the form owns (the kind) or a form of its own (who it's for · delete).
 *
 * 🏷 A CARD IN A NEW CATEGORY ASKS ONCE (owner 2026-10-14). On Create, when the kind is not in the shop's coverage,
 * one question — "Add <kind> to what you do? Couples will find you there." Yes → `addCoverageForCard` (its own call;
 * the card's save never writes coverage), within the plan's family cap; over the cap the plan option is shown and the
 * card still saves. Not now → the card saves; its row says "not in what you do".
 */

type OtherCategory = { value: string; label: string };
/**
 * The kinds of service a shop can make a card for, in the SAME groups and with the SAME live taxonomy labels as My
 * Shop's picker — one list, drawn twice.
 */
export type CategoryChoice = OtherCategory & {
  /**
   * 'covered' — a family this shop already works in · 'open' — a new family its plan still has room for · 'locked'
   * — the save would refuse it. Decided by the same functions the save enforces (`lib/vendor-category-parents.ts`).
   */
  standing: 'covered' | 'open' | 'locked';
  /** Why it is refused, in the vendor's own words. Only on 'locked'. */
  why?: string;
  /** The branch a search-found TRADE sits under — small type beside the name (C1 2026-08-28). */
  hint?: string;
};
export type CategoryGroup = { key: string; label: string; options: CategoryChoice[] };
export type CoverageAudience = { eventTypes: string[]; faiths: string[] };

/** One schedule the card may book on (an active `vendor_schedule_pools` row). */
export type MakerSchedule = { id: string; name: string; perDay: number | null };

/** An existing card, opened in the maker (the edit sheet). */
export type MakerEditing = {
  serviceId: string;
  /** 🔀 The card as the server held it when this page was read (JSON); the save works its change out from it. */
  opened: string;
  /** 💳 The saved pay plan this card follows (`vendor_services.pay_plan_id`), or null = its own rows. */
  payPlanId?: string | null;
  isActive: boolean;
  /** The cover the card shows now — the face draws it while the key is unchanged. */
  coverUrl: string | null;
  coverKey: string | null;
  dailyCapacity: string;
  /** 🗓 The card's own Availability style (`vendor_services.availability_style`, step 3); null = Not set, as before. */
  availabilityStyle: AvailabilityStyle | null;
  /** 🗓 Made to order: "Order at least N days" (`vendor_services.order_lead_days`); '' = no rule. */
  orderLeadDays: string;
  /** 🛠 Made to order: "Usual preparation time" in days (`vendor_services.usual_prep_days`); '' = none. */
  usualPrepDays: string;
  branchId: string;
  schedule: ScheduleItemDraft[];
  addons: AddonDraft[];
  slots: VendorServiceTimeSlot[];
  /** The schedule the card books on now. */
  poolId: string | null;
  /** The retired free-text promise, shown read-only when the card still carries one. */
  legacyPromise: string | null;
};

type SheetKey = 'kind' | 'audience' | 'ask' | 'delete';

const line = 'var(--m-line)';
const paper = 'var(--m-paper)';
/**
 * 🔑 THE CARD FORM'S ID. Every card field is a DOM descendant of this <form> (in-page folds, never a sheet — a sheet
 * portals to <body>, see CanvasSheet); the thumb row's Create names it with `form=`. One maker per page.
 */
export const CARD_FORM_ID = 'card-maker-form';
/** The "More settings" fold's id — the first-open reveal finds it by this. */
const MORE_ANCHOR = 'maker-more-settings';
/**
 * 📐 THE ONE RHYTHM (makers prototype 7 Nov 2026 § 3): a label · its 48 px box · a quiet hint; a topic after the first
 * opens with a divider, never a box around the group. Frames only on what you press (the boxes).
 */
const SMALL = 'text-[12px] font-normal text-ink/50';
const HINT = 'mt-1.5 text-[12px] leading-snug text-ink/55';

// ════════════════════════════════════════════════════════════════════════════
// The maker
// ════════════════════════════════════════════════════════════════════════════

export function CanvasMaker({
  categoryValue,
  categoryLabel,
  categoryPath = null,
  kindPaths = {},
  otherCategories,
  coverages = [],
  vendorProfileId,
  claimToken = null,
  eventTypeOptions = [],
  faithOptions = [],
  coverageAudience = {},
  coverageAllowed = {},
  initial = null,
  categoryOptions = [],
  firstCardEver = false,
  coverageNames = [],
  shopName = '',
  tradeOptions = [],
  supplierType = 'other',
  folderOfKind = {},
  coverageAsk = {},
  planRoom = null,
  schedules = [],
  scheduleOfKind = {},
  branches = [],
  detailsSlot = null,
  detailsKind = null,
  recordSlot = null,
  portfolioSlot = null,
  portfolioLine = null,
  editing = null,
  bookedNow,
  deleteGate = null,
  editLock = null,
  errorLine = null,
  returnTo,
  quoteReturn = null,
  cardQueue = [],
  cardSpecialties = '',
  unread = [],
  giftPacks = null,
  giftFree = null,
  cancelHref,
  bookingsPerDate = null,
  availabilityOf = null,
  avTemplates = null,
  checkRules = null,
  photoCheck,
  library,
  hallsPicked = [],
}: {
  /**
   * 📐 A NEW card opened from Spaces' "Sell them joined" (floor plan read, owner 5 Dec 2026): the halls already picked,
   * checked by the page as this shop's own. Posted as `pool_ids`; the save links them through the ONE writer
   * (`linkServiceHalls`). Empty = no Uses row (every other way in is unchanged).
   */
  hallsPicked?: ReadonlyArray<{ poolId: string; name: string }>;
  /**
   * 📚 Card Maker HYBRID part 2 — the shop's saved pay plans, its other cards and Setnayan's starting What's
   * included for this service (`loadCardMakerLibrary`). Absent = none of the three is offered (a lab, an old caller).
   */
  library?: CardMakerLibrary;
  categoryValue: string;
  categoryLabel: string;
  /** 🗂 "Group › Category" of `categoryValue`, from the live taxonomy (`ctx.kindPath`) — the Services row's second line. */
  categoryPath?: string | null;
  /** 🗂 …and of the sheet's own-words kinds ("Common for …", your other cards), which sit outside the live groups. */
  kindPaths?: Record<string, string>;
  otherCategories: OtherCategory[];
  coverages?: { id: number; label: string }[];
  vendorProfileId: string;
  /** PR-C claim passthrough — identical contract to <ServiceWizard>. */
  claimToken?: string | null;
  /** Live `event_type_vocab`, for the audience sheet. Empty = section hidden. */
  eventTypeOptions?: AudienceOption[];
  /** FAITH_REGISTRY, for the audience sheet. */
  faithOptions?: AudienceOption[];
  /** coverage id → its CURRENT event_types / faiths, so the chips open truthful. */
  coverageAudience?: Record<number, CoverageAudience>;
  /** coverage id → the leaf's allowed event types (null = unrestricted) — the SAME set the server enforces. */
  coverageAllowed?: Record<number, string[] | null>;
  /**
   * "Start from one of your cards" (and an existing card's values on the edit sheet) — what the vendor AUTHORED,
   * read server-side (lib/vendor-card-copy.ts). `null` is a blank maker.
   */
  initial?: CanvasInitial | null;
  /**
   * The kind is a field on the card (owner 2026-08-28). `/services/new` hands in the whole list; a route that fixed
   * the kind passes none and the row shows the kind without a sheet.
   */
  categoryOptions?: CategoryGroup[];
  /** Has this shop never made a card? (Kept for the callers; the simpler maker asks nothing extra of a first card.) */
  firstCardEver?: boolean;
  /** What this shop calls the things it covers, in ITS OWN words. */
  coverageNames?: string[];
  /** Used only to write a first card name they can change. */
  shopName?: string;
  /** Every live trade, for the search band (C1 2026-08-28) — searched only once a supplier types. */
  tradeOptions?: TradeMatch[];
  /** The shop's type — "Common for a caterer" heads the kind sheet. */
  supplierType?: SupplierType;
  /** A coverage leaf's tier-1 family, for the defaults by supplier type. */
  folderOfKind?: Record<string, string>;
  /** 🏷 kinds that would add a leaf to "what you do" → the leaf's label (server-decided). */
  coverageAsk?: Record<string, { leaf: string; label: string }>;
  /** 🚪 The room left in the plan — a service without room is said when it is picked. `null` says nothing. */
  planRoom?: PlanRoom;
  /** The shop's schedules (active pools) the Schedule row may share. */
  schedules?: MakerSchedule[];
  /** category → the pool its cards book on today (the category pool), when one exists. */
  scheduleOfKind?: Record<string, string>;
  /** Branches (Enterprise). A lapsed one is listed `usable: false` so a card filed under it keeps naming it. */
  branches?: { id: string; label: string; usable?: boolean }[];
  /** The kind's chip details, server-rendered (`RefinementsEditor bare`) — inside this form, posting with it. */
  detailsSlot?: ReactNode;
  /** The kind `detailsSlot` was drawn for — shown only while the card is that kind. */
  detailsKind?: string | null;
  /** The card's collected record, server-rendered (`CardRecordSection`), on the edit sheet. */
  recordSlot?: ReactNode;
  /**
   * 🃏📸 What this card collected from its bookings (`CardPortfolioSection`, frames 72 · 74 · 75), server-rendered on
   * the edit sheet — ONLY while the record flag is on. Null → the fold says what it always said.
   */
  portfolioSlot?: ReactNode;
  /** The Portfolio fold's summary when `portfolioSlot` is drawn (`portfolioSummary`). */
  portfolioLine?: string | null;
  /** An existing card → the edit sheet: Save, the Live switch, delete and copy. */
  editing?: MakerEditing | null;
  /**
   * 🔒 How many bookings this card has (`readCardBookedCount`) — `null` = could not be read, `undefined` = not measured
   * (a new card, a lab). A booked or unread card says on its price row that a booking holds its agreed price
   * (`BOOKED_PRICE_STAYS_SUPPLIER`, DECISION_LOG 2026-11-10 "WHAT YOU BOOK IS YOUR PRICE").
   */
  bookedNow?: number | null;
  /**
   * 🔒 THE DELETE SHEET'S TWO FACES (owner 10 Nov on PR #7464): `refusal` set → this card has an open booking (each named
   * on its own line, `openBookingsRefusal`) and the sheet offers no Delete; else `lines` is the warning said BEFORE
   * anything is deleted (`deleteWarningLines`). Absent (labs, the new-card maker) → the old one-line sheet.
   */
  deleteGate?: { refusal: string | null; lines: readonly string[] } | null;
  /**
   * 🔒 A BOOKED CLIENT IS USING THIS CARD (owner 19 Nov 2026) — `locked` / `unread` → the card is shown read-only under
   * a 🔒 row (tap: the Problem, the Solution, the open bookings) and Save becomes the lock. `unread` is locked too, and
   * says it could not check. Absent / `free` → editable. The save refuses on its own (`refuseEditOfBookedCard`).
   */
  editLock?: CardEditLock | null;
  /** A refusal carried back on the address (`?error=`), said on the card. */
  errorLine?: string | null;
  /** This screen's own address — the save returns here with a refusal. */
  returnTo?: string;
  /**
   * ＋ OPENED FROM A QUOTE (owner 11 Nov 2026, "Make a new card" on the quote): where the quote is
   * (`lib/quote-card-return.ts`, already checked by the page), posted as `quote_return` (= `QUOTE_RETURN_FIELD`). A new
   * card's save returns there with the card.
   */
  quoteReturn?: string | null;
  /**
   * ➕ "MAKE N CARDS" (ruling 5820): the services still to make after this one (`lib/card-queue.ts`, already checked by
   * the page), posted as `card_queue` (= `CARD_QUEUE_FIELD`). A new card's save opens the next one's maker.
   */
  cardQueue?: readonly string[];
  /** 🏷 The queued services' specialties, already checked and encoded by the page (`encodeCardSpecialties`). */
  cardSpecialties?: string;
  /**
   * Parts of an existing card that could not be read. The save REPLACES these lists, so saving over an unread one
   * would erase it — Save waits, and the card says what could not be read (never "none").
   */
  unread?: string[];
  /** The giftable packs on the live catalogue, for the Gift dropdown — null = unread (only No gift · Setnayan gift). */
  giftPacks?: ShopGiftPack[] | null;
  /** What this shop can still offer of each gift kind — null = unread (packs listed as unreadable, never as empty). */
  giftFree?: FreeByKind | null;
  /** Where Cancel goes when there is nowhere of ours to go back to. Default: the Service cards tab (the cards' home); with
   *  a page of ours behind it, Cancel goes back there, in place (`ReturnInPlace`, screenshot fixes 2 Dec 2026). */
  cancelHref?: string;
  /**
   * A card's bookings per date, inside the plan (owner 2026-11-06 — Solo 1 · Pro 3 · Ultra 5, plus any bought "+1
   * booking per date"). `cap` bounds the field; `help` says the cap and the Ultra add-on. Null / null fields = no plan
   * cap (Free · Verified, not ruled yet).
   */
  bookingsPerDate?: { cap: number | null; help: string | null } | null;
  /**
   * 🗓 THE RECOMMENDED STYLE PER SERVICE (Availability plan step 3): `canonical_service_taxonomy.availability_style` for
   * every service an admin has set (Admin › Categories, step 2). A service not in it has no recommendation. `null` =
   * the read was refused — the Recommended row is then left out, never drawn as "Not set".
   */
  availabilityOf?: Record<string, AvailabilityStyle> | null;
  /** 🧩 The availability templates the shop installed from the Toolkit — "From a template" (null / absent = none offered). */
  avTemplates?: readonly AvTemplate[] | null;
  /**
   * 🃏 THE CARD CHECKS — FIX BEFORE CREATE (owner 2026-10-26): the claim words this shop may not use and the live
   * trades with their reviewed aliases (`loadMakerContext` → `lib/service-card-checks.server.ts`). Each problem shows on
   * its row and Create / Save waits; the save asks again. `null` = the page read nothing (the save still checks).
   */
  checkRules?: MakerCheckRules | null;
  /** The photo ask — omit it (the app's server action). Only `/dev/card-maker-lab` hands in a fixture one. */
  photoCheck?: PhotoCheckAsk;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const isEdit = editing !== null;
  /**
   * 🌱 A NEW CARD OPENS WITH ITS SERVICE'S BASICS (owner, 18 Nov: "make sure all services has basic inclusions. and
   * they are auto uploaded at the beginning"). Only a card that is NEW — not one being edited, and not one started
   * from another card or a couple's card (`initial`), whose own lines win. Read once, on mount: the lines become the
   * editor's starting rows and are then the supplier's to change; nothing is written until the card's save.
   */
  const [startLines] = useState(() => (initial === null && !isEdit ? startingInclusions(library?.includedTemplates) : []));
  /**
   * 🌱 …AND ON THE BARE ADD DOOR TOO (owner, 18 Nov: "pre-fill the bare Add door too"). There the service is picked ON
   * the card and no library is handed in, so the maker reads the picked service's templates itself (the supplier's
   * own browser client; no server action). The list is (re)filled only while it is UNTOUCHED — empty, or exactly the
   * last pre-fill — so switching the service swaps the basics, and anything typed or swiped away is never written
   * over. A late answer for an earlier pick is dropped.
   */
  const bareDoor = initial === null && !isEdit && library === undefined;
  const [doorTemplates, setDoorTemplates] = useState<IncludedTemplate[] | null | undefined>(undefined);
  const [inclSeed, setInclSeed] = useState<{ key: number; lines: { label: string }[] }>({ key: 0, lines: startLines });
  const lastSeedLabels = useRef<string[]>(startLines.map((l) => l.label));
  const doorRead = useRef(0);
  // The simpler maker asks a first card nothing extra (the old intro sheet retired with the guided pass).
  void firstCardEver;

  const [sheet, setSheet] = useState<SheetKey | null>(null);
  const [kindQuery, setKindQuery] = useState('');
  /** 🗂 The Services sheet's Group dropdown (HYBRID screen 6). Empty = the group of the picked service, else the first. */
  const [kindGroupKey, setKindGroupKey] = useState('');
  /**
   * 🔑 THE POSTED CATEGORY IS STATE, NOT THE PROP. It is one hidden input under its shipped name either way, so
   * `commitVendorService` cannot tell which screen chose it.
   */
  const allChoices = useMemo(
    () => categoryOptions.flatMap((g) => g.options),
    [categoryOptions],
  );
  const coveredChoices = useMemo(
    () => allChoices.filter((o) => o.standing === 'covered'),
    [allChoices],
  );
  /** The one sentence explaining every refused kind — once, not once per row. */
  const lockedWhy = useMemo(
    () => allChoices.find((o) => o.standing === 'locked' && o.why)?.why ?? null,
    [allChoices],
  );
  /**
   * The kinds ALWAYS on this screen — the "Common for …" band, drawn whatever is typed. A ranked trade with the same
   * key must not render twice. (Since 2026-11-04 the folds below hold every live trade, so they are not in this set —
   * that would empty the search band; instead a fold hides whatever the band is already showing: `rankedKeys`.)
   */
  const existingKindValues = useMemo(
    () => new Set(coveredChoices.map((o) => o.value)),
    [coveredChoices],
  );
  /** "Matches what you typed" — the live trades, ranked by the shared ranker; [] below the minimum query. */
  const rankedTrades = useMemo(
    () => rankTradeMatches(tradeOptions, kindQuery, existingKindValues),
    [tradeOptions, kindQuery, existingKindValues],
  );
  /** What the search band shows now — a fold below does not list it a second time. */
  const rankedKeys = useMemo(() => new Set(rankedTrades.map(({ key }) => key)), [rankedTrades]);
  /** C3 2026-08-28 — every live trade key the search band can return (what a resolved miss may teach). */
  const liveTradeKeySet = useMemo(() => new Set(tradeOptions.map((t) => t.key)), [tradeOptions]);
  /** Did ANY legacy kind's own label match the query? The SAME filter the list below draws with. */
  const anyLegacyLabelMatches = useMemo(() => {
    const q = kindQuery.trim().toLowerCase();
    return categoryOptions.some((g) =>
      g.options.some((o) => o.standing !== 'covered' && o.label.toLowerCase().includes(q)),
    );
  }, [categoryOptions, kindQuery]);
  /** THE ONE PLACE THAT DECIDES A MISS — imported, never re-derived. */
  const kindSearchMissed = useMemo(
    () =>
      isTradeSearchMiss({
        query: kindQuery,
        rankedTradeCount: rankedTrades.length,
        anyLegacyLabelMatches,
      }),
    [kindQuery, rankedTrades, anyLegacyLabelMatches],
  );
  /** The latest query that missed, held across a cleared box, dropped by a later query that found something. */
  const [lastMissedQuery, setLastMissedQuery] = useState<string | null>(null);
  useEffect(() => {
    const q = kindQuery.trim();
    if (kindSearchMissed) {
      setLastMissedQuery(q);
    } else if (q.length > 0) {
      setLastMissedQuery(null);
    }
  }, [kindQuery, kindSearchMissed]);
  /** Set only when the pending miss resolved into a live trade — posted as `collected_kind_phrase`. */
  const [collectPhrase, setCollectPhrase] = useState<string | null>(null);
  /** ⚡ A ONE-TRADE SHOP IS ASKED NOTHING — its one kind is pre-picked, and the row says where it came from. */
  const [category, setCategory] = useState(
    categoryValue || (coveredChoices.length === 1 ? (coveredChoices[0]?.value ?? '') : ''),
  );
  const categoryRef = useRef('');
  /** Once they touch the name, nothing writes it again. */
  const titleTouched = useRef(false);
  const canChooseKind = categoryOptions.length > 0 && !isEdit;
  useEffect(() => {
    categoryRef.current = category;
  }, [category]);
  useEffect(() => {
    if (!bareDoor || !category) return;
    const read = ++doorRead.current;
    void loadIncludedTemplatesForService(createBrowserSupabase(), canonicalServiceForVendorCategory(category)).then((templates) => {
      if (read !== doorRead.current) return;
      setDoorTemplates(templates);
      const form = formRef.current;
      const typed = form ? readCanvasFormSnapshot(new FormData(form)).inclusionLabels : [];
      if (!inclusionsUntouched(typed, lastSeedLabels.current)) return;
      const lines = startingInclusions(templates);
      lastSeedLabels.current = lines.map((l) => l.label);
      setInclSeed((cur) => ({ key: cur.key + 1, lines }));
    });
  }, [bareDoor, category]);

  /** THE ONE PLACE A KIND IS PICKED (C3 2026-08-28) — every row in the kind sheet routes through here. */
  const pickCategory = useCallback(
    (key: string) => {
      setCategory(key);
      setCollectPhrase(
        collectiblePhraseFor({ missedQuery: lastMissedQuery, pickedKey: key, liveTradeKeys: liveTradeKeySet }),
      );
      setLastMissedQuery(null);
    },
    [lastMissedQuery, liveTradeKeySet],
  );

  const keepKey = keepStorageKey(vendorProfileId);
  const [offeredKeep, setOfferedKeep] = useState<CanvasKeep | null>(null);
  const [keepDecided, setKeepDecided] = useState(false);

  /**
   * ═══ THE HALF-FINISHED CARD IS KEPT (owner 2026-08-28: *"add it"*) ════════
   * What was typed is held in this browser (never in our database) and OFFERED BACK on return — never restored
   * silently. An existing card and a copy are exempt: they asked for THAT card.
   */
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearKeep = useCallback(() => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    try {
      window.localStorage.removeItem(keepKey);
    } catch {
      /* storage can refuse outright; nothing here is worth an error for */
    }
  }, [keepKey]);

  useEffect(() => {
    if (initial !== null || isEdit) return;
    try {
      const found = readKeep(window.localStorage.getItem(keepKey), Date.now());
      if (found) setOfferedKeep(found);
    } catch {
      /* unreadable storage simply means nothing was kept */
    }
  }, [keepKey, initial, isEdit]);

  /** Hold what is on the form, a moment after typing stops. File pickers are skipped; their hidden keys are not. */
  useEffect(() => {
    const form = formRef.current;
    if (!form || isEdit) return;
    const hold = () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = setTimeout(() => {
        const fields: [string, string][] = [];
        for (const el of Array.from(form.elements)) {
          const node = el as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
          if (!node.name) continue;
          const type = (node as HTMLInputElement).type;
          if (type === 'file' || type === 'submit' || type === 'button') continue;
          if ((type === 'checkbox' || type === 'radio') && !(node as HTMLInputElement).checked)
            continue;
          fields.push([node.name, node.value]);
        }
        const raw = serializeKeep({
          v: KEEP_VERSION,
          at: Date.now(),
          category: categoryRef.current,
          fields,
        });
        if (!raw) return;
        try {
          window.localStorage.setItem(keepKey, raw);
        } catch {
          /* full or blocked storage must never break the maker */
        }
      }, 800);
    };
    form.addEventListener('input', hold);
    form.addEventListener('change', hold);
    return () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      form.removeEventListener('input', hold);
      form.removeEventListener('change', hold);
    };
  }, [keepKey, isEdit]);

  /**
   * Put a kept card back. React-owned fields (name, kind, coverage) go through state; everything inside the shipped
   * editors is uncontrolled, so its value goes on the node and an `input` event lets the face repaint.
   */
  const restoreKeep = useCallback((keep: CanvasKeep) => {
    const form = formRef.current;
    if (keep.category) {
      setCategory(keep.category);
    }
    for (const [name, value] of keep.fields) {
      if (name === 'title') setTitle(value);
      else if (name === 'coverage_id') setCoverageId(value);
      else if (name === 'category') continue;
      else if (form) {
        const node = form.elements.namedItem(name);
        const target = (
          node instanceof RadioNodeList ? node.item(0) : node
        ) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
        if (!target || !('value' in target)) continue;
        if (target instanceof HTMLInputElement && (target.type === 'checkbox' || target.type === 'radio')) {
          target.checked = true;
        } else {
          target.value = value;
        }
        target.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
    setKeepDecided(true);
  }, []);

  const activeCategoryLabel =
    categoryOptions
      .flatMap((g) => g.options)
      .find((o) => o.value === category)?.label ??
    (category === categoryValue ? categoryLabel : category);
  const specialtiesLine = category ? `Specialties for ${activeCategoryLabel} open on the card once it is created.` : 'Pick the service first.';
  /**
   * 🗂 THE SERVICES ROW'S SECOND LINE — "Group › Category" (HYBRID, 17 Nov). On the sheet's own list it is the live group
   * and the option's category; a route that fixed the service hands it in (`categoryPath`). Never typed.
   */
  const kindPath = useMemo(() => {
    for (const g of categoryOptions) {
      if (!g.key.startsWith('live-')) continue;
      const o = g.options.find((x) => x.value === category);
      if (o) return o.hint ? `${g.label} › ${o.hint}` : g.label;
    }
    if (kindPaths[category]) return kindPaths[category]!;
    return category === categoryValue ? (categoryPath ?? null) : null;
  }, [categoryOptions, category, categoryValue, categoryPath, kindPaths]);
  /** The Services sheet's "Something else" — each group with the kinds still to show (the same filter as before). */
  const restGroups = useMemo(() => {
    const q = kindQuery.trim().toLowerCase();
    return categoryOptions
      .map((group) => ({
        group,
        rest: group.options
          .filter((o) => o.standing !== 'covered' && !rankedKeys.has(o.value))
          .filter((o) => (q.length === 0 ? true : o.label.toLowerCase().includes(q))),
      }))
      .filter((g) => g.rest.length > 0);
  }, [categoryOptions, rankedKeys, kindQuery]);
  const shownKindGroup =
    restGroups.find((g) => g.group.key === kindGroupKey)?.group ??
    restGroups.find((g) => g.group.options.some((o) => o.value === category))?.group ??
    restGroups[0]?.group ??
    null;

  /* 🗓 THE CARD'S AVAILABILITY STYLE (plan step 3, owner "ok" 2026-11-19). A saved card keeps its own (null = Not set,
     behaves as today). A new card follows the service's recommended style until the supplier picks one. */
  const recommendedStyle: AvailabilityStyle | null = availabilityOf?.[category] ?? null;
  const [pickedStyle, setPickedStyle] = useState<AvailabilityStyle | null | undefined>(editing ? editing.availabilityStyle : undefined);
  const cardStyle: AvailabilityStyle | null =
    pickedStyle !== undefined ? pickedStyle : recommendedStyle && isCardPickableStyle(recommendedStyle) ? recommendedStyle : null;
  const storedPerDay = editing && editing.dailyCapacity.trim() !== '' ? Number(editing.dailyCapacity) : null;
  const storedLead = editing && editing.orderLeadDays.trim() !== '' ? Number(editing.orderLeadDays) : null;
  const storedPrep = editing && editing.usualPrepDays.trim() !== '' ? Number(editing.usualPrepDays) : null;
  const [perDay, setPerDay] = useState<number | null>(storedPerDay ?? (editing ? null : 1));
  const [leadDays, setLeadDays] = useState<number | null>(storedLead);
  /** 🧩 The Toolkit template picked on this card ("From a template"); its numbers start the rows below. null = make your own. */
  const [fromTemplate, setFromTemplate] = useState<AvTemplate | null>(null);
  const pickTemplate = (t: AvTemplate | null) => {
    setFromTemplate(t);
    if (!t) return;
    setPickedStyle(t.style);
    if (t.leadDays != null) setLeadDays(t.leadDays);
    if (t.perDay != null) setPerDay(t.perDay);
  };

  /** ✍ THE NAME IS WRITTEN FOR THEM — only on a maker they have not typed into, never over an existing name. */
  useEffect(() => {
    if (titleTouched.current) return;
    if (initial !== null || isEdit) return;
    if (!category || !activeCategoryLabel) return;
    setTitle(shopName ? `${activeCategoryLabel} by ${shopName}`.slice(0, 80) : activeCategoryLabel);
  }, [category, activeCategoryLabel, shopName, initial, isEdit]);

  /** "Comes with" bundles the shop's OTHER cards — never the kind this card is. */
  const otherCategoriesShown = useMemo(
    () => otherCategories.filter((c) => c.value !== category),
    [otherCategories, category],
  );
  const [title, setTitle] = useState(initial?.title ?? '');
  /** What the Name row's open field holds while it is typed — the face and the head follow it; `null` once kept. */
  const [typingTitle, setTypingTitle] = useState<string | null>(null);
  useEffect(() => setTypingTitle(null), [title]);
  const shownTitle = typingTitle ?? title;
  /**
   * 🎁 THE CARD'S ONE GIFT — No gift · Setnayan gift · one of the shop's own packs (owner 7 Nov 2026: the shipped
   * Setnayan-gift switch becomes one Gift dropdown that also offers the shop's gifts). The Setnayan gift is still the
   * supplier's yes/no (owner 2026-09-09) and still posts `on` / `off` every time — an unchecked box would be
   * indistinguishable from "never asked".
   *
   * ⚖ NOT PRE-FILLED. A new card starts with No gift: the shipped gift is added to the supplier's lock bill (≤ 40% of
   * the booking fee), and a pack leaves the shop's own stock — neither is chosen for them.
   */
  const [giftPick, setGiftPick] = useState<GiftPick>(() =>
    giftPickOf({ includes_setnayan_gift: initial?.includesSetnayanGift ?? false, gift_pack_code: initial?.giftPackCode ?? null }),
  );
  const [snap, setSnap] = useState<CanvasFormSnapshot>(EMPTY_CANVAS_SNAPSHOT);
  /**
   * 👻 THE FIRST PAINT IS NOT A READ (supplier walk on live, 24 Nov 2026): `snap` is read off the live form, which only
   * exists after hydration — so the server render and the first paint said "Photos 0 of 5 · still missing: a cover
   * photo · a price · what's included" on a COMPLETE card, then corrected 1–2 s later. Until the first read lands the
   * photo count and the status line draw a skeleton, never the empty snapshot as if it were the card.
   * 🔒 lib/card-editor-first-paint-is-honest.test.ts
   */
  const [snapRead, setSnapRead] = useState(false);
  // New photos stop at 5; a card opened with 6 keeps 6 (Decided Q5) — the SAME rule the gallery counts by, fixed at open.
  const [photoLimit] = useState(() =>
    cardPhotoLimit(cardPhotoOrder(editing?.coverKey ?? initial?.coverPhotoR2Key ?? null, initial?.showcasePhotoR2Keys).length),
  );
  /** What the Extras and Exact time slots pills say, read off the LIVE form — a new card has no saved rows to count. */
  const [liveCounts, setLiveCounts] = useState<{ extras: number; slots: number }>({ extras: editing?.addons.length ?? 0, slots: editing?.slots.length ?? 0 });
  const savedSlots = useRef(editing?.slots.length ?? 0);
  const [face, setFace] = useState<Snapshot | null>(null);
  /** 🃏 What the card checks read off the form — the same live read, its own key. */
  const [checkInput, setCheckInput] = useState<CardCheckInput>(EMPTY_CARD_CHECK_INPUT);
  const [clipSeconds, setClipSeconds] = useState<number | null>(null);
  const onClipDurationSeconds = useCallback((s: number | null) => setClipSeconds(s), []);

  // Which coverage this card sits in — one hidden input on the card form, picked in "Who it is for".
  const [coverageId, setCoverageId] = useState<string>(initial?.coverageId ?? '');
  const selectedCoverage = coverageId ? Number(coverageId) : null;

  const [events, setEvents] = useState<string[]>([]);
  const [faiths, setFaiths] = useState<string[]>([]);
  // Re-seed the audience when the card moves to another coverage — never coverage A's audience under coverage B.
  const seededFor = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    if (seededFor.current === selectedCoverage) return;
    seededFor.current = selectedCoverage;
    const next =
      selectedCoverage != null
        ? (coverageAudience[selectedCoverage] ?? { eventTypes: [], faiths: [] })
        : { eventTypes: [], faiths: [] };
    setEvents(next.eventTypes);
    setFaiths(next.faiths);
  }, [selectedCoverage, coverageAudience]);

  const selectedAllowed =
    selectedCoverage != null ? (coverageAllowed[selectedCoverage] ?? null) : null;
  const audienceOptions = useMemo(
    () => allowedEventOptions(eventTypeOptions, selectedAllowed),
    [eventTypeOptions, selectedAllowed],
  );
  const droppedKeys = useMemo(
    () =>
      selectedCoverage != null
        ? droppedEventTypes(
            (coverageAudience[selectedCoverage] ?? { eventTypes: [] }).eventTypes,
            selectedAllowed,
          )
        : [],
    [selectedCoverage, coverageAudience, selectedAllowed],
  );
  const eventTypeLabel = useMemo(() => {
    const m = new Map(eventTypeOptions.map((e) => [e.key, e.label]));
    return (k: string) => m.get(k) ?? k;
  }, [eventTypeOptions]);

  /**
   * SAVING "WHO IT’S FOR" MUST NOT COST THE VENDOR THE CARD. It lands on `vendor_coverages` — a sibling form posting
   * `updateCoverageServesInPlace`, which reports here instead of navigating away.
   */
  const [audienceState, saveAudience] = useActionState<CoverageServesResult, FormData>(
    // 📶 A save whose request never arrived says so under "Save who it's for" (its own refusal line), never the error page.
    notThroughAction(updateCoverageServesInPlace, { ok: false, message: NOT_THROUGH, savedKey: null }),
    { ok: false, message: null, savedKey: null },
  );
  const audienceSaved =
    audienceState.savedKey !== null &&
    audienceState.savedKey === coverageServesKey(coverageId, events, faiths);

  // ★ Customization ships behind the SAME flag as the wizard. It is CREATE-ONLY in the save (one run mints one
  // package), so the edit sheet never mounts it — a second mount would mint a second package.
  const customizationEnabled = packageAuthoringEnabled();
  const copiedOptionsLine = !initial
    ? ''
    : initial.customization.status === 'copied'
      ? `Its ${initial.customization.items.length === 1 ? 'option' : `${initial.customization.items.length} options`} under What’s included came across too — check them before you save.`
      : initial.customization.status === 'unreadable'
        ? 'We couldn’t read the options on that card just now, so none came across.'
        : 'No options are linked to that card, so none came across.';

  /**
   * THE LIVE READ — the face must move while the vendor types. `click` is read a tick later (controlled hidden
   * inputs commit after the handler); a poll covers the editors that write hidden inputs with no DOM event; an
   * unchanged tick costs one FormData read and no render.
   */
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    let lastKey = '';
    let lastFace = '';
    let lastChecks = '';
    let deferred: ReturnType<typeof setTimeout> | null = null;
    const read = () => {
      try {
        const fd = new FormData(form);
        const next = readCanvasFormSnapshot(fd);
        const key = canvasSnapshotKey(next);
        if (key !== lastKey) {
          lastKey = key;
          setSnap(next);
        }
        setSnapRead(true);
        const f = readSnapshot(fd);
        const fk = JSON.stringify(f);
        if (fk !== lastFace) {
          lastFace = fk;
          setFace(f);
        }
        const named = (field: string) => fd.getAll(field).filter((v) => String(v).trim() !== '').length;
        const extras = named('addon_label');
        const slots = Math.max(0, savedSlots.current - fd.getAll('remove_slot_id').length) + named('new_slot_label');
        setLiveCounts((cur) => (cur.extras === extras && cur.slots === slots ? cur : { extras, slots }));
        const c = readCardCheckInput(fd);
        const ck = cardCheckInputKey(c);
        if (ck !== lastChecks) {
          lastChecks = ck;
          setCheckInput(c);
        }
      } catch {
        /* a mid-render read must never break the form */
      }
    };
    const readAfterCommit = () => {
      if (deferred) clearTimeout(deferred);
      deferred = setTimeout(read, 0);
    };
    read();
    // 🪤 EVERY live read waits a tick (supplier batch walk, 2026-10-15 — W1). This listener sits on the <form>, which
    // the event reaches BEFORE React's root listener: a synchronous setSnap/setFace there re-rendered the controlled
    // Name (`value={title}`) back to its old value before its onChange ran, so React saw no change and every keystroke
    // in Name was lost (both engines). Reading after the commit lets React take the keystroke first.
    form.addEventListener('input', readAfterCommit);
    form.addEventListener('change', readAfterCommit);
    form.addEventListener('click', readAfterCommit);
    const tick = setInterval(read, 400);
    return () => {
      form.removeEventListener('input', readAfterCommit);
      form.removeEventListener('change', readAfterCommit);
      form.removeEventListener('click', readAfterCommit);
      if (deferred) clearTimeout(deferred);
      clearInterval(tick);
    };
  }, []);

  const audienceLabel = useMemo(() => {
    const byKey = new Map(eventTypeOptions.map((e) => [e.key, e.label]));
    const evs = events.map((k) => byKey.get(k) ?? k);
    const faithByKey = new Map(faithOptions.map((f) => [f.key, f.label]));
    const fa =
      faiths.length === 0 ? 'any faith' : faiths.map((k) => faithByKey.get(k) ?? k).join(', ');
    if (evs.length === 0) return 'Pick the events this card is found under';
    return `${evs.slice(0, 3).join(' · ')}${evs.length > 3 ? ` +${evs.length - 3}` : ''} · ${fa}`;
  }, [events, faiths, eventTypeOptions, faithOptions]);

  /**
   * 🔒 ON A COUPLE-SEEDED CARD THE PRICE BOX WAITS (owner 2026-10-07 / ruled 2026-10-10): a supplier who joined
   * through a couple's link fills in their photo and what's included BEFORE they set the price. The recorded price
   * still posts and still shows; only the box that edits it waits.
   */
  const priceFacts = { hasCover: snap.hasCover, hasInclusions: inclusionsAreSet(snap.inclusionLabels) };
  /** 💳 The card's typed "from" price in pesos (Fixed) — a peso reservation fee may not be more. Read after each tick. */
  const [livePricePhp, setLivePricePhp] = useState<number | null>(null);
  useEffect(() => {
    const v = formRef.current ? new FormData(formRef.current).get('starting_price_php') : null;
    const n = typeof v === 'string' && v.trim() !== '' ? typedPesos(v) : Number.NaN;
    setLivePricePhp(Number.isFinite(n) && n > 0 ? n : null);
  }, [snap]);
  const priceWaits = priceWaitsFor({ fromCoupleLink: Boolean(claimToken), ...priceFacts });

  // ── The supplier type this card is for, and the defaults it opens with ────
  const kindType: SupplierType = category
    ? supplierTypeForKind(category, folderOfKind[category] ?? null)
    : supplierType;
  const defaults = makerDefaultsFor(kindType, category);
  const [basis, setBasis] = useState<Basis>(
    initial?.pricing.pricing_basis ?? makerDefaultsFor(
      categoryValue ? supplierTypeForKind(categoryValue, folderOfKind[categoryValue] ?? null) : supplierType,
      categoryValue,
    ).pricingBasis,
  );
  /* 📦 CARD MAKER PART 7: "Custom" is a per-unit card that names what it charges per (unit_word). One basis column, so
     the dropdown's fifth choice is this flag beside it. */
  const [customUnit, setCustomUnit] = useState(Boolean(initial?.pricing.unit_word));
  // A new card follows its kind's default basis until they pick one themselves, or type a price: each basis has its own
  // price box, so another service picked then would take the typed price away.
  const basisTouched = useRef(initial !== null || isEdit);
  useEffect(() => {
    if (basisTouched.current || !category) return;
    if (formRef.current && readCanvasFormSnapshot(new FormData(formRef.current)).hasPrice) return;
    setBasis(defaults.pricingBasis);
  }, [category, defaults.pricingBasis]);

  // ── The status line and the one Create ───────────────────────────────────
  const facts = { hasPrice: snap.hasPrice, hasCover: snap.hasCover, hasInclusions: inclusionsAreSet(snap.inclusionLabels) };
  const [liveOn, setLiveOn] = useState(editing?.isActive ?? false);
  const gateOpen = canPublishService(facts);
  const status = makerStatus(
    { ...facts, hasKind: category.length > 0 },
    { editing: isEdit, live: isEdit ? liveOn : undefined },
  );
  /** Create: live when the gate is met, else saved "not shown yet" (Q3). Save: what the Live switch says. */
  const publishValue = isEdit ? (liveOn ? 'true' : 'false') : gateOpen ? 'true' : 'false';
  // A card that is NOT live cannot be switched on while the gate is unmet — the switch waits, the line says why.
  const liveSwitchWaits = isEdit && !editing?.isActive && !gateOpen && !liveOn;

  // ── Schedule row ─────────────────────────────────────────────────────────
  const kindPool = category ? (scheduleOfKind[category] ?? null) : null;
  const scheduleNow = isEdit ? (editing?.poolId ?? kindPool ?? 'own') : (kindPool ?? 'own');
  const [scheduleChoice, setScheduleChoice] = useState<string>(scheduleNow);
  useEffect(() => {
    if (!isEdit) setScheduleChoice(kindPool ?? 'own');
  }, [kindPool, isEdit]);
  const scheduleOptions = [
    { key: 'own', label: 'Its own schedule' },
    ...schedules.map((s) => ({ key: s.id, label: `${s.name} schedule` })),
  ];
  const sharedSchedule = schedules.find((s) => s.id === scheduleChoice) ?? null;
  // RW-67 (walk 13 Nov 2026): the schedule's own "N a day" is said ONCE — on the daily field below, as the number that
  // holds — not here as a third number beside the card's limit and the plan's.
  const scheduleLine = sharedSchedule ? `Shares ${sharedSchedule.name}` : 'Its own';

  // ── 🏷 the one question ───────────────────────────────────────────────────
  /** 🚪 The plan has no room for this service: said under it, and the question below is not asked (a "yes" could not work). */
  const noRoom = !isEdit && category !== '' && needsBiggerPlan(planRoom, category);
  const ask = !isEdit && !noRoom && category ? (coverageAsk[category] ?? null) : null;
  const [askAnswered, setAskAnswered] = useState<string | null>(null); // the kind it was answered for
  const [askResult, setAskResult] = useState<
    | null
    | { tone: 'ok'; text: string }
    | { tone: 'plan'; text: string }
    | { tone: 'bad'; text: string }
  >(null);
  const [asking, startAsking] = useTransition();
  const [submitNext, setSubmitNext] = useState(false);
  useEffect(() => {
    if (!submitNext) return;
    setSubmitNext(false);
    formRef.current?.requestSubmit();
  }, [submitNext]);
  const answerAsk = (answer: 'yes' | 'no') => {
    if (!ask) return;
    if (answer === 'no') {
      setAskAnswered(category);
      setSheet(null);
      setSubmitNext(true);
      return;
    }
    startAsking(async () => {
      const res = await addCoverageForCard(category).catch(notThroughWith<AddCoverageForCardResult>({ status: 'error', message: NOT_THROUGH }));
      if (res.status === 'added' || res.status === 'already') {
        if (res.status === 'added' && res.coverageId != null) setCoverageId(String(res.coverageId));
        setAskAnswered(category);
        setAskResult({ tone: 'ok', text: `Added · clients will find you under ${ask.label}` });
        setSheet(null);
        setSubmitNext(true);
      } else if (res.status === 'over_cap') {
        setAskAnswered(category);
        setAskResult({ tone: 'plan', text: `${res.why} ${ask.label} needs a bigger plan. What you typed stays.` });
      } else {
        setAskAnswered(category);
        setAskResult({ tone: 'bad', text: `${res.message} Your card still saves.` });
      }
    });
  };

  const [pending, setPending] = useState(false);
  // A card that is LIVE keeps its price (the gate's own rule for a live card) — Save waits while it is blank.
  const liveNeedsPrice = snapRead && isEdit && liveOn && editing?.isActive === true && !snap.hasPrice;
  /**
   * 🃏 FIX BEFORE CREATE (owner 2026-10-26) — claim words · the card matches its service · one photo = one service
   * card. Each open problem is drawn on its row; Create (Save on an edit) waits until none is left. ./card-checks.tsx
   */
  const checks = useCardChecks({
    rules: checkRules,
    input: checkInput,
    category,
    categoryLabel: activeCategoryLabel,
    serviceId: editing?.serviceId ?? null,
    ask: photoCheck,
  });
  const moveTrade = checks.mismatch ? (tradeOptions.find((t) => t.key === checks.mismatch?.says.key) ?? null) : null;
  /** 🔒 Read-only while a booked client is using the card — or while that could not be checked (fails closed). */
  const editLocked = !!editLock && editLock.state !== 'free';
  // ‹ "Tell us what you do" opens IN PLACE inside the maker's layer (final check B9): the sheet closes, the maker stays
  // as it is under the steps. Outside a `TellUsHost` the link simply goes to its address (which forwards here).
  const tellUs = useTellUs();
  const tellUsInPlace = (e: React.MouseEvent) => {
    if (!tellUs) return;
    e.preventDefault();
    setSheet(null);
    tellUs.open();
  };
  const [lockOpen, setLockOpen] = useState(false);
  const saveBlocked = unread.length > 0 || liveNeedsPrice || checks.open > 0;
  /**
   * 🎞 THE FIRST OPEN OF "MORE SETTINGS" SHOWS WHAT IS INSIDE (owner 2026-11-04: "when i opened more settings. we want
   * to scroll so the see all animating then return back to the first one which is price") — down to the last row, then
   * back with "Price · more" right under the head. Once per visit; a touch stops it; none under reduce motion.
   * lib/reveal-sweep.ts
   */
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRevealed = useRef(false);
  const stopReveal = useRef<(() => void) | null>(null);
  const onMoreOpenChange = useCallback((next: boolean) => {
    setMoreOpen(next);
    if (!next) {
      stopReveal.current?.();
      return;
    }
    if (moreRevealed.current) return;
    moreRevealed.current = true;
    const fold = document.getElementById(MORE_ANCHOR);
    if (!fold) return;
    const lastRow = () => {
      const rows = fold.querySelectorAll<HTMLElement>('[data-maker-more] > [data-fold]');
      return rows[rows.length - 1] ?? null;
    };
    // 140 px: the thumb row (Preview · Create) that floats over the bottom of the screen.
    stopReveal.current = revealFold(fold, lastRow, { bottomInset: 140 });
  }, []);
  useEffect(() => () => stopReveal.current?.(), []);
  // Every one-line field's Return key reads "next" on a phone (set at the form, so the shared editors get it too).
  useEffect(() => {
    markReturnAsNext(formRef.current);
  });
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    // 🔒 A booked client is using the card: no submit at all — the tap explains (the server refuses it too).
    if (editLocked) {
      e.preventDefault();
      setLockOpen(true);
      return;
    }
    if (saveBlocked) {
      e.preventDefault();
      return;
    }
    if (!category) {
      e.preventDefault();
      setSheet('kind');
      return;
    }
    // ✅ WHAT'S INCLUDED NEEDS AT LEAST ONE LINE (makers prototype 7 Nov 2026 § 3): Save says so under the field instead
    // of saving a card that can never be shown. Read from the form itself — the live snapshot can trail by a tick.
    if (!inclusionsAreSet(readCanvasFormSnapshot(new FormData(e.currentTarget)).inclusionLabels)) {
      e.preventDefault();
      setIncMissing(true);
      e.currentTarget.querySelector('[data-maker-row="included"]')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (ask && askAnswered !== category) {
      e.preventDefault();
      setAskResult(null);
      setSheet('ask');
      return;
    }
    // The device's copy goes only with a card that is really sent; one that is refused or lost is held again (`onHeldBack`).
    if (!isEdit) clearKeep();
  };

  const typeWord = SUPPLIER_TYPE_WORD[supplierType];
  const fillWord = SUPPLIER_TYPE_WORD[kindType];

  // ── The one page of fields (makers prototype 7 Nov 2026 § 3) ──────────────
  const [aboutOpen, setAboutOpen] = useState(false);
  /** 🧰 The phone's "See it as couples do" — shut by default, so the short form has the screen (cut 3). */
  const [peekOpen, setPeekOpen] = useState(false);
  const [incMissing, setIncMissing] = useState(false);
  /** The basis dropdown, its hint under it — the shipped words (`PRICING_BASIS_OPTIONS`), the maker's labels. */
  const basisOptions = [
    ...PRICING_BASIS_OPTIONS.map((o) => ({
      key: o.key as string,
      label: o.key === 'fixed' ? 'One price' : o.key === 'per_pax' ? (category === 'crew_meals' ? 'Per meal' : 'Per guest') : o.label,
      hint: o.hint,
    })),
    /* 📦 Part 7, the drawing's fifth: "Custom · Name your own". */
    { key: 'custom', label: 'Custom', hint: 'Name your own (per table, per set)' },
  ];
  const basisKey = basis === 'per_unit' && customUnit ? 'custom' : basis;
  const cancelTo = cancelHref ?? '/vendor-dashboard/services';
  /** "Start another from this" for the edit lock's way out — the fold's row is inert while the card is locked. */
  const copyHref = editing ? `/vendor-dashboard/services/new/${category}?from=${editing.serviceId}` : null;
  /** What the couple reads for a shop pack on this card — never a count (lib/gift-pick.ts). */
  const packLine = giftPick && giftPick !== GIFT_SETNAYAN ? coupleCardPackLine(giftPick, shopName) : null;
  const faceName = shownTitle.trim() || activeCategoryLabel || 'Your service';
  const cardFace = face ? (
    <ServiceCardFace
      snap={{ ...face, name: faceName }}
      leafPathLabel={activeCategoryLabel ? `${activeCategoryLabel}${shopName ? ` · ${shopName}` : ''}` : 'Pick what you offer'}
      coverUrl={editing && snap.hasCover && editing.coverKey && currentCoverKey(formRef.current) === editing.coverKey ? editing.coverUrl : null}
      packLine={packLine}
    />
  ) : (
    <div aria-hidden className="sn-frame h-[138px]" />
  );

  return (
    <div className="sn-canvas space-y-4 pb-28" data-card-maker={isEdit ? 'edit' : 'new'}>
      {unread.length > 0 ? (
        <p
          role="alert"
          data-maker-unread=""
          className="flex items-center gap-2 rounded-2xl px-3.5 py-2 text-[14px] leading-snug"
          style={{ background: 'color-mix(in srgb, rgb(var(--color-danger)) 10%, transparent)', color: 'rgb(var(--color-danger))' }}
        >
          <span className="min-w-0 flex-1">Couldn’t load {unread.join(' · ')} — Save waits so nothing is lost.</span>
          <a href={returnTo ?? ''} className="sn-press inline-flex min-h-11 flex-none items-center px-1.5 font-bold underline underline-offset-2">Retry</a>
        </p>
      ) : null}
      {errorLine ? (
        <p
          role="alert"
          data-maker-error=""
          className="whitespace-pre-line rounded-2xl px-3.5 py-3 text-[14px] leading-snug"
          style={{ background: 'color-mix(in srgb, rgb(var(--color-danger)) 10%, transparent)', color: 'rgb(var(--color-danger))' }}
        >
          {errorLine}
        </p>
      ) : null}

      {/* ── 🔒 A BOOKED CLIENT IS USING THIS CARD — the card stays readable; the row says why it cannot change. ── */}
      {editLocked && editLock ? (
        <MakerRow
          icon={<Lock aria-hidden className="h-5 w-5" strokeWidth={1.75} />}
          title={`${CARD_IN_USE_LOCK.name} 🔒`}
          line={editLock.state === 'unread' ? CARD_EDIT_UNREAD : CARD_IN_USE_LOCK.problem}
          right={<ChevronRight aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={2} />}
          onPress={() => setLockOpen(true)}
          label={`${CARD_IN_USE_LOCK.name} — why, and what you can do`}
          data="edit-lock"
        />
      ) : null}
      {lockOpen && editLock && editLock.state !== 'free' ? (
        <LockExplainer
          lock={CARD_IN_USE_LOCK}
          need={{
            kind: 'bookings',
            progress:
              editLock.state === 'unread'
                ? 'Couldn’t check this card’s bookings — open it again in a moment'
                : `Still open · ${openBookingLines(editLock.open).join(' · ')}`,
            way: copyHref ? { label: 'Start another from this', href: copyHref } : null,
          }}
          onClose={() => setLockOpen(false)}
        />
      ) : null}

      {/* ── YOU LEFT A CARD HERE — offered, never restored behind their back. ── */}
      {offeredKeep && !keepDecided ? (
        <MakerRow
          icon={<Clock aria-hidden className="h-5 w-5" strokeWidth={1.75} />}
          title="Picked up where you left off?"
          line={`A card you started ${keepAgeLabel(offeredKeep.at, Date.now())} · only on this device`}
          right={
            <span className="flex items-center gap-1.5">
              <ActionButton tone="neutral" icon={X} label="Fresh" onClick={() => { clearKeep(); setOfferedKeep(null); setKeepDecided(true); }} />
              <ActionButton tone="brand" icon={Check} label="Pick up" onClick={() => restoreKeep(offeredKeep)} />
            </span>
          }
          data="keep"
        />
      ) : null}


      {/* ── STARTED FROM ANOTHER CARD — said before anything is pressed. ── */}
      {initial && !isEdit ? (
        <div className="space-y-1 text-[14px] leading-snug text-ink/70" data-maker-copied="">
          <p>
            Started from <b className="text-ink">{initial.sourceTitle ?? 'one of your cards'}</b> — a new card; that one
            keeps its bookings.
          </p>
          <InfoTip label="Its discounts, terms and other settings came across too." labelAs="p" align="start">
            They are on the card once it is made.
          </InfoTip>
          {customizationEnabled ? (
            <p>{copiedOptionsLine}</p>
          ) : null}
        </div>
      ) : null}

      {/* 🗂 CARD MAKER HYBRID (17 Nov, REMOVES 2 · 3): the pinned "What you offer" pill row and its "From your shop ·
          change" line are gone — the service is the "Services" row of the first framed group, inside the card's form. */}

      {/* ═══ AS COUPLES SEE IT, PINNED (Build 3 Lane E items 8–9; owner ✅ 9 Nov: "the service maker's 👁 preview button
          goes; the card preview is always pinned at the top"). On a phone the card sits under the pinned row and stays
          on screen while the fields scroll under it, redrawing as you type. It IS the card a host sees in Suppliers ›
          Find — `ServiceCardFace`, the one face `supplier-sheet.tsx` renders; never a second drawing. ═══ */}
      {/* 🧰 BEHIND ONE TAP ON A PHONE (owner-approved 2026-11-14, cut 3 — it supersedes the 9 Nov "always pinned"): pinned,
          the card left a ~60 px window for the fields at 390. "See it as couples do" opens the same face, live, in place. */}
      <div className="-mx-4 border-b px-4 pb-2 pt-1 tab:hidden" style={{ borderColor: line }} data-maker-card-peek={peekOpen ? 'open' : 'shut'}>
        <button
          type="button"
          aria-expanded={peekOpen}
          onClick={() => setPeekOpen((o) => !o)}
          className="sn-press flex min-h-11 w-full items-center justify-between gap-2 text-left"
          data-maker-see-as-couples=""
        >
          <span className="text-[14px] font-semibold text-ink">See it as clients do</span>
          <span className="text-[12px] text-ink/50">{peekOpen ? 'Hide' : 'updates as you type'}</span>
        </button>
        {peekOpen ? <div className="pb-1">{cardFace}</div> : null}
      </div>

      {/* ═══ THE SURFACE | AS COUPLES SEE IT — split evenly from 701 up; on a phone the card is pinned above ═══ */}
      <div className="tab:grid tab:grid-cols-2 tab:items-start tab:gap-8" data-maker-split="">
        {/* noValidate: some fields sit in SHUT folds (inert). A browser that refuses a submit over a field it cannot
            show focuses nothing and says nothing — the press just does nothing. commitVendorService re-validates
            every field and says why (carried from the live card-fields fix, #6534). */}
        <NotThroughForm
          id={CARD_FORM_ID}
          ref={formRef}
          action={commitVendorService}
          saidAbout={category}
          onSubmit={onSubmit}
          onHeldBack={() => formRef.current?.dispatchEvent(new Event('input'))}
          // ⏎ RETURN NEVER SAVES THE CARD (owner 2026-11-04, "after i placed the price, it finished") — it moves to the
          // next field. Create / Save is the only way to save. lib/return-moves-on.ts
          onKeyDown={returnMovesOn}
          noValidate
          className="min-w-0"
          data-card-form=""
          // 🔒 Read-only while a booked client is using it: nothing in the card can be changed or focused.
          inert={editLocked || undefined}
          data-card-edit-lock={editLock?.state ?? 'free'}
        >
            {/* 🔒 A booked card: every row in it reads as plain words, no pencil (final check B7). */}
            <FormRowsReadOnly.Provider value={editLocked}>
          <PendingWatch onChange={setPending} />
          <input type="hidden" name="category" value={category} />
          {/* C3 2026-08-28 — set only when the current kind resolved a genuine search miss. */}
          <input type="hidden" name="collected_kind_phrase" value={collectPhrase ?? ''} />
          {claimToken ? <input type="hidden" name="claim_token" value={claimToken} /> : null}
          <input type="hidden" name="coverage_id" value={coverageId} />
          {editing ? <input type="hidden" name="vendor_service_id" value={editing.serviceId} /> : null}
          {editing ? <CardStart opened={editing.opened} formRef={formRef} /> : null}
          <input type="hidden" name="publish" value={publishValue} />
          {/* 🎁 THE GIFT ROW posts the card's ONE gift as its two columns: the Setnayan gift's on/off (always posted —
              an absent box would be indistinguishable from "never asked") and the shop pack; `gift_pack_present` =
              this screen drew the row, so the save may clear a pack (lib/gift-pick.ts). */}
          <input type="hidden" name="includes_setnayan_gift" value={giftPick === GIFT_SETNAYAN ? 'on' : 'off'} />
          <input type="hidden" name="gift_pack_present" value="1" />
          <input type="hidden" name="gift_pack_code" value={giftPick && giftPick !== GIFT_SETNAYAN ? giftPick : ''} />
          <input type="hidden" name="schedule_choice" value={scheduleChoice === scheduleNow ? '' : scheduleChoice} />
          {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
          {quoteReturn ? <input type="hidden" name="quote_return" value={quoteReturn} /> : null}
          {cardQueue.length > 0 ? <input type="hidden" name="card_queue" value={cardQueue.join(',')} /> : null}
          {cardQueue.length > 0 && cardSpecialties ? <input type="hidden" name="card_specialties" value={cardSpecialties} /> : null}

          {/* ═══ 🗂 CARD MAKER HYBRID — THE FIRST PAGE IN FRAMED WHITE GROUPS (owner-approved 17 Nov; specs
              `prototypes/service_card_maker_HYBRID_2026-11-17_fable.html` @ a2542b3, "Proposed · hybrid", and its map).
              A REPOSITION ONLY: every field keeps its shipped name, read and save. Services · Name → Photos → the status
              line → Price → What's included → How clients book; then More settings opens in place, its folds
              now framed groups. Hairlines between rows give way to the frames (REMOVES 8). ═══ */}
          <div className="space-y-3 pt-3" data-maker-first="">
            {aboutOpen ? (
              <div className="space-y-1 rounded-2xl bg-ink/[0.04] px-4 py-3 text-[14px] leading-snug text-ink/75" data-maker-about="" role="note">
                <b className="block text-ink">This card</b>
                <span className="block">
                  {isEdit
                    ? 'Save keeps what clients see. Hide, copy or delete it under More settings · Live · delete · copy.'
                    : 'Create shows it to clients as soon as it has a cover, a price and what’s included — or saves it, not shown yet, until it does. Hide, copy or delete it from the card later.'}
                </span>
                {!isEdit ? (
                  <span className="block">
                    Specialties, extras, the gift, discounts, the payment schedule, crew and transport, and who it is for
                    are under More settings, below — optional, and kept as you type.
                  </span>
                ) : null}
              </div>
            ) : null}

            {/* The page's own header, as shipped — the drawing's REMOVES 1–8 do not take it away. */}
            <header data-maker-head="">
              <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-ink">{shownTitle.trim() || activeCategoryLabel || 'Your service card'}</h2>
              <p className="mt-0.5 text-[14px] text-ink/65">Your service card — price it and say what’s in it.</p>
            </header>

            {/* ── SERVICES · NAME (REMOVES 2 · 3): the 52 px "What you offer" pill and "From your shop · change" become ONE
                row — "Services", the live Group › Category under it, the service in its pill. Same sheet, same pick. ── */}
            <MakerGroup id="top">
              <FormRows width="short" data="maker-main">
                <div data-maker-row="kind">
                  <FormRow
                    name="Services"
                    line={
                      canChooseKind && !category ? (
                        <span className="text-sn-accent" data-maker-kind-line="">Common for {typeWord} · pick what this card is for</span>
                      ) : kindPath ? (
                        <span data-maker-kind-path="">{kindPath}</span>
                      ) : null
                    }
                    data="kind"
                  >
                    {canChooseKind ? (
                      <button
                        type="button"
                        data-form-row-pill="opens"
                        aria-haspopup="dialog"
                        aria-label={category ? `Services: ${activeCategoryLabel}. Tap to change` : 'Choose the service'}
                        onClick={() => setSheet('kind')}
                        className={`${FORM_PILL_CLASS} ${FORM_PILL_WIDTH.short} ${category ? 'border-ink/15' : 'border-sn-accent ring-[3px] ring-sn-accent/15'}`}
                      >
                        <PillWords text={category ? activeCategoryLabel : 'Pick one'} quiet={!category} />
                        <ChevronDown aria-hidden className="h-4 w-4 flex-none text-sn-accent" strokeWidth={2} />
                      </button>
                    ) : (
                      <span
                        className="inline-flex min-h-11 max-w-[150px] flex-none items-center truncate rounded-full bg-ink/[0.06] px-4 text-[14px] font-medium text-ink"
                        title={isEdit ? 'Set when the card was made' : undefined}
                      >
                        <span className="truncate">{activeCategoryLabel}</span>
                      </span>
                    )}
                    <ActionButton tone="neutral" quiet iconOnly icon={Info} label="About this card" onClick={() => setAboutOpen((v) => !v)} aria-expanded={aboutOpen} className="flex-none" />
                  </FormRow>
                  {noRoom && planRoom ? (
                    <div role="status" data-maker-no-room="" className="pb-3 text-sn-base leading-snug text-ink/75">
                      <p>{needsBiggerPlanLine(planRoom.covers, activeCategoryLabel)}</p>
                      <p className="flex flex-wrap items-center gap-x-5">
                        <Link href="/vendor-dashboard/subscription" className="inline-flex min-h-11 items-center font-semibold text-sn-accent underline-offset-2 hover:underline">
                          See plans
                        </Link>
                        {canChooseKind ? (
                          <button type="button" onClick={() => setSheet('kind')} className="sn-press inline-flex min-h-11 items-center font-semibold text-sn-accent underline-offset-2 hover:underline">
                            Pick another service
                          </button>
                        ) : null}
                      </p>
                    </div>
                  ) : null}
                </div>
                {/* ── Name — written for them, theirs to change (Q2: editable on an existing card too). ── */}
                {category || isEdit ? (
                  <div data-maker-row="name">
                    <TypedRow
                      name="Name"
                      about={{ title: 'Name', words: 'Written for you · change it if you like.' }}
                      value={title}
                      empty={activeCategoryLabel || 'Service name'}
                      placeholder={activeCategoryLabel || 'Service name'}
                      maxLength={80}
                      onType={setTypingTitle}
                      onKeep={(t) => {
                        titleTouched.current = true;
                        setTypingTitle(null);
                        setTitle(t);
                      }}
                      data="title"
                      pillAttrs={{ 'data-maker-name': '' }}
                      // 🔒 A booked card's name reads as plain words from its start — no pencil (final check B7).
                      readOnly={editLocked}
                    />
                    {/* The kept name, posted under its shipped field name (the live read picks it up on its next tick). */}
                    <input type="hidden" name="title" value={title} />
                    <FairNote hits={checks.fair} field="card_name" />
                    <ServiceMismatchNote
                      mismatch={checks.mismatch}
                      categoryLabel={activeCategoryLabel}
                      onMove={canChooseKind && moveTrade ? (key) => pickCategory(key) : null}
                      moveWhy={moveTrade?.standing === 'locked' ? (moveTrade.why ?? 'Your plan doesn’t include that service yet.') : null}
                    />
                  </div>
                ) : null}
              </FormRows>
            </MakerGroup>

            {/* ── Photos — ONE gallery (owner 2026-11-13, `card_maker_gallery_upload_2026-11-13`): the primary first, the
                rest after, the add tile last (gone at 6); every help line in the group's ⓘ (T17). The clip is its own row. ── */}
            <MakerGroup
              id="photos"
              label="Photos"
              aside={snapRead ? `${formatCount((snap.hasCover ? 1 : 0) + snap.photoCount)} of ${formatCount(photoLimit)}` : undefined}
              tip={(snap.hasCover ? 1 : 0) + snap.photoCount >= photoLimit ? cardPhotosFullTip(photoLimit) : CARD_PHOTOS_TIP}
            >
              <div data-maker-row="photos">
                <div className="pt-1" data-maker-gallery="">
                  <CardPhotoGallery
                    vendorProfileId={vendorProfileId}
                    locked={editLocked}
                    primaryCurrent={editing?.coverKey ?? initial?.coverPhotoR2Key ?? null}
                    showcaseCurrent={initial?.showcasePhotoR2Keys}
                    displayUrls={initial?.mediaDisplayUrls}
                  />
                </div>
                <FormRows width="short">
                  {/* The clip — its own row, unchanged (the shipped uploader, mounted while shut so it still posts). */}
                  <div data-maker-showcase="">
                    <OpensRow
                      name="Clip"
                      answer={snap.hasClip ? `▶ ${clipPillLabel(clipSeconds)}` : ''}
                      empty="None yet"
                      defaultOpen={Boolean(initial?.showcaseVideoR2Key)}
                      data="showcase"
                    >
                      <div className="pb-3 pt-1">
                        <ShowcaseClipField
                          vendorProfileId={vendorProfileId}
                          unsavedHint={isEdit ? 'press Save below' : 'press Create below'}
                          onClipDurationSeconds={onClipDurationSeconds}
                          videoCurrent={initial?.showcaseVideoR2Key ?? null}
                          displayUrls={initial?.mediaDisplayUrls}
                        />
                      </div>
                    </OpensRow>
                  </div>
                </FormRows>
                <PhotoCheckNotes checks={checks} serviceId={editing?.serviceId ?? null} showcaseRefs={checkInput.showcaseRefs} />
              </div>
            </MakerGroup>

            {/* The status line — on a phone it follows the photos; from 701 up the preview beside it says it. */}
            <div className="tab:hidden">
              {!snapRead ? (
                <Sk className="h-11 w-full rounded-2xl" />
              ) : (
              <p
                data-maker-status={status.tone}
                className="flex items-start gap-2.5 rounded-2xl px-3 py-2.5 text-[14px] leading-snug"
                style={{
                  color: status.tone === 'ok' ? 'rgb(var(--color-ok))' : 'rgb(var(--color-warn))',
                  background: status.tone === 'ok' ? 'color-mix(in srgb, rgb(var(--color-ok)) 12%, transparent)' : 'color-mix(in srgb, rgb(var(--color-warn)) 12%, transparent)',
                }}
              >
                {status.tone === 'ok' ? (
                  <Check aria-hidden className="mt-0.5 h-[18px] w-[18px] flex-none" strokeWidth={2.2} />
                ) : (
                  <EyeOff aria-hidden className="mt-0.5 h-[18px] w-[18px] flex-none" strokeWidth={2} />
                )}
                <span>
                  {status.lead ? <>{status.lead} </> : null}
                  <b className="font-semibold">{status.text}</b>
                </span>
              </p>
              )}
              <div className="mt-2">
                <CardChecksSummary open={checks.open} unread={checks.unread} isEdit={isEdit} />
              </div>
            </div>

            {/* ── PRICE — shown as "from": How the price works, the ₱ row, the basis's two main fields beside it, and Price ·
                more for the price brackets (map row: "The basis's two main fields sit beside Price; brackets stay under
                Price · more"). ── */}
            <MakerGroup id="price" label="Price" aside="shown as “from”" tip="Clients see this price as “from”. The final price is by quote.">
              <FormRows width="short">
                <div data-maker-row="price" data-price-waits={priceWaits ?? undefined}>
                  <ChosenRow
                    name="How the price works"
                    about={{ title: 'How the price works', words: <span data-basis-hint="">{basisOptions.find((o) => o.key === basisKey)?.hint}</span> }}
                    value={basisKey}
                    options={basisOptions}
                    onPick={(k) => {
                      basisTouched.current = true;
                      setCustomUnit(k === 'custom');
                      setBasis(k === 'custom' ? 'per_unit' : (k as Basis));
                    }}
                    dataAttr="data-maker-basis"
                    data="basis"
                  />
                  {/* While the row waits, the price the couple recorded is still shown on it (it still posts, below). */}
                  {priceWaits ? (
                    <FormRow name="Price" data="price-waits">
                      {snap.hasPrice ? <span className="flex-none text-[15px] font-semibold text-ink" data-maker-price-now="">{snap.priceLine.split(' · ')[0]}</span> : null}
                    </FormRow>
                  ) : null}
                  {priceWaits ? <p className="-mt-1 pb-2.5 text-[13px] leading-snug text-ink/70" data-maker-price-waits="">{priceWaitsLine(priceFacts)}</p> : null}
                  {/* The row waits on a couple-seeded card; it stays MOUNTED, so the couple's recorded price still posts. */}
                  <div hidden={Boolean(priceWaits)}>
                    <PricingBasisEditor
                      idPrefix="canvas"
                      category={category}
                      basis={basis}
                      part="row"
                      defaults={initial?.pricing ?? EMPTY_PRICING}
                    />
                  </div>
                  {editing && bookedNow !== undefined && saysBookedPriceStays(bookedNow) ? (
                    <p className={HINT} data-booked-price-stays="">
                      {BOOKED_PRICE_STAYS_SUPPLIER}
                    </p>
                  ) : null}
                  {/* The basis's two main fields, beside Price — the same names `Price · more` posted before. */}
                  <div data-maker-price-basis="">
                    <PricingBasisEditor key={basisKey} idPrefix="canvas" category={category} basis={basis} custom={customUnit} part="basis" defaults={initial?.pricing ?? EMPTY_PRICING} />
                  </div>
                  {/* Price · more — the price brackets (Fixed only). Mounted while shut, so its boxes post either way. */}
                  {basis === 'fixed' ? (
                    <div data-maker-price-more="">
                      <OpensRow name="Price · more" about={{ title: 'Price · more', words: 'Price brackets by guests.' }} answer={initial?.brackets.length ? `${formatCount(initial.brackets.length)} by guest count` : ''} empty="None" data="price-more">
                        <div className="pb-3 pt-1">
                          <PricingBasisEditor
                            idPrefix="canvas"
                            category={category}
                            basis={basis}
                            part="brackets"
                            defaults={initial?.pricing ?? EMPTY_PRICING}
                            fixedExtra={<PriceBracketsEditor initial={initial?.brackets ?? []} />}
                          />
                        </div>
                      </OpensRow>
                    </div>
                  ) : null}
                </div>
              </FormRows>
            </MakerGroup>

            {/* ── What's included — at least one line; a line leaves by its swipe, with Undo. ── */}
            <MakerGroup
              id="included"
              label="What’s included"
              aside={snap.inclusionLabels.length ? `${formatCount(snap.inclusionLabels.length)} line${snap.inclusionLabels.length === 1 ? '' : 's'}` : 'at least one line'}
              tip="Every line is part of the price · swipe a line left to remove it."
            >
              <div data-maker-row="included">
                <InclusionsEditor key={inclSeed.key} initial={initial?.inclusions ?? inclSeed.lines} bare templates={library ? library.includedTemplates : bareDoor ? doorTemplates : undefined} />
                {incMissing && !inclusionsAreSet(snap.inclusionLabels) ? (
                  <p role="alert" className="mt-1.5 text-[13px] font-medium" style={{ color: 'rgb(var(--color-danger))' }} data-maker-inc-error="">
                    Add what’s included — at least one line.
                  </p>
                ) : null}
                <FairNote hits={checks.fair} field="included" />
                {/* ★ Options on each line (always · optional · they pick) — CREATE-ONLY in the save (one run mints one
                    package), so it stays reachable while the card is made; the saved card points to Your packages. */}
                {customizationEnabled && !isEdit ? (
                  <FormRows width="short">
                    <div data-maker-options="">
                      <OpensRow name="Options on each line" answer="" empty="None yet" defaultOpen={initial?.customization.status === 'copied'} data="options">
                        <div className="pb-3 pt-1">
                          <CustomizationStep
                            categoryValue={category}
                            categoryLabel={activeCategoryLabel}
                            initialItems={initial?.customization.status === 'copied' ? initial.customization.items : undefined}
                          />
                        </div>
                      </OpensRow>
                    </div>
                  </FormRows>
                ) : null}
                {/* ✍ "Need your own form? Tell us what you need" — the end of the customization part, on EVERY card (DECISION_LOG
                    2026-11-21; the custom-form request, not the Cake Maker, which lives in the chat). */}
                <CustomFormAsk cardName={title} categoryLabel={activeCategoryLabel ?? ''} />
              </div>
            </MakerGroup>

            {/* ── HOW CLIENTS BOOK (REMOVES 5 · 7; ruling 16 Nov (4) — "the Booking limit section shows on the card without
                More options", which supersedes 13 Nov "same-day row → more settings"): events on the same day, the
                schedule, exact time slots, book ahead and last-minute — the shipped fields, on the first page. By the hour
                / by the night are still being planned (Availability) and are not drawn. ── */}
            <MakerGroup id="m-terms" label="How clients book" line={bookingTermsLine(cardStyle, perDay, leadDays) ?? defaults.summary.terms}>
              {/* 🗓 Availability (plan step 3, #8011 — merged into the HYBRID layout's "How clients book" group): the style
                  sets which question the day count asks; Made to order adds its two rows; Always available is never counted. */}
              <AvailabilityBlock
                serviceLabel={activeCategoryLabel}
                recommended={availabilityOf === null ? null : recommendedStyle}
                style={cardStyle}
                onPick={(s) => {
                  setFromTemplate(null);
                  setPickedStyle(s);
                }}
                reads={availabilityReads(cardStyle, perDay, leadDays)}
                templates={avTemplates ?? []}
                fromTemplate={fromTemplate}
                onTemplate={pickTemplate}
              />
              {cardStyle !== 'order' ? <input type="hidden" name="order_lead_days" value={editing?.orderLeadDays ?? ''} /> : null}
              {cardStyle !== 'order' ? <input type="hidden" name="usual_prep_days" value={editing?.usualPrepDays ?? ''} /> : null}
              {cardIsNeverCounted(cardStyle) ? (
                /* Always available: the number is hidden and never counted — the stored one is kept as it is. */
                <input type="hidden" name="daily_capacity" value={editing?.dailyCapacity ?? ''} />
              ) : null}
              <FormRows width="short" data="same-day-rows">
                {cardIsNeverCounted(cardStyle) ? null : (
                  <SameDayRow key={`count-${fromTemplate?.key ?? 'own'}`} editing={editing} bookingsPerDate={bookingsPerDate} sharedSchedule={sharedSchedule} style={cardStyle} onCount={setPerDay} startAt={fromTemplate?.perDay ?? null} />
                )}
                {cardStyle === 'order' ? <UsualPrepRow stored={storedPrep} /> : null}
                {cardStyle === 'order' ? <OrderLeadRow key={`lead-${fromTemplate?.key ?? 'own'}`} stored={fromTemplate?.leadDays ?? storedLead} onCount={setLeadDays} /> : null}
                {hallsPicked.length > 0 && !isEdit ? <HallsUsesField halls={hallsPicked} /> : null}
                <div data-maker-row="schedule">
                  <ChosenRow
                    name="Schedule"
                    about={{ title: 'Schedule', words: scheduleLine }}
                    value={scheduleChoice}
                    options={scheduleOptions}
                    onPick={setScheduleChoice}
                    dataAttr="data-maker-schedule"
                    data="schedule"
                  />
                </div>
                {cardIsNeverCounted(cardStyle) ? null : (
                <div data-maker-row="slots">
                  <OpensRow
                    name="Exact time slots"
                    answer={liveCounts.slots > 0 ? `${formatCount(liveCounts.slots)} slot${liveCounts.slots === 1 ? '' : 's'}` : ''}
                    empty="None"
                    data="slots"
                  >
                    <div className="pb-3 pt-1">
                      <SlotRows existing={editing?.slots ?? []} />
                    </div>
                  </OpensRow>
                </div>
                )}
                <FormRow name="Book ahead" line="recommended · never blocks" data="lead">
                  <label className="flex flex-none items-center gap-1.5">
                    <input
                      id="recommended_lead_time_months"
                      name="recommended_lead_time_months"
                      type="number"
                      min={0}
                      step="0.5"
                      defaultValue={initial || isEdit ? (initial?.recommendedLeadTimeMonths ?? '') : (defaults.leadMonths ?? '')}
                      key={initial || isEdit ? 'kept' : `lead-${kindType}`}
                      aria-label="Book ahead (months)"
                      className="input-field !h-11 w-[72px] text-right tabular-nums"
                    />
                    <span className="text-[13px] text-ink/60">months</span>
                  </label>
                </FormRow>
                <FormRow name="Last-minute" line="closest you still take · extra" data="last-minute">
                  <span className="flex flex-none items-center gap-1.5">
                    <input id="last_minute_end_months" name="last_minute_end_months" type="number" min={0} step={1} defaultValue={initial?.lastMinuteEndMonths ?? ''} aria-label="Last-minute: how many months before the event you still take it" placeholder="0" className="input-field !h-11 w-[68px] text-right tabular-nums" />
                    <span className="text-[13px] text-ink/60">months · +</span>
                    <input id="last_minute_surcharge_pct" name="last_minute_surcharge_pct" type="number" min={0} max={100} step={1} defaultValue={initial?.lastMinuteSurchargePct ?? ''} aria-label="Last-minute surcharge (%)" placeholder="0" className="input-field !h-11 w-[68px] text-right tabular-nums" />
                    <span className="text-[13px] text-ink/60">%</span>
                  </span>
                </FormRow>
              </FormRows>
            </MakerGroup>

            {/* ═══ MORE SETTINGS — opens IN PLACE (cut 3, owner-approved 2026-11-14), its folds now FRAMED GROUPS (HYBRID
                screen 4, "Every fold keeps its fields. Folds become framed groups"). Mounted while shut, so every default
                and every value a copy brought along still posts exactly as before. ═══ */}
            <div className="pt-2" data-maker-more-wrap={isEdit ? 'card' : 'new'}>
              <Fold
                data="more"
                open={moreOpen}
                onOpenChange={onMoreOpenChange}
                anchor={MORE_ANCHOR}
                // 📌 Its body stops clipping once open and still, so the groups inside pin as slim lines UNDER this one
                // while you scroll them (owner 2026-11-04; the app-wide 2026-10-29 pin rule). fold.tsx
                popovers
                title="More settings"
                line={isEdit ? `Filled for ${fillWord}` : 'Discounts · crew · payment · who it’s for'}
                lead={<RowIcon><Settings aria-hidden className="h-5 w-5" strokeWidth={1.75} /></RowIcon>}
              >
                <div className="space-y-3 pb-2 pt-1" data-maker-more="">
                  {/* ── Specialties · Extras · Gift · Discounts ── */}
                  <MakerGroup id="m-card">
                    <div data-maker-more-card="">
                      <FormRows width="short">
                        {/* Specialties (optional) — the kind's chip details, posting with the card (mounted while shut). */}
                        <div data-maker-row="specialties">
                          <OpensRow name="Specialties" answer="" empty="Add" data="specialties">
                            <div className="pb-3 pt-1">
                              {detailsSlot && detailsKind === category ? (
                                detailsSlot
                              ) : (
                                <p className="text-[14px] text-ink/65">
                                  {specialtiesLine}{' '}
                                  <Link href="/vendor-dashboard/attributes" className="font-semibold text-sn-accent">All details ›</Link>
                                </p>
                              )}
                            </div>
                          </OpensRow>
                        </div>
                        {/* ── Extras — priced add-ons; a line leaves by its swipe. ── */}
                        <div data-maker-row="extras">
                          <OpensRow
                            name="Extras"
                            about={{ title: 'Extras', words: 'Add-ons: priced extras · “from ₱” each · up to 12. A client adds them to this card when they ask for a quote.' }}
                            answer={liveCounts.extras > 0 ? `${formatCount(liveCounts.extras)} set` : ''}
                            empty="Add"
                            data="extras"
                          >
                            <div className="pb-3 pt-1">
                              <AddonsEditor serviceId={editing?.serviceId ?? ''} initial={editing?.addons ?? []} bare />
                              <FairNote hits={checks.fair} field="extras" />
                            </div>
                          </OpensRow>
                        </div>
                        {/* ── Gift — ONE dropdown (No gift · Setnayan gift · the shop's packs). app/_components/gift-pick.tsx ── */}
                        <div data-maker-row="gift">
                          <GiftPickRow host="card" value={giftPick} onPick={setGiftPick} packs={giftPacks} free={giftFree} dataAttr="data-maker-gift" row />
                        </div>
                        {/* Discounts — offered, NEVER pre-filled (owner 2026-10-14). The card's starting offers. */}
                        <div data-maker-group-row="m-disc">
                          <OpensRow
                            name="Discounts"
                            about={{ title: 'Starting offers', words: 'Starting offers. You can give a bigger discount in any quote. Early booking · off-peak · promo.' }}
                            answer={snap.discountConditions.length ? 'Set' : ''}
                            empty="None yet"
                            data="discounts"
                          >
                            <div className="pb-3 pt-1" data-maker-disc-tip="">
                              <DiscountsEditor initial={initial?.discounts ?? []} />
                            </div>
                          </OpensRow>
                        </div>
                        {/* 🏷 Shop offers on this card (Card Maker part 3, v36 "Offer"): the shipped Offer Maker's offers that reach
                            it — take this card off one, put one on it, or start a new one. Only on a card that exists. */}
                        {isEdit && editing ? (
                          <div data-maker-group-row="m-shop-offers">
                            <OpensRow
                              name="Shop offers"
                              about={{ title: 'Shop offers', words: 'Offers you made in the Offer Maker. One offer can sit on many cards; clients see only the best one.' }}
                              answer=""
                              empty="See"
                              data="shop-offers"
                            >
                              <CardShopOffers cardId={editing.serviceId} />
                            </OpensRow>
                          </div>
                        ) : null}
                        {/* What's included · details — as shipped. The drawing put a tier grid here (REMOVES 6), but there
                            is no tier source in the app: `vendor_packages.vendor_service_id` is this card's OWN ★
                            Customization package (migration 20271320001366), not a tier above it. So the shipped row
                            stays until tiers have a schema. */}
                        <div data-maker-group-row="m-inc">
                          <OpensRow name="What’s included · details" answer="All included" data="m-inc">
                            <div className="pb-3 pt-1">
                              {customizationEnabled ? (
                                <p className="text-[14px] text-ink/65">
                                  Choices clients make on this card (always · optional · they pick) are kept as they are.{' '}
                                  <Link href="/vendor-dashboard/packages" className="font-semibold text-sn-accent underline-offset-2 hover:underline">Your packages ›</Link>
                                </p>
                              ) : (
                                <p className="text-[14px] text-ink/65">Every line under What’s included is part of the price.</p>
                              )}
                            </div>
                          </OpensRow>
                        </div>
                      </FormRows>
                    </div>
                  </MakerGroup>

                  <MakerGroup id="m-crew" label="Crew and transport" line={defaults.summary.crew}>
                    <FormRows width="short">
                      {!defaults.crewApplies ? <p className="py-2 text-[13px] text-ink/60">Usually nothing to feed or move — fill it only if you bring a team.</p> : null}
                      <FormRow name="Crew size" data="crew-size">
                        <label className="flex flex-none items-center gap-1.5">
                          <input id="crew_size" name="crew_size" type="number" min={0} step={1} defaultValue={initial?.crewSize ?? ''} aria-label="Crew size" className="input-field !h-11 w-[72px] text-right tabular-nums" />
                          <span className="text-[13px] text-ink/60">people</span>
                        </label>
                      </FormRow>
                      <IncludedFlags
                        idPrefix="canvas"
                        category={category}
                        defaults={initial?.included ?? { crew_meal_included: false, transport_included: false, transport_flat_fee_php: null }}
                        rows
                      />
                    </FormRows>
                  </MakerGroup>

                  {/* 📝 ABOUT THIS CARD (HYBRID map Q3, 2026-11-17 "Description + video link: add in this build"; the clean
                      rebuild put both under More details). Optional; a link to a video hosted elsewhere, not the clip. */}
                  <MakerGroup id="m-about" label="About this card" aside="optional" tip="A few sentences clients read on the full card, and a link to a video of your work.">
                    <FormRows width="short" data="about-rows">
                      <input type="hidden" name="about_present" value="1" />
                      <AboutRows description={initial?.description ?? ''} videoUrl={initial?.videoUrl ?? ''} />
                    </FormRows>
                  </MakerGroup>

                  <MakerGroup id="m-pay" label="Payment schedule" line="How clients pay · first payment · no-show terms" tip="How clients pay · the reservation fee first · no-show terms.">
                    <div className="py-1">
                      <PaymentScheduleEditor serviceId={editing?.serviceId ?? ''} initial={editing?.schedule ?? []} bare pricePhp={basis === 'fixed' ? livePricePhp : null}
                        plans={library ? library.payPlans : undefined}
                        otherCards={library ? library.shopCards : undefined}
                        cardPlanId={editing?.payPlanId ?? null}
                      />
                    </div>
                  </MakerGroup>

                  <MakerGroup id="m-who" label="Who it is for" line={coverageId ? audienceLabel : 'Which of your coverages · events · faiths'}>
                    <FormRows width="short">
                      {coverages.length > 0 ? (
                        <ChosenRow
                          name="Coverage"
                          value={coverageId || 'none'}
                          options={[{ key: 'none', label: 'Not assigned' }, ...coverages.map((c) => ({ key: String(c.id), label: c.label }))]}
                          onPick={(k) => setCoverageId(k === 'none' ? '' : k)}
                          dataAttr="data-maker-coverage"
                          data="coverage"
                        />
                      ) : (
                        <p className="py-2 text-[14px] text-ink/65">Not in a coverage yet — saying Yes to “Add it to what you do” on Create puts it in one.</p>
                      )}
                      <MakerRow
                        title="Events and faiths"
                        line={coverageId ? `${audienceLabel} · changes every card in this coverage` : 'Pick a coverage first'}
                        right={<ChevronRight aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={2} />}
                        onPress={() => setSheet('audience')}
                        label="Choose the events and faiths this card is found under"
                        data="audience"
                      />
                      {branches.length > 0 ? (
                        <FormRow name="Branch" data="branch">
                          <CardBranchPick branches={branches} defaultValue={editing?.branchId ?? ''} />
                        </FormRow>
                      ) : null}
                    </FormRows>
                  </MakerGroup>

                  <MakerGroup id="m-comes">
                    <FormRows width="short">
                      <OpensRow
                        name="Comes with"
                        about={{ title: 'Comes with', words: 'Your other cards this one goes with. Up to 6.' }}
                        answer={otherCategoriesShown.length ? 'Your other cards' : ''}
                        empty="No other card yet"
                        data="comes-with"
                      >
                        <div className="pb-3 pt-1">
                          {otherCategoriesShown.length > 0 ? (
                            otherCategoriesShown.map((c) => (
                              <label key={c.value} className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
                                <span className="text-[15px] text-ink">{c.label}</span>
                                <input type="checkbox" name="linked" value={c.value} defaultChecked={initial?.linkedCategories.includes(c.value) ?? false} className="peer sr-only" />
                                <span aria-hidden className={SWITCH_TRACK} />
                              </label>
                            ))
                          ) : (
                            <p className="text-[14px] text-ink/65">Make another card and it can come with this one. Up to 6.</p>
                          )}
                        </div>
                      </OpensRow>
                      <div data-maker-group-row="m-record">
                        <OpensRow name="Record · collected" about={{ title: 'Record · collected', words: isEdit ? 'Booked · delivered · reviews · read-only.' : 'Nothing yet · grows with each booking.' }} answer={isEdit ? 'Read-only' : ''} empty="Nothing yet" data="record">
                          <div className="pb-3 pt-1">
                            {recordSlot ?? (
                              <p className="text-[14px] text-ink/65">Booked, what was delivered, reviews — the card collects it; you type nothing. The first booking starts it.</p>
                            )}
                          </div>
                        </OpensRow>
                      </div>
                      <div data-maker-group-row="m-portfolio">
                        <OpensRow name="Portfolio · collected" about={{ title: 'Portfolio · collected', words: 'Albums from events this card was booked for · read-only.' }} answer={portfolioLine ?? ''} empty="Read-only" data="portfolio">
                          <div className="pb-3 pt-1">
                            {portfolioSlot ?? (
                              <InfoTip
                                label="Each booked event’s album lands here and in Their work on your page."
                                labelAs="p"
                                labelClassName="text-[14px] text-ink/65"
                                align="start"
                              >
                                Your cover photos are never shown as proof.
                              </InfoTip>
                            )}
                          </div>
                        </OpensRow>
                      </div>
                    </FormRows>
                  </MakerGroup>

                  {/* ── Live · delete · copy — framed. "Couples can see it" moves to the grown card with draft #7860; until it
                      lands it stays here, so nothing is lost in between. ── */}
                  <MakerGroup id="m-live" label="Live · delete · copy" line={isEdit ? (liveOn ? 'Clients can see it · hide · start another from this' : 'Not shown yet · show · start another from this') : 'Shown once it has a cover, a price and what’s included'}>
                    <div className="space-y-1 py-1">
                      {isEdit && editing ? (
                        <>
                          <div className="flex min-h-11 items-center justify-between gap-3">
                            <span>
                              <span className="block text-[15px] text-ink">Clients can see it</span>
                              <span className="block text-[13px] text-ink/55">
                                {liveSwitchWaits ? `Waits for ${status.text}` : 'Hidden cards keep their bookings'}
                              </span>
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={liveOn}
                              aria-label="Clients can see it"
                              disabled={liveSwitchWaits}
                              onClick={() => setLiveOn((v) => !v)}
                              className={SWITCH_BUTTON}
                              data-maker-live=""
                            >
                              <SwitchTrack on={liveOn} />
                            </button>
                          </div>
                          {editing.legacyPromise ? (
                            <p className="text-[13px] text-ink/60">Your old promise · {editing.legacyPromise} · it stays on the card</p>
                          ) : null}
                          <Link
                            href={`/vendor-dashboard/services/new/${category}?from=${editing.serviceId}`}
                            className="sn-press flex min-h-11 items-center justify-between gap-3 text-[15px] text-ink"
                            data-maker-copy=""
                          >
                            <span className="flex items-center gap-2"><Copy aria-hidden className="h-4 w-4 text-ink/60" strokeWidth={1.75} />Start another from this</span>
                            <ChevronRight aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={2} />
                          </Link>
                          {/* 🏢 Copy to another branch (owner 2026-11-14, item 10) — only with another location to go to. */}
                          <CopyToBranch {...branchCopyProps(editing, initial, branches)} />
                          <button
                            type="button"
                            onClick={() => setSheet('delete')}
                            className="sn-press flex min-h-11 w-full items-center justify-between gap-3 text-left text-[15px]"
                            style={{ color: 'rgb(var(--color-danger))' }}
                            data-maker-delete=""
                          >
                            <span className="flex items-center gap-2"><Trash2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />Delete</span>
                            <span className="text-[13px] text-ink/55">Booked before = hides instead</span>
                          </button>
                        </>
                      ) : (
                        <InfoTip
                          label="Create shows it to clients as soon as it has a cover, a price and what’s included."
                          labelAs="p"
                          labelClassName="py-2 text-[14px] text-ink/65"
                          align="start"
                        >
                          Or saves it, not shown yet, until it does. Hide, copy or delete it from the card later.
                        </InfoTip>
                      )}
                    </div>
                  </MakerGroup>
                </div>
              </Fold>
            </div>
          </div>
          {askResult && askResult.tone === 'ok' ? (
            <p role="status" className="mt-3 text-[14px]" style={{ color: 'rgb(var(--color-ok))' }}>{askResult.text}</p>
          ) : null}
            </FormRowsReadOnly.Provider>
        </NotThroughForm>

        {/* ═══ AS COUPLES SEE IT — the shipped face, painted from the live form; beside the surface from 701 up ═══ */}
        <aside className="hidden tab:sticky tab:top-24 tab:block" data-maker-card="">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-ink">As clients see it</h3>
              <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink/45">Live</span>
            </div>
            {cardFace}
            {!snapRead ? (
              <Sk className="h-5 w-3/4 rounded-full" />
            ) : (
            <p
              data-maker-status={status.tone}
              className="flex items-start gap-2.5 text-[14px] leading-snug"
              style={{ color: status.tone === 'ok' ? 'rgb(var(--color-ok))' : 'rgb(var(--color-warn))' }}
            >
              {status.tone === 'ok' ? (
                <Check aria-hidden className="mt-0.5 h-[18px] w-[18px] flex-none" strokeWidth={2.2} />
              ) : (
                <EyeOff aria-hidden className="mt-0.5 h-[18px] w-[18px] flex-none" strokeWidth={2} />
              )}
              <span>
                {status.lead ? <>{status.lead} </> : null}
                <b className="font-semibold">{status.text}</b>
              </span>
            </p>
            )}
            <CardChecksSummary open={checks.open} unread={checks.unread} isEdit={isEdit} />
          </div>
        </aside>
      </div>

      {/* ═══ THE THUMB ROW — Cancel (grey) · Create / Save card (the one main, terracotta). The shipped row + buttons. ═══ */}
      <SupplierThumbRow name="maker" label="Card actions">
        <ReturnInPlace>
          <ActionButton tone="neutral" icon={X} label="Cancel" href={cancelTo} />
        </ReturnInPlace>
        {editLocked ? (
          // 🔒 Save IS the lock while a booked client uses the card — a tap explains, never a dead button.
          <ActionButton tone="neutral" main icon={Lock} label="Locked" onClick={() => setLockOpen(true)} />
        ) : (
          <ActionButton
            tone="brand"
            main
            type="submit"
            form={CARD_FORM_ID}
            icon={Check}
            label={pending ? (isEdit ? 'Saving…' : 'Creating…') : isEdit ? 'Save card' : 'Create'}
            waiting={pending || saveBlocked}
          />
        )}
      </SupplierThumbRow>
      <UndoToastHost />

      {/* ═══ SHEETS — choices and sibling forms only. A sheet portals to <body>, so NO card field may live in one. ═══ */}

      {/* Services (was "What you offer", renamed 16 Nov) — rows, the shop's own words first ("Common for a caterer"), search, Something else, Ask us. */}
      {canChooseKind ? (
        <CanvasSheet id="canvas-kind" title="Services" open={sheet === 'kind'} onClose={() => setSheet(null)} confirmLabel={null}>
          <label className="flex min-h-11 items-center gap-2 rounded-full border px-3.5" style={{ borderColor: line }}>
            <Search aria-hidden className="h-4 w-4 flex-none text-ink/50" strokeWidth={1.9} />
            <input
              type="search"
              value={kindQuery}
              onChange={(e) => setKindQuery(e.target.value)}
              placeholder="Search services"
              aria-label="Search services"
              className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none"
            />
          </label>

          {rankedTrades.length > 0 ? (
            <KindGroup heading="Matches what you typed">
              {rankedTrades.map((t) => (
                <KindRow
                  key={t.key}
                  opt={{ value: t.key, label: t.label, standing: t.standing, why: t.why, hint: t.branch }}
                  on={t.key === category}
                  onPick={() => {
                    pickCategory(t.key);
                    setSheet(null);
                  }}
                />
              ))}
            </KindGroup>
          ) : null}

          {coveredChoices.length > 0 ? (
            <KindGroup heading={`Common for ${typeWord}`} note={coverageNames.length > 0 ? 'What you already do, in your own words' : undefined}>
              {coveredChoices.map((opt) => (
                <KindRow
                  key={opt.value}
                  opt={opt}
                  on={opt.value === category}
                  onPick={() => {
                    pickCategory(opt.value);
                    setSheet(null);
                  }}
                />
              ))}
            </KindGroup>
          ) : null}

          {/* 🗂 GROUPED BY GROUP, ONE DROPDOWN (HYBRID screen 6, ruled 16 Nov): pick the Group, then its categories each
              list their services. While searching, every group's matches show, under their group. */}
          <KindGroup heading="Something else">
            {kindQuery.trim().length === 0 && restGroups.length > 0 ? (
              <div className="flex min-h-11 items-center justify-between gap-3 py-1" data-kind-group-pick="">
                <span className="text-[15px] text-ink">Group</span>
                <PickMenu
                  label="Group"
                  value={shownKindGroup?.key ?? ''}
                  options={restGroups.map((g) => ({ key: g.group.key, label: g.group.label }))}
                  onPick={setKindGroupKey}
                  dataAttr="data-kind-group"
                />
              </div>
            ) : null}
            {(kindQuery.trim().length > 0 ? restGroups : restGroups.filter((g) => g.group.key === shownKindGroup?.key)).map(({ group, rest }) => (
              <div key={group.key} data-kind-group-list={group.key}>
                {kindQuery.trim().length > 0 ? <p className="pt-3 text-[13px] font-semibold text-ink">{group.label}</p> : null}
                {byCategory(rest).map(([cat, opts]) => (
                  <div key={cat || '-'} className="sn-frame mt-2 !px-3.5 !py-1" data-kind-category={cat}>
                    {cat ? <p className="pb-1 pt-2.5 text-[13px] font-semibold text-ink/60">{cat}</p> : null}
                    {opts.map((opt) => (
                      <KindRow
                        key={opt.value}
                        opt={opt}
                        on={opt.value === category}
                        onPick={() => {
                          pickCategory(opt.value);
                          setSheet(null);
                        }}
                      />
                    ))}
                  </div>
                ))}
              </div>
            ))}
            <Link
              href={PROPOSE_CATEGORY_HREF}
              onClick={tellUsInPlace}
              className="sn-press flex min-h-[58px] items-center gap-3 py-2"
              data-kind-ask-us=""
            >
              <RowIcon><MessageSquare aria-hidden className="h-5 w-5" strokeWidth={1.75} /></RowIcon>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-medium text-ink">Ask us</span>
                <span className="block text-[13.5px] text-ink/55">Tell us what you do in your own words</span>
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 text-sn-accent" strokeWidth={2} />
            </Link>
          </KindGroup>

          {kindSearchMissed ? (
            <div className="space-y-1">
              <p className="text-[14px] text-ink/65">
                Nothing matches “{kindQuery.trim()}”. Try a plainer word — or Ask us and we will add it.
              </p>
              <InfoTip label="You are not stuck: pick Miscellaneous for now." labelAs="p" labelClassName="text-[14px] text-ink/65" align="start">
                Change it once we have your kind.
              </InfoTip>
            </div>
          ) : null}
          {lockedWhy ? (
            <p className="text-[14px] text-ink/65">
              {lockedWhy}{' '}
              <Link href={PROPOSE_CATEGORY_HREF} onClick={tellUsInPlace} className="font-semibold text-sn-accent underline-offset-2 hover:underline">
                Tell us what you do
              </Link>{' '}
              and we&rsquo;ll take it from there — this card stays exactly as you left it.
            </p>
          ) : null}
        </CanvasSheet>
      ) : null}

      {/* 🏷 Add <kind> to what you do? — asked once, on Create. */}
      {ask ? (
        <CanvasSheet id="canvas-ask" title={coverageAskLine(ask.label)} open={sheet === 'ask'} onClose={() => setSheet(null)} confirmLabel={null}>
          <p className="text-[15px] leading-snug text-ink/75">
            This card is a <b className="text-ink">{activeCategoryLabel}</b>. Clients search suppliers by what they do —
            add it and this card is found there too.
          </p>
          {askResult && askResult.tone !== 'ok' ? (
            <p role={askResult.tone === 'bad' ? 'alert' : 'status'} data-ask-result={askResult.tone} className="text-[14px] leading-snug" style={{ color: askResult.tone === 'bad' ? 'rgb(var(--color-danger))' : 'rgb(var(--color-warn))' }}>
              {askResult.text}
              {askResult.tone === 'plan' ? (
                <>
                  {' '}
                  <Link href="/vendor-dashboard/subscription" className="font-semibold text-sn-accent underline-offset-2 hover:underline">See plans ›</Link>
                </>
              ) : null}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-1">
            {askResult?.tone === 'plan' ? (
              canChooseKind ? (
                <ActionButton tone="neutral" icon={RefreshCw} label="Pick another service" onClick={() => setSheet('kind')} />
              ) : (
                <ActionButton tone="neutral" icon={X} label="Back to the card" onClick={() => setSheet(null)} />
              )
            ) : askResult && askResult.tone !== 'ok' ? (
              <ActionButton tone="brand" main icon={Check} label={isEdit ? 'Save the card' : 'Create the card'} onClick={() => { setSheet(null); setSubmitNext(true); }} />
            ) : (
              <>
                <ActionButton tone="neutral" icon={X} label="Not now" onClick={() => answerAsk('no')} waiting={asking} />
                <ActionButton tone="brand" main icon={Plus} label={asking ? 'Adding…' : 'Yes, add it'} onClick={() => answerAsk('yes')} waiting={asking} />
              </>
            )}
          </div>
        </CanvasSheet>
      ) : null}

      {/* Delete — its own form; a card anyone booked hides instead (said before the tap). */}
      {editing ? (
        <CanvasSheet id="canvas-delete" title="Delete this card?" open={sheet === 'delete'} onClose={() => setSheet(null)} confirmLabel={null}>
          {deleteGate?.refusal ? (
            // An open booking: no Delete at all — the same words the list's swipe and the server say.
            <>
              <p role="alert" className="whitespace-pre-line text-[15px] leading-snug text-danger-700" data-maker-delete-refusal="">
                {deleteGate.refusal}
              </p>
              <div className="flex flex-wrap gap-2">
                <ActionButton tone="neutral" icon={X} label="Keep it" onClick={() => setSheet(null)} />
              </div>
            </>
          ) : (
            <>
              {deleteGate ? (
                <ul className="space-y-1.5 text-[15px] leading-snug text-ink/75" data-maker-delete-warning="">
                  {deleteGate.lines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-[15px] leading-snug text-ink/75">
                  If a client ever booked or asked about it, it is hidden instead, so their record stays. Otherwise it is gone.
                </p>
              )}
              <NotThroughForm action={deleteVendorService} className="flex flex-wrap gap-2">
                <input type="hidden" name="vendor_service_id" value={editing.serviceId} />
                <ActionButton tone="neutral" icon={X} label="Cancel" onClick={() => setSheet(null)} />
                <SupplierSubmit tone="danger" main icon={<Trash2 aria-hidden strokeWidth={1.9} />} label="Delete" pendingLabel="Deleting…" />
              </NotThroughForm>
            </>
          )}
        </CanvasSheet>
      ) : null}

      {/* ═══════════════════════════════════════════════════════════════════
          parity:ignore-start
          THE AUDIENCE SHEET IS A SIBLING FORM, NOT A NESTED ONE. Who finds this card is
          `vendor_coverages.event_types` / `.faiths` — a different write from the card's, so a different form, outside
          the card form (scripts/lint-nested-forms.mjs). It posts `updateCoverageServesInPlace`: the same write and
          validation, reported here beside the button, never a redirect that would throw the card away.
          ═══════════════════════════════════════════════════════════════════ */}
      <CanvasSheet
        id="canvas-audience"
        title="Who it’s for"
        open={sheet === 'audience'}
        onClose={() => setSheet(null)}
        confirmLabel={null}
      >
        {coverages.length === 0 || !coverageId ? (
          <InfoTip
            label="Pick the coverage this card sits in first (Who it is for › Coverage)."
            labelAs="p"
            labelClassName="text-sm text-[color:var(--m-slate-2)]"
            align="start"
          >
            Then choose the events and faiths it is found under.
          </InfoTip>
        ) : (
          <form action={saveAudience} className="space-y-4">
            <input type="hidden" name="coverage_id" value={coverageId} />
            {/* EVERY vocab option THE LEAF MAY SERVE renders, across these groups (lib/canvas-audience-groups.ts);
                the only pre-filter is allowedEventOptions — the SAME set the server enforces on save. */}
            {audienceGroups(audienceOptions).map((group) => (
              <ChipGroup
                key={group.id}
                heading={group.heading}
                blurb={group.blurb}
                options={group.options}
                coverageField="event_types"
                selected={events}
                onToggle={(k) => setEvents((cur) => toggle(cur, k))}
                disabled={!coverageId}
              />
            ))}
            {audienceOptions.length < eventTypeOptions.length ? (
              <p className="text-xs" style={{ color: 'var(--m-slate-3)' }}>
                Only the events this category can serve are shown.
              </p>
            ) : null}
            {droppedKeys.length > 0 ? (
              <p className="text-xs" style={{ color: 'var(--m-blush-deep)' }}>
                No longer offered for this category:{' '}
                {droppedKeys.map((k) => eventTypeLabel(k)).join(' · ')} — saving
                removes {droppedKeys.length === 1 ? 'it' : 'them'}.
              </p>
            ) : null}
            <ChipGroup
              heading="Faith"
              blurb="Leave all off to welcome every faith. Faith unlocks you for a search; it never gates you out."
              options={faithOptions}
              coverageField="faiths"
              selected={faiths}
              onToggle={(k) => setFaiths((cur) => toggle(cur, k))}
              disabled={!coverageId}
            />
            <InfoTip
              label="Who-it’s-for is saved on your coverage, not on this card."
              labelAs="p"
              labelClassName="text-xs text-[color:var(--m-slate-2)]"
              align="start"
            >
              It saves on its own and your card stays exactly as you left it.
            </InfoTip>
            <SubmitButton
              className="button-primary min-h-[44px] disabled:opacity-50"
              pendingLabel="Saving…"
              disabled={!coverageId || events.length === 0}
            >
              Save who it&rsquo;s for
            </SubmitButton>
            {audienceState.message ? (
              <p role="alert" className="text-xs" style={{ color: 'var(--m-blush-deep)' }}>
                {audienceState.message}
              </p>
            ) : null}
            {audienceSaved ? (
              <p role="status" className="text-xs" style={{ color: 'var(--m-slate-2)' }}>
                Saved — clients looking for these events will find this card.
              </p>
            ) : null}
          </form>
        )}
      </CanvasSheet>
      {/* parity:ignore-end */}
    </div>
  );
}

const EMPTY_PRICING = {
  pricing_basis: 'fixed' as const,
  starting_price_php: null,
  base_pax: null,
  added_pax_price_php: null,
  per_pax_price_php: null,
  min_pax: null,
  hour_base_php: null,
  min_hours: null,
  extra_hour_php: null,
};

/** The cover key on the form right now — the face draws the stored picture only while it is unchanged. */
function currentCoverKey(form: HTMLFormElement | null): string | null {
  if (!form) return null;
  const v = new FormData(form).get('primary_photo_r2_key');
  return typeof v === 'string' && v.length > 0 ? v : null;
}

/** Lifts the card form's pending state to the thumb row, which is portalled outside the form. */
function PendingWatch({ onChange }: { onChange: (pending: boolean) => void }) {
  const { pending } = useFormStatus();
  useEffect(() => {
    onChange(pending);
  }, [pending, onChange]);
  return null;
}

function toggle(list: string[], key: string): string[] {
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
}

// ── Rows ────────────────────────────────────────────────────────────────────

/** The 40 px icon circle a first-question row leads with (the prototype's `.row .ico`). */
function RowIcon({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden
      className="grid h-10 w-10 flex-none place-items-center rounded-full text-ink"
      style={{ background: 'color-mix(in srgb, rgb(var(--color-gild)) 20%, transparent)' }}
    >
      {children}
    </span>
  );
}

/**
 * 🗂 A FRAMED WHITE GROUP (Card Maker HYBRID, owner-approved 17 Nov — REMOVES 8 "Hairlines between rows → framed white
 * groups (clean look)"). The app's one frame (`.sn-frame`, every value a frame token), 14 px sides as drawn (corners are the frame token's); its rows lose their hairlines; an optional mono label with its small aside and its ⓘ on the right.
 */
/**
 * 📍 THE CARD'S BRANCH — the house dropdown (`PickMenu`) in place of a raw <select>, posting the SAME `branch_id` field
 * through a hidden input ('' = main). A lapsed branch stays listed, not pickable, so a card filed under it keeps naming it.
 */
function CardBranchPick({ branches, defaultValue }: { branches: { id: string; label: string; usable?: boolean }[]; defaultValue: string }) {
  const MAIN = 'main';
  const [value, setValue] = useState(defaultValue || MAIN);
  const options = [
    { key: MAIN, label: 'You (main)' },
    ...branches.map((b) =>
      b.usable === false ? { key: b.id, label: `${b.label} (not active)`, disabledNote: 'Not active' } : { key: b.id, label: b.label },
    ),
  ];
  return (
    <>
      <input type="hidden" id="branch_id" name="branch_id" value={value === MAIN ? '' : value} />
      <PickMenu label="Branch" value={value} options={options} onPick={setValue} dataAttr="data-card-branch" className="!h-11 w-[150px] flex-none" />
    </>
  );
}

function MakerGroup({ id, label, aside, tip, line, children }: { id: string; label?: string; aside?: string; tip?: string; /** The group's one summary line, as its fold read on the shipped page. */ line?: string; children: ReactNode }) {
  return (
    <section
      data-maker-group={id}
      aria-label={label}
      className="sn-frame !px-3.5 !py-1 [&_[data-form-row]]:!border-t-0 [&_[data-maker-row]]:!border-t-0"
    >
      {label ? (
        <div className="flex min-h-[36px] items-center justify-between gap-2 pb-1 pt-2.5" data-maker-group-label="">
          <span className="text-[12px] font-semibold text-ink/55">{label}</span>
          <span className="flex items-center gap-1.5">
            {aside ? <small className="text-[12.5px] text-ink/55">{aside}</small> : null}
            {tip ? (
              <InfoTip label="" ariaLabel={`About ${label}`}>
                <span className="block font-semibold">{label}</span>
                <span className="mt-1 block">{tip}</span>
              </InfoTip>
            ) : null}
          </span>
        </div>
      ) : null}
      {line ? <p className="pb-1 text-[13px] leading-snug text-ink/60" data-maker-group-line="">{line}</p> : null}
      {children}
    </section>
  );
}

/** The Services sheet: a group's kinds, by their category (the option's hint), in the order they come. */
function byCategory(opts: readonly CategoryChoice[]): [string, CategoryChoice[]][] {
  const out = new Map<string, CategoryChoice[]>();
  for (const o of opts) {
    const k = o.hint ?? '';
    out.set(k, [...(out.get(k) ?? []), o]);
  }
  return [...out];
}

/** The question, verbatim as ruled (6058): "How many a day" read as confusing. */
/** The per-service question (owner 13 Nov 2026, DECISION_LOG d8ec0922 — "THE DAILY LIMIT IS PER SERVICE"). */
export const SAME_DAY_QUESTION = 'How many events a day can this service take?';

/**
 * ⚖ SAME-DAY CAPACITY — PER SERVICE CARD (`vendor_services.daily_capacity`, posted as `daily_capacity`). A −/＋ stepper from
 * 1, never past the plan's bookings per date per card (owner 2026-11-06; the save refuses past it too).
 *   · a NEW card posts 1 unless they change it (owner: default 1);
 *   · a saved card with a number shows and posts its number;
 *   · a saved card stored BLANK ("up to your plan's number") shows that number and posts blank until a person taps −/＋ —
 *     opening and saving never writes a figure nobody chose;
 *   · a card with time slots: the slots set how many at once — said, and the stored number posts unchanged.
 */
/** 📝 The card's description and video link — the house typed rows, each posting its own column. */
function AboutRows({ description, videoUrl }: { description: string; videoUrl: string }) {
  const [words, setWords] = useState(description);
  const [link, setLink] = useState(videoUrl);
  return (
    <>
      <div data-maker-row="description">
        <TypedRow
          name="Description"
          value={words}
          empty="A few sentences about this card"
          placeholder="What makes this service yours, in a few sentences."
          long
          boxed
          maxLength={DESCRIPTION_MAX}
          onType={setWords}
          onKeep={setWords}
          data="description"
        />
        <input type="hidden" name="description" value={words} />
      </div>
      <div data-maker-row="video-link">
        <TypedRow
          name="Video link"
          about={{ title: 'Video link', words: 'A link to a video on YouTube, Facebook, TikTok or Vimeo. Not the 30-second clip.' }}
          value={link}
          empty="Paste a link"
          placeholder="https://youtu.be/…"
          inputMode="url"
          maxLength={VIDEO_URL_MAX}
          check={videoUrlProblem}
          onType={setLink}
          onKeep={setLink}
          data="video-link"
        />
        <input type="hidden" name="video_url" value={link} />
      </div>
    </>
  );
}

function SameDayRow({
  editing,
  bookingsPerDate,
  sharedSchedule = null,
  style = null,
  onCount,
  startAt = null,
}: {
  editing: MakerEditing | null;
  bookingsPerDate: { cap: number | null; help: string | null } | null;
  /** RW-67: a shared schedule's own number is what holds — said in the row's ⓘ, never three numbers side by side. */
  sharedSchedule?: { name: string; perDay?: number | null } | null;
  /** 🗓 The card's style (step 3): Made to order asks "Orders for one day", Rented by the piece "How many do you have"
   *  — the SAME `daily_capacity`, renamed. Every other style (and Not set) asks today's question, unchanged. */
  style?: AvailabilityStyle | null;
  onCount?: (n: number) => void;
  /** 🧩 A Toolkit template's count ("One event a day" = 1) — it starts the counter in place of the stored number. */
  startAt?: number | null;
}) {
  const stored = startAt ?? (editing && editing.dailyCapacity.trim() !== '' ? Number(editing.dailyCapacity) : null);
  const cap = bookingsPerDate?.cap != null && Number.isFinite(bookingsPerDate.cap) ? bookingsPerDate.cap : null;
  // Rented by the piece has NO cap above 500 (owner ruling 3, 2026-11-19).
  const max = cardCountHasNoCap(style) ? Number.MAX_SAFE_INTEGER : Math.max(cap ?? DAILY_CAPACITY_MAX, stored ?? 0, 1);
  const ask = cardCountQuestion(style, SAME_DAY_QUESTION);
  const slots = (editing?.slots.length ?? 0) > 0;
  const blankStored = editing !== null && stored === null;
  const shown = stored ?? (blankStored && cap !== null ? cap : 1);
  const about = slots
    ? 'Time slots set how many at once instead — change them under Exact time slots, below.'
    : sharedSchedule?.perDay
      ? `It shares the ${sharedSchedule.name} schedule, which takes ${formatCount(sharedSchedule.perDay)} ${sharedSchedule.perDay === 1 ? 'event' : 'events'} a day — that is the number that holds.`
      : style === 'order'
        ? 'A client can order this card for a date while fewer than this many orders are due on it. Clients only ever see “available”.'
        : style === 'piece'
          ? 'Clients ask for how many they need. A date closes when all of them are out. Clients only ever see “available”.'
          : [`A client can book this card for an event on a date while fewer than this many events are booked on it.`, bookingsPerDate?.help ?? null]
              .filter(Boolean)
              .join(' ');
  return (
    <div data-maker-row="same-day" data-maker-count-style={style ?? ''}>
      <FormRow name={ask.name} line={ask.about || undefined} about={{ title: ask.counts, words: about }} data="same-day">
        {slots ? (
          <>
            <input type="hidden" name="daily_capacity" value={editing?.dailyCapacity ?? ''} />
            <span className="flex-none text-[14px] text-ink/60" data-maker-same-day-slots="">
              Set by time slots
            </span>
          </>
        ) : (
          <span className="flex flex-none" data-maker-same-day="">
            <FormCounter name="daily_capacity" value={shown} min={1} max={max} label={ask.counts} data="same-day" blankUntilTouched={blankStored} onCount={onCount} typeable={cardCountHasNoCap(style)} />
          </span>
        )}
      </FormRow>
    </div>
  );
}

/**
 * 🗓 AVAILABILITY — THE TOP OF BOOKING TERMS (Availability plan step 3, owner "ok" 2026-11-19, drawing
 * `prototypes/availability_steps_3_4_2026-11-19.html`). Three things, in this order:
 *   · "Recommended for <service>: <style>" + Use it (→ "Using it ✓"), read from the service's step-2 style. Left out
 *     when the service has no style set, or when that read was refused — a recommendation is never guessed;
 *   · the style, as ONE PickMenu dropdown (owner 2026-09-28). By the hour · Set times · Rooms by the night are listed
 *     as Coming soon and can't be picked (step 5). "Not set" keeps the card exactly as it books today;
 *   · one sentence: how Setnayan reads the card.
 * Posts `availability_present=1` + `availability_style` ('' = Not set). Motions: none.
 */
function AvailabilityBlock({
  serviceLabel,
  recommended,
  style,
  onPick,
  reads,
  templates = [],
  fromTemplate = null,
  onTemplate,
}: {
  serviceLabel: string;
  recommended: AvailabilityStyle | null;
  style: AvailabilityStyle | null;
  onPick: (s: AvailabilityStyle | null) => void;
  reads: string | null;
  /** 🧩 "From a template" (Toolkit templates drawing frame 3): the shop's installed availability templates. */
  templates?: readonly AvTemplate[];
  fromTemplate?: AvTemplate | null;
  onTemplate?: (t: AvTemplate | null) => void;
}) {
  const recName = recommended ? availabilityName(recommended) : null;
  const recPickable = recommended !== null && isCardPickableStyle(recommended);
  const using = recommended !== null && style === recommended;
  const options = [
    ...AVAILABILITY_STYLES.map((st) =>
      CARD_STYLES_COMING_SOON.has(st.value)
        ? { key: st.value, label: `${st.name} · Coming soon`, disabledNote: `${st.name} — coming soon. It can't be picked yet.` }
        : { key: st.value, label: st.name },
    ),
    { key: 'unset', label: AVAILABILITY_NOT_SET, hint: 'Books as it does today' },
  ];
  const current = style ? AVAILABILITY_STYLES.find((st) => st.value === style) : null;
  return (
    <div data-maker-availability="">
      <input type="hidden" name="availability_present" value="1" />
      <input type="hidden" name="availability_style" value={style ?? ''} />
      {/* 🃏 Drawn as the group's own rows (HYBRID: framed group, name left · pill right), like Schedule and Exact
          time slots below it — not a loose label over a bare dropdown. Same PickMenu, same posts. */}
      <FormRows width="short" data="availability-rows">
        {templates.map((t) => {
          const on = fromTemplate?.key === t.key;
          return (
            <div key={t.key} className="flex min-h-11 items-center justify-between gap-3 py-1" data-maker-availability-template={t.key}>
              <span className="min-w-0 text-sn-md text-ink/75">
                <span className="block text-sn-sm font-semibold text-ink/55">From a template</span>
                <b className="font-semibold text-ink">{t.name}</b> · {availabilityName(t.style)}
              </span>
              <ActionButton
                tone={on ? 'neutral' : 'brand'}
                quiet={on}
                icon={Check}
                label={on ? 'Using it ✓' : 'Use it'}
                onClick={() => onTemplate?.(on ? null : t)}
                data-maker-availability-template-use=""
              />
            </div>
          );
        })}
        {fromTemplate ? (
          <p className={HINT} data-maker-availability-template-reads="">
            {avReads(fromTemplate)}
          </p>
        ) : null}
        {recName ? (
          <div className="flex min-h-11 items-center justify-between gap-3 py-1" data-maker-availability-recommended={recommended ?? ''}>
            <span className="min-w-0 text-[14px] text-ink/75">
              Recommended for <b className="font-semibold text-ink">{serviceLabel}</b>: {recName}
            </span>
            {recPickable ? (
              <ActionButton
                tone={using ? 'neutral' : 'brand'}
                quiet={using}
                icon={Check}
                label={using ? 'Using it ✓' : 'Use it'}
                disabled={using}
                onClick={() => onPick(recommended)}
                data-maker-availability-use=""
              />
            ) : (
              <span className="flex-none text-[13px] text-ink/55" data-coming-soon="">Coming soon</span>
            )}
          </div>
        ) : null}
        <ChosenRow
          name="Availability"
          label="How this card books"
          value={style ?? 'unset'}
          buttonText={current ? current.name : AVAILABILITY_NOT_SET}
          options={options}
          onPick={(k) => onPick(k === 'unset' ? null : isCardPickableStyle(k) ? k : null)}
          dataAttr="data-maker-availability-style"
          data="availability"
          below={
            reads ? (
              <p className={HINT} data-maker-availability-reads="">
                {reads}
              </p>
            ) : undefined
          }
        />
      </FormRows>
    </div>
  );
}

/**
 * 🗓 MADE TO ORDER — "Order at least N days before the date they need it" (step 3, owner ruling 1: kept BESIDE "Book
 * ahead (months)", which stays advice; this one is a hard rule, checked when a couple asks). Posts `order_lead_days`;
 * 0 = no rule. A stored blank shows 0 and posts blank until a tap — opening and saving never writes a number.
 */
function OrderLeadRow({ stored, onCount }: { stored: number | null; onCount: (n: number) => void }) {
  return (
    <div data-maker-row="order-lead" className="sn-rise">
      <FormRow
        name="Order at least"
        line="days before the date they need it"
        about={{ title: 'Order at least', words: 'A client can’t order this card for a date sooner than this many days away. 0 = no rule.' }}
        data="order-lead"
      >
        <span className="flex flex-none" data-maker-order-lead="">
          <FormCounter name="order_lead_days" value={stored ?? 0} min={0} max={365} label="Days to order ahead" data="order-lead" blankUntilTouched={stored === null} onCount={onCount} />
        </span>
      </FormRow>
    </div>
  );
}

/**
 * 🛠 MADE TO ORDER — "Usual preparation time" (owner 19 Nov, DECISION_LOG "AVAILABILITY FINALIZED"): how many days an
 * order is being made before its date. Each order is counted IN PROGRESS on every one of those days, not only on the
 * date it is due. Kept apart from "Order at least" (the couple's rule). Posts `usual_prep_days`; 0 = counted on the due
 * date only. A stored blank shows 0 and posts blank until a tap — opening and saving never writes a number.
 */
function UsualPrepRow({ stored }: { stored: number | null }) {
  return (
    <div data-maker-row="usual-prep" className="sn-rise">
      <FormRow
        name="Usual preparation time"
        line="days to make one order"
        about={{
          title: 'Usual preparation time',
          words: 'An order counts as in progress on each of these days before its date, not only on the date. 0 = only on the date.',
        }}
        data="usual-prep"
      >
        <span className="flex flex-none" data-maker-usual-prep="">
          <FormCounter name="usual_prep_days" value={stored ?? 0} min={0} max={365} label="Days to make one order" data="usual-prep" blankUntilTouched={stored === null} />
        </span>
      </FormRow>
    </div>
  );
}

/**
 * One row: icon · title over a one-line summary · its control on the right. Pressable (a sheet opens) when
 * `onPress` is given; otherwise the right-hand control is the thing pressed.
 */
function MakerRow({
  icon,
  title,
  line,
  lineTone = 'mute',
  right,
  onPress,
  label,
  data,
}: {
  icon?: ReactNode;
  title: string;
  line?: string;
  lineTone?: 'mute' | 'brand';
  right?: ReactNode;
  onPress?: () => void;
  label?: string;
  data: string;
}) {
  const body = (
    <>
      {icon ? <RowIcon>{icon}</RowIcon> : null}
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-medium leading-tight text-ink">{title}</span>
        {line ? (
          <span className={`line-clamp-2 block text-[13.5px] leading-snug ${lineTone === 'brand' ? 'text-sn-accent' : 'text-ink/55'}`}>{line}</span>
        ) : null}
      </span>
      {right ? <span className="flex min-w-0 max-w-[55%] flex-none items-center justify-end">{right}</span> : null}
    </>
  );
  if (onPress) {
    return (
      <button type="button" onClick={onPress} aria-label={label} className="sn-press flex min-h-[58px] w-full items-center gap-2 py-2 text-left" data-maker-row={data}>
        {body}
      </button>
    );
  }
  return (
    <div className="flex min-h-[58px] items-center gap-2 py-2" data-maker-row={data}>
      {body}
    </div>
  );
}

/** Time slots — open to every plan (owner 2026-10-14). Existing ones can be removed; new ones added; all save with the card. */
function SlotRows({ existing }: { existing: VendorServiceTimeSlot[] }) {
  const [adds, setAdds] = useState<number[]>([]);
  const next = useRef(0);
  return (
    <div className="space-y-2" data-maker-slots="">
      <p className="text-[15px] text-ink">Exact time slots <span className="text-[13px] text-ink/55">· fixed times clients pick · every plan</span></p>
      {existing.map((s) => (
        <label key={s.slot_id} className="flex min-h-11 cursor-pointer items-center justify-between gap-3">
          <span className="text-[14px] text-ink">
            {s.slot_label} · {formatSlotTime(s.start_time)}–{formatSlotTime(s.end_time)} · {formatCount(s.slot_capacity)} at once
          </span>
          <span className="flex items-center gap-2 text-[13px] text-ink/55">
            Remove
            <input type="checkbox" name="remove_slot_id" value={s.slot_id} className="h-5 w-5 accent-[rgb(var(--color-danger))]" />
          </span>
        </label>
      ))}
      {adds.map((k) => (
        <div key={k} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <input name="new_slot_label" maxLength={60} aria-label="Slot name" className="input-field col-span-2 sm:col-span-1" />
          <input name="new_slot_start" type="time" step={1800} aria-label="Starts" className="input-field" />
          <input name="new_slot_end" type="time" step={1800} aria-label="Ends" className="input-field" />
          <input name="new_slot_capacity" type="number" min={1} step={1} placeholder="1" aria-label="How many at once" className="input-field" />
        </div>
      ))}
      <button
        type="button"
        onClick={() => setAdds((cur) => [...cur, next.current++])}
        className="sn-press inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sn-accent"
      >
        <Plus className="h-4 w-4" strokeWidth={2} />
        Add a time slot
      </button>
    </div>
  );
}

// ── The kind sheet's rows ───────────────────────────────────────────────────

function KindGroup({ heading, note, children }: { heading: string; note?: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <p className={`pt-3 ${SHEET_LABEL}`}>{heading}</p>
      {note ? <p className="text-[13px] text-ink/55">{note}</p> : null}
      <div className="divide-y" style={{ borderColor: line }}>{children}</div>
    </div>
  );
}

/**
 * One kind of service, as a row.
 *
 * 🔒 A LOCKED ROW IS NOT A BUTTON THAT WORKS. It is disabled, not merely styled grey — a row that looks refused and
 * still picks is the worst of both, and its refusal would land on the far side of a whole authored card.
 */
function KindRow({
  opt,
  on,
  onPick,
}: {
  opt: CategoryChoice;
  on: boolean;
  onPick: () => void;
}) {
  const locked = opt.standing === 'locked';
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={locked}
      title={locked ? opt.why : undefined}
      onClick={onPick}
      className="sn-press flex min-h-[52px] w-full items-center gap-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-55"
      data-kind-row={opt.value}
    >
      <RowIcon><List aria-hidden className="h-5 w-5" strokeWidth={1.75} /></RowIcon>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] text-ink">{opt.label}</span>
        {opt.hint || locked ? (
          <span className="block truncate text-[13px] text-ink/55">{locked ? 'Needs a bigger plan' : opt.hint}</span>
        ) : null}
      </span>
      {on ? (
        <Check aria-hidden className="h-5 w-5 flex-none" style={{ color: 'rgb(var(--color-ok))' }} strokeWidth={2.2} />
      ) : (
        <ChevronRight aria-hidden className="h-4 w-4 flex-none text-sn-accent" strokeWidth={2} />
      )}
    </button>
  );
}

// ── Audience chips (the coverage-panel idiom, split for reading) ────────────
// parity:ignore-start — belongs to the sibling coverage form above. The field
// name here is `coverageField`, whose TYPE admits only the two shipped
// vendor_coverages column names, so this passthrough can never grow a third.

function ChipGroup({
  heading,
  blurb,
  options,
  coverageField,
  selected,
  onToggle,
  disabled,
}: {
  heading: string;
  blurb: string;
  options: AudienceOption[];
  /** The vendor_coverages column this group writes. Exhaustive by type. */
  coverageField: 'event_types' | 'faiths';
  selected: string[];
  onToggle: (key: string) => void;
  disabled: boolean;
}) {
  if (options.length === 0) return null;
  return (
    <div className="space-y-2">
      <p className="text-[12px] font-semibold" style={{ color: 'var(--m-slate-3)' }}>
        {heading}
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = selected.includes(o.key);
          return (
            <label
              key={o.key}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs"
              style={{
                borderColor: on ? 'var(--m-orange-3)' : line,
                background: on ? 'var(--m-orange-4)' : paper,
                color: on ? 'var(--m-orange-2)' : 'var(--m-slate)',
                opacity: disabled ? 0.5 : 1,
              }}
            >
              <input
                type="checkbox"
                name={coverageField}
                value={o.key}
                checked={on}
                disabled={disabled}
                onChange={() => onToggle(o.key)}
                className="hidden"
              />
              {on ? <Check aria-hidden className="h-3 w-3" strokeWidth={2.5} /> : null}
              {o.label}
            </label>
          );
        })}
      </div>
      <p className="text-[11px]" style={{ color: 'var(--m-slate-3)' }}>{blurb}</p>
    </div>
  );
}
// parity:ignore-end

// ── The sheet container ─────────────────────────────────────────────────────

/**
 * A bottom sheet. It holds CHOICES and SIBLING FORMS only — never a field of the card form: it portals to `<body>`
 * (see below), and a portalled input is outside the card's `<form>`, so it would never post (the 2026-09-07 → 10-14
 * fault this rebuild ended).
 *
 * Keeps the shipped primitive's contract — role="dialog", aria-modal, aria-labelledby, Esc, focus trap + restore,
 * scroll lock, backdrop-dismiss, via `useModalA11y` — and is hidden with the `hidden` attribute when shut, so a
 * sibling form's typed state survives a close.
 *
 *   • the root carries NO Tailwind display utility (`.flex` would out-cascade `[hidden]{display:none}`);
 *   • toggling display none→block restarts the CSS animation, so the rise replays on every open.
 */
function CanvasSheet({
  id,
  title,
  open,
  onClose,
  confirmLabel = 'Update card',
  footer = null,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onClose: () => void;
  /** The explicit confirm at the sheet's foot (owner 2026-07-28). Pass null when the sheet carries its own control. */
  confirmLabel?: string | null;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalA11y({ open, onClose, containerRef: dialogRef });

  /**
   * 🔝 ABOVE THE FRAME THAT HOSTS THE MAKER (live 2026-11-06). The maker is also drawn INSIDE a sheet — Today's "What you
   * offer → ＋ Start" opens it in the shared `Sheet` (`setup-offer-fold.tsx`), which sits on the modal layer (z-50). This
   * root was `z-40` (the pop layer), so every sheet the maker opens — What you offer, Ask us, Preview, Who it's for,
   * Delete — opened BEHIND that sheet: the tap looked dead and a new supplier could not make a card from Today. It takes
   * the house layer above the modal (`--sn-z-toast`, the one the report sheet and the pay confirm already open over a
   * Sheet on), so it clears the standalone page and the Today sheet alike. 🔒 `the-maker-sheets-open-on-top.test.ts`.
   *
   * 🔑 PORTAL TO <body> — `position: fixed` is relative to the nearest TRANSFORMED ancestor, and `.sn-page-enter`
   * carries an identity transform (measured 2026-09-07: the backdrop was 184 px tall). The same fix
   * `category-search-overlay.tsx` and `team-summary-chip.tsx` carry.
   */
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  return createPortal(
    <div hidden={!open} className="fixed inset-0 z-sn-toast">
      {/* Phone: the one scrim (`<OverlayBackdrop>`, owner 2026-10-29). Desktop: the canvas stays clear beside the sheet
          (it is the live preview), so a clear catcher closes it instead. */}
      <OverlayBackdrop onClose={onClose} className="lg:hidden" />
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 hidden cursor-default lg:block" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className={`sn-canvas-sheet absolute inset-x-0 bottom-0 mx-auto max-h-[86dvh] ${
          'lg:inset-y-0 lg:left-auto lg:right-0 lg:mx-0 lg:my-auto lg:h-fit lg:max-h-[86dvh] lg:max-w-[420px] lg:rounded-3xl lg:mr-6'
        } w-full max-w-[560px] overflow-y-auto rounded-t-3xl border shadow-[0_-12px_40px_rgba(0,0,0,0.18)] focus:outline-none`}
        style={{ borderColor: line, background: paper }}
      >
        <header
          className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b px-4 py-3 backdrop-blur"
          style={{ borderColor: line, background: 'color-mix(in srgb, var(--m-paper) 92%, transparent)' }}
        >
          <h2 id={`${id}-title`} className="text-[17px] font-semibold leading-snug" style={{ color: 'var(--m-ink)' }}>
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-11 w-11 flex-none items-center justify-center rounded-full"
            style={{ color: 'var(--m-slate-2)' }}
          >
            <X aria-hidden className="h-5 w-5" strokeWidth={2} />
          </button>
        </header>
        <div className="sn-canvas-rise space-y-3 px-4 pb-[max(env(safe-area-inset-bottom),16px)] pt-3">
          {children}
          {footer}
          {confirmLabel !== null ? (
            // type="button" is LOAD-BEARING: a default-submit button inside a form would submit it.
            // The shipped ActionButton, green — the press that closes a picker (makers prototype 7 Nov 2026).
            <div className="flex justify-center" data-sheet-confirm="">
              <ActionButton type="button" tone="ok" main icon={Check} onClick={onClose} label={confirmLabel} />
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * 🏢 What "Copy to another branch" needs from the maker (owner 2026-11-14, item 10): where else the card may go (every
 * usable location but its own — `branchCopyTargets`, the same rule the server re-checks), its location's name, and its
 * headline price on its own basis for the "<here> is ₱X" line.
 */
function branchCopyProps(
  editing: MakerEditing,
  initial: CanvasInitial | null,
  branches: { id: string; label: string; usable?: boolean }[],
) {
  const targets = branchCopyTargets(
    branches.map((b) => ({ id: b.id, label: b.label, status: b.usable === false ? 'expired' : 'active' })),
    editing.branchId || null,
  );
  const here = editing.branchId ? (branches.find((b) => b.id === editing.branchId)?.label ?? 'This branch') : 'Main';
  const p = initial?.pricing;
  const basis = p?.pricing_basis ?? 'fixed';
  const herePricePhp = basis === 'per_pax' ? (p?.per_pax_price_php ?? null) : basis === 'per_hour' ? (p?.hour_base_php ?? null) : (p?.starting_price_php ?? null);
  const priceWord = basis === 'per_pax' ? 'Per guest' : basis === 'per_hour' ? 'The base, for the first hours' : 'Price there';
  return { serviceId: editing.serviceId, targets, hereLabel: here, herePricePhp, priceWord };
}
