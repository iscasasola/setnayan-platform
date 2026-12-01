'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCheck, ChevronRight, Eraser, Info, LogIn, MailCheck, PenLine, RotateCw, SkipForward } from 'lucide-react';

import { ActionButton, useFitRow } from '@/components/action-button';
import { Count, Fill } from '@/components/count';
import { pushUndo } from '@/app/dashboard/[eventId]/guests/_components/undo-store';
import { UndoToastHost } from '@/app/dashboard/[eventId]/guests/_components/undo-toast';
import { SubmitButton } from '@/app/_components/submit-button';
import {
  OPEN_SHOP_ERRORS,
  OPEN_SHOP_LOGO_REQUIRED,
  OPEN_SHOP_PHONE_BOX_ERROR,
  isValidOpenShopEmail,
} from '@/lib/open-shop-validation';
import { openShopErrorField, refusalStep, openShopErrorWords, type OpenShopField } from '@/lib/open-shop-error-field';
import { InfoTip } from '@/app/_components/info-tip';
import { Fold } from '@/app/_components/fold';
import { TakenSignIn } from './taken-sign-in';
import { formatPhoneDigits, phoneBoxState, phoneDigitsFromTyped } from '@/lib/open-shop-phone';
import { PhoneField } from './phone-field';
import { SERVICE_GROUPS, VENDOR_CATEGORY_LABEL } from '@/lib/vendors';
import { titleCasePersonName } from '@/lib/person-name-case';
import { AddressPreview } from './address-preview';
import { NameHold } from './name-hold';
import { SHOP_NAME_HELD_MESSAGE } from '@/lib/shop-name-hold';
import { locationStepError } from '@/lib/open-shop-location-gate';
import { isPhPhone } from '@/lib/ph-phone';
import { CityPin } from './city-pin';
import { EventTiles, supplierEventWords, type EventTileOption } from './event-tiles';
import { ServiceCards, placeIndex, type PickedService, type SpecialtyField, type SpecialtyPicks } from './service-cards';
import { ServicesAtEvents, eventsTheyCanServe } from './services-at-events';
import { PLAN_AGREE_ERROR, PlanAgree, PlanOnLastScreen } from './plan-sheet';
import { OverlayBackdrop } from '@/app/_components/overlay-backdrop';
import { useModalA11y } from '@/lib/use-modal-a11y';
import { useRidingRow } from '@/app/_components/typing-band';
import {
  FIELD_FACT,
  FIRST_CARD_FIELD,
  FIRST_CARD_TITLE_MAX,
  DONE_FREE_LINE,
  DONE_FREE_ROW,
  FIRST_CARD_PRICED_LINE,
  ONBOARDING_HEADS,
  ONBOARDING_STEP_NAMES,
  OPEN_YOUR_COORDINATION_HEAD,
  OPEN_YOUR_SHOP_FREE_LINE,
  OPEN_YOUR_SHOP_HEAD,
  APPROVE_PAGE,
  PAGE_LINK_LINE,
  PAGE_PARTNERS_EMPTY,
  TRUSTED_PARTNERS,
  YOUR_PAGE_HEAD,
  SELF_SERVE_CHECK_NOTE,
  selfServeFactsFor,
  SELF_SERVE_LATER,
  checkFactEmpty,
  checkRows,
  draftFirstCard,
  firstCardRefusal,
  firstMissing,
  parseCardPrice,
  type CheckFact,
  type FirstCardChoice,
} from '@/lib/supplier-onboarding';
import {
  EXTRA_SERVICES_FIELD,
  MAIN_SERVICE_EVENTS_FIELD,
  SPECIALTIES_FIELD,
  eventsForService,
  holdsMoreThanFree,
  planSplit,
} from '@/lib/open-shop-more-services';
import { SignInHereLink } from '@/app/_components/auth/sign-in-here-link';
import { useStaleBuild } from './use-stale-build';
import { ServicePicker, type PickerParentView, type PickerLeafView } from '@/app/_components/service-picker';
import { becomeVendor } from '../actions';
import { SHOP_NAME_MAX, shopNameCounter } from '@/lib/business-slug';
import { ANY_OAUTH_ENABLED, OAuthButtonRow } from '@/app/_components/oauth-button-row';
import { DesktopOAuthButtons } from '@/app/_components/desktop-oauth-buttons';
import { NativeOAuthButtons } from '@/app/_components/native-oauth-buttons';
import { FirstRunBrand } from '@/app/_components/first-run-brand';
import { TurnstileField } from '@/app/_components/auth/turnstile-field';
import { TERMS_FIELD, TERMS_REQUIRED_MESSAGE } from '@/lib/terms-agreement';
import { OPEN_SHOP_ACCOUNT_ERRORS, OPEN_SHOP_PASSWORD_MIN, PREFILLED_ACCOUNT_EMAIL_FIELD, shopOwnerNameOf } from '@/lib/open-shop-account';
import {
  OPEN_SHOP_DRAFT_KEY,
  parseOpenShopDraft,
  restoresOnThisLoad,
  serializeOpenShopDraft,
} from '@/lib/open-shop-draft';
import { formatCount } from '@/lib/format-number';
import { FirstCardDraft } from './first-card-draft';
import { PasswordField } from '@/app/_components/password-field';
import { fairRefusal, findFairHits } from '@/lib/fair-presentation';
import type { ClaimWord } from '@/lib/service-card-checks';
import { FairNote } from '@/app/_components/fair-note';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { COORDINATOR_TRADE_SERVICES, firstCoordinationPick } from '@/lib/coordinator-trade';
// 🔵 The supplier blue look (owner 19 Nov: the onboarding wears it) — the dashboard's own token scope, re-used.
import '@/app/vendor-dashboard/_components/supplier-look.css';
import { useOpenShopHead } from './open-shop-layer';
import { InBusinessSinceInput } from '@/app/_components/in-business-since-input';
import { VenueSizeFields } from '@/app/_components/venue-size-fields';
import { parseVenueSize, venueSizeLine } from '@/lib/venue-size';
import { IN_BUSINESS_SINCE_HELP, IN_BUSINESS_SINCE_LABEL, inBusinessSinceLine, parseInBusinessSince } from '@/lib/in-business-since';

/**
 * The supplier sign-up door — `/open-shop`. 🚪 SINCE 19 NOV 2026 IT IS DOOR B OF THE ONE SUPPLIER ONBOARDING (owner
 * "supplier both on boarding approved", drawing `36jmQMWrANcgd2HxihAUw5` v3/v4; the vocabulary is
 * `lib/supplier-onboarding.ts`). FIVE screens on ONE always-mounted form (inputs persist; one submit at the end):
 *
 *   1 · Open your shop     — PB1: the shop name and what you do (the main service) on ONE screen
 *   2 · Create your account — Google / Apple / Email · Terms. SECOND, never last (owner: "second, not last")
 *   3 · Check your shop    — ONE list, a sheet per fact: name · contact · what you do · events · where (the map pin
 *                            stays) · number. Every fact the old steps collected is one of these sheets — none dropped.
 *   4 · Your first service card — drafted from the category + service; the supplier types the price.
 *                            Approve (needs a price) · Edit (the shipped Card Maker, once the shop opens) · Skip
 *   5 · You're all set     — the plan sits here (`PlanOnLastScreen`), then Open my shop. Then Today's welcome.
 *
 * What the 5-step wizard was (Name · What you do · Where · About you · Your account) is listed in STATUS.md's
 * "removed / changed" for this PR. The v16 contract below still holds for every box it describes; only WHERE each box
 * sits moved.
 *
 * ── THE CONTRACT IS PROTOTYPE v16 (owner, 6 Nov: "those are the last fixes") ──────────────────────────────────────
 * `prototypes/open_shop_redesign_2026-11-06/open-shop-redesign-v16.html` in the specs repo, its "Click through it".
 * DECISION_LOG 2026-11-06: "FOUR CALLS ANSWERED" (account LAST; "In business since" and the logo leave the door — the
 * year came BACK on 1 Dec 2026, owner "Ask it in signup", DECISION_LOG 48fb86cf, as a Check your shop row; events
 * as photo tiles), "EVERY EVENT TYPE STARTS TICKED", "REDESIGN APPROVED" (every error under its own box), "SERVICES
 * SIT TOGETHER, A METER NAMES THE PLAN", "THE PLAN METER COUNTS CATEGORIES AND SERVICES PER CATEGORY". The v16 fixes:
 *   ① a third and fourth category always add (frame → tile → row); the card a pick lands in scrolls in and flashes;
 *   ② the plan explainer opens on Continue (sheet on a phone, the right pane when wide) when the picks are more than
 *     Free holds — one box to tick, then Continue; a one-line hint + ⓘ stays inline;
 *   ③ specialties compile — closed with picks = the picks + "+ Add"; open = the chips + Done;
 *   ④ under each ticked event, your services as chips (untick per event; greyed where not offered);
 *   ⑤ "About you" is its own step; "Your account" is three equal buttons, Email opening email + password in place.
 *
 * The logo is NOT asked here (A2, 2026-11-06 — signed out it could not upload); it is asked right after the shop
 * opens (`/open-shop/logo`). Website, social links, documents and the rest continue on Today's checklist.
 *
 * ── THE ACCOUNT IS CREATED INSIDE THE LAST STEP (owner 2026-09-22, the last step since 2026-11-06) ────────────────
 * With no session (`guest`), step 5 carries Google / Apple / Email; Email opens the email + password boxes in place,
 * and ONE submit creates the account and the shop (`becomeVendor` → `decideOpenShopAccount` →
 * `createVendorAccountForShop`). "Have an account? Sign in" opens the sign-in pane (a third pane at ≥768, a bottom
 * sheet on a phone — `SignInHereLink pane`): on success the server page re-renders with the account and this component
 * keeps its state, so everything typed stays and step 5 simply loses its account half.
 *
 * Google / Apple genuinely LEAVE the page, so the typed steps are parked in a one-hour, same-tab draft
 * (`lib/open-shop-draft.ts`, never the password) and restored when the OAuth callback lands back here.
 */
/** Five screens (`ONBOARDING_SCREENS`): 1 open · 2 account · 3 check · 4 card · 5 done. */
export type Step = 1 | 2 | 3 | 4 | 5;
const TOTAL_STEPS = 5;
/** The account screen — SECOND (owner 19 Nov). Google / Apple leave from here, and come back here. */
const ACCOUNT_STEP = 2;
/** "Check your shop" — the list whose rows open a sheet each. */
const CHECK_STEP = 3;
/** The first service card. */
const CARD_STEP = 4;

/** A row's sheet title (PB3·a / P3·a): the fact said in full, where the row says it short. */
const SHEET_TITLE: Partial<Record<CheckFact, string>> = {
  name: 'Shop name',
  categories: 'Your services',
  events: 'Events you serve',
  where: 'Where you are',
  contact: 'Contact person',
  number: 'Contact number',
  since: IN_BUSINESS_SINCE_LABEL,
  room: 'Room size & capacity',
};

