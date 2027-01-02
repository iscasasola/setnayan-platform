'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Info, LogIn, MailCheck, PenLine, RotateCw } from 'lucide-react';

import { ActionButton, actionButtonClass } from '@/components/action-button';
import { Fill } from '@/components/count';
import { SubmitButton } from '@/app/_components/submit-button';
import {
  OPEN_SHOP_ERRORS,
  OPEN_SHOP_LOGO_REQUIRED,
  OPEN_SHOP_PHONE_BOX_ERROR,
  isValidOpenShopEmail,
} from '@/lib/open-shop-validation';
import {
  OPEN_SHOP_STEP_COUNT,
  openShopErrorField,
  openShopErrorWords,
  refusalStep,
  type OpenShopField,
  type OpenShopStep,
} from '@/lib/open-shop-error-field';
import { InfoTip } from '@/app/_components/info-tip';
import { TakenSignIn } from './taken-sign-in';
import { formatPhoneDigits, phoneBoxState, phoneDigitsFromTyped } from '@/lib/open-shop-phone';
import { PhoneField } from './phone-field';
import { SERVICE_GROUPS, VENDOR_CATEGORY_LABEL } from '@/lib/vendors';
import { titleCasePersonName } from '@/lib/person-name-case';
import { AddressPreview } from './address-preview';
import { NameHold } from './name-hold';
import { SHOP_NAME_HELD_MESSAGE } from '@/lib/shop-name-hold';
import { openShopLocationError } from '@/lib/open-shop-location-gate';
import { isPhPhone } from '@/lib/ph-phone';
/** One event type a shop can serve (the admin roster row the door posts, ticked). */
export type EventTileOption = { key: string; label: string; emoji: string; heroPhotoUrl?: string | null };
import {
  FIRST_CARD_FIELD,
  OPEN_SHOP_STEP_HEADS,
  OPEN_SHOP_STEP_NAMES,
  OPEN_YOUR_SHOP_FREE_LINE,
  SHOP_ROLES,
  SHOP_ROLE_HINT,
  shopRoleOf,
  shopRoleTitle,
  type ShopRole,
} from '@/lib/supplier-onboarding';
import { eventsForService } from '@/lib/open-shop-more-services';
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
import { PasswordField } from '@/app/_components/password-field';
import { fairRefusal, findFairHits } from '@/lib/fair-presentation';
import type { ClaimWord } from '@/lib/service-card-checks';
import { FairNote } from '@/app/_components/fair-note';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { PillSelector } from '@/app/_components/pill-selector';
import { CityPin } from './city-pin';
import { COORDINATOR_TRADE_SERVICES, firstCoordinationPick } from '@/lib/coordinator-trade';
// 🔵 The supplier blue look (owner 19 Nov: the onboarding wears it) — the dashboard's own token scope, re-used.
import '@/app/vendor-dashboard/_components/supplier-look.css';
import { useOpenShopHead } from './open-shop-layer';
import { InBusinessSinceInput } from '@/app/_components/in-business-since-input';
import { VenueSizeFields } from '@/app/_components/venue-size-fields';
import { parseVenueSize } from '@/lib/venue-size';
import { IN_BUSINESS_SINCE_HELP, IN_BUSINESS_SINCE_LABEL, parseInBusinessSince } from '@/lib/in-business-since';
import { NotThroughForm } from '@/app/vendor-dashboard/_components/not-through-form';

/**
 * The supplier sign-up door — `/open-shop`. 🚪 SINCE 1 DEC 2026 IT IS TWO STEPS (owner, verbatim: *"we want to make it
 * simpler"* · *"we have 5 steps. but we want to keep it as simple as possible. input the shop information they need. and
 * link it to a user account"* · *"and the role of that account"* · *"we don't need to see the different categories of
 * the taxonomy. just search or search manually"* · *"make the rows simple. no need for photos"* · *"yes, pin after
 * opening. build it"* · *"we want logo and cover photo"* · *"also user account creation. make it simple but complete"*).
 * Approved prototype: `prototypes/open_shop_two_steps_2026-12-01.html` in the specs repo. ONE always-mounted form, one
 * submit at the end:
 *
 *   1 · Your shop    — shop name (live address, name hold, 50 characters) · what you do (ONE main service: search, or
 *                      one plain A–Z list) · the city · the mobile number · in business since · a venue's room
 *   2 · Your account — Google / Apple / Email (your name · email · password), or "Signed in as …"; your role in the
 *                      shop (Owner · Manager · Other); the Terms; the booking-fee ⓘ; Open my shop
 *
 * Then the shop opens on "Add your logo and cover photo" (`/open-shop/logo`), and Today. MOVED TO AFTER OPENING (each
 * still done on the dashboard): the exact address and its map pin (Today's "Your details"), the events (posted here
 * ALL ticked — the standing "EVERY EVENT TYPE STARTS TICKED"), extra services and specialties (Shop › Services), the
 * first service card (posted as Skip — the server's card path is unchanged), and the plan (one service always fits Free).
 *
 * Google / Apple genuinely LEAVE the page, so the typed step is parked in a one-hour, same-tab draft
 * (`lib/open-shop-draft.ts`, never the password) and restored when the OAuth callback lands back here.
 */
export type Step = OpenShopStep;
/** The account screen — the last one. Google / Apple leave from here, and come back here. */
const ACCOUNT_STEP: Step = 2;

/** The events a main service can serve, out of the event roster the page handed in (null / empty allowed = every one). */
function allowedEventsOf(tree: readonly PickerParentView[], key: string): string[] | null {
  for (const p of tree) for (const b of p.branches) for (const l of b.leaves) if (l.canonicalService === key) return l.allowedEventTypes ?? null;
  return null;
}

export function OpenShopWizard({
  mode,
  accountName = null,
  serviceLabels,
  serviceTree = [],
  savedServiceLabel = null,
  existingSlug = null,
  eventTypeOptions,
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
  emailTaken = false,
  sentTo = null,
  sentToNext = null,
  accountKey = 'guest',
  accountEmail = null,
  prefilledAccountEmail = null,
  invitedBy = null,
  venueServices = ['venue'],
}: {
  /** 🤝 The shop whose invite link opened this setup (Invite a supplier v3, owner 16 Nov). Null = not invited. */
  invitedBy?: string | null;
  /**
   * 🔁 WHO THE PAGE WAS DRAWN FOR (walk 13 Nov, F-W1-13) — the signed-in account's id, or 'guest'. The boxes filled FROM
   * the account are keyed on it, so an account change while the wizard is open redraws them with the NEW account's values.
   */
  accountKey?: string;
  /** The signed-in account's own email — "Signed in as …" names it when the account has no name yet. */
  accountEmail?: string | null;
  /**
   * The shop's email was prefilled with the ACCOUNT's email (no shop email on record yet). Posted beside it, so the
   * server can tell an untouched prefill from a typed address and re-read the account that actually submits.
   */
  prefilledAccountEmail?: string | null;
  /** `?taken=1`: the email already has an account — the account step's email box becomes a sign-in, right here. */
  emailTaken?: boolean;
  /** `?check_inbox=`: the shop is open, the account waits for its email link — say so, with the address. */
  sentTo?: string | null;
  /** Where that screen's "sign in" lands — the screen the email link opens. */
  sentToNext?: string | null;
  /**
   * "Free to join, and here is when you DO pay" — composed on the server by
   * `bookingFeeJoinDisclosure(await readBookingFeeJoinSchedule())`, so the rate is the owner's live one and is NEVER
   * typed in this file. Null when the fee system is dark, and the wizard then says nothing about it.
   */
  feeNotice?: { headline: string; detail: string } | null;
  /** 'create' = no shop yet · 'complete' = shop exists but was never named. */
  mode: 'create' | 'complete';
  serviceLabels?: Record<string, string>;
  /** parent -> branch -> leaf tree (first-party SKUs already stripped). Empty = the taxonomy read failed; the wizard
   *  falls back to the flat select so a hiccup can never block a vendor from opening a shop. */
  serviceTree?: PickerParentView[];
  /** Display name for an already-saved pick, so a re-run shows a NAME. */
  savedServiceLabel?: string | null;
  /** The address this shop ALREADY holds — settled and read-only (owner 2026-08-10). */
  existingSlug?: string | null;
  /** The event types a vendor can serve (admin-driven roster). Posted, all ticked, for the picked main service. */
  eventTypeOptions: EventTileOption[];
  /** Owned shop id (null before the row exists). */
  vendorProfileId?: string | null;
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
  /** W1-B3 — a fresh value on every server render that carries `?error=`, so a refusal that comes back WITHOUT a remount
   *  (a server action's redirect is a soft navigation onto the same page) is still shown. */
  refusalStamp?: number;
  /** W1-B21 — `?plan=` from /for-suppliers' "Start on Plus / Pro / Ultra" (whitelisted by `parseSupplierPlan`). */
  plan?: string | null;
  /**
   * 🍎 IN-APP SUPPLIER DOOR (controller 22 Nov): the App Store / Play Store shell. The app sells no plan and shows no
   * price, so the fee line keeps no ⓘ and no number. Held by `the-app-supplier-door-names-no-price.test.ts`.
   */
  storeShell?: boolean;
  /** 📏 The main-service keys that make this shop a VENUE (`venueServiceKeys`) — those shops are asked their room. */
  venueServices?: readonly string[];
  /** The signed-in account's own name — "Signed in as <name>", and the shop's contact name when none was typed. */
  accountName?: string | null;
  /** From `?step=` — the server sends `&step=N` when it rejects a field, so the wizard resumes on that step. */
  initialStep?: Step;
  /** No session: step 2 also creates the account (owner 2026-09-22). */
  guest?: boolean;
  /** `?as=coordinator` — step 1 opens on the coordination services (owner 2026-11-06, Door C 19 Nov). */
  coordinator?: boolean;
  /** OAuth visibility by shell, decided on the server exactly as /login does. */
  oauth?: { show: boolean; desktop: boolean; native: boolean };
  /** The no-JavaScript fallback for "Have an account? Sign in". */
  signInHref?: string;
}) {
  // Seeded from `?step=` so a SERVER rejection re-renders on the step that owns the rejected field.
  const [step, setStep] = useState<Step>(refusalStep(openShopErrorField(error), initialStep));
  /** v19 MOTION: the step SLIDES IN on a step change ONLY (`.os-in-r` / `.os-in-l`, globals.css). Null until the first move. */
  const [dir, setDir] = useState<'fwd' | 'back' | null>(null);
  const slide = dir === 'fwd' ? 'os-in-r' : dir === 'back' ? 'os-in-l' : '';
  const [shopName, setShopName] = useState(defaults.shopName);
  // 🚫 FAIR PRESENTATION (owner 2026-11-08): the name's note under the box, live; Continue waits while it is open.
  const nameFair = findFairHits([{ field: 'shop_name', value: shopName }], { words: fairWords });
  // 🖼 The logo is not asked here — right after the shop opens, signed in, where the upload works (`/open-shop/logo`).
  // What a re-run already holds is kept and re-posted, never cleared.
  const logoUrl = defaults.logoUrl;
  // ☎ The number's digits after the fixed +63 (A7, `PhoneField`). Lifted here so a restored draft refills it.
  const [phoneDigits, setPhoneDigits] = useState(phoneDigitsFromTyped(defaults.contactPhone));
  // 🔑 A8 — the submit was refused because the email has an account: the account step signs in, right here.
  const [taken, setTaken] = useState(guest && emailTaken);
  const [takenEmail, setTakenEmail] = useState(defaults.contactEmail);
  // A held name (owner 2026-11-06): step 1 cannot be passed on it unless the vendor said "It's my business".
  const [nameHeld, setNameHeld] = useState(false);
  const [claimedName, setClaimedName] = useState<string | null>(null);
  const [service, setService] = useState(defaults.primaryService);
  // The picked leaf's LABEL, held alongside its key so the pick reads as a name the moment it is tapped.
  const [pickedLabel, setPickedLabel] = useState<string | null>(null);
  // "Change" was pressed — the picker opens with the cursor in its search.
  const [changing, setChanging] = useState(false);
  // 📍 Where are you located? (owner 8 Dec 2026, "Where are you located instead of based" — the 10 Aug CityPin flow,
  // worldwide). CityPin reports the pin, the yes, and the city that will post; the step gate reads them.
  const [located, setLocated] = useState({ hasPin: false, confirmed: false, city: '' });
  const city = located.city;
  /** The words in the "Where are you located?" box — parked with the draft; a restored draft remounts CityPin with them. */
  const [placeWords, setPlaceWords] = useState(defaults.locationCity);
  const [restoredPlace, setRestoredPlace] = useState<string | null>(null);
  // 🧑‍💼 Your role in the shop — Owner first and picked; Other opens a short box (`shopRoleOf` reads a saved title back).
  const savedRole = shopRoleOf(defaults.contactPosition);
  const [role, setRole] = useState<ShopRole>(savedRole.role);
  const [roleOther, setRoleOther] = useState(savedRole.other);
  // 🧭 `?as=coordinator`: "Not a coordinator? Search all services" turns the coordinator view off for this visit.
  const [allServices, setAllServices] = useState(false);
  const coordinating = coordinator && !allServices;
  /** 🚪 DOOR C: the main service is ONE dropdown of the coordination services (`COORDINATOR_TRADE_SERVICES`). */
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
    // Pre-picked once: the coordination service earliest in COORDINATOR_TRADE_SERVICES, unless one is already chosen.
    const pick = firstCoordinationPick(coordinationLeaves);
    if (coordinator && !service && pick) {
      setService(pick.key);
      setPickedLabel(pick.label);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the coordinator door opens
  }, []);
  /**
   * THE ONE REFUSAL ON SCREEN — seeded from the SERVER and owned by the client thereafter. Every error sits under its
   * own box (owner 2026-11-06, "REDESIGN APPROVED"); `openShopErrorField` names the box. A sentence no box owns is
   * drawn above the button that will try again.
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

  // Google / Apple are drawn on this shell (the server's gate, and on the web row at least one provider switched on).
  const waysShown = oauth.show && (oauth.desktop || oauth.native || ANY_OAUTH_ENABLED);

  /** The web address that would be submitted — printed in "Your shop at a glance". */
  const [slug, setSlug] = useState(existingSlug ?? '');
  /** The web address a submit-time refusal sent back (`restoresOnThisLoad`) — AddressPreview remounts holding it. */
  const [restoredSlug, setRestoredSlug] = useState<string | null>(null);
  // 🪪 The shop's contact name: a saved / typed name first, the account's only when nothing was typed (owner 13 Nov).
  const ownerName = titleCasePersonName(shopOwnerNameOf(defaults.contactName, accountName) ?? '');
  // 🪪 THE TYPED NAME WINS (owner 13 Nov 2026): what the supplier typed in "Your name" is kept across a sign-in (the
  // pane, the taken-email sign-in, Google / Apple) — the account's name only fills in when nothing was typed.
  const [typedName, setTypedName] = useState('');
  const contactNameFor = (account: string) => (typedName.trim() ? titleCasePersonName(typedName) : account);
  // 🗓 "In business since" as typed (owner 1 Dec 2026, "Ask it in signup" — DECISION_LOG 48fb86cf).
  const [since, setSince] = useState(defaults.inBusinessSince ?? '');
  // 🔄 Page left open across a deploy → the primary button becomes "Tap Reload to keep going" (owner 2026-11-06).
  const stale = useStaleBuild();
  /**
   * ⏳ CONTINUE ANSWERS THE TAP AT ONCE (walk 13 Nov, F-W1-04): the press is drawn FIRST ("Continuing…"), every further
   * tap is ignored, the focus leaves the box being typed in, and only then is the step changed.
   */
  const [moving, setMoving] = useState(false);
  const movingRef = useRef(false);
  /** Continue's icon: the arrow. While the next step is being drawn the button stays pressed and says so (B19). */
  const continueIcon = ArrowRight;
  const continueBusy = moving ? 'Continuing…' : null;
  // ⚠ The form is ALWAYS MOUNTED (values survive step switches), so the gate reads any step's inputs live, by name.
  const formRef = useRef<HTMLFormElement>(null);

  const serviceLabel = pickedLabel ?? (service ? (savedServiceLabel ?? serviceLabels?.[service] ?? null) : null);
  const isVenue = !!service && venueServices.includes(service);
  /**
   * ✅ EVERY EVENT TYPE STARTS TICKED (owner 2026-11-06) — and since 1 Dec 2026 the door does not ask them: every event
   * the main service can serve is posted, ticked (the page's default, or the richer set a re-run already holds). The
   * shop edits them on the dashboard.
   */
  const postedEvents = useMemo(() => {
    if (!service) return [];
    const roster = eventTypeOptions.map((e) => e.key);
    const ticked = defaults.eventTypes.length > 0 ? defaults.eventTypes.filter((k) => roster.includes(k)) : roster;
    return eventsForService(service, allowedEventsOf(serviceTree, service), ticked.length > 0 ? ticked : roster, {});
  }, [service, eventTypeOptions, defaults.eventTypes, serviceTree]);

  /** Read one box off the always-mounted form, by name. */
  const readBox = (name: string) => (formRef.current?.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '';
  const boxEl = (name: string) => formRef.current?.elements.namedItem(name) as HTMLInputElement | null;

  /**
   * ── ONE SCREEN, ONE GATE ──────────────────────────────────────────────────────────────────────────────────────────
   * Validation is per screen and uses the SHARED strings, in the order of the boxes. The server stays authoritative
   * (it runs the same checks); this only saves the round trip.
   */
  const validateStep = (n: Step): string | null => {
    if (n === 1) {
      if (!shopName.trim()) return OPEN_SHOP_ERRORS.shopName;
      if (nameHeld && claimedName !== shopName.trim()) return SHOP_NAME_HELD_MESSAGE;
      if (nameFair.length > 0) return fairRefusal(nameFair);
      // Same shared flag the server action gates on — the two can't drift.
      if (OPEN_SHOP_LOGO_REQUIRED && !logoUrl.trim()) return OPEN_SHOP_ERRORS.logo;
      if (!service) return OPEN_SHOP_ERRORS.service;
      // 📍 The place — a pin needs its yes, and a city must post (owner 8 Dec 2026). The server runs the same rule.
      const where = openShopLocationError({ hasPin: located.hasPin, confirmed: located.confirmed, city });
      if (where) return where;
      if (!readBox('contact_phone').trim()) return OPEN_SHOP_ERRORS.contactPhone;
      if (!isPhPhone(readBox('contact_phone'))) return OPEN_SHOP_PHONE_BOX_ERROR;
      // 🗓 The writer's own range (`parseInBusinessSince`) — the server refuses the same.
      if (!parseInBusinessSince(readBox('in_business_since_year'), new Date().getFullYear())) return OPEN_SHOP_ERRORS.inBusinessSince;
      if (isVenue) {
        // Your details' own parse (`parseVenueSize`); at the door the pair is REQUIRED — the hold counts it.
        const parsed = parseVenueSize((k) => boxEl(k)?.value ?? null);
        if (!parsed.ok) return parsed.error;
        if (parsed.value.venue_width_m === null) return OPEN_SHOP_ERRORS.venueSize;
      }
      return null;
    }
    // 2 · Your account. Signed out, the Email way's boxes; Google / Apple leave the page on the tap.
    if (!readBox('contact_name').trim()) return OPEN_SHOP_ERRORS.contactName;
    if (!isValidOpenShopEmail(readBox('contact_email'))) return OPEN_SHOP_ERRORS.contactEmail;
    // Same floor as /signup, same sentence — see lib/open-shop-account.ts.
    if (guest && readBox('password').length < OPEN_SHOP_PASSWORD_MIN) return OPEN_SHOP_ACCOUNT_ERRORS.password;
    // The agreement, only where an account is being CREATED. The server refuses it too (`hasAgreedToTerms`).
    if (guest && !boxEl(TERMS_FIELD)?.checked) return TERMS_REQUIRED_MESSAGE;
    return null;
  };

  /** Put the cursor in the box a refusal is about, once its screen is on screen. */
  const focusField = (message: string) => {
    const field = openShopErrorField(message);
    if (!field || field === 'submit' || field === 'way' || field === 'events' || field === 'extras') return;
    window.requestAnimationFrame(() => {
      const id =
        field === 'location' ? 'open-shop-hq_address' : field === 'venue_size' ? 'open-shop-venue_size' : `open-shop-${field}`;
      document.getElementById(id)?.focus({ preventScroll: false });
    });
  };

  /**
   * ── 🔴 ENTER MUST NOT SUBMIT THIS FORM ─────────────────────────────────────
   * Owner 2026-08-10: Enter advances instead — the same thing Continue does, including its validation — and on the LAST
   * step it does nothing, so the shop is only ever created by pressing the button that says so.
   */
  const onFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter') return;
    // The sign-in pane is a PORTAL: React still bubbles its key events through this form. Only keys typed IN it count.
    if (!e.currentTarget.contains(e.target as Node)) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A' || tag === 'SELECT') return;
    e.preventDefault();
    if (step < ACCOUNT_STEP) go();
  };

  /** Refuse with a sentence: drawn under its box, on its screen, the cursor put there. */
  const refuse = (err: string) => {
    setBanner(err);
    focusField(err);
  };

  const next = () => {
    const err = validateStep(step);
    if (err) return refuse(err);
    setBanner(null);
    setDir('fwd');
    setStep(ACCOUNT_STEP);
    // "Your changes save as you go." — the step parks what was typed in this tab, so a reload or a trip to Google /
    // Apple brings it all back. Never the password.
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
    setDir('back');
    setStep(1);
  };

  /**
   * The final gate. Walks BOTH screens — a vendor can go back, clear a field, and come forward. On a failure it moves to
   * the screen that owns the field, so the message is never about a screen they cannot see.
   */
  const submitGate = (e: React.FormEvent<HTMLFormElement>) => {
    // Same portal rule: a submit inside the sign-in pane must not be gated here.
    if (e.target !== e.currentTarget) return;
    // That email has an account: its sign-in stands above, and the boxes this would check are hidden. Take them to it.
    if (taken) {
      e.preventDefault();
      document.querySelector<HTMLInputElement>('[data-open-shop-taken] input[name="password"]')?.focus();
      return;
    }
    for (const n of [1, ACCOUNT_STEP] as Step[]) {
      const err = validateStep(n);
      if (err) {
        e.preventDefault();
        setBanner(err);
        setStep(n);
        focusField(err);
        return;
      }
    }
    setBanner(null);
    submittedHere.current = true; // W1-B23 — the sent screen arrives by a fresh load, never swapped in place
    // 🧷 The form is going to the server: park what was typed, so a refusal there reloads with every field kept.
    saveDraft({ atSubmit: true });
  };

  /**
   * Park the typed steps — before Google / Apple take the page away, before a reload onto the new build (`reload`), and
   * as the form leaves (`atSubmit`, with the address the form sends). Never the password.
   */
  const saveDraft = (at?: { atSubmit: true } | { reload: true }) => {
    try {
      sessionStorage.setItem(
        OPEN_SHOP_DRAFT_KEY,
        serializeOpenShopDraft({
          // OAuth leaves from the account screen; a reload and a submit come back where they were.
          step: at ? step : ACCOUNT_STEP,
          shopName,
          logoUrl,
          service,
          serviceLabel: pickedLabel,
          events: postedEvents,
          city,
          address: placeWords,
          position: shopRoleTitle(role, roleOther),
          phone: readBox('contact_phone'),
          email: readBox('contact_email'),
          name: readBox('contact_name'),
          since: readBox('in_business_since_year'),
          room: {
            w: readBox('venue_width_m'),
            l: readBox('venue_length_m'),
            min: readBox('capacity_min'),
            max: readBox('capacity_max'),
          },
          // The address box's own hidden field (`AddressPreview` renders it, not this file).
          ...(at && 'atSubmit' in at ? { atSubmit: true, slug: formRef.current?.querySelector<HTMLInputElement>('input[name="business_slug"]')?.value ?? '' } : {}),
        }),
      );
    } catch {
      // Storage refused (private mode, quota): the round trip loses the draft — today's behaviour, not a new failure.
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
      if (el && value && !el.readOnly && el.type !== 'hidden') el.value = value;
    };
    const restoreRoom = (r: NonNullable<typeof d.room>) => {
      const boxes = { venue_width_m: r.w, venue_length_m: r.l, capacity_min: r.min, capacity_max: r.max };
      for (const [name, value] of Object.entries(boxes)) write(name, value);
    };
    const restoreRole = () => {
      if (!d.position) return;
      const r = shopRoleOf(d.position);
      setRole(r.role);
      setRoleOther(r.other);
    };
    if (boxesOnly) {
      // No remount: every controlled value is still in state. Only the boxes the form owns are written back.
      write('contact_email', d.email);
      write('contact_name', d.name ?? '');
      write('in_business_since_year', d.since ?? '');
      if (d.room) restoreRoom(d.room);
      restoreRole();
      return;
    }
    if (d.shopName) setShopName(d.shopName);
    if (d.service) {
      setService(d.service);
      setPickedLabel(d.serviceLabel);
    }
    // The words come back in the box and are looked up again — the person says yes to the place once more.
    if (d.address || d.city) setRestoredPlace(d.address || d.city || null);
    if (d.phone) setPhoneDigits(phoneDigitsFromTyped(d.phone));
    write('contact_email', d.email);
    if (d.email) setTakenEmail(d.email);
    if (d.name) {
      write('contact_name', d.name);
      setTypedName(d.name);
    }
    restoreRole();
    if (d.room) restoreRoom(d.room);
    if (d.since) {
      write('in_business_since_year', d.since);
      setSince(d.since);
    }
    // Parked at submit: the server's `?step=` already names the step that owns the refusal — keep it. The address it
    // refused comes back in its box, focused. A draft from the five-step door (3 · 4 · 5) comes back on the last step.
    if (d.atSubmit) {
      if (d.slug) setRestoredSlug(d.slug);
    } else {
      setStep(d.step >= ACCOUNT_STEP ? ACCOUNT_STEP : 1);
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
   * 🔁 W1-B3 (walk 16 Nov 2026) — A REFUSAL THAT ARRIVES AFTER THE FIRST RENDER IS SHOWN TOO. Each server render that
   * carries `?error=` stamps `refusalStamp`; a new stamp puts the refusal under its box, moves to the step that owns
   * that box (`OPEN_SHOP_FIELD_STEP`), and puts back what the form parked at submit.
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new server refusal is the only trigger
  }, [error, refusalStamp]);

  // F-W1-13: a different account → the account's own boxes are redrawn (keyed on `accountKey`); the taken-email
  // sign-in names the new account's address.
  const seenAccount = useRef(accountKey);
  useEffect(() => {
    if (seenAccount.current === accountKey) return;
    seenAccount.current = accountKey;
    setTakenEmail(defaults.contactEmail);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only an account change resets these
  }, [accountKey]);

  /**
   * 💥 W1-B23 (walk 16 Nov 2026) — a submit from THIS page never swaps the form for the sent screen in place: the page
   * is loaded afresh onto it (a fresh visit to that address draws it directly, as before).
   */
  const submittedHere = useRef(false);
  const hardLoading = Boolean(sentTo) && submittedHere.current;
  useEffect(() => {
    if (hardLoading) window.location.replace(window.location.href);
  }, [hardLoading]);

  // ── THE WORDS AT THE TOP OF EACH SCREEN — `lib/supplier-onboarding.ts` ───────
  const heads: Record<Step, readonly [string, string]> = {
    1: coordinator ? OPEN_SHOP_STEP_HEADS.coordination : OPEN_SHOP_STEP_HEADS.shop,
    2: OPEN_SHOP_STEP_HEADS.account,
  };
  const [title, line] = heads[step];
  const phoneOk = phoneBoxState(phoneDigits, true).state === 'ok';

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
    // The "We sent a link" card below draws its own <h1>.
    ownHeading: Boolean(sentTo && !hardLoading),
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
      <div className="flex justify-between gap-2.5 border-t pt-2 text-sn-md" style={{ borderColor: 'var(--m-line)' }}>
        <span className="shrink-0 whitespace-nowrap" style={{ color: 'var(--m-slate-3)' }}>{label}</span>
        <span className="min-w-0 text-right font-medium [overflow-wrap:anywhere]" style={{ color: 'var(--m-ink)' }}>
          {value}
        </span>
      </div>
    ) : null;

  // The bottom bar's primary on step 1: Continue, or its quiet "not yet" form while nothing is picked.
  const quiet = step === 1 && !service;
  const label = (words: string, htmlFor?: string) => (
    <label htmlFor={htmlFor} className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
      {words}
    </label>
  );
  /** Signed in with a name: "Signed in as <name>". With none: the account's email, and a "Your name" box under it. */
  const signedInAs = titleCasePersonName(accountName ?? '') || accountEmail || defaults.contactEmail;
  const nameBox = (
    <div className="block max-w-[620px] space-y-1">
      {label('Your name', 'open-shop-contact_name')}
      <input
        key={`name-${accountKey}`}
        id="open-shop-contact_name"
        name="contact_name"
        // 🪪 The typed name wins (owner 13 Nov 2026). Capitalised on BLUR, not per keystroke.
        onBlur={(e) => {
          e.currentTarget.value = titleCasePersonName(e.currentTarget.value);
          setTypedName(e.currentTarget.value);
        }}
        onInput={(e) => setTypedName(e.currentTarget.value)}
        // Redrawn for a new account (`accountKey`), it keeps what was typed — the account's name fills it only when empty.
        defaultValue={contactNameFor(ownerName)}
        maxLength={128}
        placeholder="Your full name"
        autoComplete="name"
        className="input-field"
        aria-invalid={errorFor('contact_name') ? true : undefined}
        aria-describedby={describedBy('contact_name')}
      />
      {fieldError('contact_name')}
    </div>
  );

  return (
    // `overflow-x-clip`: a step sliding in from 40px right never widens the page (clip, not hidden — the bar stays sticky).
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-clip overscroll-contain" data-open-shop-wizard="" data-supplier-look="">
      <div className="grid flex-1 gap-7 px-4 pb-0 pt-6 md:grid-cols-[minmax(0,1fr)_280px] md:px-7 md:pb-9 md:pt-6">
        <div className="flex min-w-0 flex-col gap-[18px] md:grid md:content-start">
          {/* ── PROGRESS, NOT PROSE (owner 2026-08-10) — the wordmark over TWO segments that fill (owner 2026-12-01). */}
          <div className="grid gap-3 md:block">
            <FirstRunBrand color="var(--m-ink)" size={13} />
            {invitedBy ? (
              <p className="inline-flex items-center gap-2 text-sm" style={{ color: 'var(--m-slate)' }} data-invited-by="">
                <span
                  aria-hidden
                  className="grid h-6 w-6 shrink-0 place-items-center rounded-full border font-mono text-sn-xs font-bold"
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
              aria-valuemax={OPEN_SHOP_STEP_COUNT}
              aria-valuenow={step}
              aria-label={`Step ${formatCount(step)} of ${formatCount(OPEN_SHOP_STEP_COUNT)}`}
              data-open-shop-segments=""
            >
              {([1, 2] as Step[]).map((n) => (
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
            <ol className="grid grid-cols-2 gap-1.5 text-sn-xs md:hidden" aria-hidden data-onboarding-step-names="">
              {OPEN_SHOP_STEP_NAMES.map((name, i) => (
                <li key={name} className="truncate" style={{ color: i + 1 <= step ? 'var(--m-ink)' : 'var(--m-slate-3)' }}>
                  {name}
                </li>
              ))}
            </ol>
          </div>

          {step === ACCOUNT_STEP && signInLine ? (
            <p className="text-xs lg:hidden" style={{ color: 'var(--m-slate-3)' }}>
              {signInLine}
            </p>
          ) : null}

          {/* 🔄 THE PAGE WAS LEFT OPEN ACROSS A DEPLOY (owner 2026-11-06). The button below carries the action. */}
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

          {/* ── 2 · YOUR ACCOUNT, SIGNED OUT: Google · Apple, then "or", then the Email way's boxes (in the form below).
              Google / Apple sit OUTSIDE the wizard's own form element: the OAuth row renders its own forms (nested
              forms are invalid HTML and the browser drops the inner one). */}
          {guest && step === ACCOUNT_STEP ? (
            <div className={`grid max-w-[620px] gap-2 ${slide}`} onSubmitCapture={() => saveDraft()} data-open-shop-ways="">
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
                    // Signed in, everything kept: the account step loses its account half.
                    setTaken(false);
                    setBanner(null);
                  }}
                />
              ) : null}
            </div>
          ) : null}

          {/* ⚠ `ref={formRef}` IS LOAD-BEARING, NOT DECORATION. `validateStep` reads both steps off this element by name. */}
          <NotThroughForm
            ref={formRef}
            action={becomeVendor}
            onSubmit={submitGate}
            // The red line under a box goes as soon as that box is answered: "Give your shop a name." never stands under a name.
            onInput={(e: React.FormEvent<HTMLFormElement>) => {
              if (errorField && (e.target as HTMLElement).getAttribute('aria-invalid') === 'true') setBanner(null);
            }}
            onKeyDown={onFormKeyDown}
            className="flex flex-1 flex-col gap-[18px] md:grid md:flex-none"
            noValidate
          >
            {/* The bot check rides with the account creation, as on /signup. Graceful-off when the site key is unset. */}
            {guest ? <TurnstileField action="signup" /> : null}
            {/* W1-B21 — the plan picked on /for-suppliers, offered once the shop opens (`planOfferPath`). */}
            {plan ? <input type="hidden" name="plan" value={plan} /> : null}
            {/* 🚪 Door C: the shop opens, then "Invite shops you trust" (`/open-shop/invite`). */}
            {coordinating ? <input type="hidden" name="as" value="coordinator" /> : null}
            {logoUrl ? <input type="hidden" name="logo_url" value={logoUrl} /> : null}
            {/* ✅ Every event the main service can serve, ticked — the door no longer asks (owner 2026-12-01). */}
            {postedEvents.map((k) => (
              <input key={k} type="hidden" name="event_types" value={k} />
            ))}
            {/* The first card left the door (owner 2026-12-01): Skip — the server's card path is unchanged. */}
            <input type="hidden" name={FIRST_CARD_FIELD.choice} value="skip" />

            {/* ── 1 · YOUR SHOP — always mounted (values persist; ONE submit at the end). ───────────────────────── */}
            <div className={step === 1 ? `space-y-5 ${slide}` : 'hidden'} data-open-shop-page="shop">
              {/* The shop name — and the web address it becomes, live (owner 2026-08-09). */}
              <div className="max-w-[620px] space-y-1">
                <label className="block space-y-1">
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
                {/* ⑧ A name HELD by another shop is refused live (#7359). Outside the <label>: it carries a button. */}
                <NameHold
                  shopName={shopName}
                  claimed={claimedName !== null && claimedName === shopName.trim()}
                  onClaim={() => {
                    setClaimedName(shopName.trim());
                    setBanner(null);
                  }}
                  onHeldChange={setNameHeld}
                />
              </div>

              {/* What you do — ONE main service (owner 2026-12-01: "just search or search manually"). */}
              <div className="max-w-[620px] space-y-1.5" data-open-shop-page="services">
                <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  What do you do?
                </span>
                {serviceTree.length > 0 ? (
                  <>
                    <input type="hidden" name="primary_service" value={service} />
                    {coordinating && coordinationLeaves.length > 0 ? (
                      // 🚪 Door C: Coordination pre-picked — ONE dropdown for the main service (owner 19 Nov).
                      <span className="grid gap-2" data-onboarding-coordination="">
                        {/* PC1: what you do is already picked — Coordination — and the dropdown names which kind. */}
                        <span className="flex min-h-11 items-center gap-3 text-sn-base" data-onboarding-coordination-picked="">
                          <b className="min-w-0 flex-1 font-medium" style={{ color: 'var(--m-ink)' }}>
                            Coordination
                          </b>
                          <span className="inline-flex items-center gap-1 text-sn-md font-medium" style={{ color: 'rgb(var(--color-ok))' }}>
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
                          <ActionButton
                            tone="neutral"
                            quiet
                            icon={ArrowRight}
                            label="Not a coordinator? Search all services"
                            onClick={() => {
                              setAllServices(true);
                              setService('');
                              setPickedLabel(null);
                            }}
                          />
                        </span>
                      </span>
                    ) : service ? (
                      /* The pick, as a row: its name and "Change" (prototype `.picked`). */
                      <span className="grid gap-1" data-open-shop-picked="">
                        <span
                          className="flex min-h-11 items-center justify-between gap-3 rounded-[var(--m-r-sm)] border px-3 py-1.5"
                          style={{ borderColor: 'var(--m-line)' }}
                        >
                          <b className="min-w-0 truncate text-sm font-semibold" style={{ color: 'var(--m-ink)' }}>
                            {serviceLabel ?? service}
                          </b>
                          <ActionButton
                            tone="neutral"
                            quiet
                            icon={PenLine}
                            label="Change"
                            onClick={() => {
                              setService('');
                              setPickedLabel(null);
                              setChanging(true);
                            }}
                            data-testid="open-shop-service-change"
                          />
                        </span>
                        <span className="block text-xs" style={{ color: 'var(--m-slate-3)' }}>
                          You can add more services after.
                        </span>
                      </span>
                    ) : (
                      <ServicePicker
                        tree={serviceTree}
                        plainList
                        autoFocus={changing}
                        onPick={(leaf: PickerLeafView) => {
                          setService(leaf.canonicalService);
                          setPickedLabel(leaf.label);
                          if (errorField === 'service') setBanner(null);
                        }}
                      />
                    )}
                  </>
                ) : (
                  /* The flat select survives as the FALLBACK for an empty tree (a failed taxonomy read) — deleting it
                     would turn a read hiccup into "you cannot open a shop". */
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
                {fieldError('service')}
                {fieldError('events')}
                {fieldError('extras')}
              </div>

              {/* 📍 Where are you located? (owner 8 Dec 2026: "this must identify cities around the world. states, region.
                  or exact pin of their address" · "we already have this designed before. on how Where are you located
                  instead of based"). The shipped CityPin flow, `located`: one line until a place is found, then the map
                  and "Are you located in …?" / "Is this your address?" → "Yes, that's right". */}
              <div className="max-w-[620px] space-y-1" data-open-shop-city="">
                {label('Where are you located?', 'open-shop-hq_address')}
                <CityPin
                  key={restoredPlace ?? 'typed'}
                  located
                  defaultCity=""
                  defaultAddress={restoredPlace ?? defaults.locationCity}
                  active={step === 1}
                  error={errorFor('location')}
                  sideSlot={null}
                  onLocationChange={(next) => {
                    setLocated(next);
                    if (next.city && errorField === 'location') setBanner(null);
                  }}
                  onAddressChange={setPlaceWords}
                />
              </div>

              {/* ☎ Mobile number — fixed +63; posts E.164 as `contact_phone`. Its refusal is drawn under it, by the box. */}
              <div className="max-w-[620px] space-y-1">
                {label('Mobile number', 'open-shop-contact_phone')}
                <PhoneField digits={phoneDigits} onDigits={setPhoneDigits} error={errorFor('contact_phone')} />
              </div>

              {/* 🗓 In business since (owner 1 Dec 2026, "Ask it in signup"; DECISION_LOG 48fb86cf) — Your details' box. */}
              <div className="max-w-[620px] space-y-1">
                {label(IN_BUSINESS_SINCE_LABEL, 'open-shop-in_business_since_year')}
                <InBusinessSinceInput
                  id="open-shop-in_business_since_year"
                  defaultValue={defaults.inBusinessSince ?? ''}
                  onInput={(e) => setSince(e.currentTarget.value)}
                  invalid={Boolean(errorFor('in_business_since_year'))}
                  describedBy={describedBy('in_business_since_year')}
                />
                {fieldError('in_business_since_year') ?? (
                  <span className="block text-xs" style={{ color: 'var(--m-slate-3)' }}>
                    {IN_BUSINESS_SINCE_HELP}.
                  </span>
                )}
              </div>

              {/* 📏 A VENUE's room (controller 1 Dec 2026) — Your details' own boxes. Mounted always (a restored draft
                  writes into them), shown only for a venue; the server reads them only for one. */}
              <div className={isVenue ? 'block max-w-[620px] space-y-1' : 'hidden'} data-open-shop-room="">
                <VenueSizeFields
                  widthId="open-shop-venue_size"
                  invalid={Boolean(errorFor('venue_size'))}
                  describedBy={describedBy('venue_size')}
                />
                {fieldError('venue_size')}
              </div>

              <p className="max-w-[620px] text-xs" style={{ color: 'var(--m-slate-3)' }} data-onboarding-free-line="">
                {OPEN_YOUR_SHOP_FREE_LINE}
              </p>
            </div>

            {/* ── 2 · YOUR ACCOUNT — always mounted. ────────────────────────────────────────────────────────────── */}
            <div className={step === ACCOUNT_STEP ? `space-y-5 ${slide}` : 'hidden'} data-open-shop-page="account">
              {guest ? (
                /* The Email way: your name, your email, a password — kept MOUNTED (hidden when the email is taken and
                   has turned into the sign-in above), so a restored or typed value still posts. */
                <div className={taken ? 'hidden' : 'space-y-4'} data-open-shop-email-way="">
                  {nameBox}
                  <label className="block max-w-[620px] space-y-1">
                    <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                      Email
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
                  </label>
                  <label className="block max-w-[620px] space-y-1">
                    <span className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                      Password
                    </span>
                    {/* #7344's field, quiet: the eye, then ONE rule line ticking as they type. The leaked check runs on
                        submit and speaks only if it fails (the refusal under it). */}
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
                      // W1-B3: the server's breach refusal turns the field's leak rule red.
                      leaked={banner === OPEN_SHOP_ACCOUNT_ERRORS.passwordLeaked}
                    />
                    {fieldError('password')}
                  </label>
                </div>
              ) : (
                /* Signed in: one line — "Signed in as <name> · Not you?" — and no account boxes. The account's email
                   rides along (the server re-reads an untouched prefill from the account that submits). */
                <div className="max-w-[620px] space-y-3" data-open-shop-signed-in="">
                  <p
                    className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-[var(--m-r-sm)] border px-3 py-2 text-sm"
                    style={{ borderColor: 'var(--m-line)', color: 'var(--m-ink)' }}
                  >
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      Signed in as <b>{signedInAs}</b>
                    </span>
                    <SignInHereLink href={signInHref} pane className="shrink-0 font-medium text-terracotta">
                      Not you?
                    </SignInHereLink>
                  </p>
                  <input key={`email-${accountKey}`} type="hidden" name="contact_email" value={defaults.contactEmail} />
                  {prefilledAccountEmail ? (
                    <input key={`prefill-${accountKey}`} type="hidden" name={PREFILLED_ACCOUNT_EMAIL_FIELD} value={prefilledAccountEmail} />
                  ) : null}
                  {/* The account has no name yet: ask it here — the shop needs a contact name. */}
                  {ownerName ? <input key={`name-${accountKey}`} type="hidden" name="contact_name" value={contactNameFor(ownerName)} /> : nameBox}
                  {ownerName ? fieldError('contact_name') : null}
                  {fieldError('contact_email')}
                </div>
              )}

              {/* 🧑‍💼 Your role in the shop (owner 2026-12-01: "and the role of that account") → `contact_position`. */}
              <div className="max-w-[620px] space-y-1.5" data-open-shop-role="">
                <span id="open-shop-role-label" className="block text-sm font-medium" style={{ color: 'var(--m-ink)' }}>
                  Your role in the shop
                </span>
                <PillSelector<ShopRole>
                  label="Your role in the shop"
                  value={role}
                  options={SHOP_ROLES.map((r) => ({ key: r, label: r }))}
                  onPick={setRole}
                  data="open-shop-role"
                />
                {role === 'Other' ? (
                  <input
                    // field-ok: the role's own short box, shown only for Other (prototype `#roleother`)
                    id="open-shop-contact_position_other"
                    value={roleOther}
                    onChange={(e) => setRoleOther(e.target.value)}
                    maxLength={64}
                    placeholder="Your title"
                    autoComplete="organization-title"
                    aria-labelledby="open-shop-role-label"
                    className="input-field"
                  />
                ) : null}
                <input type="hidden" name="contact_position" value={shopRoleTitle(role, roleOther)} />
                <span className="block text-xs" style={{ color: 'var(--m-slate-3)' }}>
                  {SHOP_ROLE_HINT}
                </span>
              </div>

              {/* THE AGREEMENT, where the account is made — UNTICKED (clickwrap, CTRL-B3). The server refuses without it. */}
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

              {/* WHAT "FREE" MEANS, SAID WHERE THEY COMMIT. 🔴 Owner 2026-09-20, as a supplier who had just been billed:
                  "as a vendor i do not know i have to pay." One line, the numbers inside the ⓘ — `feeNotice` is
                  composed by `bookingFeeJoinDisclosure` from the LIVE schedule, never a rate typed here. */}
              {feeNotice && !storeShell ? (
                <p data-testid="open-shop-fee-disclosure" className="max-w-[620px] text-sm" style={{ color: 'var(--m-slate)' }}>
                  <InfoTip
                    label="Free to open, free to run. You pay only when a host books you through Setnayan."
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
                  Free to open, free to run. You pay only when a host books you through Setnayan.
                </p>
              ) : null}
            </div>

            {/* A refusal no box owns (the account could not be created just now) — above the button that retries. */}
            {errorFor('submit') ? <div>{fieldError('submit')}</div> : null}

            {/* One nav row for both steps — a sticky bar at the bottom of a phone, under the step on wider screens. The
                primary becomes the real submit only on the last one — a SubmitButton on step 1 would post a half-filled
                form. 🔘 THE HOUSE PRIMARY SHAPE IS A PILL (both-sign-up-doors-wear-one-button.test.ts). */}
            <div
              className="sticky bottom-0 z-10 -mx-4 mt-auto flex items-center gap-2.5 border-t px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 md:static md:mx-0 md:mt-0 md:max-w-[620px] md:border-0 md:px-0 md:pb-0 md:pt-1"
              style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper)' }}
              data-open-shop-bar=""
            >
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
              ) : step < ACCOUNT_STEP ? (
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
                <SubmitButton className={actionButtonClass('brand', { main: true, extra: 'ml-auto shrink-0' })} pendingLabel="Opening your shop…">
                  Open my shop
                </SubmitButton>
              )}
            </div>
          </NotThroughForm>
        </div>

        {/* ── THE RIGHT COLUMN (≥768): "Your shop at a glance". Never on a phone. */}
        <aside className="hidden md:block">
          <div
            className="sticky top-5 grid gap-3 rounded-2xl border p-[18px]"
            style={{ borderColor: 'var(--m-line)', background: 'var(--m-paper)' }}
            data-open-shop-glance=""
          >
            <span className="font-mono text-sn-xs uppercase tracking-[0.16em]" style={{ color: 'var(--m-slate-3)' }}>
              Your shop at a glance
            </span>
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
            {glanceRow('Main service', serviceLabel)}
            {glanceRow('City', city.trim() || null)}
            {glanceRow('Mobile', phoneOk ? `+63 ${formatPhoneDigits(phoneDigits)}` : null)}
            {glanceRow('Since', parseInBusinessSince(since, new Date().getFullYear()) ? since : null)}
            <div className="flex justify-between gap-2.5 border-t pt-2 text-sn-md" style={{ borderColor: 'var(--m-line)' }}>
              <span style={{ color: 'var(--m-slate-3)' }}>Step</span>
              <span className="font-medium" style={{ color: 'var(--m-ink)' }}>
                {formatCount(step)} of {formatCount(OPEN_SHOP_STEP_COUNT)}
              </span>
            </div>
            <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--m-slate-3)' }}>
              <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
              Logo, cover photo and your exact address come right after.
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
}