export function OpenShopWizard({
  mode,
  accountName = null,
  serviceLabels,
  serviceTree = [],
  savedServiceLabel = null,
  existingSlug = null,
  eventTypeOptions: rosterIn,
  logoDisplayMap,
  fairWords = null,
  defaults,
  error,
  refusalStamp = 0,
  plan = null,
  storeShell = false,
  feeNotice = null,
  initialStep = 1,
  guest = false,
  coordinator = false,
  oauth = { show: false, desktop: false, native: false },
  signInHref = '/login?next=%2Fopen-shop&as=vendor',
  planCategories = [],
  specialties = {},
  emailTaken = false,
  sentTo = null,
  sentToNext = null,
  accountKey = 'guest',
  prefilledAccountEmail = null,
  invitedBy = null,
  venueServices = ['venue'],
}: {
  /**
   * 🤝 The shop whose invite link opened this setup (Invite a supplier v3, owner 16 Nov): one "Invited by <shop>" line
   * on top; the setup itself is unchanged. Null = not invited.
   */
  invitedBy?: string | null;
  /**
   * 🔁 WHO THE PAGE WAS DRAWN FOR (walk 13 Nov, F-W1-13) — the signed-in account's id, or 'guest'. The boxes filled
   * FROM the account (the name, the company email) are keyed on it, so when the account changes while the wizard is
   * open (the sign-in pane, another tab) they are redrawn with the NEW account's values instead of keeping the old.
   */
  accountKey?: string;
  /**
   * The company email box was prefilled with the ACCOUNT's email (no shop email on record yet). Posted beside it, so
   * the server can tell an untouched prefill from a typed address and re-read the account that actually submits.
   */
  prefilledAccountEmail?: string | null;
  /**
   * "How many categories you can run depends on your plan ⓘ" — one line per plan, read from `TIER_CAPS` by
   * `categoryLadder()` on the server (never typed here). Empty = the ⓘ is not drawn.
   */
  planCategories?: { plan: string; categories: string }[];
  /**
   * ③ Each service's specialty questions — the chip-shaped refinements of its own schema (`canonical_service_schemas`,
   * read by `fetchCategoryChipRefinementsMany` on the server). A service with none shows no "+ Specialties".
   */
  specialties?: Record<string, SpecialtyField[]>;
  /** `?taken=1`: the email already has an account — step 5's email box becomes a sign-in, right here. */
  emailTaken?: boolean;
  /** `?check_inbox=`: the shop is open, the account waits for its email link — say so, with the address. */
  sentTo?: string | null;
  /** Where that screen's "sign in" lands — the welcome the email link opens (it may carry the drafted card). */
  sentToNext?: string | null;
  /**
   * "Free to join, and here is when you DO pay" — composed on the server by
   * `bookingFeeJoinDisclosure(await readBookingFeeJoinSchedule())`, so the rate
   * is the owner's live one and is NEVER typed in this file. Null when the fee
   * system is dark, and the wizard then says nothing about it.
   */
  feeNotice?: { headline: string; detail: string } | null;
  /** 'create' = no shop yet · 'complete' = shop exists but was never named. */
  mode: 'create' | 'complete';
  serviceLabels?: Record<string, string>;
  /** parent -> branch -> leaf tree (first-party SKUs already stripped).
   *  Empty = the taxonomy read failed; the wizard falls back to the flat
   *  select so a hiccup can never block a vendor from opening a shop. */
  serviceTree?: PickerParentView[];
  /** Display name for an already-saved pick, so a re-run shows a NAME. */
  savedServiceLabel?: string | null;
  /** The address this shop ALREADY holds. Present = it is settled and cannot
   *  be changed (owner 2026-08-10), so the picker renders read-only. */
  existingSlug?: string | null;
  /** The event types a vendor can serve (admin-driven roster), with the photo each one wears. */
  eventTypeOptions: EventTileOption[];
  /** Owned shop id (null before the row exists). */
  vendorProfileId?: string | null;
  /** r2Ref → 24h display URL, so an already-uploaded logo paints in "Your shop at a glance". */
  logoDisplayMap?: Record<string, string>;
  /** 🚫 The claim-word list (no shop yet, so no allowances) — the name's live note. Absent/`null` = unread. */
  fairWords?: ClaimWord[] | null;
  defaults: {
    shopName: string;
    logoUrl: string;
    primaryService: string;
    eventTypes: string[];
    locationCity: string;
    hqAddress: string;
    contactName: string;
    contactPosition: string;
    contactPhone: string;
    contactEmail: string;
    /** 🗓 The shop's saved year (`in_business_since_year`), '' when none — owner 1 Dec 2026, "Ask it in signup". */
    inBusinessSince?: string;
  };
  error?: string;
  /** W1-B3 — a fresh value on every server render that carries `?error=` (the page stamps it), so a refusal that comes
   *  back WITHOUT a remount (a server action's redirect is a soft navigation onto the same page) is still shown. */
  refusalStamp?: number;
  /** W1-B21 — `?plan=` from /for-suppliers' "Start on Plus / Pro / Ultra" (whitelisted by `parseSupplierPlan`). */
  plan?: string | null;
  /**
   * 🍎 IN-APP SUPPLIER DOOR (controller 22 Nov, drawing `app_supplier_door_2026-11-22`): the page was asked for by the
   * App Store / Play Store shell (`isStoreShellRequest`). The app sells no plan and shows no price, so the wizard holds
   * the picks to what Free allows (one service — `freeOnly` on the cards), never opens the plan explainer, says only
   * "Add more later." at the pick, and keeps step 5's fee line with no ⓘ and no number. Held by
   * `the-app-supplier-door-names-no-price.test.ts`.
   */
  storeShell?: boolean;
  /** 📏 The main-service keys that make this shop a VENUE (`venueServiceKeys`, the server's own derivation) — those
   *  shops are asked their room on Check your shop (controller 1 Dec 2026). */
  venueServices?: readonly string[];
  /** The signed-in account's own name. Shown READ-ONLY when present (owner
   *  2026-08-10: "your name (automatic from their account)") — presented, not
   *  asked. Falls back to an editable input when the account has none, because
   *  a locked EMPTY required field is a dead end. */
  accountName?: string | null;
  /** From `?step=` — the server sends `&step=N` when it rejects a field, so the
   *  wizard resumes on that step instead of discarding what was typed. */
  initialStep?: Step;
  /** No session: step 5 also creates the account (owner 2026-09-22). */
  guest?: boolean;
  /** `?as=coordinator` — step 2 opens on the coordination services (owner 2026-11-06). */
  coordinator?: boolean;
  /** OAuth visibility by shell, decided on the server exactly as /login does. */
  oauth?: { show: boolean; desktop: boolean; native: boolean };
  /** The no-JavaScript fallback for "Have an account? Sign in". */
  signInHref?: string;
}) {
  // Seeded from `?step=` so a SERVER rejection re-renders on the step that owns
  // the rejected field, instead of dumping the vendor back to the start with
  // everything they typed on later steps gone.
  // F-W1-06: the roster with the supplier door's words ("Other events", never "Celebration") — keys unchanged.
  const eventTypeOptions = useMemo(() => supplierEventWords(rosterIn), [rosterIn]);
  const [step, setStep] = useState<Step>(refusalStep(openShopErrorField(error), initialStep));
  /**
   * v19 MOTION (owner 7 Nov "make the signup fully animated"): the step SLIDES IN — from the right going forward, from
   * the left going back — on a step (or step-2 page) change ONLY. Null until the first move, so the page never slides
   * on load. The slide is a CSS animation on the panel that turns from `hidden` to shown (`.os-in-r` / `.os-in-l`,
   * globals.css), so a re-render never replays it; `prefers-reduced-motion` turns it off there.
   */
  const [dir, setDir] = useState<'fwd' | 'back' | null>(null);
  const slide = dir === 'fwd' ? 'os-in-r' : dir === 'back' ? 'os-in-l' : '';
  const [shopName, setShopName] = useState(defaults.shopName);
  // 🚫 FAIR PRESENTATION (owner 2026-11-08): the name's note under the box, live; Next waits while it is open
  // (`validateStep`). Pure, over the list the page read. `openShop` asks again.
  const nameFair = findFairHits([{ field: 'shop_name', value: shopName }], { words: fairWords });
  // 🖼 The logo is not asked here (A2) — it is asked right after the shop opens, signed in, where the upload works
  // (`/open-shop/logo`). What a re-run already holds is kept and re-posted, never cleared.
  const logoUrl = defaults.logoUrl;
  // ☎ The number's digits after the fixed +63 (A7, `PhoneField`). Lifted here so a restored draft refills it.
  const [phoneDigits, setPhoneDigits] = useState(phoneDigitsFromTyped(defaults.contactPhone));
  // 🔑 A8 — the submit was refused because the email has an account: step 5 signs in, right here.
  const [taken, setTaken] = useState(guest && emailTaken);
  const [takenEmail, setTakenEmail] = useState(defaults.contactEmail);
  // A held name (owner 2026-11-06): step 1 cannot be passed on it unless the vendor said "It's my business" for
  // that exact name — then the claim rides with the submit (`NameHold`).
  const [nameHeld, setNameHeld] = useState(false);
  const [claimedName, setClaimedName] = useState<string | null>(null);
  const [service, setService] = useState(defaults.primaryService);
  // The picked leaf's LABEL, held alongside its key so the chosen card reads
  // as a name the moment it is tapped — the key alone would print
  // snake_case at the vendor.
  const [pickedLabel, setPickedLabel] = useState<string | null>(null);
  // ✅ EVERY EVENT TYPE STARTS TICKED (owner 2026-11-06): the page hands in the full roster as the default (or the
  // richer set a re-run already holds). Never a weddings-only fallback.
  const [events, setEvents] = useState<string[]>(defaults.eventTypes ?? []);
  // 🧺 The services added under the main (owner 2026-11-06, prototype v14–v16) — one card per category with it.
  // Posted as one hidden JSON field with each one's own events; the server re-resolves every key.
  const [added, setAdded] = useState<PickedService[]>([]);
  // ④ The services unticked under an event (`{ event: [service keys] }`) — every chip starts on.
  const [evOff, setEvOff] = useState<Record<string, string[]>>({});
  // ③ The specialties picked, and the ONE service whose chips are open (opening one closes the others).
  const [picks, setPicks] = useState<SpecialtyPicks>({});
  const [openSpecialty, setOpenSpecialty] = useState<string | null>(null);
  // ① "Another category" is open (the tiles are under the cards).
  const [adding, setAdding] = useState(false);
  // ② The plan explainer: open, ticked, and its refusal.
  const [planAgreed, setPlanAgreed] = useState(false);
  const [planErr, setPlanErr] = useState<string | null>(null);
  const places = useMemo(() => placeIndex(serviceTree), [serviceTree]);
  const allowedOf = (key: string) => places.get(key)?.allowedEventTypes ?? null;
  const toggleEvent = (k: string) =>
    setEvents((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c, k]));
  // 🧭 `?as=coordinator`: "Not a coordinator? Search all services" turns the coordinator view off for this visit.
  const [allServices, setAllServices] = useState(false);
  const coordinating = coordinator && !allServices;
  /**
   * 🚪 DOOR C (owner 19 Nov, "COORDINATOR ONBOARDING (Door C) APPROVED"): Coordination is PRE-PICKED, and the main
   * service is ONE dropdown of the coordination services — the leaves whose key is in `COORDINATOR_TRADE_SERVICES`,
   * read from the constant (never a word search), in the tree's own order and words.
   */
  const coordinationLeaves = useMemo(() => {
    const set = new Set(COORDINATOR_TRADE_SERVICES);
    const seen = new Set<string>();
    const out: { key: string; label: string }[] = [];
    for (const p of serviceTree)
      for (const b of p.branches)
        for (const l of b.leaves)
          if (set.has(l.canonicalService) && !seen.has(l.canonicalService)) {
            seen.add(l.canonicalService);
            out.push({ key: l.canonicalService, label: l.label });
          }
    return out;
  }, [serviceTree]);
  useEffect(() => {
    // Pre-picked once: the coordination service earliest in COORDINATOR_TRADE_SERVICES (coordinator · planner — not
    // the tree's first, which was "Despedida"), unless one is already chosen (a re-run, a restored draft).
    const pick = firstCoordinationPick(coordinationLeaves);
    if (coordinator && !service && pick) {
      setService(pick.key);
      setPickedLabel(pick.label);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the coordinator door opens
  }, []);
  /**
   * THE ONE REFUSAL ON SCREEN — seeded from the SERVER and owned by the client thereafter.
   *
   * 🔴 It is no longer drawn as a banner at the top (owner 2026-11-06, "REDESIGN APPROVED": every error sits under
   * its own box). `openShopErrorField` names the box the sentence belongs to, and that box draws it, tied to its
   * input by `aria-describedby`. A sentence no box owns (a failed account creation) is drawn above the button that
   * will try again.
   *
   * 🪤 It used to be TWO values rendered as `stepError ?? error`, where `error` is a bare prop fed from `?error=`
   * that nothing could clear — a vendor who fixed the field watched the identical sentence STAY. One value.
   */
  const [banner, setBanner] = useState<string | null>(error ?? null);
  const errorField: OpenShopField | null = taken ? null : openShopErrorField(banner);
  const errorWords = banner ? openShopErrorWords(banner) : null;
  const errorFor = (field: OpenShopField) => (errorField === field ? errorWords : null);
  /** The red line under a box, with the id its input names in `aria-describedby`. */
  const fieldError = (field: OpenShopField) => {
    const words = errorFor(field);
    return words ? (
      <span
        id={`open-shop-err-${field}`}
        className="flex items-start gap-1.5 text-xs"
        style={{ color: 'var(--m-mulberry-deep)' }}
        role="alert"
        data-open-shop-field-error={field}
      >
        <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
        <span>{words}</span>
      </span>
    ) : null;
  };
  const describedBy = (field: OpenShopField, ...more: string[]) =>
    [errorFor(field) ? `open-shop-err-${field}` : '', ...more].filter(Boolean).join(' ') || undefined;
  /**
   * ③ "CHECK YOUR SHOP" — ONE LIST, A SHEET PER FACT (owner 19 Nov). The sheet open over the list, or null. A refusal
   * about a box that lives in a sheet opens that sheet (`FIELD_FACT`), so the sentence is never behind a closed one.
   */
  const sheetOf = (field: OpenShopField | null): CheckFact | null => (field ? (FIELD_FACT[field] ?? null) : null);
  const sheetRef = useRef<HTMLDivElement>(null);
  /* ⌨ A fact's sheet sits at the screen's foot and holds text boxes, so it RIDES the keyboard (owner 2026-10-24,
     "Applies all textbox like that"): the ONE riding row — it stands on the keyboard (`--sn-keyboard-h`) and wears the
     band while a box in it is typed into. */
  const sheetRide = useRidingRow(sheetRef);
  const [sheet, setSheet] = useState<CheckFact | null>(
    refusalStep(errorField, initialStep) === CHECK_STEP ? sheetOf(errorField) : null,
  );
  // ④ The first service card — drafted from the main service once it is picked (`draftFirstCard`); the supplier types
  // the price (none is guessed). `cardTitleTouched` keeps a typed name from being re-drafted by a later service pick.
  const [cardChoice, setCardChoice] = useState<FirstCardChoice | null>(null);
  const [cardTitle, setCardTitle] = useState('');
  const [cardTitleTouched, setCardTitleTouched] = useState(false);
  const [cardPrice, setCardPrice] = useState('');
  const [cardErr, setCardErr] = useState<string | null>(null);
  // ⑤ Google / Apple are drawn on this shell (the server's gate, and on the web row at least one provider switched on).
  const waysShown = oauth.show && (oauth.desktop || oauth.native || ANY_OAUTH_ENABLED);
  // "Continue with Email" was chosen — the email + password open in place. A server refusal about either (or the
  // taken-email sign-in) opens them; with no Google / Apple on this shell, Email is the only way and starts open.
  // 🚪 PB2 / P2 (owner "approve!", 19 Nov — "Email boxes show at once"): Google · Apple · "or" · Email · Password, all
  // drawn together. SUPERSEDES the 7 Nov "when email is picked, Google and Apple hide" for this screen.

  /** The web address that would be submitted — printed in "Your shop at a glance". */
  const [slug, setSlug] = useState(existingSlug ?? '');
  /** The web address a submit-time refusal sent back (`restoresOnThisLoad`) — AddressPreview remounts holding it. */
  const [restoredSlug, setRestoredSlug] = useState<string | null>(null);
  /** The typed address a reload / OAuth round trip brought back — CityPin remounts holding it. */
  const [restoredAddress, setRestoredAddress] = useState<string | null>(null);
  const [address, setAddress] = useState(defaults.hqAddress);
  /** The city the vendor said "Yes, that's right" to — null until then. */
  const [confirmedCity, setConfirmedCity] = useState<string | null>(null);
  // 🪪 The typed name wins (owner 13 Nov 2026): a saved/typed name first, the account's only when nothing was typed.
  const [who, setWho] = useState(titleCasePersonName(shopOwnerNameOf(defaults.contactName, accountName) ?? ''));
  // 🗓 "In business since" as typed (owner 1 Dec 2026, "Ask it in signup" — DECISION_LOG 48fb86cf): the basic-setup
  // hold counts it, so the door asks it on Check your shop and a missing year holds Continue.
  const [since, setSince] = useState(defaults.inBusinessSince ?? '');
  // 📏 A venue's room as typed (controller 1 Dec 2026 — the same lock-out, closed for venues). Only the row's answer is
  // kept here; the four boxes stay uncontrolled like every other box on the door.
  const [room, setRoom] = useState<Record<string, string>>({});
  // F-W1-13: a different account → "Contact" in the glance follows it (the box itself is remounted by `accountKey`).
  const seenAccount = useRef(accountKey);
  useEffect(() => {
    if (seenAccount.current === accountKey) return;
    seenAccount.current = accountKey;
    // 🪪 The typed name wins (owner 13 Nov 2026): a new account's name fills the box ONLY when nothing was typed — it
    // never overwrites a name the supplier wrote.
    const box = formRef.current?.elements.namedItem('contact_name') as HTMLInputElement | null;
    if (accountName && box && !box.value.trim()) {
      box.value = titleCasePersonName(accountName);
      setWho(box.value);
    }
    setTakenEmail(defaults.contactEmail);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only an account change resets these
  }, [accountKey]);
  // 🔄 Page left open across a deploy → the primary button becomes "Tap Reload to keep going" (owner 2026-11-06).
  const stale = useStaleBuild();
  /**
   * ⏳ CONTINUE ANSWERS THE TAP AT ONCE (walk 13 Nov, F-W1-04). Drawing the next step takes a phone a second or two; the
   * button used to sit unchanged through it, so a second tap — or the next letters typed — landed on the new step's
   * search box. Now the press is drawn FIRST (the button held pressed, "Continuing…"), every further tap is ignored, the focus
   * leaves the box being typed in, and only then is the step changed.
   */
  const [moving, setMoving] = useState(false);
  const movingRef = useRef(false);
  /** Continue's icon: the arrow. While the next step is being drawn the button stays pressed and says so (B19). */
  const continueIcon = ArrowRight;
  const continueBusy = moving ? 'Continuing…' : null;
  // The form is ALWAYS MOUNTED (values survive step switches), so the gate can
  // read any step's inputs live instead of duplicating them all into state.
  const formRef = useRef<HTMLFormElement>(null);
  // v18 — the "Events you serve" pills share a row with the label; the house fit pass folds them to icons if it overflows.
  const eventsBulkRef = useRef<HTMLSpanElement>(null);
  // "Different services for some events? · Customize" — shut until they ask (owner 10 Nov).
  const [customizeOpen, setCustomizeOpen] = useState(false);
  useFitRow(eventsBulkRef);

  const serviceLabel = pickedLabel ?? (service ? (savedServiceLabel ?? serviceLabels?.[service] ?? null) : null);
  // 📏 A venue's main service puts the room row on the list (controller 1 Dec 2026); every other shop never sees it.
  const selfFacts = selfServeFactsFor(!!service && venueServices.includes(service));
  /** Every picked service, the main first (`PickedService` — key + name). */
  const picked: PickedService[] = service ? [{ key: service, label: serviceLabel ?? service }, ...added] : [];
  /** ② The picks hold more than Free does — Continue explains the plans first. */
  const overFree = !storeShell && holdsMoreThanFree(
    picked.map((p) => ({ categoryId: places.get(p.key)?.categoryId ?? p.key, categoryLabel: '' })),
  );
  /** ④ The services left on for NO ticked event — Continue (and the server) refuse them. */
  const serviceOnNoEvent = picked.some((p) => eventsForService(p.key, allowedOf(p.key), events, evOff).length === 0);
  /**
   * ③ v19 — "Events you serve" lists only the event types one of the picked services is offered for (owner 7 Nov: *"the
   * event that is not compatible to what they picked should not show as well"*). `events` keeps the FULL ticked set, so a
   * service added later brings its events back ticked; what posts is the shown ∩ ticked (only shown tiles render a
   * checkbox), and "at least one event" counts those.
   */
  const shownEvents = eventsTheyCanServe(eventTypeOptions, picked, allowedOf);
  const activeEvents = shownEvents.filter((e) => events.includes(e.key)).map((e) => e.key);

  /**
   * v18 — A SERVICE ROW IS REMOVED BY THE SWIPE (owner 7 Nov "with the swipe left to delete"; Remove also sits inside
   * the open specialties), with Undo in the house toast (`pushUndo` — nothing is written until the shop opens, so the
   * Undo puts the picks back exactly as they were). Removing the main makes the next service the main (prototype
   * `svcRemove`); removing the last one brings the picker back.
   */
  const removeService = (key: string) => {
    const was = { service, pickedLabel, added, picks };
    const label = picked.find((p) => p.key === key)?.label ?? key;
    if (key === service) {
      const [nextMain, ...rest] = added;
      setService(nextMain?.key ?? '');
      setPickedLabel(nextMain?.label ?? null);
      setAdded(rest);
    } else {
      setAdded((cur) => cur.filter((a) => a.key !== key));
    }
    if (picks[key]) {
      const nextPicks = { ...picks };
      delete nextPicks[key];
      setPicks(nextPicks);
    }
    if (openSpecialty === key) setOpenSpecialty(null);
    if (errorField === 'extras') setBanner(null);
    pushUndo({
      label: `${label} removed`,
      undo: async () => {
        setService(was.service);
        setPickedLabel(was.pickedLabel);
        setAdded(was.added);
        setPicks(was.picks);
      },
    });
  };

  /**
   * ── ONE QUESTION PER STEP ─────────────────────────────────────────────────────────────────────────────────────────
   * Validation is per-step and uses the SHARED strings, so a vendor is never told about a problem on a screen they
   * cannot see — and the order of the checks is the order of the boxes on the screen. The server stays
   * authoritative (it runs the same checks in the same order); this only saves the round trip.
   */
  /** Read one box off the always-mounted form, by name. */
  const readBox = (name: string) => (formRef.current?.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '';
  const boxEl = (name: string) => formRef.current?.elements.namedItem(name) as HTMLInputElement | null;

  /**
   * ③ ONE FACT'S OWN CHECK — what its sheet's Done refuses with, and what "Check your shop" holds Continue on. The same
   * shared sentences as before, in the order of the boxes; the server runs the same checks (it stays authoritative).
   */
  const validateFact = (fact: CheckFact): string | null => {
    if (fact === 'name') {
      if (!shopName.trim()) return OPEN_SHOP_ERRORS.shopName;
      if (nameHeld && claimedName !== shopName.trim()) return SHOP_NAME_HELD_MESSAGE;
      if (nameFair.length > 0) return fairRefusal(nameFair);
      // Same shared flag the server action gates on — the two can't drift.
      if (OPEN_SHOP_LOGO_REQUIRED && !logoUrl.trim()) return OPEN_SHOP_ERRORS.logo;
      return null;
    }
    if (fact === 'categories') return service ? null : OPEN_SHOP_ERRORS.service;
    if (fact === 'events') {
      // "Pick at least one event." (owner 2026-11-06) — the server refuses an empty set too. v19: of the SHOWN tiles.
      if (activeEvents.length === 0) return OPEN_SHOP_ERRORS.events;
      // ④ Every service must be on for at least one ticked event — the server refuses it too.
      if (serviceOnNoEvent) return OPEN_SHOP_ERRORS.extraEvents;
      return null;
    }
    if (fact === 'where') {
      // ── THE PIN IS REQUIRED, AND CONFIRMING IT COMPLETES THE FACT ──────────────────────────────────────────────
      // Owner-locked 2026-08-10: *"needs to have a pin on the map before they can continue. so you have to ask them
      // if the pin location is correct."* The rule lives in `locationStepError` so it can be RUN — and the server
      // runs it too (2026-11-06), so a shop can no longer open without a confirmed pin.
      return (
        locationStepError({
          hasPin: !!boxEl('hq_latitude')?.value,
          confirmed: !!boxEl('location_confirmed')?.value,
          city: boxEl('location_city')?.value ?? '',
        }) ?? null
      );
    }
    if (fact === 'contact') return readBox('contact_name').trim() ? null : OPEN_SHOP_ERRORS.contactName;
    if (fact === 'number') {
      if (!readBox('contact_phone').trim()) return OPEN_SHOP_ERRORS.contactPhone;
      // The box's own sentence (owner 2026-11-07): "Use 9XX XXX YYYY, or a landline like 2 8XXX YYYY."
      if (!isPhPhone(readBox('contact_phone'))) return OPEN_SHOP_PHONE_BOX_ERROR;
      return null;
    }
    // 🗓 The writer's own range (`parseInBusinessSince`) — the server refuses the same.
    if (fact === 'room') {
      // Your details' own parse (`parseVenueSize`); at the door the pair is REQUIRED — the hold counts it.
      const parsed = parseVenueSize((k) => boxEl(k)?.value ?? null);
      if (!parsed.ok) return parsed.error;
      return parsed.value.venue_width_m === null ? OPEN_SHOP_ERRORS.venueSize : null;
    }
    if (fact === 'since') {
      return parseInBusinessSince(readBox('in_business_since_year'), new Date().getFullYear()) ? null : OPEN_SHOP_ERRORS.inBusinessSince;
    }
    return null; // package · pay — the self-serve door draws neither
  };

  /**
   * ── ONE SCREEN, ONE GATE ──────────────────────────────────────────────────────────────────────────────────────────
   * Validation is per screen and uses the SHARED strings, so a vendor is never told about a problem on a screen they
   * cannot see — and the order of the checks is the order of the boxes. The server stays authoritative.
   */
  const validateStep = (n: Step): string | null => {
    if (n === 1) return validateFact('name') ?? validateFact('categories');
    if (n === ACCOUNT_STEP) {
      // Signed out, a way to sign in must be picked first (Google / Apple leave the page on the tap).
      if (!isValidOpenShopEmail(readBox('contact_email'))) return OPEN_SHOP_ERRORS.contactEmail;
      // Same floor as /signup, same sentence — see lib/open-shop-account.ts.
      if (guest && readBox('password').length < OPEN_SHOP_PASSWORD_MIN) return OPEN_SHOP_ACCOUNT_ERRORS.password;
      // The agreement, only where an account is being CREATED. The server refuses it too (`hasAgreedToTerms`).
      if (guest && !boxEl(TERMS_FIELD)?.checked) return TERMS_REQUIRED_MESSAGE;
      return null;
    }
    if (n === CHECK_STEP) {
      for (const f of selfFacts) {
        const err = validateFact(f);
        if (err) return err;
      }
      return null;
    }
    if (n === CARD_STEP) return null; // the card's own three buttons carry its gate (`chooseCard`)
    // 5 · You're all set — more than Free holds: the plan's box is ticked here, on the last screen.
    // PB5 draws "I understand how this works." for EVERY new shop, not only one over Free's limit.
    if (!planAgreed) return PLAN_AGREE_ERROR;
    return null;
  };

  /** Put the cursor in the box a refusal is about, once its screen (or sheet) is on screen. */
  const focusField = (message: string) => {
    const field = openShopErrorField(message);
    if (!field || field === 'submit' || field === 'way') return;
    window.requestAnimationFrame(() => {
      const target =
        field === 'events'
          ? formRef.current?.querySelector<HTMLInputElement>('input[name="event_types"]')
          : field === 'extras'
            ? document.getElementById('open-shop-err-extras')
            : document.getElementById(field === 'location' ? 'open-shop-hq_address' : `open-shop-${field}`);
      if (field === 'extras') target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      else target?.focus({ preventScroll: false });
    });
  };

  /**
   * ── 🔴 ENTER MUST NOT SUBMIT THIS FORM ─────────────────────────────────────
   * Owner 2026-08-10: *"when i tried searching on the map and pressed enter, it
   * just completed without me seeing if the address was correct."* A form with
   * one submit on the LAST step implicitly submits on Enter from any box. Enter
   * now advances instead — the same thing Continue does, including its
   * validation (inside an open sheet: its Done) — and on the LAST step it does
   * nothing, so the shop is only ever created by pressing the button that says so.
   */
  const onFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key === 'Escape' && sheet) {
      e.preventDefault();
      setSheet(null);
      return;
    }
    if (e.key !== 'Enter') return;
    // The sign-in pane is a PORTAL: its DOM is under <body>, but React still
    // bubbles its key events through this form. Only keys typed IN this form count.
    if (!e.currentTarget.contains(e.target as Node)) return;
    const t = e.target as HTMLElement | null;
    const tag = t?.tagName;
    if (tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A' || tag === 'SELECT') return;
    e.preventDefault();
    if (sheet) return doneSheet();
    if (step < CARD_STEP) go();
  };

  /** Refuse with a sentence: drawn under its box, on its screen (its sheet open), the cursor put there. */
  const refuse = (err: string) => {
    setBanner(err);
    if (step === CHECK_STEP) setSheet(sheetOf(openShopErrorField(err)));
    focusField(err);
  };

  /** ③ A sheet's Done: its own fact must pass; then the list is back, the line ticked. */
  const doneSheet = () => {
    if (!sheet) return;
    const err = validateFact(sheet);
    if (err) {
      setBanner(err);
      focusField(err);
      return;
    }
    setBanner(null);
    setSheet(null);
    saveDraft({ reload: true });
  };

  /** ③ Open one fact's sheet over the list. */
  const openSheet = (fact: CheckFact) => {
    setBanner(null);
    setPlanErr(null);
    setSheet(fact);
  };

  const next = () => {
    const err = validateStep(step);
    if (err) return refuse(err);
    setBanner(null);
    setDir('fwd');
    // Signed in, there is no account to create: past the account screen to "Check your shop".
    if (step === 1 && !guest) {
      setStep(CHECK_STEP);
    } else {
      setStep((n) => (n < TOTAL_STEPS ? ((n + 1) as Step) : n));
    }
    // ④ Drafted once, as the card screen comes up: the main service's name (unless they already typed one).
    if (step === CHECK_STEP && !cardTitleTouched) setCardTitle(draftFirstCard({ serviceLabel }).title);
    // "Your changes save as you go." (PB2) — every step parks what was typed in this browser tab, so a reload or a trip
    // to Google / Apple brings it all back. Never the password.
    saveDraft({ reload: true });
    window.scrollTo({ top: 0 });
  };

  /** Continue (button or Enter): drawn as pressed at once, one move per press — see `moving`. */
  const go = () => {
    if (movingRef.current) return;
    movingRef.current = true;
    setMoving(true);
    (document.activeElement as HTMLElement | null)?.blur?.();
    // Two frames: the busy button is painted before the heavy re-render of the next step starts.
    window.requestAnimationFrame(() =>
      window.setTimeout(() => {
        try {
          next();
        } finally {
          movingRef.current = false;
          setMoving(false);
        }
      }, 0),
    );
  };

  const back = () => {
    if (movingRef.current) return;
    setBanner(null);
    setPlanErr(null);
    setSheet(null);
    setDir('back');
    if (step === CHECK_STEP && !guest) {
      setStep(1);
      return;
    }
    setStep((n) => (n > 1 ? ((n - 1) as Step) : n));
  };

  /**
   * ④ THE FIRST CARD'S THREE WAYS (owner 19 Nov). Approve needs a price; Edit opens the shipped Card Maker once the shop
   * is open (with the card made when a price is typed, its kind pre-picked when not); Skip makes no card. Each moves on
   * to "You're all set" — nothing is written until Open my shop.
   */
  const chooseCard = (choice: FirstCardChoice) => {
    const err = firstCardRefusal({ choice, title: cardTitle, price: cardPrice });
    if (err) {
      setCardErr(err);
      window.requestAnimationFrame(() =>
        document.getElementById(cardTitle.trim() ? 'open-shop-first_card_price' : 'open-shop-first_card_title')?.focus(),
      );
      return;
    }
    setCardErr(null);
    setCardChoice(choice);
    setDir('fwd');
    setStep(TOTAL_STEPS);
    window.scrollTo({ top: 0 });
  };

  /**
   * The final gate. Walks EVERY screen, not just the last one — a vendor can go
   * back, clear a field, and jump forward. On a failure it moves to the screen
   * (and the sheet) that owns the field, so the message is never about a screen they cannot see.
   */
  const submitGate = (e: React.FormEvent<HTMLFormElement>) => {
    // Same portal rule: a submit inside the sign-in pane must not be gated here.
    if (e.target !== e.currentTarget) return;
    for (const n of [1, ACCOUNT_STEP, CHECK_STEP, TOTAL_STEPS] as Step[]) {
      const err = validateStep(n);
      if (err) {
        e.preventDefault();
        if (err === PLAN_AGREE_ERROR) {
          setPlanErr(err);
          return;
        }
        setBanner(err);
        setStep(n);
        setSheet(n === CHECK_STEP ? sheetOf(openShopErrorField(err)) : null);
        focusField(err);
        return;
      }
    }
    if (!cardChoice) {
      e.preventDefault();
      setStep(CARD_STEP);
      setCardErr(firstCardRefusal({ choice: null, title: cardTitle, price: cardPrice }));
      return;
    }
    setBanner(null);
    submittedHere.current = true; // W1-B23 — the sent screen arrives by a fresh load, never swapped in place
    // 🧷 The form is going to the server: park what was typed, so a refusal there reloads with every field kept
    // (journey_fixes_later Supplier 4c). Restored only on the `?error=` reload; never the password.
    saveDraft({ atSubmit: true });
  };

  /**
   * Park the typed steps — before Google / Apple take the page away (`oauth`), before a reload onto the new build
   * (`reload`), and as the form leaves (`atSubmit`, with the address the form sends). Never the password.
   */
  const saveDraft = (at?: { atSubmit: true } | { reload: true }) => {
    const read = (name: string) =>
      (formRef.current?.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '';
    try {
      sessionStorage.setItem(
        OPEN_SHOP_DRAFT_KEY,
        serializeOpenShopDraft({
          // OAuth leaves from the account screen (second, 19 Nov); a reload and a submit come back where they were.
          step: at ? step : ACCOUNT_STEP,
          shopName,
          logoUrl,
          service,
          serviceLabel: pickedLabel,
          events,
          added: added.map((a) => ({
            key: a.key,
            label: a.label,
            events: eventsForService(a.key, allowedOf(a.key), events, evOff),
          })),
          evOff,
          specialties: picks,
          planAgreed,
          // ④ The first card as drafted / typed — restored with the rest (Google / Apple, a reload, a refusal).
          card: { title: cardTitle, price: cardPrice, choice: cardChoice ?? '' },
          position: read('contact_position'),
          phone: read('contact_phone'),
          email: read('contact_email'),
          name: read('contact_name'),
          since: read('in_business_since_year'),
          room: {
            w: read('venue_width_m'),
            l: read('venue_length_m'),
            min: read('capacity_min'),
            max: read('capacity_max'),
          },
          address,
          // The address box's own hidden field (`AddressPreview` renders it, not this file).
          ...(at && 'atSubmit' in at ? { atSubmit: true, slug: formRef.current?.querySelector<HTMLInputElement>('input[name="business_slug"]')?.value ?? '' } : {}),
        }),
      );
    } catch {
      // Storage refused (private mode, quota): the round trip loses the draft,
      // which is today's behaviour, not a new failure.
    }
  };
  /** "Tap Reload to keep going": the draft first, then the new build. */
  const reloadKeepingDraft = () => {
    saveDraft({ reload: true });
    window.location.reload();
  };
  const restoredRef = useRef(false);
  /** Put a parked draft back (`saveDraft`) — on mount, and again when a refusal comes back without a remount (W1-B3). */
  const restoreParkedDraft = (boxesOnly = false) => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(OPEN_SHOP_DRAFT_KEY);
      if (raw) sessionStorage.removeItem(OPEN_SHOP_DRAFT_KEY);
    } catch {
      return;
    }
    const d = parseOpenShopDraft(raw);
    if (!d || !restoresOnThisLoad(d, Boolean(error))) return;
    const write = (name: string, value: string) => {
      const el = formRef.current?.elements.namedItem(name) as HTMLInputElement | null;
      if (el && value && !el.readOnly) el.value = value;
    };
    const restoreRoom = (r: NonNullable<typeof d.room>) => {
      const boxes = { venue_width_m: r.w, venue_length_m: r.l, capacity_min: r.min, capacity_max: r.max };
      for (const [name, value] of Object.entries(boxes)) write(name, value);
      setRoom(boxes);
    };
    if (boxesOnly) {
      // No remount: every picked/controlled value is still in state (the pin stays confirmed). Only the boxes the
      // form owns are written back.
      write('contact_email', d.email);
      write('contact_position', d.position);
      write('contact_name', d.name ?? '');
      write('in_business_since_year', d.since ?? '');
      if (d.room) restoreRoom(d.room);
      return;
    }
    if (d.shopName) setShopName(d.shopName);
    if (d.service) {
      setService(d.service);
      setPickedLabel(d.serviceLabel);
    }
    if (d.events.length) setEvents(d.events);
    // 🍎 The app's door holds the picks to what Free allows — a draft begun on the web brings back its main service only.
    if (d.added?.length && !storeShell) setAdded(d.added.map((a) => ({ key: a.key, label: a.label })));
    if (d.evOff) setEvOff(d.evOff);
    if (d.specialties) setPicks(d.specialties);
    if (d.planAgreed) setPlanAgreed(true);
    if (d.card) {
      if (d.card.title) {
        setCardTitle(d.card.title);
        setCardTitleTouched(true);
      }
      if (d.card.price) setCardPrice(d.card.price);
      if (d.card.choice) setCardChoice(d.card.choice);
    }
    if (d.phone) setPhoneDigits(phoneDigitsFromTyped(d.phone));
    write('contact_email', d.email);
    write('contact_position', d.position);
    if (d.email) setTakenEmail(d.email);
    if (d.name) {
      write('contact_name', d.name);
      setWho(d.name);
    }
    if (d.room) restoreRoom(d.room);
    if (d.since) {
      write('in_business_since_year', d.since);
      setSince(d.since);
    }
    if (d.address) setRestoredAddress(d.address);
    // Parked at submit: the server's `?step=` already names the step that owns the refusal — keep it. The address it
    // refused comes back in its box, focused, so "Taken — try another." is the first thing read.
    if (d.atSubmit) {
      if (d.slug) setRestoredSlug(d.slug);
    } else {
      setStep(d.step);
    }
  };
  useEffect(() => {
    if (restoredRef.current || mode !== 'create') return;
    restoredRef.current = true;
    restoreParkedDraft();
    // Re-render dependencies are deliberately empty: this runs ONCE, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /**
   * 🔁 W1-B3 (walk 16 Nov 2026) — A REFUSAL THAT ARRIVES AFTER THE FIRST RENDER IS SHOWN TOO. The submit is a server
   * action; its `redirect('/open-shop?step=5&error=…')` (a breached password) is a SOFT navigation onto this same page,
   * so the wizard is NOT remounted and the `useState` seeds never run again: the walker landed on another step with no
   * sentence anywhere. Each server render that carries `?error=` stamps `refusalStamp`; a new stamp puts the refusal
   * under its box, moves to the step that owns that box (`OPEN_SHOP_FIELD_STEP`) with Email open, and puts back what
   * the form parked at submit (React resets an action form's boxes once the action settles).
   */
  const seenRefusal = useRef(refusalStamp);
  useEffect(() => {
    if (!error || seenRefusal.current === refusalStamp) return;
    seenRefusal.current = refusalStamp;
    if (mode === 'create') restoreParkedDraft(true);
    setBanner(error);
    const field = openShopErrorField(error);
    const at = refusalStep(field, initialStep);
    setStep(at);
    setSheet(at === CHECK_STEP ? sheetOf(field) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new server refusal is the only trigger
  }, [error, refusalStamp]);

  /**
   * 💥 W1-B23 (FAIL on live, walkthrough 2, 16 Nov 2026) — right after "Open my shop — free" the page went blank with
   * "Application error: a client-side exception has occurred", while the account WAS created and a reload of
   * `/open-shop?check_inbox=…` drew fine. The redirect is a soft navigation that swapped this whole form — its
   * server action still settling — for the screen below IN PLACE. Now a submit from THIS page never swaps in place:
   * the form stays drawn and the page is loaded afresh onto the sent screen, the exact load the walker saw work.
   * A fresh visit to that address (no submit in this page) draws it directly, as before.
   */
  const submittedHere = useRef(false);
  const hardLoading = Boolean(sentTo) && submittedHere.current;
  useEffect(() => {
    if (hardLoading) window.location.replace(window.location.href);
  }, [hardLoading]);

  // ✉ A1 — the shop is open on the new account, and the account waits for its email link (verification on).
  // ③ The open fact's sheet holds focus, closes on Escape, and makes the page behind it inert — the house modal hook,
  // on a sheet that lives INSIDE the one form (see `sheetClass`).
  useModalA11y({ open: step === CHECK_STEP && sheet !== null, onClose: () => setSheet(null), containerRef: sheetRef });

  // ── THE WORDS AT THE TOP OF EACH SCREEN — `lib/supplier-onboarding.ts`, the one vocabulary of every door ───────
  const heads: Record<Step, readonly [string, string | null]> = {
    1: coordinator ? OPEN_YOUR_COORDINATION_HEAD : OPEN_YOUR_SHOP_HEAD,
    // Signed in there is no account to create — the screen holds only the shop's email.
    2: guest ? ONBOARDING_HEADS.account : ['Your shop’s email', 'Where couples and Setnayan reach your shop.'],
    3: ONBOARDING_HEADS.check,
    // PB4 → PB4·b: the line turns once a price is typed.
    // PC4: on Door C the step is their PAGE, drafted with the first card on it — the same lines.
    4: [coordinating ? YOUR_PAGE_HEAD : ONBOARDING_HEADS.card[0], parseCardPrice(cardPrice) ? FIRST_CARD_PRICED_LINE : ONBOARDING_HEADS.card[1]],
    5: ONBOARDING_HEADS.done,
  };
  const [title, line] = heads[step];
  const phoneOk = phoneBoxState(phoneDigits, true).state === 'ok';
  const thisYear = new Date().getFullYear();
  const sinceLine = inBusinessSinceLine(parseInBusinessSince(since, thisYear), thisYear);

  const signInLine = guest ? (
    <>
      Have an account?{' '}
      <SignInHereLink href={signInHref} pane className="font-medium text-terracotta">
        Sign in
      </SignInHereLink>{' '}
      — what you typed stays.
    </>
  ) : null;

  // ⤴ The step's title and line ride in the layer's head (final check B1); the desktop sign-in line sits at its right.
  useOpenShopHead({
    title,
    line,
    actions: signInLine ? (
      <span className="hidden text-sn-base lg:inline" style={{ color: 'var(--m-slate)' }} data-open-shop-head-sign-in="">
        {signInLine}
      </span>
    ) : null,
  });

  if (sentTo && !hardLoading) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div
          className="w-full max-w-lg rounded-2xl border p-5 text-center sm:p-7"
          style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper)' }}
          data-open-shop-sent=""
        >
          <FirstRunBrand className="mb-4" color="var(--m-ink)" size={13} />
          <MailCheck aria-hidden className="mx-auto h-8 w-8" strokeWidth={1.5} style={{ color: 'var(--m-orange-deep)' }} />
          <h1 className="mt-3 text-lg font-semibold" style={{ color: 'var(--m-ink)' }}>
            We sent a link to {sentTo} — tap it to finish
          </h1>
          <p className="mt-2 text-sm" style={{ color: 'var(--m-slate)' }}>
            Your shop is saved with everything you typed. The link signs you in and opens your shop&rsquo;s dashboard.
          </p>
          <p className="mt-4 text-xs" style={{ color: 'var(--m-slate-3)' }}>
            Not there? Check your spam folder, or{' '}
            <a
              href={`/login?${sentTo.includes('@') ? `check_email=${encodeURIComponent(sentTo)}&` : ''}next=${encodeURIComponent(sentToNext ?? '/vendor-dashboard')}`}
              className="text-terracotta"
            >
              sign in
            </a>{' '}
            once you have tapped it.
          </p>
        </div>
      </div>
    );
  }

  const glanceRow = (label: string, value: React.ReactNode) =>
    value ? (
      <div className="flex justify-between gap-2.5 border-t pt-2 text-[13.5px]" style={{ borderColor: 'var(--m-line)' }}>
        <span className="shrink-0 whitespace-nowrap" style={{ color: 'var(--m-slate-3)' }}>{label}</span>
        <span className="min-w-0 text-right font-medium [overflow-wrap:anywhere]" style={{ color: 'var(--m-ink)' }}>
          {value}
        </span>
      </div>
    ) : null;
  const logoSrc = logoUrl ? (logoDisplayMap?.[logoUrl] ?? null) : null;

  // ③ "Your shop" (PB3): each row with what it says now (`checkRows`), in the drawing's order and words. A missing row
  // names what to add and holds Continue; "They pay you" is Later — the self-serve door asks for no pay details.
  const categoryLabels = Array.from(
    new Set(picked.map((p) => places.get(p.key)?.categoryLabel ?? p.label).filter(Boolean)),
  );
  const eventLabels = eventTypeOptions.filter((e) => activeEvents.includes(e.key)).map((e) => e.label);
  const rows = checkRows(
    selfFacts,
    {
      name: shopName.trim() || null,
      categories: categoryLabels.length ? categoryLabels.join(' · ') : null,
      events: eventLabels.length ? eventLabels.join(' · ') : null,
      where: confirmedCity,
      contact: who.trim() || null,
      number: phoneOk ? `+63 ${formatPhoneDigits(phoneDigits)}` : null,
      since: sinceLine,
      room: venueSizeLine(room, formatCount),
      pay: null,
    },
    SELF_SERVE_LATER,
  );
  /**
   * ③ A ROW'S SHEET (PB3·a, owner's Q3 "one list, a sheet per fact"). It rises from the bottom over the list, on the house
   * backdrop (`OverlayBackdrop`) with the house modal hook (`useModalA11y`); Save closes it and the list is back, the row
   * ticked. 🔑 It is NOT the portalled house `Sheet`: every box must stay INSIDE the one form (a single submit posts them
   * all) and stay MOUNTED when the sheet closes (what was typed must survive). So each fact's panel is a child of the
   * form, hidden while closed, and the open one is drawn as the sheet — fixed to the bottom of the screen.
   */
  const inSheet = (fact: CheckFact) => step === CHECK_STEP && sheet === fact;
  const orderOf = (fact: CheckFact) => 10 + 2 * Math.max(0, selfFacts.indexOf(fact));
  const sheetClass =
    'fixed inset-x-0 bottom-[var(--sn-keyboard-h,0px)] z-[var(--sn-z-panel)] mx-auto max-h-[calc(88dvh-var(--sn-keyboard-h,0px))] w-full max-w-[620px] space-y-4 overflow-y-auto overscroll-contain rounded-t-[var(--m-r-lg)] pl-[max(1rem,var(--sn-safe-l))] pr-[max(1rem,var(--sn-safe-r))] pb-[calc(16px+env(safe-area-inset-bottom))] pt-3';
  const sheetStyle = (fact: CheckFact): React.CSSProperties | undefined =>
    inSheet(fact) ? { background: 'var(--m-paper)' } : undefined;
  /** What the open fact's panel carries to be the sheet: its ref, and the dialog's name. */
  const sheetProps = (fact: CheckFact) =>
    inSheet(fact)
      ? ({ ref: sheetRef, role: 'dialog', 'aria-modal': true, 'aria-labelledby': `onboarding-sheet-${fact}`, ...sheetRide.rowProps } as const)
      : {};
  /** Each sheet's one line — the shipped steps' own words, carried into the sheet that now holds their boxes. */
  const factLine: Partial<Record<CheckFact, string>> = {
    name: 'This becomes your page address.',
    categories: 'Your services. Add more if you do more.',
    events: 'Couples find you by event.',
    where: 'Type your address; the pin follows.',
    contact: 'Who couples will talk to.',
    since: `${IN_BUSINESS_SINCE_HELP}.`,
    room: 'The rectangle that best fits your function room, in metres.',
  };
  /** The head every fact sheet wears: the grab bar, its name and line. Save is at its foot (`sheetFoot`). */
  const sheetHead = (fact: CheckFact) =>
    inSheet(fact) ? (
      <div className="grid gap-2 pb-1" data-onboarding-sheet-head={fact}>
        <span aria-hidden className="mx-auto h-1 w-9 rounded-full" style={{ background: 'var(--m-line)' }} />
        <span className="grid gap-0.5">
          <h2 id={`onboarding-sheet-${fact}`} className="text-base font-semibold" style={{ color: 'var(--m-ink)' }}>
            {SHEET_TITLE[fact] ?? rows.find((r) => r.fact === fact)?.label}
          </h2>
          {factLine[fact] ? (
            <span className="text-sm" style={{ color: 'var(--m-slate)' }}>
              {factLine[fact]}
            </span>
          ) : null}
        </span>
      </div>
    ) : null;
  /** The sheet's one button — Save (its own check runs first), full width at its foot. */
  const sheetFoot = (fact: CheckFact) =>
    inSheet(fact) ? (
      <div className="grid pt-1 [&>.ab]:w-full [&>.ab]:justify-center">
        <ActionButton tone="brand" main icon={Check} label="Save" onClick={doneSheet} data-testid="onboarding-sheet-done" />
        {sheetRide.band}
      </div>
    ) : null;

  // The bottom bar's primary: Continue · the quiet "not yet" form of it · Open my shop · or, on a stale build,
  // "Tap Reload to keep going" (the draft is parked first).
  const quiet = (step === 1 && !service) || (step === CHECK_STEP && firstMissing(rows) !== null);
  const planProps = {
    agreed: planAgreed,
    onAgree: (a: boolean) => {
      setPlanAgreed(a);
      setPlanErr(null);
    },
    error: planErr,
    // ② v19 — THEIR picks in two columns: the main stays Free; the plan that holds the rest (TIER_CAPS, never typed).
    main: picked[0]?.label ?? '',
    rest: picked.slice(1).map((p) => p.label),
    split: planSplit(picked.map((p) => ({ categoryId: places.get(p.key)?.categoryId ?? p.key, categoryLabel: '' }))),
  };
  const cardPriceNumber = parseCardPrice(cardPrice);
  /**
   * "Your role at the shop" — FREE TEXT, optional, the shipped `contact_position` → `business_owner_position`. PB2 draws it
   * on the account screen ("Your role · Owner"); signed in there is no account screen, so it stays in the Contact sheet.
   * ONE box either way (`guest` never changes on a page), so the form posts it once.
   */
  const roleBox = (
    <label className="block max-w-[620px] space-y-1">
      <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
        Your role{' '}
        <small className="font-normal" style={{ color: 'var(--m-slate-3)' }}>
          optional
        </small>
      </span>
      <input
        // field-ok: the door's own plain box, like "Your name" beside it — prototype v16 draws all three alike
        id="open-shop-contact_position"
        name="contact_position"
        defaultValue={defaults.contactPosition}
        maxLength={64}
        autoComplete="organization-title"
        className="input-field"
      />
    </label>
  );

  return (
    // `overflow-x-clip`: a step sliding in from 40px right never widens the page (clip, not hidden — the bar stays sticky).
    // ⤴ Inside the one open-shop layer (final check B1): the layer's body is the scroller, so the bar sits at its foot.
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-clip overscroll-contain" data-open-shop-wizard="" data-supplier-look="">
      {/* v18 — the ONE Undo toast (a swiped-away service comes back from here). */}
      <UndoToastHost />
      <div
        className="grid flex-1 gap-7 px-4 pb-0 pt-6 md:grid-cols-[minmax(0,1fr)_280px] md:px-7 md:pb-9 md:pt-6"
      >
        <div className="flex min-w-0 flex-col gap-[18px] md:grid md:content-start">
          {/* ── PROGRESS, NOT PROSE (owner 2026-08-10) — on a phone, the wordmark over five segments that fill. At
              ≥768 the count is the last line of "Your shop at a glance". `aria-valuenow` + the label keep it for a
              screen reader at every size. */}
          <div className="grid gap-3 md:block">
            {/* The SETNAYAN line, above the bars on every step and at every width (owner 25 Nov: keep it; the desktop
                strip that carried it is gone with the page's own shell — final check B1). */}
            <FirstRunBrand color="var(--m-ink)" size={13} />
            {invitedBy ? (
              <p className="inline-flex items-center gap-2 text-sm" style={{ color: 'var(--m-slate)' }} data-invited-by="">
                <span
                  aria-hidden
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full border font-mono text-[11px] font-bold"
                  style={{ borderColor: 'var(--m-line)', color: 'var(--m-ink)' }}
                >
                  {invitedBy.trim().charAt(0).toUpperCase()}
                </span>
                <span>
                  Invited by <strong style={{ color: 'var(--m-ink)' }}>{invitedBy}</strong>
                </span>
              </p>
            ) : null}
            <div
              className="flex gap-1.5 md:sr-only"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={TOTAL_STEPS}
              aria-valuenow={step}
              aria-label={`Step ${formatCount(step)} of ${formatCount(TOTAL_STEPS)}`}
              data-open-shop-segments=""
            >
              {/* v19 motion — the bars GROW (the house `Fill`: from 0 once on load, then slides on a step change; keyed
                  by id, so a re-render never replays it; reduced motion jumps). */}
              {([1, 2, 3, 4, 5] as Step[]).map((n) => (
                <div key={n} className="h-1 flex-1 overflow-hidden rounded-full" style={{ background: 'var(--m-line)' }}>
                  <Fill
                    value={n <= step ? 100 : 0}
                    id={`open-shop-seg-${n}`}
                    className="h-full rounded-full"
                    style={{ background: 'rgb(var(--color-mulberry))' }}
                  />
                </div>
              ))}
            </div>
            {/* The step names under the bars (the drawing's dots row): Start · Account · Your shop · Your card · Done. */}
            <ol className="grid grid-cols-5 gap-1.5 text-[11px] md:hidden" aria-hidden data-onboarding-step-names="">
              {(coordinating ? ONBOARDING_STEP_NAMES.coordinator : ONBOARDING_STEP_NAMES.open).map((name, i) => (
                <li key={name} className="truncate" style={{ color: i + 1 <= step ? 'var(--m-ink)' : 'var(--m-slate-3)' }}>
                  {name}
                </li>
              ))}
            </ol>
          </div>

          {/* Keyed by the screen, so the words slide in with the step (v19) — a re-render keeps the node, no replay. */}
          <div key={step} className={`grid gap-[3px] ${slide}`}>
            {/* The title and its line ride in the layer's head (final check B1) — never said twice. */}
            {step === ACCOUNT_STEP && signInLine ? (
              <p className="text-xs lg:hidden" style={{ color: 'var(--m-slate-3)' }}>
                {signInLine}
              </p>
            ) : null}
          </div>

          {/* 🔄 THE PAGE WAS LEFT OPEN ACROSS A DEPLOY (owner 2026-11-06). Said once, at the top of the step; the
              button below carries the action. */}
          {stale ? (
            <div
              className="grid max-w-[620px] gap-2 rounded-[var(--m-r-md)] border px-3.5 py-3 text-sm"
              style={{ borderColor: 'var(--m-orange-3)', background: 'var(--m-orange-4)', color: 'var(--m-ink)' }}
              role="status"
              data-open-shop-stale=""
            >
              <b>This page is out of date.</b>
              <span>Setnayan was updated while this page was open. Tap Reload to keep going — everything you typed is saved.</span>
            </div>
          ) : null}

          {/* ── THE ACCOUNT SCREEN (SECOND), SIGNED OUT: ⑤ THREE EQUAL BUTTONS — Continue with Google / Apple / Email. Google / Apple sit
              OUTSIDE the wizard's own form element: the OAuth row renders its own forms (nested forms are invalid HTML
              and the browser drops the inner one). Email is a plain button that opens the email + password in place,
              inside the form below. */}
          {guest && step === ACCOUNT_STEP ? (
            <div className="grid max-w-[620px] gap-2" onSubmitCapture={() => saveDraft()} data-open-shop-ways="">
              {/* ⑥ v19 (owner 7 Nov: "when email is picked, continue with google and apple hides"): Email chosen → the
                  three go; ONE grey "✕ Use another way" brings them back. */}
              {/* PB2: Google · Apple, then "or", then the email boxes (in the form below), all at once. */}
              {waysShown && !taken ? (
                <>
                  {oauth.desktop ? (
                    <DesktopOAuthButtons next="/open-shop" />
                  ) : oauth.native ? (
                    <NativeOAuthButtons next="/open-shop" accountType="vendor" />
                  ) : (
                    <OAuthButtonRow next="/open-shop" withAccountType defaultAccountType="vendor" />
                  )}
                  <span className="flex items-center gap-3 text-xs" style={{ color: 'var(--m-slate-3)' }} data-open-shop-or="">
                    <span aria-hidden className="h-px flex-1" style={{ background: 'var(--m-line)' }} />
                    or
                    <span aria-hidden className="h-px flex-1" style={{ background: 'var(--m-line)' }} />
                  </span>
                </>
              ) : null}
              {taken ? (
                <TakenSignIn
                  key={takenEmail}
                  email={takenEmail}
                  onSignedIn={() => {
                    setTaken(false);
                    setBanner(null);
                    // Signed in, everything kept: on to "Check your shop".
                    setStep(CHECK_STEP);
                  }}
                />
              ) : null}
            </div>
          ) : null}

          {/* ⚠ `ref={formRef}` IS LOAD-BEARING, NOT DECORATION. `validateStep` reads
              steps 3, 4 and 5 off this element by name. Pinned by `four-steps.test.ts`. */}
          <form
            ref={formRef}
            action={becomeVendor}
            onSubmit={submitGate}
            onKeyDown={onFormKeyDown}
            className="flex flex-1 flex-col gap-[18px] md:grid md:flex-none"
            noValidate
          >
            {/* The bot check rides with the account creation, as on /signup.
                Graceful-off when the site key is unset. */}
            {guest ? <TurnstileField action="signup" /> : null}
            {/* W1-B21 — the plan picked on /for-suppliers, offered once the shop opens (`planOfferPath`). */}
            {plan ? <input type="hidden" name="plan" value={plan} /> : null}
            {/* 🚪 Door C: the shop opens, then "Invite shops you trust" (`/open-shop/invite`). */}
            {coordinating ? <input type="hidden" name="as" value="coordinator" /> : null}
            {logoUrl ? <input type="hidden" name="logo_url" value={logoUrl} /> : null}

            {/* 1 · Open your shop — the name (PB1, first half). Always mounted, like every panel — inputs persist
                across screens and there is ONE submit at the end. On "Check your shop" it is the Shop name sheet. */}
            <div
              className={inSheet('name') ? sheetClass : `${step === 1 ? 'space-y-4' : 'hidden'} ${slide}`}
              style={sheetStyle('name')}
              data-onboarding-fact="name" {...sheetProps('name')}
            >
              {sheetHead('name')}
              <label className="block max-w-[620px] space-y-1">
                <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  Shop name
                </span>
                <input
                  id="open-shop-shop_name"
                  name="shop_name"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  maxLength={SHOP_NAME_MAX}
                  className="input-field"
                  autoComplete="organization"
                  enterKeyHint="next"
                  autoFocus
                  aria-invalid={errorFor('shop_name') ? true : undefined}
                  aria-describedby={describedBy('shop_name')}
                />
                {fieldError('shop_name')}
                <FairNote hits={nameFair} field="shop_name" />
                {/* 📏 50 at most (owner 2026-11-06); the count shows only from 40, so short names stay quiet. */}
                {shopNameCounter(shopName.length) ? (
                  <span className="block text-xs tabular-nums" style={{ color: 'var(--m-slate-3)' }} aria-live="polite">
                    {shopNameCounter(shopName.length)}
                  </span>
                ) : null}
                {/* The shop name IS the web address (owner 2026-08-09). Showing it while they type is the only
                    moment a vendor can still choose a different name over it — afterwards it is permanent. */}
                {/* While a held name waits for the team, no address is chosen — it is made from the name they approve. */}
                {nameHeld && claimedName === shopName.trim() ? null : (
                  <AddressPreview
                    key={restoredSlug ?? 'typed'}
                    shopName={shopName}
                    existingSlug={existingSlug}
                    initialValue={restoredSlug}
                    onAddress={setSlug}
                  />
                )}
              </label>
              {/* ⑧ v19 — a name HELD by another shop is refused live in step 1 (#7359). Outside the <label>: it carries a
                  button, and a press inside a label belongs to the label's input. */}
              <NameHold
                shopName={shopName}
                claimed={claimedName !== null && claimedName === shopName.trim()}
                onClaim={() => {
                  setClaimedName(shopName.trim());
                  setBanner(null);
                }}
                onHeldChange={setNameHeld}
              />
              {sheetFoot('name')}
            </div>

            {/* 1 · Open your shop — what you do (PB1, second half: the main service, more if they do more). On "Check
                your shop" it is the What you do sheet; the events are their own sheet. Both always mounted. `contents`:
                each takes its own place (CSS order) in the form's column. */}
            <div className="contents">
              <div
                className={
                  inSheet('categories')
                    ? sheetClass
                    : step === 1
                      ? `block space-y-1.5 ${service ? 'max-w-[620px] lg:max-w-none' : 'max-w-[620px]'} ${slide}`
                      : 'hidden'
                }
                style={sheetStyle('categories')}
                data-open-shop-page="services"
                data-onboarding-fact="categories" {...sheetProps('categories')}
              >
                {sheetHead('categories')}
                {/* "Your services" once the main is picked — the main and every added one are one set of cards. */}
                <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  {service && !(coordinating && step === 1) ? 'Your services' : 'Main service'}
                </span>
                {/* ── DRILL, DON'T SCROLL (owner 2026-08-09). The flat select survives as the FALLBACK for an empty
                    tree (a failed taxonomy read) — deleting it would turn a read hiccup into "you cannot open a
                    shop". */}
                {serviceTree.length > 0 ? (
                  <>
                    <input type="hidden" name="primary_service" value={service} />
                    {coordinating && step === 1 && coordinationLeaves.length > 0 ? (
                      // 🚪 Door C: Coordination pre-picked — ONE dropdown for the main service (owner 19 Nov).
                      <span className="grid gap-2" data-onboarding-coordination="">
                        {/* PC1: what you do is already picked — Coordination — and the dropdown names which kind. */}
                        <span className="flex min-h-11 items-center gap-3 text-[14px]" data-onboarding-coordination-picked="">
                          <span className="w-[88px] shrink-0 text-[13px]" style={{ color: 'var(--m-slate-3)' }}>
                            What you do
                          </span>
                          <b className="min-w-0 flex-1 font-medium" style={{ color: 'var(--m-ink)' }}>
                            Coordination
                          </b>
                          <span className="inline-flex items-center gap-1 text-[13px] font-medium" style={{ color: 'rgb(var(--color-ok))' }}>
                            <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2.5} />
                            Picked
                          </span>
                        </span>
                        <PickMenu
                          label="Your main coordination service"
                          value={service}
                          options={coordinationLeaves}
                          onPick={(key) => {
                            setService(key);
                            setPickedLabel(coordinationLeaves.find((l) => l.key === key)?.label ?? null);
                            if (errorField === 'service') setBanner(null);
                          }}
                          dataAttr="data-onboarding-coordination-pick"
                        />
                        <span>
                          <ActionButton tone="neutral" quiet icon={ArrowRight} label="Not a coordinator? Search all services" onClick={() => {
                              setAllServices(true);
                              setService('');
                              setPickedLabel(null);
                            }} />
                        </span>
                      </span>
                    ) : service ? (
                      <ServiceCards
                        tree={serviceTree}
                        places={places}
                        picked={picked}
                        onPickedChange={({ main, added: nextAdded }) => {
                          if (!main) {
                            setService('');
                            setPickedLabel(null);
                          }
                          setAdded(nextAdded);
                          if (errorField === 'extras') setBanner(null);
                        }}
                        onRemove={removeService}
                        specialties={specialties}
                        picks={picks}
                        onPicksChange={setPicks}
                        openSpecialty={openSpecialty}
                        onOpenSpecialty={setOpenSpecialty}
                        adding={adding}
                        onAddingChange={setAdding}
                        freeOnly={storeShell}
                      />
                    ) : (
                      <ServicePicker
                        tree={serviceTree}
                        coordinatorOnly={coordinating}
                        onSearchAll={() => setAllServices(true)}
                        excludeServices={new Set(added.map((a) => a.key))}
                        onPick={(leaf: PickerLeafView) => {
                          setService(leaf.canonicalService);
                          setPickedLabel(leaf.label);
                          if (errorField === 'service') setBanner(null);
                        }}
                      />
                    )}
                  </>
                ) : (
                  <select
                    id="open-shop-service"
                    name="primary_service"
                    value={service}
                    onChange={(e) => setService(e.target.value)}
                    className="input-field"
                    aria-describedby={describedBy('service')}
                  >
                    <option value="" disabled>
                      Pick the one thing you&rsquo;re known for
                    </option>
                    {SERVICE_GROUPS.map((g) => (
                      <optgroup key={g.key} label={g.label}>
                        {g.members.map((m) => (
                          <option key={m} value={m}>
                            {serviceLabels?.[m] ?? VENDOR_CATEGORY_LABEL[m]}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                )}
                {/* 📏 A5 (owner 2026-11-06: the plan limit said AT the pick). The numbers are TIER_CAPS', read on
                    the server (`categoryLadder`), never typed here. Hidden while the coordinator list is up. Only
                    BEFORE the pick: once a service is chosen, the coverage line under the cards says it with the real
                    numbers. */}
                {service || coordinating ? null : (
                  <span className="block text-xs" style={{ color: 'var(--m-slate-3)' }} data-open-shop-plan-hint="">
                    {/* 🍎 In the app: the one plain line — no ⓘ, no plan names (controller call 3, 22 Nov). */}
                    {storeShell ? (
                      'Add more later.'
                    ) : planCategories.length > 0 ? (
                      <InfoTip
                        label="Add more later. How many categories you can run depends on your plan"
                        labelClassName="text-xs"
                        ariaLabel="Categories per plan"
                        align="start"
                      >
                        <span className="block space-y-0.5">
                          {planCategories.map((p) => (
                            <span key={p.plan} className="block">
                              {p.plan}: {p.categories}
                            </span>
                          ))}
                        </span>
                      </InfoTip>
                    ) : (
                      'Add more later. How many categories you can run depends on your plan'
                    )}
                  </span>
                )}
                {fieldError('service')}
                {/* What the server re-resolves: every added service with ITS events (④), the main's own events,
                    and the specialties (③). */}
                {service ? (
                  <>
                    <input
                      type="hidden"
                      name={EXTRA_SERVICES_FIELD}
                      value={JSON.stringify(
                        added.map((a) => ({ service: a.key, events: eventsForService(a.key, allowedOf(a.key), events, evOff) })),
                      )}
                    />
                    <input
                      type="hidden"
                      name={MAIN_SERVICE_EVENTS_FIELD}
                      value={JSON.stringify(eventsForService(service, allowedOf(service), events, evOff))}
                    />
                    <input type="hidden" name={SPECIALTIES_FIELD} value={JSON.stringify(picks)} />
                  </>
                ) : null}
                {sheetFoot('categories')}
              </div>

              <div
                className={inSheet('events') ? sheetClass : 'hidden'}
                style={sheetStyle('events')}
                data-open-shop-page="events"
                data-onboarding-fact="events" {...sheetProps('events')}
              >
                {sheetHead('events')}
                <div className="block space-y-2">
                  {/* ✅ A6 → v18 BUTTON_RULE, then the owner's note of 10 Nov ("Button designs"; T19): the label above,
                      then Select all · Clear as ONE row of two EQUAL-width neutral ActionButtons under it — never two chips
                      squeezed right of the label. The row changes state as one (`useFitRow`). Each acts on the events
                      SHOWN (v19: only the ones their services are offered for) and dims when it would do nothing. */}
                  <span id="open-shop-events-label" className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                    Events you serve
                  </span>
                  <span ref={eventsBulkRef} className="block">
                    <span className="grid grid-cols-2 gap-2 [&>.ab]:w-full [&>.ab]:justify-center" data-open-shop-events-bulk="">
                      <ActionButton
                        tone="neutral"
                        icon={CheckCheck}
                        label="Select all"
                        name="Select all events"
                        onClick={() => {
                          setEvents([...new Set([...events, ...shownEvents.map((e) => e.key)])]);
                          if (errorField === 'events') setBanner(null);
                        }}
                        disabled={shownEvents.every((e) => events.includes(e.key))}
                      />
                      <ActionButton
                        tone="neutral"
                        icon={Eraser}
                        label="Clear"
                        name="Clear every event"
                        onClick={() => {
                          const shownKeys = new Set(shownEvents.map((e) => e.key));
                          setEvents(events.filter((k) => !shownKeys.has(k)));
                        }}
                        disabled={activeEvents.length === 0}
                      />
                    </span>
                  </span>
                  {/* 🖼 Small photo tiles (owner 2026-11-06) — three across on a phone. v19: only the events their
                      services are offered for. */}
                  <EventTiles
                    options={shownEvents}
                    value={events}
                    onToggle={(k) => {
                      toggleEvent(k);
                      if (errorField === 'events') setBanner(null);
                    }}
                    describedBy={describedBy('events', 'open-shop-events-label')}
                  />
                  {fieldError('events') ?? (
                    <span className="block text-xs" style={{ color: 'var(--m-slate-3)' }} data-open-shop-events-count="">
                      <Count value={activeEvents.length} id="open-shop-evn" /> of {formatCount(shownEvents.length)} on — untick
                      what you don&rsquo;t do.
                    </span>
                  )}
                </div>
                {/* ④ Under each ticked event, only the services it takes as chips — untick per event (v19).
                    🙈 HIDDEN BY DEFAULT (owner 10 Nov, verbatim: "The more comprehensive per part can hide. Only optional
                    if they wish to customize each event to know what service they can provide."): one quiet row opens it
                    in place. Default = every picked service at every ticked event (`evOff` stays empty, Continue posts
                    exactly what it posted). A service on for NO ticked event opens it by itself, so the refusal under the
                    list is never behind a closed fold. */}
                <Fold
                  title="Different services for some events?"
                  summary={customizeOpen || serviceOnNoEvent ? 'Hide' : 'Customize'}
                  summaryEnd
                  open={customizeOpen || serviceOnNoEvent}
                  onOpenChange={setCustomizeOpen}
                  data="open-shop-customize"
                >
                <ServicesAtEvents
                  events={eventTypeOptions}
                  ticked={events}
                  services={picked}
                  allowedOf={allowedOf}
                  off={evOff}
                  onOffChange={(nextOff) => {
                    setEvOff(nextOff);
                    if (errorField === 'extras') setBanner(null);
                  }}
                  refused={errorField === 'extras'}
                />
                </Fold>
                {/* A refusal for a list this page no longer holds — drawn only when the block above cannot name one. */}
                {errorField === 'extras' && !serviceOnNoEvent ? fieldError('extras') : null}
                {sheetFoot('events')}
              </div>
            </div>

            {/* PB1's line under the three answers: what Free is, and who couples find. No lead promised. */}
            {step === 1 ? (
              <p className={`max-w-[620px] text-xs ${slide}`} style={{ color: 'var(--m-slate-3)' }} data-onboarding-free-line="">
                {OPEN_YOUR_SHOP_FREE_LINE}
              </p>
            ) : null}

            {/* ③ Where you are — its own sheet; the map pin stays (owner 19 Nov: "keep the map pin"). */}
            <div
              className={inSheet('where') ? sheetClass : 'hidden'}
              style={sheetStyle('where')}
              data-onboarding-fact="where" {...sheetProps('where')}
            >
              {sheetHead('where')}
              <div className="block space-y-1">
                <label htmlFor="open-shop-hq_address" className="block max-w-[620px] text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  Address
                </label>
                {/* Owner 2026-08-10: "city should be the exact map location. which will provide their city." The
                    pin writes the city; a box to type it appears only when the lookup cannot name the spot. */}
                <CityPin
                  key={restoredAddress ?? 'typed'}
                  defaultCity={defaults.locationCity}
                  defaultAddress={restoredAddress ?? defaults.hqAddress}
                  /* The map is built inside a `display:none` panel, so it measures
                     0×0 and keeps believing it. This tells it the moment it is
                     actually on screen. */
                  active={inSheet('where')}
                  error={errorFor('location')}
                  // In a sheet the "Is this your address?" card is drawn in place, never portalled behind the dark.
                  sideSlot={null}
                  onConfirmedChange={(c) => {
                    setConfirmedCity(c);
                    if (c && errorField === 'location') setBanner(null);
                  }}
                  onAddressChange={setAddress}
                />
              </div>
              {sheetFoot('where')}
            </div>

            {/* ③ Contact person — your name, and your role at the shop (optional). */}
            <div
              className={inSheet('contact') ? sheetClass : 'hidden'}
              style={sheetStyle('contact')}
              data-onboarding-fact="contact" {...sheetProps('contact')}
            >
              {sheetHead('contact')}
              <label className="block max-w-[620px] space-y-1">
                <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  Your name
                </span>
                <input
                  id="open-shop-contact_name"
                  name="contact_name"
                  // 🪪 Always editable (owner 13 Nov 2026, "the typed name wins" — superseding 2026-08-10's read-only
                  // account name). The account's name only fills an empty box; it never replaces what was typed.
                  // Capitalised on BLUR, not per keystroke: rewriting the box mid-word fights the typist.
                  onBlur={(e) => {
                    e.currentTarget.value = titleCasePersonName(e.currentTarget.value);
                    setWho(e.currentTarget.value);
                  }}
                  onInput={(e) => setWho(e.currentTarget.value)}
                  defaultValue={titleCasePersonName(shopOwnerNameOf(defaults.contactName, accountName) ?? '')}
                  maxLength={128}
                  placeholder="Your full name"
                  autoComplete="name"
                  className="input-field"
                  aria-invalid={errorFor('contact_name') ? true : undefined}
                  aria-describedby={describedBy('contact_name')}
                />
                {fieldError('contact_name')}
              </label>

              {guest ? null : roleBox}
              {sheetFoot('contact')}
            </div>

            {/* ③ Contact number — its own sheet. */}
            <div
              className={inSheet('number') ? sheetClass : 'hidden'}
              style={sheetStyle('number')}
              data-onboarding-fact="number" {...sheetProps('number')}
            >
              {sheetHead('number')}
              <div className="block max-w-[620px] space-y-1">
                <label htmlFor="open-shop-contact_phone" className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  Contact number
                </label>
                {/* ☎ A7: fixed +63 on the left; a mobile starting with 9 or a landline with its area code on the
                    right. Posts E.164 as `contact_phone`. Its refusal is drawn under it, by the box itself. */}
                <PhoneField digits={phoneDigits} onDigits={setPhoneDigits} error={errorFor('contact_phone')} />
              </div>
              {sheetFoot('number')}
            </div>

            {/* ③ In business since — its own sheet (owner 1 Dec 2026, "Ask it in signup"; DECISION_LOG 48fb86cf). The
                SAME box Your details draws (`InBusinessSinceInput`), posting `in_business_since_year`. */}
            <div
              className={inSheet('since') ? sheetClass : 'hidden'}
              style={sheetStyle('since')}
              data-onboarding-fact="since" {...sheetProps('since')}
            >
              {sheetHead('since')}
              <label className="block max-w-[620px] space-y-1">
                <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  Year you started
                </span>
                <InBusinessSinceInput
                  id="open-shop-in_business_since_year"
                  defaultValue={defaults.inBusinessSince ?? ''}
                  onInput={(e) => setSince(e.currentTarget.value)}
                  invalid={Boolean(errorFor('in_business_since_year'))}
                  describedBy={describedBy('in_business_since_year')}
                />
                {fieldError('in_business_since_year')}
              </label>
              {sheetFoot('since')}
            </div>

            {/* ③ Room size & capacity — a VENUE's own sheet (controller 1 Dec 2026: the checklist counts it for a venue,
                so a new venue was locked out of Shop). The SAME boxes Your details draws (`VenueSizeFields`). */}
            <div
              className={inSheet('room') ? sheetClass : 'hidden'}
              style={sheetStyle('room')}
              data-onboarding-fact="room" {...sheetProps('room')}
            >
              {sheetHead('room')}
              <div className="block max-w-[620px] space-y-1">
                <VenueSizeFields
                  widthId="open-shop-venue_size"
                  onInput={(e) => {
                    const { name, value } = e.currentTarget;
                    setRoom((r) => ({ ...r, [name]: value }));
                  }}
                  invalid={Boolean(errorFor('venue_size'))}
                  describedBy={describedBy('venue_size')}
                />
                {fieldError('venue_size')}
              </div>
              {sheetFoot('room')}
            </div>

            {/* 2 · Create your account (SECOND) — signed out, the email + password open in place once "Continue with
                Email" is picked (kept MOUNTED either way, so a restored or typed value still posts). Signed in, the
                shop's email. */}
            <div className={`${step === ACCOUNT_STEP ? 'space-y-4' : 'hidden'} ${slide}`}>
              {/* When `taken`, this box has turned into the sign-in above — kept mounted (hidden) so its value posts. */}
              <label className={taken ? 'hidden' : 'block max-w-[620px] space-y-1'}>
                <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  {guest ? (
                    <>
                      Email{' '}
                      <small className="font-normal" style={{ color: 'var(--m-slate-3)' }}>
                        you&rsquo;ll sign in with this
                      </small>
                    </>
                  ) : (
                    'Company email'
                  )}
                </span>
                <input
                  key={`email-${accountKey}`}
                  id="open-shop-contact_email"
                  name="contact_email"
                  type="email"
                  defaultValue={defaults.contactEmail}
                  maxLength={254}
                  placeholder="you@yourshop.ph"
                  autoComplete="email"
                  autoCapitalize="none"
                  inputMode="email"
                  className="input-field"
                  aria-invalid={errorFor('contact_email') ? true : undefined}
                  aria-describedby={describedBy('contact_email')}
                />
                {fieldError('contact_email')}
                {/* F-W1-13: what the box was prefilled with from the account — the server swaps an UNTOUCHED prefill
                    for the submitting account's own email (`accountEmailAtSubmit`). */}
                {prefilledAccountEmail ? (
                  <input key={`prefill-${accountKey}`} type="hidden" name={PREFILLED_ACCOUNT_EMAIL_FIELD} value={prefilledAccountEmail} />
                ) : null}
              </label>

              {guest ? (
                <label className={taken ? 'hidden' : 'block max-w-[620px] space-y-1'}>
                  <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                    Password
                  </span>
                  {/* #7344's field, quiet (prototype v19 `zPw`): the eye, then ONE rule line — drawn only once the box
                      holds something, ticking as they type. The leaked check runs on submit and speaks only if it
                      fails (the refusal under it). "Not your name or email" warns; it never blocks. */}
                  <PasswordField
                    id="open-shop-password"
                    mode="new"
                    quiet
                    name="password"
                    autoComplete="new-password"
                    minLength={OPEN_SHOP_PASSWORD_MIN}
                    placeholder="At least 8 characters"
                    className="input-field"
                    aria-invalid={errorFor('password') ? true : undefined}
                    aria-describedby={describedBy('password')}
                    // W1-B3: the server's breach refusal turns the field's leak rule red ("Not a known leaked password").
                    leaked={banner === OPEN_SHOP_ACCOUNT_ERRORS.passwordLeaked}
                  />
                  {fieldError('password')}
                </label>
              ) : null}

              {guest ? roleBox : null}

              {/* THE AGREEMENT, where the account is made — the account screen, UNTICKED (clickwrap, CTRL-B3). The
                  server refuses without it (`hasAgreedToTerms`). */}
              {guest ? (
                <div className="max-w-[620px] space-y-1">
                  <label className="flex cursor-pointer items-start gap-2 text-sm" style={{ color: 'var(--m-ink)' }}>
                    <input
                      id="open-shop-terms"
                      type="checkbox"
                      name={TERMS_FIELD}
                      required
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ accentColor: 'var(--m-mulberry)' }}
                      aria-describedby={describedBy('terms')}
                      onChange={(e) => {
                        if (e.currentTarget.checked && errorField === 'terms') setBanner(null);
                      }}
                    />
                    <span>
                      I agree to the{' '}
                      <a href="/terms" className="text-terracotta" target="_blank" rel="noreferrer">
                        Terms
                      </a>{' '}
                      and{' '}
                      <a href="/privacy" className="text-terracotta" target="_blank" rel="noreferrer">
                        Privacy Policy
                      </a>
                      .
                    </span>
                  </label>
                  {fieldError('terms')}
                </div>
              ) : null}

            </div>

            {/* 3 · Check your shop — ONE list, a sheet per fact (owner 19 Nov; SUPERSEDES "let it flow step by step"
                for onboarding). A line with no answer reads "Add" and holds Continue; a tap opens its sheet. */}
            {step === CHECK_STEP ? <span hidden data-onboarding-check="" /> : null}
            {/* The house backdrop under an open row's sheet — tap it (or Escape) and the sheet goes; what was typed stays. */}
            {step === CHECK_STEP && sheet ? <OverlayBackdrop onClose={() => setSheet(null)} className="z-[var(--sn-z-scrim)]" /> : null}
            {step === CHECK_STEP
              ? rows.map((r) => {
                  const refused = errorField ? sheetOf(errorField) === r.fact : false;
                  const later = SELF_SERVE_LATER.includes(r.fact);
                  const body = (
                    <>
                      <span className="w-[92px] shrink-0 text-[13px]" style={{ color: 'var(--m-slate-3)' }}>
                        {r.label}
                      </span>
                      <span
                        className="min-w-0 flex-1 truncate text-[14.5px] font-medium"
                        style={{ color: r.value ? 'var(--m-ink)' : refused ? 'var(--m-mulberry-deep)' : 'var(--m-slate)' }}
                      >
                        {r.value ?? checkFactEmpty(r.fact)}
                      </span>
                      {r.value ? (
                        <span
                          aria-label="Done"
                          className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full px-1.5"
                          style={{ background: 'rgb(var(--color-ok))', color: 'var(--m-paper)' }}
                        >
                          <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      ) : later ? (
                        <span className="shrink-0 rounded-full border px-2 py-0.5 text-[11.5px]" style={{ borderColor: 'var(--m-line)', color: 'var(--m-slate)' }}>
                          Later
                        </span>
                      ) : null}
                    </>
                  );
                  return (
                    <div key={r.fact} className={`max-w-[620px] border-b ${slide}`} style={{ order: orderOf(r.fact), borderColor: 'var(--m-line)' }}>
                      {later ? (
                        /* "They pay you" — added in the shop once it is open, so a quiet line, not a door. */
                        <div className="flex min-h-14 w-full items-center gap-3 py-3" data-onboarding-row={r.fact} data-later="">
                          {body}
                        </div>
                      ) : (
                        <button /* button-ok: a row of the "Your shop" list — the whole row opens its fact's sheet */
                          type="button"
                          onClick={() => openSheet(r.fact)}
                          className="flex min-h-14 w-full items-center gap-3 py-3 text-left"
                          aria-haspopup="dialog"
                          data-onboarding-row={r.fact}
                          data-missing={r.missing ? '' : undefined}
                        >
                          {body}
                          <ChevronRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} style={{ color: 'var(--m-slate-3)' }} />
                        </button>
                      )}
                    </div>
                  );
                })
              : null}
            {step === CHECK_STEP ? (
              <p className="flex max-w-[620px] items-start gap-1.5 text-xs" style={{ order: 40, color: 'var(--m-slate-3)' }} data-onboarding-check-note="">
                <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                {SELF_SERVE_CHECK_NOTE}
              </p>
            ) : null}

            {/* 4 · Your first service card — drafted from the category + the main service; the supplier types the price
                (no number is guessed). Approve needs the price · Edit opens the shipped Card Maker once the shop is
                open · Skip makes no card. Posted with the shop; nothing is written before Open my shop. */}
            <div className={`${step === CARD_STEP ? 'space-y-4' : 'hidden'} max-w-[620px] ${slide}`} data-onboarding-card="">
              <input type="hidden" name={FIRST_CARD_FIELD.choice} value={cardChoice ?? ''} />
              {/* The card's name is drafted from the main service (PB4); the Card Maker renames it. */}
              <input type="hidden" name={FIRST_CARD_FIELD.title} value={cardTitle} />
              {/* PC4 (Door C) — their page, drafted: the shop's name and main service, the first card ON it, and its
                  Trusted partners section, empty until shops join. */}
              {coordinating ? (
                <div className="grid gap-0.5" data-onboarding-page="">
                  <b className="text-[17px] font-semibold [overflow-wrap:anywhere]" style={{ color: 'var(--m-ink)' }}>
                    {shopName.trim() || 'Your shop'}
                  </b>
                  <span className="text-xs" style={{ color: 'var(--m-slate)' }}>
                    {[serviceLabel, confirmedCity].filter(Boolean).join(' · ')}
                  </span>
                </div>
              ) : null}
              {/* PB4 — the drafted card, as couples will see it (its category, its name, its price or "No price yet"),
                  then "Built from what you typed": where each part of the draft came from. Shared with Door A's P4. */}
              <FirstCardDraft
                category={categoryLabels[0] ?? serviceLabel ?? 'Your service'}
                name={cardTitle.trim() || serviceLabel || 'Your service'}
                price={cardPriceNumber || null}
                lines={[]}
                between={
                  coordinating ? (
                    <div className="grid gap-0.5 text-[13.5px]" data-onboarding-page-partners="">
                      <b style={{ color: 'var(--m-ink)' }}>{TRUSTED_PARTNERS}</b>
                      <span className="text-xs" style={{ color: 'var(--m-slate-3)' }}>
                        {PAGE_PARTNERS_EMPTY}
                      </span>
                    </div>
                  ) : null
                }
                sourceHead="Built from what you typed"
                sources={[
                  ['Category', categoryLabels[0] ?? '—', 'you picked it'],
                  ['Service', serviceLabel ?? '—', 'you named it'],
                  ['Price', cardPriceNumber ? `₱${formatCount(cardPriceNumber)}` : 'Not set', cardPriceNumber ? 'you typed it' : 'type yours'],
                ]}
                faceAttr="data-onboarding-card-face"
                sourceAttr="data-onboarding-card-source"
              />
              <label className="block space-y-1">
                <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  From (PHP)
                </span>
                <input
                  // field-ok: one plain box for the card's price, digits only — the Card Maker holds the full pricing
                  id="open-shop-first_card_price"
                  name={FIRST_CARD_FIELD.price}
                  value={cardPrice}
                  onChange={(e) => {
                    setCardPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 9));
                    setCardErr(null);
                  }}
                  inputMode="numeric"
                  className="input-field"
                  aria-describedby={cardErr ? 'open-shop-err-card' : undefined}
                />
              </label>
              {cardErr ? (
                <span id="open-shop-err-card" className="flex items-start gap-1.5 text-xs" style={{ color: 'var(--m-mulberry-deep)' }} role="alert">
                  <Info aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{cardErr}</span>
                </span>
              ) : null}
              {/* PB4·b — no client is booked on it, so it is never locked. Edit opens the shipped Card Maker the moment
                  the shop is open (it needs the shop); until then the price above is the whole draft. */}
              {coordinating && slug ? (
                <p className="text-xs" style={{ color: 'var(--m-slate-3)' }} data-onboarding-page-link="">
                  setnayan.com/{slug} · {PAGE_LINK_LINE}
                </p>
              ) : null}
              <p className="text-xs" style={{ color: 'var(--m-slate-3)' }} data-onboarding-card-note="">
                {cardPriceNumber
                  ? 'Edit any time. No client is booked on it yet.'
                  : 'Edit opens the Card Maker once your shop is open.'}
              </p>
              {/* PB4 as drawn: Approve full width on top, Edit · Skip for now side by side under it (three in one row
                  ran past the right gutter at 375 px). */}
              <div className="grid grid-cols-2 gap-2 [&>.ab]:w-full [&>.ab]:justify-center" data-onboarding-card-ways="">
                <ActionButton tone="brand" main icon={Check} label={coordinating ? APPROVE_PAGE : 'Approve card'} className="col-span-2" onClick={() => chooseCard('approve')} data-testid="onboarding-card-approve" />
                <ActionButton tone="neutral" icon={PenLine} label="Edit" onClick={() => chooseCard('edit')} data-testid="onboarding-card-edit" />
                <ActionButton tone="neutral" icon={SkipForward} label="Skip for now" onClick={() => chooseCard('skip')} data-testid="onboarding-card-skip" />
              </div>
            </div>

            {/* 5 · You're all set — what opens, the plan (when the picks are more than Free holds), what "free" means,
                then Open my shop. */}
            <div className={`${step === TOTAL_STEPS ? 'space-y-4' : 'hidden'} max-w-[620px] ${slide}`} data-onboarding-done="">
              {/* PB5 — what opens: Shop · Cards · Link. Only what is already true is ticked; the card is made when they open. */}
              <ul className="grid divide-y border-y text-[14px]" style={{ borderColor: 'var(--m-line)' }} data-onboarding-done-rows="">
                {(
                  [
                    ['Shop', shopName.trim() || 'Your shop', true],
                    [
                      'Cards',
                      cardChoice === 'approve'
                        ? `${cardTitle.trim()} · made when you open — Today says if it's on your page`
                        : cardChoice === 'edit'
                          ? `${cardTitle.trim() || 'Your first card'} · opens in the Card Maker`
                          : 'None yet — add one from Today',
                      // 🃏 No tick: the card is not made yet, and the shipped switch decides "on your page" (review 20 Nov).
                      false,
                    ],
                    // PC6 (Door C): "Page" names the address; the invite link comes on the screen right after Open my shop.
                    [coordinating ? 'Page' : 'Link', slug ? `setnayan.com/${slug}` : null, Boolean(slug)],
                    ['Invite link', coordinating ? 'Next — then in Shop › Partnerships' : null, false],
                  ] as const
                )
                  .filter(([, v]) => v)
                  .map(([k, v, ok]) => (
                    <li key={k} className="flex min-h-12 items-center gap-3 py-2.5" style={{ borderColor: 'var(--m-line)' }} data-onboarding-done-card={k === 'Cards' ? '' : undefined}>
                      <span className="w-[72px] shrink-0 text-[13px]" style={{ color: 'var(--m-slate-3)' }}>
                        {k}
                      </span>
                      <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]" style={{ color: 'var(--m-ink)' }}>
                        {v}
                      </span>
                      {ok ? (
                        <span aria-label="Done" className="grid h-6 w-6 shrink-0 place-items-center rounded-full" style={{ background: 'rgb(var(--color-ok))', color: 'var(--m-paper)' }}>
                          <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      ) : null}
                    </li>
                  ))}
              </ul>
              {/* PB5's Free row: what Free is, then the honest line — unverified Free is 0 km, nobody finds it in search. */}
              <div className="grid gap-1" data-onboarding-done-free="">
                <span className="flex items-baseline gap-2 text-[14px]">
                  <b style={{ color: 'var(--m-ink)' }}>{DONE_FREE_ROW.name}</b>
                  <span style={{ color: 'var(--m-slate)' }}>{DONE_FREE_ROW.line}</span>
                </span>
                <span className="text-xs" style={{ color: 'var(--m-slate-3)' }}>
                  {DONE_FREE_LINE}
                </span>
              </div>
              {/* WHAT "FREE" MEANS, SAID ON THE SCREEN WHERE THEY COMMIT (You're all set, 19 Nov). 🔴 Owner 2026-09-20, as a supplier who had
                  just been billed: "as a vendor i do not know i have to pay." ⓘ A10 / 2026-11-06: one line, the
                  numbers inside the ⓘ — `feeNotice` is composed by `bookingFeeJoinDisclosure` from the LIVE
                  schedule, never a rate typed here. (v16 dropped the prototype's "on us" footnote; this line is the
                  shipped disclosure the owner's 2026-09-20 ruling keeps, held by the-fee-finds-the-supplier.test.ts.) */}
              {feeNotice && !storeShell ? (
                <p data-testid="open-shop-fee-disclosure" className="max-w-[620px] text-sm" style={{ color: 'var(--m-slate)' }}>
                  <InfoTip
                    label="Free to open, free to run. You pay only when a couple books you through Setnayan."
                    labelClassName="text-sm"
                    ariaLabel="About the booking fee"
                    align="start"
                  >
                    <span className="block font-semibold">{feeNotice.headline}</span>
                    <span className="mt-0.5 block">{feeNotice.detail}</span>
                  </InfoTip>
                </p>
              ) : feeNotice ? (
                /* 🍎 In the app the line stays and its ⓘ goes: no number, no rate (controller call 4, 22 Nov). */
                <p data-open-shop-fee-plain="" className="max-w-[620px] text-sm" style={{ color: 'var(--m-slate)' }}>
                  Free to open, free to run. You pay only when a couple books you through Setnayan.
                </p>
              ) : null}
              {/* The plan, when their picks are more than Free holds (its tick inside); else PB5's tick on its own. */}
              {overFree ? <PlanOnLastScreen {...planProps} /> : <PlanAgree agreed={planAgreed} onAgree={planProps.onAgree} error={planErr} />}
            </div>

            {/* A refusal no box owns (the account could not be created just now) — above the button that retries. */}
            {errorFor('submit') ? <div style={{ order: 99 }}>{fieldError('submit')}</div> : null}

            {/* One nav row for every step — a sticky bar at the bottom of a phone, under the step on wider screens.
                Back appears from step 2; the primary becomes the real submit only on the last one — a SubmitButton
                on an earlier step would post a half-filled form.
                🔘 THE HOUSE PRIMARY SHAPE IS A PILL (both-sign-up-doors-wear-one-button.test.ts). */}
            <div
              className="sticky bottom-0 z-10 -mx-4 mt-auto flex items-center gap-2.5 border-t px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 md:static md:mx-0 md:mt-0 md:max-w-[620px] md:border-0 md:px-0 md:pb-0 md:pt-1"
              style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper)', order: 100 }}
              data-open-shop-bar=""
            >
              {/* 🔘 THE BUTTON RULE (T19, Lane P slice 5 — owner 10 Nov: "the rule or uniform buttons … is not followed
                  yet"): Back, Reload, the not-yet press and Continue are the house ActionButton, the same parts as every
                  onboarding flow's step bar (step-bar.tsx). Only the last step's submit stays the SubmitButton — it
                  carries the form's pending word and the no-touch veil. */}
              {step > 1 ? (
                <ActionButton tone="neutral" iconOnly icon={ArrowLeft} label="Back" onClick={back} data-testid="open-shop-back" />
              ) : guest ? (
                /* PB1's quiet "I have an account" — the same sign-in the top line offers; what was typed stays. */
                <ActionButton tone="neutral" icon={LogIn} label="I have an account" href={signInHref} data-testid="open-shop-have-account" />
              ) : null}
              {stale ? (
                <ActionButton
                  tone="brand"
                  main
                  icon={RotateCw}
                  label="Tap Reload to keep going"
                  className="ml-auto"
                  onClick={reloadKeepingDraft}
                  data-testid="open-shop-reload"
                />
              ) : step === CARD_STEP ? null /* the card's own Skip · Edit · Approve move on */ : step < TOTAL_STEPS ? (
                quiet ? (
                  /* Not yet — still a real press: it says what is missing, under its box. */
                  <ActionButton
                    tone="neutral"
                    icon={continueIcon}
                    label="Continue"
                    busy={continueBusy}
                    className="ml-auto"
                    onClick={go}
                    data-busy={moving ? '' : undefined}
                    data-testid="open-shop-quiet"
                  />
                ) : (
                  <ActionButton
                    tone="brand"
                    main
                    icon={continueIcon}
                    label="Continue"
                    busy={continueBusy}
                    className="ml-auto"
                    onClick={go}
                    data-busy={moving ? '' : undefined}
                    data-testid="open-shop-continue"
                  />
                )
              ) : (
                <SubmitButton className="button-primary inline-flex ml-auto h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-sm" pendingLabel="Opening your shop…">
                  Open my shop
                </SubmitButton>
              )}
            </div>
          </form>
        </div>

        {/* ── THE RIGHT COLUMN (≥768): "Your shop at a glance" — or, while a pin waits for its answer, the third
            pane holding "Is this your address?" (CityPin portals it into the slot), or ② the plan explainer. Never on
            a phone. */}
        <aside className="hidden md:block">
          {(

            <div
              className="sticky top-5 grid gap-3 rounded-2xl border p-[18px]"
              style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper)' }}
              data-open-shop-glance=""
            >
              <span className="font-mono text-[10.5px] uppercase tracking-[0.16em]" style={{ color: 'var(--m-slate-3)' }}>
                Your shop at a glance
              </span>
              {logoSrc ? (
                // eslint-disable-next-line @next/next/no-img-element -- a 24h signed R2 URL, not an optimisable asset
                <img src={logoSrc} alt="" className="h-14 w-14 rounded-full object-cover" />
              ) : null /* no logo slot before the shop opens — the logo is asked after (owner, 6 Nov: "why do i see a logo") */}
              <span className="text-xl font-semibold leading-[1.1] [overflow-wrap:anywhere]" style={{ color: shopName.trim() ? 'var(--m-ink)' : 'var(--m-slate-3)' }}>
                {shopName.trim() || 'Your shop name'}
              </span>
              {glanceRow(
                'Address',
                slug ? (
                  <>
                    setnayan.com/<b>{slug}</b>
                  </>
                ) : null,
              )}
              {glanceRow('Main service', serviceLabel ? `${serviceLabel}${added.length ? ` +${added.length}` : ''}` : null)}
              {glanceRow(
                'Events',
                step >= CHECK_STEP && service ? `${formatCount(activeEvents.length)} of ${formatCount(shownEvents.length)}` : null,
              )}
              {glanceRow('Where', confirmedCity)}
              {glanceRow(
                'Contact',
                step >= CHECK_STEP && who.trim() ? `${who.trim()}${phoneOk ? ` · +63 ${formatPhoneDigits(phoneDigits)}` : ''}` : null,
              )}
              <div className="flex justify-between gap-2.5 border-t pt-2 text-[13.5px]" style={{ borderColor: 'var(--m-line)' }}>
                <span style={{ color: 'var(--m-slate-3)' }}>Step</span>
                <span className="font-medium" style={{ color: 'var(--m-ink)' }}>
                  {formatCount(step)} of {formatCount(TOTAL_STEPS)}
                </span>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
