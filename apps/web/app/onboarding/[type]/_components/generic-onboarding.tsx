'use client';

import { NOT_HEARD_BACK } from '@/app/dashboard/(account)/create-event/error-copy';
import { START_GUESTS_LINE } from '@/lib/event-size';
import { withNewInquireEvent } from '@/lib/shop-inquire';
import { EVENT_DATE_FLOOR_MESSAGE, eventDatesFloorRefusal, isBeforeFirstEventDay } from '@/lib/event-date-floor';
import { FirstRunBrand } from '@/app/_components/first-run-brand';
import {
  DateCalendar,
  MAXMULTI,
  type DateCalendarValue,
} from '@/app/onboarding/_shared/date-calendar';

/**
 * The GENERIC (non-wedding) onboarding flow — a lean, brand-consistent shell
 * (NOT a fork of the 4,700-line wedding wizard). Screens: welcome → name → date
 * → pax → region → the 5 experience-quiz axes → persona reveal → congrats. State
 * is client-only with a localStorage draft (resume after sign-in); the single
 * lazy commit (commitOnboardingEvent) fires once at the final button.
 *
 * Iteration 0053 Phase 3 · PR2.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CalendarCheck, CalendarDays, ChevronLeft, X } from 'lucide-react';
import { StepPick } from '@/app/onboarding/_shared/step-field';
import { ActionButton } from '@/components/action-button';
import { onboardingExit } from '@/app/onboarding/_shared/onboarding-exit';
import { useRouter } from 'next/navigation';
import { isGatedLifeType } from '@/lib/life-event-gate';
import { eventTypeAcceptsHonoreeLink } from '@/lib/honoree-dependent-link';
import {
  ANCHOR_ORIGIN_LABELS,
  ANCHOR_ORIGINS,
  canToggleRecur,
  nextAnniversary,
} from '@/lib/event-anchor';
import {
  activeCelebrationPick,
  celebrationDatesAfterPick,
  celebrationOptionsFor,
  formatCelebrationDay,
  ordinal,
} from '@/lib/anchor-celebration-dates';
import { takeHonoree, type HonoreeCarry } from '@/lib/onboarding/honoree-handoff';
import { markChangingWho, onboardingDraftFor, onboardingDraftKey, takeArrival } from '@/lib/onboarding/draft';
import { takeMoment } from '@/lib/onboarding/moment-handoff';
import { birthdayWhoFromAge } from '@/lib/onboarding/birthday-who-from-age';
import { birthdayMilestoneFromAge } from '@/lib/onboarding/birthday-milestone-from-age';
import { effortLimit } from '@/lib/onboarding/generic-plan';
import type { Sex } from '@/lib/event-anchor';
import { resolvePersona, type ExpAxis } from '@/app/onboarding/wedding/_data/experience-personas';
import { PH_REGIONS } from '@/lib/regions';
import { commitOnboardingEvent } from '@/app/onboarding/_shared/commit-event';
import { FirstRunStepSeen } from '@/app/_components/first-run-beacon';
import { firstRunScreen } from '@/lib/first-run-steps';
import { FirstRunStepLine } from '@/app/_components/first-run-step-line';
import { OTHER_RUN_TOTAL, otherRunStep } from '@/lib/first-run-path';
import { mintTurnstileToken } from '@/lib/turnstile-client';
import type { GenericOnboardingPayload } from '@/lib/onboarding/types';
import {
  derivePackPlanFrom,
  derivePackServicesFrom,
  type TypePersonaPack,
} from '@/lib/onboarding/persona-packs';
import { extraPicksFrom, type TypeQuestion } from '@/lib/onboarding/type-questions';
import type { GenericPersonaReveal } from '@/lib/onboarding/generic-content';
import type { OnboardingIntro } from '@/lib/onboarding/onboarding-db';
import type { OnboardingPickChip } from '@/lib/onboarding-refinements';
import { getSpecialtyFields } from '@/lib/onboarding/specialty-catalog';
import { EVENT_NAME_EXAMPLES, eventNameExample, otherRunEventName, specialtyAskedElsewhere } from '@/lib/onboarding/asked-once';
import { normalizeSpecialtyValues } from '@/lib/onboarding/specialty-values';
import { EMPTY_PREFILL, partitionOnboardingPrefill, type OnboardingPrefill } from '@/lib/onboarding/prefill';
import type { ServicesStepView } from '@/lib/onboarding/services-step-data';
import { ServicesStep } from '@/app/onboarding/_shared/services-step';
import { setnayanAiOffered } from '@/lib/setnayan-ai';
import {
  EMPTY_SERVICES_SELECTION,
  type ServicesStepSelection,
} from '@/lib/onboarding-services-selection';
import { SpecialtyFields } from './specialty-fields';
import { genericFlowScreens } from '@/lib/onboarding/flow-config';
import {
  setupCardAnswered,
  setupDefaults,
  setupLanding,
  type SetupAnswers,
  type SetupCardId,
  type SetupView,
} from '@/lib/onboarding/setup-answers';
import { SetupCard } from '@/app/onboarding/_shared/setup-card';
import { SelfCelebrantLock } from '@/app/_components/self-celebrant-lock';
import { NeedsStep } from '@/app/onboarding/_shared/needs-step';
import { StepBar } from '@/app/onboarding/_shared/step-bar';
import {
  defaultPresetFor,
  limitLineFor,
  needRows,
  needsAreTheWholeOnboarding,
  needsForPreset,
  applyNeedsToSetup,
  toggleNeed,
  type EventNeeds,
  type NeedPreset,
  type NeedRow,
} from '@/lib/event-needs';
// Same reporter the wedding flow uses for a rejected commit — one failure, one
// place to read it, rather than a silent console line on the customer's phone.
import { trackFailure } from '@/lib/telemetry/track-error';
import { manilaToday } from '@/lib/std-views';

type Props = {
  eventType: string;
  label: string;
  emoji: string;
  organizerNoun: string;
  eventWord: string;
  flowKey: string;
  /** The profile's persona-pack key (= onboarding_flow_key); selects the per-type plan. */
  personaPackKey: string;
  /** The type's applicable taxonomy categories — drive the derived starter plan. */
  tiles: OnboardingPickChip[];
  /** Admin-editable onboarding content (DB override OR TS default; see onboarding-db.ts). */
  intro: OnboardingIntro | null;
  questions: TypeQuestion[];
  personaPack: TypePersonaPack | null;
  /** The event type's register. 'solemn' only ever changes WORDS — never a
   *  screen, never a sequence index. See solemn-content.ts. */
  register: 'celebratory' | 'solemn';
  revealByPersona: Record<string, GenericPersonaReveal>;
  quizAxes: ExpAxis[];
  authed: boolean;
  /** The signed-in account's id, or null — whose draft this is (lib/onboarding/draft.ts). */
  draftOwner: string | null;
  anonEnabled: boolean;
  resume: boolean;
  /**
   * 🧭 THE GUIDED FIRST LOGIN (DECISION_LOG 2026-12-07; drawing `guided_first_login_2026-12-07` § Other types): a
   * signed-in account with no event yet. The wizard then asks three questions — who or what · when · where — as
   * Steps 3–5 of 5 (`lib/first-run-path.ts`), and the last one makes the event. The page reads it; absent = the
   * shipped wizard.
   */
  firstRun?: boolean;
  /**
   * Optional internal return path (vendor-invite claim loop). When a 0-event
   * couple is sent here from /vendor-invite/[slug] to create their first event,
   * the post-commit nav returns them to it instead of the dashboard so they can
   * finish shortlisting the vendor. Null = land on the dashboard as usual.
   */
  nextPath?: string | null;
  /**
   * Profile-derived prefill (onboarding_v2_brief). Answers the type's questions
   * that the user's self-profile already settles (e.g. religion → christening
   * rite) so the flow seeds them + skips/labels them. EMPTY_PREFILL (the default
   * / flag-off) makes the flow byte-identical.
   */
  prefill?: OnboardingPrefill;
  /** The signed-in person's own next-birthday age, when this is a birthday. */
  selfBirthdayAge?: number | null;
  /** The account holder's own name, for their own birthday's celebrant field. */
  selfName?: string | null;
  /** Their sex, when on file — it decides which debut age is the adult line. */
  selfSex?: Sex;
  /**
   * The services step's server-resolved view-model (Papic + Setnayan AI).
   * NULL = the NEXT_PUBLIC_ONBOARDING_SERVICES_STEP flag is off ⇒ the screen is
   * dropped from `screens` and this flow renders byte-identical to today.
   */
  servicesStepView?: ServicesStepView | null;
  /**
   * The already-rendered <SetnayanAiValue mode="preview" …/> (a Server
   * Component node), forwarded straight through to the step. Passed as a node
   * rather than re-rendered here so its server-only transitive imports stay out
   * of this client bundle — and so its copy is never re-authored (spec § 1.4).
   */
  servicesStepAiValue?: React.ReactNode;
  /**
   * Manila today (server clock). Drives the anchor's NEXT return, so a 2015
   * union date offers the 2027 anniversary rather than 2015. Absent → the UTC
   * client date, which can differ by one day near midnight and would only ever
   * shift the suggestion by a year at the exact anniversary boundary.
   */
  todayISO?: string;
  /** 💍 The founders' (is_internal) account — any date; everyone else from December 19, 2026. */
  dateExempt?: boolean;
  /** 📅 The type's cap (`event_type_profiles.max_days`) — above 1 the date step asks "How many days is your event?". */
  maxDays?: number;
  /** 👥 The type's starting guest number (`startGuestsForSize`) — null when Admin has not set a size. */
  startGuests?: number | null;
  /**
   * Entrance grey-out (owner ruling 2026-09-11 — "same treatment for any other
   * one-at-a-time event type"). Server-resolved (page.tsx, `getBlockingLifeEvent`
   * with the DEFAULT — no honoree named yet — candidate): non-null means this
   * signed-in account is currently blocked from a *blank-honoree* (i.e. "for
   * myself") version of this type. NULL for every lifestyle type, every
   * signed-out visitor, and any gated-type account with no blocking row.
   *
   * Seeds `blockedBy` below so the notice is visible from the very first
   * screen, not just after a failed commit. Naming a different celebrant on
   * the 'honoree' screen still opens a new slot and clears it — this is a
   * heads-up, not a wall (see the honoree screen, unchanged).
   */
  entranceBlocking?: { eventId: string; displayName: string } | null;
  /**
   * TRUE when the type's profile is `marketplaceEnabled: false` (owner
   * 2026-09-25 — "the simple event is only for our own services"). Server-
   * resolved in page.tsx off the SAME flag onboarding-elsewhere reads, never
   * off `eventType === 'simple_event'`. Drops the vendor-sizing "effort"
   * question and the "We'll line up <categories>" reveal from the screen
   * list, rewords the region sub-line, and saves no `interested_categories`.
   * `tiles` already arrives empty alongside this (page.tsx), so the starter
   * plan is empty either way — this flag only removes the SCREENS that ask a
   * question with no possible answer, rather than asking it into a void.
   */
  vendorFree?: boolean;
  /**
   * 🎟 THE SETUP ENGINE (G1). Server-resolved from the profile
   * (`setupViewForProfile`) — NULL when this type's seed has not admitted it
   * to the engine, and then the flow is yesterday's, quiz and all.
   */
  setupView?: SetupView | null;
  /** The engine's cards for this type, after what creation already asked (`resolveSetupSteps`). */
  setupSteps?: SetupCardId[];
};

type Draft = {
  v: 1;
  startedAt: number;
  /** ↩ The screen they were on, by NAME (the list of screens grows and shrinks with their answers, so a number could
   *  point at another question). Optional: an older draft opens on the first screen. */
  screen?: string;
  /** "For you" — kept because a refresh no longer passes the screen that asked it. Never an id (see `honoreeDependentId`). */
  momentForSelf?: boolean;
  displayName: string;
  honoree: string;
  anchorDate: string;
  anchorOrigin: string;
  recurs: boolean;
  dateValue: string;
  /** The calendar's answer. Optional so a draft saved before this existed
   *  (v is still 1) still parses and simply resumes with an empty calendar. */
  dateMode?: 'specific' | 'window' | 'months';
  dateMonths?: string[];
  dateCandidates?: string[];
  windowStart?: string | null;
  windowEnd?: string | null;
  /** 📅 How many days (owner 2026-11-13). Optional: an older draft resumes as 1. */
  eventDays?: number;
  pax: string;
  region: string;
  axes: Record<string, string>;
  /** Per-type signature-moment answers (questionId → optionKey). */
  details: Record<string, string>;
  /** Rich per-type specialty field answers (catalog signature_fields → values). */
  specialtyValues: Record<string, unknown>;
  /** The setup cards' answers (G1). Optional so an older draft still parses. */
  setup?: Partial<SetupAnswers>;
  /** "What do you need?" (Level 1). Optional so an older draft still parses. */
  preset?: NeedPreset;
  needs?: EventNeeds;
};

/** The top-left control: a 44px tap target drawn as a 34px ring (✕ on step 0, ‹ after). */
const TOP_RING =
  '-my-1.5 -ml-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink disabled:opacity-40 focus-visible:outline-none [&:focus-visible>span]:ring-2 [&:focus-visible>span]:ring-mulberry';
const TOP_RING_FACE =
  'inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border border-ink/20 transition-colors hover:border-ink';

/** CYC-04: two forward steps closer together than this are one tap landing twice (a person cannot read a card faster). */
export const FORWARD_HOLD_MS = 450;

export function GenericOnboarding(props: Props) {
  const {
    eventType,
    label,
    emoji,
    eventWord,
    tiles,
    intro,
    questions,
    personaPack,
    register,
    revealByPersona,
    quizAxes,
    authed,
    draftOwner,
    resume,
    firstRun = false,
    nextPath = null,
    prefill = EMPTY_PREFILL,
  selfBirthdayAge = null,
  selfName = null,
  selfSex = null,
    servicesStepView = null,
    servicesStepAiValue = null,
    todayISO,
    dateExempt = false,
    maxDays = 1,
    startGuests = null,
    entranceBlocking = null,
    setupView = null,
    setupSteps = [],
    vendorFree = false,
  } = props;
  const engine = setupView !== null;
  // 🧭 The guided first login's three questions (`firstRun`); a no-account visitor never is on it (step 1 is the You card).
  const run = firstRun && authed;
  const router = useRouter();
  const today = todayISO ?? manilaToday();
  // 💾 Whose draft this is, and which one they may see: lib/onboarding/draft.ts.
  const [draft] = useState(() => onboardingDraftFor<Draft>(onboardingDraftKey(eventType), draftOwner));

  const [step, setStep] = useState(0);
  // ↩ The screen a saved draft was left on, until the restored answers have rebuilt the list it is looked up in.
  const [returnTo, setReturnTo] = useState<string | null>(null);
  // Seeded from the server's entrance check (owner ruling 2026-09-11) so the
  // notice is on screen from the very first render, not only after a failed
  // commit. Naming a different celebrant on the 'honoree' screen still clears
  // it (see that screen's onChange below) — this state is shared with the
  // post-commit `life_event_exists` path on purpose, since both describe the
  // exact same fact: "the blank-honoree slot for this type is taken."
  const [blockedBy, setBlockedBy] = useState<
    { eventId: string; displayName: string } | null
  >(entranceBlocking);
  const [displayName, setDisplayName] = useState('');
  // The celebrant. Asked only for the five gated life types — it is the key the
  // one-in-planning cap counts on, and the generic flow never collected it, so
  // a second birthday/debut/christening/graduation/gender-reveal was refused
  // forever with a generic error (fixed 2026-07-31).
  const [honoree, setHonoree] = useState('');
  // WHICH alaga that name is, when the create step's who question named one.
  // Deliberately NOT persisted in the draft: it is only ever meaningful paired
  // with the name it arrived with, and a 30-day draft outliving that pairing is
  // how a link ends up on the wrong person. A resumed draft keeps the name and
  // falls back to label-keyed capping, which is the shipped behaviour.
  const [honoreeDependentId, setHonoreeDependentId] = useState<string | null>(null);
  /**
   * WHO "For ▾" named, on a type that asks no honoree question (owner 2026-10-22:
   * a SHOP is linked on every event created for it — a celebration, a trip, a
   * tournament). Nothing is asked or drawn; the pair rides to the server, which
   * reads the record's KIND and links it only when it is the caller's own
   * business — a person carried onto a trip is dropped there, label and all.
   * Not persisted in the draft, for the same reason as `honoreeDependentId`.
   */
  const [carriedLink, setCarriedLink] = useState<HonoreeCarry | null>(null);
  // ⚖ "For · You" carried from the grid for a type that asks no celebrant (owner 2026-11-23: the answer is KEPT on
  // the event, because only a For-you event may have its booking fee waived). A ref, not state: it draws nothing.
  const carriedForSelf = useRef(false);
  // Arrived from the reader's OWN moment on /dashboard/year (their birthday off
  // their own profile). Blank honoree has always meant "the account holder", so
  // there is nothing to prefill — only a question to stop asking as if we did
  // not know. Set during hydration from the single-read carry.
  const [momentForSelf, setMomentForSelf] = useState(false);
  /**
   * The age a carried BIRTHDAY moment turns — already printed on the row that
   * was tapped ("Your birthday — turning 40"). Null when nothing was carried.
   */
  const [momentDayISO, setMomentDayISO] = useState<string | null>(null);
  const [momentAge, setMomentAge] = useState<number | null>(null);
  /*
   * "Actually, it's for someone else" used to unfold the box in place. Owner
   * 2026-11-08: for you, the celebrant is LOCKED to your name, and someone else
   * is chosen on the shipped For ▾ row (name a person or link one on file) — so
   * the screen's one way out is "Change who it's for", back to that row. Still
   * a default, never a wall: the answer stays reversible in one tap.
   */
  /**
   * The age-bracket answer we filled in for them, if any. A ref, not state: it
   * is written inside the hydrate effect, and feeding it back into `screens`
   * would put a value that effect SETS into the same effect's dependency list.
   */
  /** The age a tapped Year row handed over, if any. */
  const [carriedAge, setCarriedAge] = useState<number | null>(null);
  const gatedLifeType = isGatedLifeType(eventType);
  /**
   * May this type name a SUBJECT at all? Widened 2026-08-31 beyond the five
   * gated life types to the two business ones (corporate · gala_night), which
   * are routinely thrown BY a company and had no way to name it — the id was
   * collected on the create step and dropped one line before it was verified.
   *
   * ⚠ `gatedLifeType` STILL DRIVES THE CAP. A business type contends for no
   * singleton slot (`blocksLifeEventCreation` returns false outside
   * LIFE_GATE_BY_TYPE), so the copy below must not promise it one.
   */
  const asksHonoree = eventTypeAcceptsHonoreeLink(eventType);
  const businessHonoree = asksHonoree && !gatedLifeType;
  // The date this event COMMEMORATES, and why — asked only for anniversary,
  // whose whole nature is "the day we're marking". Never asked for
  // birthday/debut/christening: their anchor IS a person's birthdate, which
  // events do not store (counsel gate, also enforced in event-insert.ts).
  const [anchorDate, setAnchorDate] = useState('');
  /**
   * The celebration date, the platform's way (owner 2026-08-21: *"we used to
   * allow multiple single dates and a 30 days range date"*).
   *
   * 🔑 THIS WAS NEVER A MISSING FEATURE — IT WAS A MISSING WIRE. The commit
   * payload below has carried `dateMode` / `dateCandidates` / `windowStart` /
   * `windowEnd` since this flow was written; it hard-coded them to one
   * candidate and a null window while the calendar that fills them sat inside
   * the wedding shell. `dateValue` (the single day chip pick) is KEPT as the
   * first candidate so the day chips above still work exactly as they did.
   */
  const [dateMode, setDateMode] = useState<'specific' | 'window' | 'months'>('specific');
  // 🗓 "Some months" / "Not sure yet" (owner 2026-11-17) — the months picked, first-of-month days.
  const [dateMonths, setDateMonths] = useState<string[]>([]);
  const [dateCandidates, setDateCandidates] = useState<string[]>([]);
  const [windowStart, setWindowStart] = useState<string | null>(null);
  const [windowEnd, setWindowEnd] = useState<string | null>(null);
  const [eventDays, setEventDays] = useState(1);
  const [anchorOrigin, setAnchorOrigin] = useState<string>('wedding');
  const isAnniversary = eventType === 'anniversary';
  // "Make it a yearly thing?" — the owner-locked toggle types. Anniversary and
  // birthday recur by nature and get no toggle.
  const showRecurToggle = canToggleRecur(eventType);
  const [recurs, setRecurs] = useState(false);
  const [dateValue, setDateValue] = useState('');
  // 👥 The type's size number when it has one (owner 2026-11-17: small 30 · medium 50 · large 150, as the minimum).
  const [pax, setPax] = useState(startGuests ? String(startGuests) : '');
  const [region, setRegion] = useState('');
  const [axes, setAxes] = useState<Record<string, string>>({});
  const [details, setDetails] = useState<Record<string, string>>({});
  const [specialtyValues, setSpecialtyValues] = useState<Record<string, unknown>>({});
  // The setup cards' answers — every one pre-filled with the type's default,
  // because the default IS an answer (DECISION_LOG "EVERY SETUP CARD NEEDS AN
  // ANSWER"). Unused (and never sent) when the engine is off.
  const [setupAnswers, setSetupAnswers] = useState<SetupAnswers | null>(
    setupView ? setupDefaults(setupView) : null,
  );
  const patchSetup = useCallback(
    (patch: Partial<SetupAnswers>) => setSetupAnswers((a) => (a ? { ...a, ...patch } : a)),
    [],
  );
  // 🚪 "What do you need?" (owner 2026-10-08, Level 1 — `lib/event-needs.ts`). The type picks the
  // starting preset; each row flips alone. Only drawn with the engine on.
  const needsScope = useMemo(() => ({ marketplace: !vendorFree }), [vendorFree]);
  const [preset, setPreset] = useState<NeedPreset>(() => defaultPresetFor(eventType));
  const [needs, setNeeds] = useState<EventNeeds>(() => needsForPreset(defaultPresetFor(eventType), { marketplace: !vendorFree }));
  const needsOnly = engine && needsAreTheWholeOnboarding(needs);
  const pickPreset = useCallback(
    (p: NeedPreset) => {
      setPreset(p);
      setNeeds(needsForPreset(p, needsScope));
    },
    [needsScope],
  );
  const flipNeed = useCallback((row: NeedRow) => setNeeds((n) => toggleNeed(n, row, needsScope)), [needsScope]);
  const [hydrated, setHydrated] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * Set only when a `life_event_exists` refusal has NO honoree screen to route
   * back to (this event type never asks for one — `!asksHonoree` — so there is
   * no field to disambiguate with). That refusal can never resolve itself: the
   * account is permanently capped at one of this type until the existing one
   * is finished or put away, so re-pressing "Create my …" would only ever
   * re-ask the server and get `life_event_exists` again forever (owner report
   * 2026-09-11, same dead end as the wedding flow). Once true, the CTA
   * navigates to the blocking event's dashboard instead of re-committing.
   */
  const [blockedTerminal, setBlockedTerminal] = useState(false);
  /**
   * What the couple picked on the Papic services step (owner 2026-08-11).
   *
   * Deliberately NOT persisted into the localStorage draft: it is a purchase
   * intent, and a resumed draft that silently still carried "buy the biggest
   * pool" from a session days ago would mint a charge nobody just agreed to.
   * Starting empty means a resumed draft is free until the couple presses + on
   * this visit — the free floor is always the default answer.
   */
  const [servicesSelection, setServicesStepSelection] = useState<ServicesStepSelection>(
    EMPTY_SERVICES_SELECTION,
  );

  // The experience-quiz axes actually asked on THIS wizard. `effort` sizes
  // vendor categories (persona-pack "extras"/"services" caps, effortLimit()) —
  // a question with no possible answer on a vendor-free type, since `tiles`
  // arrives empty either way (page.tsx). Dropped by id, never by array index,
  // so a future admin re-ordering the axes can't silently un-drop it.
  const activeAxes = useMemo(
    () => (vendorFree ? quizAxes.filter((a) => a.id !== 'effort') : quizAxes),
    [quizAxes, vendorFree],
  );
  // The experience-quiz axis ids, in order (keys are locked; copy is editable).
  const axisIds = useMemo<string[]>(() => activeAxes.map((a) => a.id), [activeAxes]);
  // Rich per-type "signature fields" from the specialty catalog (the 18s, godparents,
  // milestone-as-data, …). Empty for a type with no catalog entry → the screen is
  // dropped and the flow is byte-identical to before.
  const specialtyFields = useMemo(() => getSpecialtyFields(eventType), [eventType]);
  // Profile prefill (onboarding_v2_brief): split the derived answers into the
  // rich specialty fields vs the light tq_ questions they target, so each bag is
  // seeded, a fully-answered tq_ screen is skipped, and a prefilled specialty
  // field is labelled "from your profile". Empty (flag off / nothing on file) →
  // the sequence + state are byte-identical to before.
  const { prefillDetails, prefillSpecialty } = useMemo(() => {
    const parts = partitionOnboardingPrefill(
      prefill,
      questions.map((q) => q.id),
      specialtyFields.map((f) => f.key),
    );
    return { prefillDetails: parts.details, prefillSpecialty: parts.specialty };
  }, [prefill, questions, specialtyFields]);
  // Per-type signature-moment screens, injected into the sequence after 'region'.
  // A tq_ question the profile already answers is dropped (its answer is seeded
  // into `details`, so the derived plan still counts its adds).
  //
  // ONE source for the list — `genericFlowScreens` (flow-config.ts), which the
  // per-type tests pin. With the engine on, the long quiz has left onboarding
  // and the setup cards close the flow; with it off the list is yesterday's.
  // The services step sits before congrats either way, and is absent entirely
  // when its flag is off — the array is shorter, never a skipped index.
  const screens = useMemo<string[]>(
    () =>
      genericFlowScreens({
        engine,
        asksHonoree,
        isAnniversary,
        showRecurToggle,
        typeQuestionIds: questions.filter((q) => !(q.id in prefillDetails)).map((q) => q.id),
        hasSpecialty: specialtyFields.length > 0,
        axisIds, // for_whom · feel · energy · roots · effort
        services: Boolean(servicesStepView),
        setupSteps,
        needs: engine ? { only: needsOnly, guestList: needs.guestList } : null,
        run,
      }),
    [
      engine, questions, axisIds, specialtyFields, prefillDetails, servicesStepView,
      asksHonoree, isAnniversary, showRecurToggle, setupSteps, needsOnly, needs.guestList, run,
    ],
  );

  // -- Hydrate the localStorage draft (30-day TTL). On ?resume=1 (post sign-in)
  //    jump to the final screen so the visitor can finish in one tap. --
  // 🔁 ONCE. "What do you need?" changes the screen list as the person taps (`screens` is a dep of this
  //    effect), and a second run would read back the draft saved one render earlier — undoing the tap.
  const hydratedOnce = useRef(false);
  useEffect(() => {
    if (hydratedOnce.current) return;
    hydratedOnce.current = true;
    // Seed from the self-profile prefill first; a saved draft then overrides
    // per-key so a resumed session and any user edit always win over the prefill.
    let seededDetails: Record<string, string> = { ...prefillDetails };
    let seededSpecialty: Record<string, unknown> = { ...prefillSpecialty };
    // A NEW START OPENS EMPTY: picked on the create grid, or tapped on a Year row. Only what that start itself says is
    // filled in; an earlier draft of this type is dropped. A refresh or a sign-in carries none of these, and restores.
    // "Change who it’s for" comes back through the same grid with the answers kept, on the first screen.
    const carried = takeHonoree();
    const moment = takeMoment();
    const arrival = takeArrival(eventType);
    const newStart = arrival !== 'changing_who' && (arrival !== null || carried !== null || moment !== null);
    if (newStart) draft.startAfresh();
    /** Where the saved draft was left. */
    let left: { screen: string | null; forSelf: boolean } | null = null;
    try {
      const d = newStart ? null : draft.read(resume);
      if (d) {
        setDisplayName(d.displayName ?? '');
        setHonoree(d.honoree ?? '');
        setAnchorDate(d.anchorDate ?? '');
        setDateMode(d.dateMode ?? 'specific');
        setDateMonths(Array.isArray(d.dateMonths) ? d.dateMonths : []);
        setDateCandidates(d.dateCandidates ?? []);
        setWindowStart(d.windowStart ?? null);
        setWindowEnd(d.windowEnd ?? null);
        setEventDays(typeof d.eventDays === 'number' ? d.eventDays : 1);
        setAnchorOrigin(d.anchorOrigin ?? 'wedding');
        setRecurs(d.recurs === true);
        setDateValue(d.dateValue ?? '');
        setPax(d.pax || (startGuests ? String(startGuests) : ''));
        setRegion(d.region ?? '');
        setAxes(d.axes ?? {});
        seededDetails = { ...prefillDetails, ...(d.details ?? {}) };
        seededSpecialty = { ...prefillSpecialty, ...(d.specialtyValues ?? {}) };
        if (d.setup && setupView) {
          const saved = d.setup;
          setSetupAnswers({ ...setupDefaults(setupView), ...saved });
        }
        if (d.preset && d.needs && setupView) {
          setPreset(d.preset);
          setNeeds(d.needs);
        }
        if (arrival === null) left = { screen: resume ? 'congrats' : d.screen ?? null, forSelf: d.momentForSelf === true };
      }
    } catch {
      /* ignore corrupt draft */
    }
    // Who it is for was already answered on the create-event grid (the "For · You ▾"
    // dropdown, owner 2026-10-22; "Para kanino ito?" before that). Consume the carry (sessionStorage, single-read, 10-min TTL — the
    // name never touches the URL) so this flow CONFIRMS the celebrant instead of
    // asking the same question twice. Only for the types that actually ask.
    if (asksHonoree) {
      if (carried) {
        setHonoree(carried.name);
        // "For · You" on the grid (owner 2026-10-26): the celebrant is the account
        // holder — show the settled "This one's yours" chip, never the empty box.
        if (carried.forSelf) setMomentForSelf(true);
        // …and WHICH record that name is, so the cap keys on the person rather
        // than the spelling. A CLAIM only — commitOnboardingEvent re-reads it
        // under `owner_user_id = you` and drops anything else.
        setHonoreeDependentId(carried.dependentId);
      }
    } else {
      if (carried?.dependentId) setCarriedLink(carried);
      if (carried?.forSelf) carriedForSelf.current = true;
    }
    // Started from a row on /dashboard/year: that row was DERIVED from facts
    // this account already holds, so the day it falls on and "this one is mine"
    // are answers, not questions (owner 2026-08-20). Same single-read
    // sessionStorage hop as the honoree carry, and for the same reason — a
    // birthday is personal data and never goes in a URL.
    //
    // It seeds, it does not decide: the date screen still renders with the day
    // in it, changeable, and the celebrant line still has its field. Nothing is
    // removed from the sequence — dropping a screen here would shift every
    // later index, and `?resume=1` navigates BY index (just above).
    if (moment) {
      if (moment.celebrationISO) setDateValue(moment.celebrationISO);
      if (moment.forSelf) setMomentForSelf(true);
      // The day the moment is ABOUT — kept apart from `anchorDate` on purpose;
      // see the knownDayISO note below for why pouring it in there would print
      // a sentence about a wedding that does not exist.
      if (moment.celebrationISO) setMomentDayISO(moment.celebrationISO);
      if (moment.age != null) setMomentAge(moment.age);
      if (moment.age != null) setCarriedAge(moment.age);
      // ── ANSWER THE AGE-BRACKET QUESTION FROM THE AGE WE WERE HANDED ───────
      // The Year row printed "turning 40" and the wizard then asked which
      // bracket the birthday was in.
      // The age itself is what crosses; the answer is derived below, in one
      // place, so the carry and the profile cannot disagree about the mapping.
    }
    // ↩ A refresh midway comes back to the same screen, as the wedding flow does (walk of 24 Dec 2026); after sign-in it
    // is still the final one.
    if (left) {
      if (left.forSelf) setMomentForSelf(true);
      setReturnTo(left.screen);
    }
    setDetails(seededDetails);
    setSpecialtyValues(seededSpecialty);
    setHydrated(true);
  }, [draft, eventType, resume, screens, prefillDetails, prefillSpecialty, asksHonoree, setupView]);

  // The Papic picks are never kept (see `servicesSelection`), so a person who had picked something and moved on comes back
  // to that screen and picks again, rather than past it with the picks silently gone.
  const pickedServices = servicesSelection.poolRungKey !== null || servicesSelection.ai || servicesSelection.hubPro;
  const servicesAt = screens.indexOf('services');
  const draftAt = Math.min(step, screens.length - 1);
  const draftScreen = screens[pickedServices && servicesAt >= 0 && draftAt > servicesAt ? servicesAt : draftAt];

  // ↩ Back to the screen the draft was left on — run once the restored answers are in, because "What do you need?"
  //    decides which screens there are. A screen that is no longer asked opens the first one.
  useEffect(() => {
    if (!hydrated || returnTo === null) return;
    setReturnTo(null);
    const at = screens.indexOf(returnTo);
    if (at > 0) setStep(at);
  }, [hydrated, returnTo, screens]);

  // -- Persist the draft on every change (after hydration). --
  useEffect(() => {
    if (!hydrated || returnTo !== null) return;
    const d: Draft = { v: 1, startedAt: Date.now(), screen: draftScreen, momentForSelf, displayName, honoree, anchorDate, anchorOrigin, recurs, dateValue, dateMode, dateMonths, dateCandidates, windowStart, windowEnd, eventDays, pax, region, axes, details, specialtyValues, ...(setupAnswers ? { setup: setupAnswers } : {}), ...(engine ? { preset, needs } : {}) };
    draft.keep(d);
  }, [hydrated, returnTo, draft, draftScreen, momentForSelf, displayName, honoree, anchorDate, anchorOrigin, recurs, dateValue, dateMode, dateMonths, dateCandidates, windowStart, windowEnd, eventDays, pax, region, axes, details, specialtyValues, setupAnswers, engine, preset, needs]);

  // ── ANCHOR ≠ CELEBRATION ────────────────────────────────────────────────────
  // `anchor_date` is what the event commemorates; `event_date` is when it is
  // actually held. Two columns on purpose — in PH a 7th birthday on a Tuesday is
  // very often a Saturday party. So once an anchor exists we show it as CONTEXT
  // and still ASK for the party day, with the two days people actually choose
  // between as quick picks. No anchor (every type but anniversary today, or an
  // anniversary whose anchor was skipped) → the date step is exactly as it was.
  /**
   * Do we already know who this is for?
   *
   * Blank `honoree` has always MEANT "the account holder", so there is nothing
   * to prefill — only a question to stop asking. Two things reopen the field,
   * and the second is the one that matters (a different celebrant is chosen on
   * the For ▾ row — "Change who it's for" — owner 2026-11-08):
   *   • a name arrived with the carry (it is not theirs),
   *   • `blockedBy` — they already have one of these in planning, and the
   *     refusal below tells them to put a name in. Showing a folded-away field
   *     next to "put their name above" would be a dead end, which is the exact
   *     defect that screen exists to fix.
   */
  const knowsCelebrant = momentForSelf && !honoree && !blockedBy;

  /**
   * The day this event is ABOUT, from either source: an anchor the person typed
   * (anniversary only, today) or the day carried in from the Year row they
   * tapped. Either way the "when is it?" question is already answered, and the
   * real question is which day they will actually hold it.
   *
   * 🪤 THE CARRIED DAY IS DELIBERATELY NOT POURED INTO `anchorDate`, which is
   * the obvious-looking fix and is wrong twice over:
   *   1. an anchor is what the event COMMEMORATES; the carried day is the next
   *      time it comes round — different columns, different meanings, and only
   *      the anchor is persisted as one;
   *   2. `anchorOrigin` defaults to the literal string 'wedding' and is never
   *      derived from the event type, so a birthday would render
   *      "Our wedding falls on Wed 16 Dec 2026" — naming a wedding that does
   *      not exist, on a birthday screen.
   */
  const knownDayISO = anchorDate || momentDayISO;

  const anchorOptions = useMemo(
    () => celebrationOptionsFor(knownDayISO, today),
    [knownDayISO, today],
  );
  const anchorReturn = useMemo(
    () => (isAnniversary && anchorDate ? nextAnniversary(anchorDate, today) : null),
    [isAnniversary, anchorDate, today],
  );
  const activePick = activeCelebrationPick(anchorOptions, dateValue);
  /**
   * ⚠ THIS USED TO POINT AT A NATIVE `<input type="date">` AND CALL
   * `showPicker()`. That input is gone — the shared calendar replaced it — so
   * leaving the ref as it was would have made "Another day" a chip that sets a
   * value and appears to do nothing. It now points at the calendar and brings
   * it into view, which is the same promise kept by the control that exists.
   */
  const dateCalendarRef = useRef<HTMLDivElement | null>(null);
  // Seed the date field with the anchor's own day the first time an anchor
  // appears. A blank <input type="date"> opens the calendar on TODAY — the one
  // month this event has nothing to do with. Seeding is also what makes "Another
  // day" open the picker AT the anchor instead of blanking it. The ref keys on
  // the anchor, so deliberately clearing the field is never undone.
  const seededForAnchor = useRef<string | null>(null);
  useEffect(() => {
    if (!hydrated) return;
    const iso = anchorOptions?.onTheDayISO ?? null;
    if (!iso || seededForAnchor.current === iso) return;
    const previous = seededForAnchor.current;
    seededForAnchor.current = iso;
    // Re-seed only over emptiness or over our OWN previous suggestion — going
    // back and correcting the anchor should move the suggested day with it,
    // while a day the user actually chose is never overwritten.
    setDateValue((v) => (!v || v === previous ? iso : v));
  }, [hydrated, anchorOptions?.onTheDayISO]);

  /**
   * THE DAYS THE CHIPS AND THE CALENDAR BOTH ANSWER WITH. One list, read the one
   * way, in all three places that used to spell this expression out — the
   * calendar's prop, the commit payload, and now the chips. When two of them
   * agreed and the third did not, that was the bug.
   */
  const celebrationDates = useMemo(
    () => (dateCandidates.length > 0 ? dateCandidates : dateValue ? [dateValue] : []),
    [dateCandidates, dateValue],
  );

  /**
   * 🔴 THIS USED TO SET `dateValue` AND NOTHING ELSE. Owner, 2026-08-28:
   * *"picking on the day and the saturday after does not change anything on the
   * calendar. is that correct?"* It was not. The screen commits `dateCandidates`
   * whenever that list has anything in it, and the calendar draws from the same
   * list — so once a person had touched the calendar even once, the chip wrote
   * to a field nothing downstream was reading. **The chip lit, the calendar sat
   * still, and the date that got saved was the one the chip did not name.**
   * Doing nothing visible was the kinder half of the failure.
   */
  /**
   * Can this chip's day still fit? Only false when the person is already holding
   * four days of their own choosing. The chip is DISABLED in that state rather
   * than silently doing nothing — "nothing happens when I tap it" is the whole
   * complaint this change exists to answer, and shipping a second version of it
   * would be its own joke.
   */
  function canPickCelebrationDay(iso: string): boolean {
    // 💍 A day before December 19, 2026 is not offered to a normal account (lib/event-date-floor.ts).
    if (!dateExempt && isBeforeFirstEventDay(iso)) return false;
    return celebrationDatesAfterPick(anchorOptions, celebrationDates, iso, MAXMULTI) !== null;
  }

  function pickCelebrationDay(iso: string) {
    const next = celebrationDatesAfterPick(anchorOptions, celebrationDates, iso, MAXMULTI);
    // Refused only when the person already holds four days of their own. The
    // chip is disabled in that state, so this is a floor, not a silent drop.
    if (!next) return;
    // A chip names a specific day, so it answers in the specific-date mode. A
    // chip that sets a date the flexible window then ignores is a dead control
    // wearing a live one's clothes.
    setDateMode('specific');
    setDateCandidates(next);
    setDateValue(iso);
  }

  /** "Another day" promises the calendar, so it brings the calendar — and picks
   *  nothing on the way. It used to select the on-the-day date, which is the one
   *  answer the person had just said they did not want. */
  function showTheCalendar() {
    const el = dateCalendarRef.current;
    if (!el) return;
    // `smooth` is respected by the browser's reduced-motion setting.
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // 🚪 "What do you need?" can SHORTEN the list (a resumed draft whose rows say Simple): never read past its end.
  const screen = screens[Math.min(step, screens.length - 1)]!;
  const axisIndex = axisIds.indexOf(screen);
  const isAxis = axisIndex >= 0;
  const tqId = screen.startsWith('tq_') ? screen.slice(3) : null;
  const typeQuestion = tqId ? questions.find((q) => q.id === tqId) ?? null : null;

  const allAxesAnswered = axisIds.every((id) => Boolean(axes[id]));
  const personaKey = useMemo(
    () => (allAxesAnswered ? resolvePersona(axes) : null),
    [allAxesAnswered, axes],
  );
  const reveal = personaKey ? revealByPersona[personaKey] ?? null : null;
  // Starter plan: per-type persona pack (essentials + this persona's extras),
  // intersected with the type's taxonomy and sized by the effort axis. Falls back
  // to taxonomy-top-N for any type without a pack.
  const plan = useMemo(
    () => derivePackPlanFrom(personaPack, personaKey, tiles, axes.effort),
    [personaPack, personaKey, tiles, axes.effort],
  );
  // In-app Setnayan services to pre-surface on the dashboard for this persona +
  // effort (→ style_preferences.interested_services). No pack / unknown persona → [].
  // PRE-SURFACED only (not purchased) — no paywall in onboarding.
  const planServices = useMemo(
    () => derivePackServicesFrom(personaPack, personaKey, axes.effort),
    [personaPack, personaKey, axes.effort],
  );
  // Categories the type-question answers add (e.g. a gender reveal's "smoke" →
  // fireworks). Merged onto the persona-pack plan, intersected against the type's
  // taxonomy tiles (so an inapplicable add is dropped), deduped, plan order first.
  const extraPicks = useMemo(
    () => extraPicksFrom(questions, details),
    [questions, details],
  );
  const finalPlan = useMemo(() => {
    const labelById = new Map(tiles.map((tile) => [tile.cat, tile.label]));
    const picks: string[] = [];
    const labels: string[] = [];
    const seen = new Set<string>();
    // ── "KEEP IT SIMPLE" NOW KEEPS IT SIMPLE (owner 2026-08-20) ─────────────
    //
    // The effort answer — Keep it simple · A balanced plan · Go all out — caps
    // the persona plan at 4 / 6 / 9. It did NOT cap this list: the answers to
    // the per-type questions were appended afterwards with no limit, so somebody
    // who asked for simple could finish with nine categories — exactly what
    // "Go all out" would have given them. Measured before the fix: cap 4 plus
    // five appended = 9. Owner, asked directly: "yes keep it simple keeps it
    // simple."
    //
    // 🔑 EXPLICIT ANSWERS TAKE THE SLOTS FIRST, and that ordering is the whole
    // design. Capping the concatenation as it stood would have dropped the
    // photo booth somebody deliberately asked for while keeping a category the
    // persona quiz GUESSED — taking away a stated choice to honour a preference
    // is the wrong way round. So what they said wins, and the guesses give way.
    //
    // ⚖ And when the stated choices alone exceed the cap, they ALL stand. The
    // cap exists to stop us piling on; it must never delete an answer. A person
    // who picks five things has asked for five things.
    const limit = effortLimit(axes.effort);
    for (const id of [...extraPicks, ...plan.picks]) {
      if (seen.has(id) || !labelById.has(id)) continue;
      // Stated choices are never cut; derived ones stop at the limit.
      if (picks.length >= limit && !extraPicks.includes(id)) continue;
      seen.add(id);
      picks.push(id);
      labels.push(labelById.get(id)!);
    }
    return { picks, labels };
  }, [plan, extraPicks, tiles]);

  const canContinue = (() => {
    if (screen === 'name' || screen === 'needs') return displayName.trim().length > 0;
    if (screen.startsWith('setup_') && setupAnswers) return setupCardAnswered(screen as SetupCardId, setupAnswers);
    if (isAxis) return Boolean(axes[axisIds[axisIndex]!]);
    // 🧭 WHEN · WHERE · GUESTS ARE REQUIRED FOR EVERY TYPE (owner 2026-11-17, Q1 — reverses 2026-07-12 "optional"),
    // and none of them can end blank: When offers "Not sure yet", which ends in a 1–3 month pick; Guests starts at the
    // type's size number when it has one.
    if (screen === 'date') {
      if (dateMode === 'months') return dateMonths.length > 0;
      if (dateMode === 'window') return Boolean(windowStart && windowEnd);
      return celebrationDates.length > 0;
    }
    if (screen === 'pax') return Number(pax) > 0;
    if (screen === 'region') return region.trim().length > 0;
    return true; // welcome / reveal are skippable
  })();

  /**
   * Screens whose only question we already answered for the person, so walking
   * onto them would be asking something they can see we know.
   *
   * ⛔ SKIPPED IN TRANSIT, NEVER REMOVED. Taking a screen out of `screens` at
   * runtime shifts every later index, and `screens[step]` is read with a
   * non-null assertion whose very next line calls a string method on it — an
   * out-of-range step is a render-time THROW, not a soft landing. Removal would
   * also break the "you already have one of these" walk-back, which resolves
   * its destination with `screens.indexOf('honoree')`.
   *
   * The one measurable cost of skipping instead is that the progress bar counts
   * a screen nobody sees, so one tap moves it two notches. It still reaches
   * 100%, and nothing else in the file reads `screens.length`.
   */
  /**
   * The age of whoever this birthday is FOR, when we know it.
   *
   * Blank `honoree` has always meant "the account holder", so a birthday with no
   * name typed on it is theirs — and their age is a date already on their own
   * profile. The Year hop's carry is preferred when present (it is the row the
   * person actually tapped); the profile answers every other door into the same
   * flow, which is the half that was still asking.
   */
  const knownBirthdayAge =
    eventType === 'birthday' && !honoree.trim() ? (carriedAge ?? selfBirthdayAge ?? null) : null;

  /**
   * The party-type answer we can derive rather than ask for. Owner, 2026-08-20:
   * "since we already know it is for his birthday, then it is not a question of
   * what type of party."
   */
  const derivedWho = birthdayWhoFromAge(knownBirthdayAge, selfSex);

  const skippedScreens = useMemo(() => {
    const set = new Set<string>();
    // Skip only when what is on file MATCHES what we would derive. If a draft
    // holds a different answer — one this person chose on an earlier visit,
    // before we could work it out — the screen stays, because hiding a screen
    // that holds somebody's own answer is a wall, not a default, and they would
    // have no way back to it.
    const stored = details.who;
    if (derivedWho && (stored === undefined || stored === derivedWho)) set.add('tq_who');
    return set;
  }, [derivedWho, details.who]);

  /**
   * Fill the answer in, so the starter plan still gets the vendor categories
   * that answer contributes (`extraPicksFrom` reads `details`). Never overwrites
   * an answer already there.
   */
  useEffect(() => {
    if (!hydrated || !derivedWho) return;
    setDetails((d) => (d.who ? d : { ...d, who: derivedWho }));
  }, [hydrated, derivedWho]);

  /**
   * ── THE DETAILS SCREEN ASKED THE SAME THREE THINGS AGAIN ───────────────────
   *
   * 🔴 Owner, 2026-08-28, on his own 40th: *"some of these were answered already
   * like, Celebrant, Turning, what kind of milestone (40)."*
   *
   * 🔑 AND THE SHARPEST ONE IS THE MILESTONE: three screens earlier the flow had
   * **skipped the party-type question because it knew the answer**, then asked
   * the same thing again here under a different word. *The flow proved it knew,
   * and asked anyway.* That is worse than never having known.
   *
   * 🪤 THE MACHINERY FOR THIS ALREADY EXISTS AND IS UNREACHABLE, WHICH IS WHY
   * THE FIX GOES AROUND IT. `partitionOnboardingPrefill` already routes a
   * pre-answered fact into `prefillSpecialty`, and a seeded specialty field
   * already renders labelled "From your profile" — shipped, working, and fed by
   * `deriveOnboardingPrefill`, which sits behind `onboardingV2BriefEnabled()`.
   * That flag is fail-closed and OFF, so `prefill` is `EMPTY_PREFILL` on every
   * request and this half of the 2026-08-20 fix has **never once run in
   * production**. Routing through it now would ship a repair switched off and
   * looking done — the exact trap the age fix was written to dodge two screens
   * earlier. The flag holds back a WIDER profile brief; it does not hold back a
   * birthday's own celebrant.
   *
   * ⚖ NEVER OVERWRITES. Each field fills only an answer-shaped hole, so a draft
   * restored from an earlier visit and anything typed a second ago both win.
   */
  const derivedMilestone = birthdayMilestoneFromAge(knownBirthdayAge, selfSex);
  const derivedSpecialty = useMemo(() => {
    if (eventType !== 'birthday') return {};
    const out: Record<string, unknown> = {};
    // Whose birthday: the name they typed, or — when they left it blank, which
    // has always meant "mine" — the name on their own account.
    // "For you" (the grid's answer, or the reader's own Year row) names the account
    // holder as the celebrant (owner 2026-10-26: "the name of the celebrant should
    // automatically be me").
    const name = honoree.trim() || (knownBirthdayAge != null || momentForSelf ? (selfName ?? '') : '');
    if (name) out.celebrant_name = name;
    if (knownBirthdayAge != null) out.celebrant_age = knownBirthdayAge;
    if (derivedMilestone) out.milestone_type = derivedMilestone;
    return out;
  }, [eventType, honoree, knownBirthdayAge, momentForSelf, selfName, derivedMilestone]);

  // 👤 CYC-02 (walk 13 Nov): what THIS effect last wrote. A value that still equals it was never typed by the person —
  // it is ours, so a newer fact replaces it. Step 1 answered "Test" after the account name had been filled in as the
  // celebrant: the field was no longer a hole, so step 3 kept the account holder's name over the person they named.
  const lastDerived = useRef<Record<string, unknown>>({});
  useEffect(() => {
    if (!hydrated) return;
    const keys = Object.keys(derivedSpecialty);
    if (keys.length === 0) return;
    const before = lastDerived.current;
    lastDerived.current = derivedSpecialty;
    setSpecialtyValues((v) => {
      // `''`, `null` and `undefined` are all "unanswered"; a real 0 is not, and
      // a birthday age can never be 0 anyway. Comparing against the hole rather
      // than against falsiness is what keeps a typed answer safe.
      const holes = keys.filter(
        (k) => v[k] === undefined || v[k] === null || v[k] === '' || (k in before && v[k] === before[k] && v[k] !== derivedSpecialty[k]),
      );
      if (holes.length === 0) return v;
      const next = { ...v };
      for (const k of holes) next[k] = derivedSpecialty[k];
      return next;
    });
  }, [hydrated, derivedSpecialty]);

  /**
   * Which specialty fields are showing an answer the person did not type. The
   * flag-gated profile prefill contributes some; the birthday facts this flow
   * already holds contribute the rest (see `derivedSpecialty` below).
   *
   * 🔑 A KEY LEAVES THIS SET THE MOMENT ITS VALUE STOPS BEING OURS. The label
   * says "From your profile", so it must be true of what is on screen RIGHT NOW
   * — a field still wearing that badge over a value the person typed themselves
   * is a small lie, and it is the kind that teaches somebody to distrust the
   * badge everywhere else.
   */
  const prefilledSpecialtyKeys = useMemo(
    () => [
      ...Object.keys(prefillSpecialty),
      ...Object.keys(derivedSpecialty).filter(
        (k) => !(k in prefillSpecialty) && specialtyValues[k] === derivedSpecialty[k],
      ),
    ],
    [prefillSpecialty, derivedSpecialty, specialtyValues],
  );

  /**
   * 🔁 ASKED ONCE (owner 2026-10-22, Host 6): the specialty fields whose answer the honoree screen already holds — the
   * birthday's "Celebrant" — are SHOWN on the specialty screen ("Celebrant · Lola Rosa  Change"), never asked again.
   * Change goes back to the honoree screen, the one place the name is asked (`lib/onboarding/asked-once.ts`).
   */
  const askedElsewhere = useMemo(
    () =>
      specialtyAskedElsewhere({
        values: specialtyValues,
        derived: derivedSpecialty,
        hasHonoreeScreen: screens.includes('honoree'),
      }),
    [specialtyValues, derivedSpecialty, screens],
  );
  /** The Event name example: the birthday's own, from the name (and age) this flow already holds; else the type's. */
  const nameExample = eventNameExample({
    eventType,
    name: typeof derivedSpecialty.celebrant_name === 'string' ? derivedSpecialty.celebrant_name : null,
    age: knownBirthdayAge,
  }) ?? EVENT_NAME_EXAMPLES[eventType];

  // 👆 CYC-04 (walk 13 Nov): "Use a theme picture for now" answers AND moves on, and the next card ("Pick a look") opens
  // with its own quick answer in the same spot — so the phone's one tap could land twice and "Pick a look" went by
  // unseen. A forward step taken within FORWARD_HOLD_MS of the last one is the same tap, not a second answer.
  const lastForwardAt = useRef(0);
  const go = useCallback(
    (delta: number) => {
      if (delta > 0) {
        const now = Date.now();
        if (now - lastForwardAt.current < FORWARD_HOLD_MS) return;
        lastForwardAt.current = now;
      }
      setError(null);
      setStep((s) => {
        const clamp = (n: number) => Math.max(0, Math.min(screens.length - 1, n));
        const dir = delta >= 0 ? 1 : -1;
        let next = clamp(s + delta);
        // Keep moving in the SAME direction across anything auto-answered, so
        // Back from the screen after it lands before it rather than bouncing.
        // Never step off either end: the first and last screens are real
        // destinations, and a skip that ran past them would strand the wizard.
        while (next > 0 && next < screens.length - 1 && skippedScreens.has(screens[next]!)) {
          next += dir;
        }
        return clamp(next);
      });
    },
    [screens, skippedScreens],
  );

  const pickAxis = (axisId: string, key: string) => {
    setAxes((a) => ({ ...a, [axisId]: key }));
  };

  const pickDetail = (questionId: string, key: string) => {
    setDetails((d) => ({ ...d, [questionId]: key }));
  };

  /**
   * The setup answers as the needs screen left them: its "Where" is the place, and its rows decide
   * the reply / the one QR / the guests card (`setupPatchFromNeeds`) — the same answers the shipped
   * cards write, never a second store.
   */
  function needsSetup(a: SetupAnswers): SetupAnswers {
    const place = a.whereText.trim();
    return applyNeedsToSetup({ ...a, where: place ? 'place' : a.where === 'place' ? null : a.where, whereText: place }, needs);
  }

  async function handleCreate() {
    // Terminal life-event-cap dead end (owner report 2026-09-11): this type has
    // no honoree field to disambiguate with, so a life_event_exists refusal can
    // never clear on this screen. Navigate to the blocking event instead of
    // re-committing — never mint a second one of this type.
    if (blockedTerminal && blockedBy) {
      router.push(`/dashboard/${blockedBy.eventId}`);
      return;
    }
    setCommitting(true);
    setError(null);
    const feel = personaKey ? revealByPersona[personaKey]?.feel ?? null : null;
    const forWhom = axes.for_whom;
    const payload: GenericOnboardingPayload = {
      eventType,
      // 🧭 In the run a celebrant type asks WHO, not the event's name: the name is written from theirs (or the
      // account holder's own, for "This one's yours"), never typed for them — renamed any time in Event Details.
      displayName:
        displayName.trim() ||
        (run && asksHonoree
          ? otherRunEventName({ eventType, label, who: honoree.trim() || (momentForSelf ? selfName : null), age: knownBirthdayAge })
          : null) ||
        `Our ${eventWord || 'Event'}`,
      honoreeLabel: asksHonoree ? honoree.trim() || null : carriedLink?.name ?? null,
      honoreeDependentId: asksHonoree ? honoreeDependentId : carriedLink?.dependentId ?? null,
      // ⚖ Who it is for (owner 2026-11-23). For you = the account holder's own blank slot; a typed name is someone
      // else (or the business); a blank that was never "For you" is not recorded, and pays. The server re-checks.
      forWhom: asksHonoree
        ? momentForSelf && !honoree.trim()
          ? 'self'
          : honoree.trim()
            ? businessHonoree ? 'business' : 'someone'
            : null
        : carriedLink
          ? 'someone'
          : carriedForSelf.current
            ? 'self'
            : null,
      anchorDate: isAnniversary ? anchorDate || null : null,
      anchorOrigin: isAnniversary ? anchorOrigin : null,
      // Anniversary and birthday return every year by nature; the toggle types
      // are the user's choice; everything else is one-time.
      recurs: isAnniversary || eventType === 'birthday' || (showRecurToggle && recurs),
      region: region || null,
      venueLatitude: null,
      venueLongitude: null,
      // 🧭 The run never asks the guest count: the type's starting size is never committed as their answer.
      pax: run ? null : pax ? Number(pax) : null,
      budgetBand: null,
      budgetAmountCentavos: null,
      // The calendar's own answer. `dateValue` (the day-chip pick) still counts
      // as a candidate, so a person who only tapped a chip commits exactly what
      // they did before this calendar existed.
      dateMode,
      dateMonths: dateMode === 'months' ? dateMonths : [],
      dateCandidates: dateMode === 'specific' ? celebrationDates : [],
      windowStart: dateMode === 'window' ? windowStart : null,
      windowEnd: dateMode === 'window' ? windowEnd : null,
      eventDays,
      moodFeelKey: feel,
      experiencePersona: personaKey,
      experienceForWhom:
        forWhom === 'couple' || forWhom === 'guests' || forWhom === 'both' ? forWhom : null,
      experienceAxes: axes,
      // Persona-pack plan + the categories the type-questions added → interested_categories.
      // Already [] on a vendor-free type because `tiles` arrives empty
      // (page.tsx) and `finalPlan` only ever keeps ids present in `tiles` —
      // zeroed again here so this stays true even if a future caller ever
      // hands this component non-empty tiles alongside vendorFree.
      // With the engine on, supplier picks have left onboarding for Setnayan
      // AI's first session (approved concept, point 1) — none are guessed here.
      picks: vendorFree || engine ? [] : finalPlan.picks,
      // Per-type/per-persona in-app services (effort-scaled) → interested_services.
      // NOT vendor-gated: these are Setnayan's OWN in-app services (Papic,
      // Setnayan AI, …), which is exactly what a Simple Event exists to sell.
      interestedServices: planServices,
      refinements: {},
      basicMoodboard: null,
      places: [],
      guidanceOptIn: true,
      sendTopInquiries: false,
      inquiriesPerCategory: vendorFree ? 0 : 3,
      role: 'host',
      // Per-type signature answers: the light tq_ picks + the rich catalog fields
      // (the 18s, godparents, milestone-as-data…). Both land in
      // events.signature_details — the Brief's specialty layer reads the bag.
      // Rich fields are normalised on the way out: numbers → numbers, roster
      // cells coerced, empties + show_when-hidden fields dropped (specialty-values).
      signatureDetails: { ...details, ...normalizeSpecialtyValues(specialtyFields, specialtyValues) },
      // The Papic picks. A CLAIM only — the commit re-parses this and re-prices
      // every rung from the live catalog; no amount is sent from here.
      servicesSelection,
      // The setup cards (G1) — a CLAIM only; the commit re-reads every key
      // against this type's own view before writing anything.
      ...(engine && setupAnswers ? { setup: needsSetup(setupAnswers) } : {}),
      // 🚪 What the event needs (Level 1) — a CLAIM; the commit re-reads it against the type.
      ...(engine ? { needs } : {}),
    };
    /*
      🔴 EVERY AWAIT BELOW IS INSIDE THIS TRY, AND THAT IS THE WHOLE POINT.
      Without it a REJECTED server action — a 500, a serverless timeout, a
      dropped RSC transport on a wobbly mobile connection — rejected unhandled
      out of this async click handler. `setCommitting(false)` lives only on the
      paths BELOW, so the button stayed `disabled` reading "Creating…" forever,
      with no error and nothing to tap. React error boundaries do not catch an
      unhandled rejection from an async onClick, so nothing anywhere noticed.

      🔑 THIS IS THE OWNER'S OWN 2026-06-03 BUG ("never loaded"), IN ITS SECOND
      COSTUME. It was fixed then in `onboarding/wedding/_components/
      onboarding-shell.tsx` — and this file, which serves EVERY OTHER event
      type (birthday · debut · christening · anniversary · corporate · reunion
      · …), kept it. A fix applied to one route and not swept across its
      siblings is half a fix; a 19-screen flow that dies silently on the last
      button is the most expensive place to lose somebody.

      ⚠ THE SUCCESS PATH DELIBERATELY LEAVES `committing` TRUE — the navigation
      is already in flight and re-enabling the button would invite a second
      event. Only the failure paths unwind it.
    */
    try {
      // Anon-draft commit mints a Supabase anonymous session that global captcha
      // gates — mint a Turnstile token (no-op/undefined when unconfigured).
      payload.captchaToken = await mintTurnstileToken('onboarding');
      const res = await commitOnboardingEvent(payload);
      if (res.ok) {
        draft.forget();
      // Plain "continue free" finish: if the couple was sent here from a
      // vendor-invite claim to create their first event, return them to it
      // (/vendor-invite/[slug]) to finish shortlisting; else land on the
      // event dashboard. Mirrors the wedding flow's post-commit goToDashboard.
      //
      // `paymentPath` appears only when they actually bought something on the
      // services step, and it is now the BILL — the order's own page, with the
      // amount, the reference and the BDO/GCash instructions on it.
      //
      // 🔴 IT USED TO YIELD TO `nextPath` AND NO LONGER DOES. The old reasoning
      // was that a couple arriving mid-errand from a vendor invite asked to go
      // somewhere, and "the payment banner is waiting for them in the studio
      // either way". Both halves were wrong: the banner named no amount, and
      // the errand's `next` is a vendor's ordinary public page — permanently
      // reachable, no token, no expiry — while a bill is time-sensitive and was
      // promised to them one screen earlier ("We'll show you where to send it
      // right after this"). Money first; the errand is one tap from the
      // shortlist.
      //
      // Absent ⇒ nothing was bought, or the order could not be minted ⇒ the
      // errand, then the ordinary landing.
        // The guests card picks the landing (`setupLanding`): a way to add
        // them opens the Guest list; "later" lands on Home.
        router.replace(
          // 🧭 The run lands on Home, where the once-only Welcome carries "You're set" (its setup cards were not walked).
          res.paymentPath ?? (nextPath ? withNewInquireEvent(nextPath, res.eventId) : null) ?? setupLanding(res.eventId, engine && setupAnswers && !run ? needsSetup(setupAnswers) : null),
        );
        return;
      }
      setCommitting(false);
      if (res.error === 'life_event_exists') {
        // NOT an error state — a real product rule (one in-planning event per
        // person, per kind). Walk the user back to the honoree question instead
        // of stranding them on the last screen with "try again": retrying is
        // exactly what CANNOT work, and there is no archive control anywhere in
        // the app to clear the other event.
        setBlockedBy(res.blocking ?? null);
        const idx = screens.indexOf('honoree');
        if (idx >= 0) {
          setStep(idx);
          setError(null);
        } else {
          // No honoree field on this type to disambiguate with — this refusal
          // can never clear itself. Stop offering a retry that only re-asks
          // the same question forever (owner report 2026-09-11): the CTA
          // below now navigates to the blocking event instead.
          setBlockedTerminal(true);
          setError(
            'You already have one of these in planning. Open it from your dashboard and choose “Put this away”, or finish it first.',
          );
        }
        return;
      }
      if (res.error === 'event_date_before_first_event') {
        // 💍 Walk back to the date, where the owner's words are said beside it.
        const idx = screens.indexOf('date');
        if (idx >= 0) {
          setStep(idx);
          setError(null);
        } else setError(EVENT_DATE_FLOOR_MESSAGE);
        return;
      }
      setError(
        res.error === 'not_authenticated'
          ? 'sign_in'
          : 'Something went wrong saving your plan. Please try again.',
      );
    } catch (err) {
      // Unwind everything and let them press the button again. Same words the
      // wedding flow settled on, so two people describing the same failure to
      // support describe it identically.
      console.error('[onboarding] commit rejected', err);
      void trackFailure({
        eventType: 'SUPABASE_SAVE_ERROR',
        elementName: 'Onboarding · commit event plan (rejected)',
        filePath: 'app/onboarding/[type]/_components/generic-onboarding.tsx',
        error: err,
        payload: { action: 'commitOnboardingEvent', eventType },
      });
      setCommitting(false);
      // The answer never came, and the event may be there: a second press would make a second one.
      setError(NOT_HEARD_BACK);
    }
  }

  // ---- render helpers --------------------------------------------------------
  // Brand-consistent editorial type (mirrors the wedding flow's `.eyebrow` + `.q`):
  // mono champagne-gold eyebrow over a Cormorant serif-italic headline, so the
  // non-wedding flow reads as the same premium Setnayan product, not a plain form.
  const Eyebrow = (_props: { children: React.ReactNode }) => null;
  const Title = ({ children }: { children: React.ReactNode }) => (
    <h1 className="font-serif text-[28px] font-medium italic leading-[1.12] text-ink sm:text-4xl">{children}</h1>
  );

  /** Why the final button did not make the event — under the congrats screen, or under the run's last question. */
  const commitNote =
    error === 'sign_in' ? (
      <p className="mt-4 text-sm text-mulberry">
        Please{' '}
        <a
          className="underline"
          href={`/login?next=${encodeURIComponent(`/onboarding/${eventType}?resume=1`)}`}
        >
          sign in
        </a>{' '}
        to save your plan — we’ll bring you right back.
      </p>
    ) : error ? (
      <p className="mt-4 text-sm text-mulberry">{error}</p>
    ) : null;

  function renderScreen() {
    if (screen === 'needs' && setupView && setupAnswers) {
      return (
        <NeedsStep
          title={`New ${label.toLowerCase()}`}
          limitLine={limitLineFor(eventType)}
          solemn={register === 'solemn'}
          namePlaceholder={nameExample ?? undefined}
          name={displayName}
          onName={setDisplayName}
          where={setupAnswers.whereText}
          onWhere={(v) => patchSetup({ whereText: v, where: v.trim() ? 'place' : null })}
          when={needsOnly ? { value: dateValue, dateExempt, onChange: (v) => { setDateMode('specific'); setDateCandidates([]); setDateValue(v); } } : null}
          preset={preset}
          onPreset={pickPreset}
          needs={needs}
          rows={needRows(needsScope)}
          onToggle={flipNeed}
          notice={
            blockedBy ? (
              <div className="rounded-[var(--m-r-md)] border border-[color:var(--sn-gold-300)] bg-[color:var(--sn-gold-100)]/70 px-4 py-3 text-left text-sm text-ink/75">
                <p>
                  You already have a {label.toLowerCase()} in planning
                  {blockedBy.displayName ? ` — “${blockedBy.displayName}”` : ''}.
                </p>
                <Link
                  className="mt-2 inline-block font-medium text-mulberry underline underline-offset-2"
                  href={`/dashboard/${blockedBy.eventId}`}
                >
                  Go to {blockedBy.displayName || `your ${label.toLowerCase()}`}
                </Link>
              </div>
            ) : null
          }
          cta={
            <>
              <ActionButton
                tone="brand"
                main
                icon={ArrowRight}
                className="w-full justify-center"
                data-testid="needs-cta"
                onClick={() => (needsOnly ? void handleCreate() : go(1))}
                disabled={!canContinue || committing}
                label={
                  needsOnly
                    ? blockedTerminal
                      ? 'Go to my dashboard'
                      : committing
                        ? 'Making…'
                        : 'Make the event'
                    : 'Continue'
                }
              />
              {needsOnly && error ? (
                <p className="mt-2 text-sm text-mulberry">
                  {error === 'sign_in' ? (
                    <>
                      Please{' '}
                      <a className="underline" href={`/login?next=${encodeURIComponent(`/onboarding/${eventType}?resume=1`)}`}>
                        sign in
                      </a>{' '}
                      to save your plan — we’ll bring you right back.
                    </>
                  ) : (
                    error
                  )}
                </p>
              ) : null}
            </>
          }
        />
      );
    }
    if (screen.startsWith('setup_') && setupView && setupAnswers) {
      const counted = screens.filter((s) => s !== 'welcome' && s !== 'congrats' && s !== 'needs');
      return (
        <SetupCard
          card={screen as SetupCardId}
          view={setupView}
          answers={setupAnswers}
          onChange={patchSetup}
          onNext={() => go(1)}
          n={counted.indexOf(screen) + 1}
          total={counted.length}
        />
      );
    }
    if (screen === 'welcome') {
      return (
        <div className="text-center">
          <div className="mb-4 text-5xl" aria-hidden>
            {emoji}
          </div>
          <Eyebrow>{intro?.eyebrow ?? `Let’s plan your ${label.toLowerCase()}`}</Eyebrow>
          <Title>
            {intro?.headline ??
              'A few quick questions and we’ll shape a plan made for your event.'}
          </Title>
          <p className="mt-4 text-ink/60">{intro?.subcopy ?? 'Start now — no account needed yet.'}</p>
          {/* Entrance grey-out (owner ruling 2026-09-11): told HERE, on the very
              first screen, instead of only after a wizard-length walk ends in
              the same refusal. `blockedBy` is seeded from the server's entrance
              check when it is currently non-null for a blank honoree; this is a
              heads-up, not a dead end — the flow still continues, and naming a
              different celebrant on the 'honoree' screen a moment from now
              clears it, exactly as it always has. */}
          {blockedBy ? (
            <div className="mx-auto mt-6 max-w-md rounded-[var(--m-r-md)] border border-[color:var(--sn-gold-300)] bg-[color:var(--sn-gold-100)]/70 px-4 py-3 text-left text-sm text-ink/75">
              <p>
                You already have a {label.toLowerCase()} in planning
                {blockedBy.displayName ? ` — “${blockedBy.displayName}”` : ''}. If this one is
                for someone else, name them in a moment and we’ll keep the two apart.
              </p>
              <Link
                className="mt-2 inline-block font-medium text-mulberry underline underline-offset-2"
                href={`/dashboard/${blockedBy.eventId}`}
              >
                Go to {blockedBy.displayName || `your ${label.toLowerCase()}`}
              </Link>
            </div>
          ) : null}
        </div>
      );
    }
    if (screen === 'name') {
      return (
        <div>
          <Eyebrow>The basics</Eyebrow>
          <Title>What should we call your {label.toLowerCase()}?</Title>
          <input
            autoFocus
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            // 🕊 "Wake of the Year" was the solemn type's placeholder (audit
            // 2026-09-30). A wake names a person, plainly; every other type keeps its line.
            className="mt-6 w-full rounded-[var(--m-r-md)] border border-ink/15 bg-paper px-4 py-3 text-lg text-ink outline-none focus:border-mulberry"
          />
        </div>
      );
    }
    if (screen === 'honoree') {
      return (
        <div>
          <Eyebrow>The basics</Eyebrow>
          {/* Started from your own row on the Year page, we already know the
              answer, so the screen SAYS it rather than asking again — while
              leaving the field there, because "actually it's for someone else"
              has to stay one tap away. `honoree` blank IS the "it's yours"
              answer; there is nothing to prefill into the box. */}
          {/*
            🔴 SAYING "THIS ONE'S YOURS" OVER AN EMPTY BOX IS STILL ASKING.
            Owner, 2026-08-20, having tapped his own birthday on the Year page:
            "i tried the birthday. it asked if its mine." The heading and the
            sub-copy had already been changed to state the answer, and the
            autofocus was already suppressed — but the text field rendered
            unconditionally underneath, and a box with a cursor in it IS a
            question whatever the words above it say.

            🔑 SO THE ANSWER IS SHOWN THE WAY THIS APP ALREADY SHOWS A SETTLED
            ANSWER: the create picker's `For <name> · Change` chip
            (dashboard/(account)/create-event/_components/event-type-picker.tsx).
            Reproduced, not redrawn.

            ⛔ AND THE SCREEN IS NOT DROPPED. Removing it would shift every later
            index — `screens[step]` is read with a non-null assertion and calls a
            string method on the next line, so out of range is a render-time
            THROW — and it would disarm the "you already have one of these"
            walk-back below for exactly the people it targets: a self-birthday
            submits a blank celebrant, which is the case that collides.
          */}
          {knowsCelebrant ? (
            <>
              <Title>This one’s yours</Title>
              <p className="mt-2 text-ink/55">
                We’ll keep this {label.toLowerCase()} under your name.
              </p>
              {/* 🔒 "FOR · YOU" LOCKS THE CELEBRANT (owner 2026-11-08: "if it's for me, it cannot be
                  edited out … unless they pick someone else"). Their own name in the field, read-only,
                  and the way out is the shipped For ▾ row — the one control that can name someone else
                  or link a person on file. The field posts nothing: blank IS the account holder. */}
              <div className="mt-6 max-w-lg">
                <SelfCelebrantLock
                  name={selfName}
                  inputClassName="w-full rounded-[var(--m-r-md)] border border-ink/10 px-4 py-3 text-lg outline-none"
                  changeHref={
                    nextPath ? `/dashboard/create-event?next=${encodeURIComponent(nextPath)}` : '/dashboard/create-event'
                  }
                  onChange={() => markChangingWho(eventType)}
                  note={momentAge != null ? `Turning ${momentAge}` : null}
                />
              </div>
            </>
          ) : (
            <>
              <Title>
                {businessHonoree ? 'Which business is this for?' : 'Who are we celebrating?'}
              </Title>
              <p className="mt-2 text-ink/55">
                {businessHonoree
                  ? `The business name files this ${label.toLowerCase()} on its own page and timeline. It sets no limit — plan as many as you like.`
                  : momentForSelf
                    ? `Put their first name below — leave it empty and this ${label.toLowerCase()} stays under your name.`
                    : `Their first name is enough. It keeps each ${label.toLowerCase()} on its own plan, so you can have one for each person.`}
              </p>
              <input
                // Focus the field only when it was OPENED on purpose or was
                // always the question — never when it merely happens to render.
                autoFocus={!momentForSelf}
                value={honoree}
                onChange={(e) => {
                  setHonoree(e.target.value);
                  // Typing here means "this one is for someone else" — so the alaga
                  // carried in from the who step no longer describes it. Drop the
                  // link rather than file the event under the previous person; the
                  // typed name still keys the cap, exactly as it did before.
                  setHonoreeDependentId(null);
                  if (blockedBy) setBlockedBy(null);
                }}
                className="mt-6 w-full rounded-[var(--m-r-md)] border border-ink/15 bg-paper px-4 py-3 text-lg text-ink outline-none focus:border-mulberry"
              />
            </>
          )}
          {/* The refusal lands HERE, next to the field that resolves it — the
              whole reason the old generic error was a dead end is that the user
              was told "try again" on a screen with nothing to change. */}
          {blockedBy ? (
            <p className="mt-4 rounded-[var(--m-r-md)] border border-[color:var(--sn-gold-300)] bg-[color:var(--sn-gold-100)]/70 px-4 py-3 text-sm text-ink/75">
              You already have a {label.toLowerCase()} in planning
              {blockedBy.displayName ? ` — “${blockedBy.displayName}”` : ''}. If
              this one is for someone else, put their name above and we’ll keep
              the two apart.
            </p>
          ) : null}
        </div>
      );
    }
    if (screen === 'anchor') {
      return (
        <div>
          <Eyebrow>The basics</Eyebrow>
          <Title>What date are you marking?</Title>
          <p className="mt-2 text-ink/55">
            The day it commemorates — not the day you’ll celebrate. We ask that
            next, because you can hold it whenever suits everyone.
          </p>
          <input
            autoFocus
            type="date"
            value={anchorDate}
            onChange={(e) => setAnchorDate(e.target.value)}
            className="mt-6 w-full rounded-[var(--m-r-md)] border border-ink/15 bg-paper px-4 py-3 text-lg text-ink outline-none focus:border-mulberry"
          />
          <p className="mt-6 text-sm font-medium text-ink/70">What is it?</p>
          {/* Positive origins only — the DB CHECK admits no memorial option, so
              the picker cannot offer one either. */}
          <div className="mt-2">
            <StepPick
              label="What is it?"
              value={anchorOrigin}
              options={ANCHOR_ORIGINS.map((o) => ({ key: o, label: ANCHOR_ORIGIN_LABELS[o] }))}
              onPick={(k) => setAnchorOrigin(k)}
              dataAttr="data-anchor-origin"
            />
          </div>
          <p className="mt-4 text-xs text-ink/70">
            This is what makes it come back every year, and what your reminder
            counts from.
          </p>
        </div>
      );
    }
    if (screen === 'recurs') {
      return (
        <div>
          <Eyebrow>The basics</Eyebrow>
          <Title>Is this a yearly thing?</Title>
          <p className="mt-2 text-ink/55">
            If it comes back, we’ll line up next year’s when this one wraps.
            You can change this later.
          </p>
          <div className="mt-6">
            <StepPick
              label="Is this a yearly thing?"
              value={recurs ? 'yes' : 'no'}
              options={[
                { key: 'yes', label: 'Yes — every year' },
                { key: 'no', label: 'Just this once' },
              ]}
              onPick={(k) => setRecurs(k === 'yes')}
              dataAttr="data-recurs"
            />
          </div>
        </div>
      );
    }
    if (screen === 'date') {
      const floorRefusal = eventDatesFloorRefusal(
        [...(dateMode === 'specific' ? celebrationDates : []), ...(dateMode === 'window' ? [windowStart, windowEnd] : [])],
        dateExempt,
      );
      const onTheDayLabel = formatCelebrationDay(anchorOptions?.onTheDayISO);
      const saturdayLabel = formatCelebrationDay(anchorOptions?.saturdayAfterISO);
      // What the anchor IS, in the user's own words: their typed origin, plus
      // the ordinal when we can count it ("your 12th"). n < 1 means the anchor
      // year hasn't come round yet — no ordinal rather than a wrong one.
      const anchorWhat = (() => {
        if (anchorReturn && anchorReturn.n >= 1) {
          return `Your ${ordinal(anchorReturn.n)} ${
            anchorOrigin === 'wedding' || anchorOrigin === 'relationship'
              ? 'anniversary'
              : 'year'
          }`;
        }
        // 🔴 THE DAY CAME FROM THE YEAR ROW, NOT FROM A TYPED ANCHOR — so it
        // must be described by what it IS, never by `anchorOrigin`. That value
        // is a plain useState defaulting to the literal 'wedding' and is never
        // derived from the event type, so falling through to the label map
        // below would print "Our wedding falls on Wed 16 Dec 2026" on a
        // BIRTHDAY screen, naming a wedding that does not exist.
        //
        // The ordinal is the number the Year row was already showing
        // ("Your birthday — turning 40"), carried across rather than re-derived.
        if (!anchorDate && momentDayISO) {
          const noun = label.toLowerCase();
          if (momentForSelf) {
            return momentAge != null ? `Your ${ordinal(momentAge)} ${noun}` : `Your ${noun}`;
          }
          return `The ${noun}`;
        }
        return (
          ANCHOR_ORIGIN_LABELS[anchorOrigin as keyof typeof ANCHOR_ORIGIN_LABELS] ??
          'The day you’re marking'
        );
      })();
      return (
        <div>
          <Eyebrow>The basics</Eyebrow>
          {/* With an anchor on file the question is no longer "when is it?" —
              the day it marks is already known. The real question is which day
              you'll actually hold it. */}
          <Title>{anchorOptions ? 'When are you celebrating?' : 'When is it?'}</Title>
          {anchorOptions && onTheDayLabel ? (
            <p className="mt-2 text-ink/55">
              <span className="font-medium text-ink">{anchorWhat}</span> falls on{' '}
              <span className="font-medium text-ink">{onTheDayLabel}</span> — you can
              celebrate any day.
            </p>
          ) : (
            <p className="mt-2 text-ink/55">
              {/* Not "leave it blank": a date or its months are needed here (owner 2026-11-17), and Continue waits for them. */}
              You can change this later. Not sure yet? Pick that instead of specific dates.
            </p>
          )}
          {anchorOptions && onTheDayLabel ? (
            /* The chips are a VIEW of the field below, never a parallel state:
               whatever the calendar lands on re-lights the matching chip, so
               "Another day" can't keep claiming a day that IS the anchor day. */
            <div className="mt-6 flex flex-wrap gap-2">
              <ActionButton
                tone="neutral"
                icon={CalendarCheck}
                label={`On the day · ${onTheDayLabel}`}
                aria-pressed={celebrationDates.includes(anchorOptions.onTheDayISO)}
                disabled={!canPickCelebrationDay(anchorOptions.onTheDayISO)}
                onClick={() => pickCelebrationDay(anchorOptions.onTheDayISO)}
              />
              {anchorOptions.saturdayAfterISO && saturdayLabel ? (
                <ActionButton
                  tone="neutral"
                  icon={CalendarCheck}
                  label={`The Saturday after · ${saturdayLabel}`}
                  aria-pressed={celebrationDates.includes(anchorOptions.saturdayAfterISO)}
                  disabled={!canPickCelebrationDay(anchorOptions.saturdayAfterISO)}
                  onClick={() => pickCelebrationDay(anchorOptions.saturdayAfterISO!)}
                />
              ) : null}
              <ActionButton tone="neutral" icon={CalendarDays} label="Another day" aria-pressed={activePick === 'other'} onClick={showTheCalendar} />
            </div>
          ) : null}
          {/* THE CALENDAR — the same one the wedding has had since 2026-06-09:
              up to 4 candidate days, a range capped at 30, and the hot-date
              tint with a legend that says what it means. It renders BELOW the
              day chips, not instead of them: the chips answer "which day of
              the occasion", the calendar answers "which dates are you
              considering", and a birthday needs both. */}
          <div className="mt-6" ref={dateCalendarRef}>
            <DateCalendar
              chrome="bare"
              allowMonths
              months={dateMonths}
              dateExempt={dateExempt}
              mode={dateMode}
              candidates={celebrationDates}
              windowStart={windowStart}
              windowEnd={windowEnd}
              days={eventDays}
              maxDays={maxDays}
              onChange={(patch: DateCalendarValue) => {
                if (patch.days !== undefined) setEventDays(patch.days);
                if (patch.dateMode !== undefined) setDateMode(patch.dateMode);
                if (patch.dateMonths !== undefined) setDateMonths(patch.dateMonths);
                if (patch.dateCandidates !== undefined) {
                  setDateCandidates(patch.dateCandidates);
                  // Keep the single-date field in step: the day chips, the
                  // draft and every downstream read still speak `dateValue`,
                  // and a calendar pick that left it stale would commit the
                  // day the person had already changed their mind about.
                  setDateValue(patch.dateCandidates[0] ?? '');
                }
                if (patch.windowStart !== undefined) setWindowStart(patch.windowStart);
                if (patch.windowEnd !== undefined) setWindowEnd(patch.windowEnd);
              }}
            />
          </div>
          {/* 💍 The first-event-day rule, said beside the date (lib/event-date-floor.ts) — a
              day carried in from "Worth planning" can fall before it. */}
          {floorRefusal ? (
            <p role="alert" data-event-date-floor="" className="mt-3 text-sm text-mulberry">
              {floorRefusal}
            </p>
          ) : null}
        </div>
      );
    }
    if (screen === 'pax') {
      return (
        <div>
          <Eyebrow>The basics</Eyebrow>
          <Title>About how many guests?</Title>
          <p className="mt-2 text-ink/55">
            {/* 👥 Worded as the minimum (owner 2026-11-17): the start number is the type's size, never a guess. */}
            {startGuests ? START_GUESTS_LINE : 'A rough number is fine — it helps us size the plan.'}
          </p>
          <input
            type="number"
            min={1}
            inputMode="numeric"
            value={pax}
            onChange={(e) => setPax(e.target.value)}
            className="mt-6 w-full rounded-[var(--m-r-md)] border border-ink/15 bg-paper px-4 py-3 text-lg text-ink outline-none focus:border-mulberry"
          />
        </div>
      );
    }
    if (screen === 'region') {
      return (
        <div>
          <Eyebrow>The basics</Eyebrow>
          <Title>Where is it happening?</Title>
          <p className="mt-2 text-ink/55">
            {vendorFree ? 'So your plan fits where it happens.' : 'So we can line up suppliers near you.'}
          </p>
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="mt-6 w-full rounded-[var(--m-r-md)] border border-ink/15 bg-paper px-4 py-3 text-lg text-ink outline-none focus:border-mulberry"
          >
            <option value="">Select a region…</option>
            {PH_REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      );
    }
    if (typeQuestion) {
      const selected = details[typeQuestion.id];
      return (
        <div>
          <Eyebrow>{typeQuestion.eyebrow}</Eyebrow>
          <Title>{typeQuestion.question}</Title>
          <div className="mt-6">
            <StepPick
              label={typeQuestion.question}
              value={selected ?? null}
              options={typeQuestion.options.map((o) => ({ key: o.key, label: o.title, ...(o.desc ? { hint: o.desc } : {}) }))}
              onPick={(k) => pickDetail(typeQuestion.id, k)}
            />
          </div>
        </div>
      );
    }
    if (screen === 'specialty') {
      return (
        <div>
          <Title>A few details that make it yours</Title>
          <p className="mt-2 text-ink/55">
            Optional — the more you share, the more personal your plan. Skip anything you’re unsure of.
          </p>
          <SpecialtyFields
            fields={specialtyFields}
            value={specialtyValues}
            onChange={setSpecialtyValues}
            prefilledKeys={prefilledSpecialtyKeys}
            answered={askedElsewhere}
            onChangeAnswered={() => {
              // Back to the one place the name is asked (the celebrant step; its own Change reopens who it's for).
              setStep(Math.max(0, screens.indexOf('honoree')));
            }}
          />
        </div>
      );
    }
    if (isAxis) {
      const axis = activeAxes[axisIndex]!;
      const selected = axes[axis.id];
      return (
        <div>
          <Eyebrow>{axis.eyebrow}</Eyebrow>
          <Title>{axis.question}</Title>
          <div className="mt-6">
            <StepPick
              label={axis.question}
              value={selected ?? null}
              options={axis.options.map((o) => ({ key: o.key, label: o.title, ...(o.desc ? { hint: o.desc } : {}) }))}
              onPick={(k) => pickAxis(axis.id, k)}
            />
          </div>
        </div>
      );
    }
    if (screen === 'reveal') {
      return (
        <div className="text-center">
          <Eyebrow>Your plan</Eyebrow>
          {reveal ? (
            <>
              <Title>{reveal.name}</Title>
              <p className="mx-auto mt-3 max-w-md text-ink/65">{reveal.tagline}</p>
              {finalPlan.labels.length > 0 ? (
                <div className="mx-auto mt-7 max-w-md">
                  <p className="mb-3 text-xs font-medium uppercase tracking-[0.18em] text-ink/70">
                    We’ll line up
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {finalPlan.labels.map((l) => (
                      <span
                        key={l}
                        className="rounded-full border border-ink/12 bg-paper px-3 py-1.5 text-sm text-ink/80"
                      >
                        {l}
                      </span>
                    ))}
                  </div>
                  <p className="mt-5 text-sm text-ink/50">
                    You can add, swap, or remove any of these on your dashboard.
                  </p>
                </div>
              ) : (
                <p className="mt-6 text-sm text-ink/50">
                  {vendorFree
                    ? `We’ll set up your ${label.toLowerCase()} dashboard with a starting look.`
                    : `We’ll line up the right team and a starting look for your ${label.toLowerCase()}.`}
                </p>
              )}
            </>
          ) : (
            <Title>Answer a few more to see your plan.</Title>
          )}
        </div>
      );
    }
    if (screen === 'services' && servicesStepView) {
      return (
        <div>
          <Eyebrow>Your services</Eyebrow>
          <Title>{register === 'solemn' ? 'A place to keep the photos.' : 'Your memories are already being kept.'}</Title>
          <ServicesStep
            className="mt-6"
            view={servicesStepView}
            solemn={register === 'solemn'}
            // interested_services' FIRST reader (spec § 1.3): the persona pack's
            // derived service list orders the two Papic products. Nothing else —
            // both always render, at their real prices.
            interestedServices={planServices}
            aiValue={servicesStepAiValue}
            // 🧭 The needs screen's Suppliers row, live (owner 2026-10-26: Setnayan AI shows only with
            // Suppliers on — `setnayanAiOffered`). No needs screen (engine off) ⇒ no choice made ⇒ on.
            suppliersOn={!engine || setnayanAiOffered(needs)}
            // The picker (owner 2026-08-11). Safe to pass HERE because this
            // flow's commit carries the selection through to a real order —
            // see commitOnboardingEvent. Do not copy these two props to a
            // mount whose commit ignores them.
            selection={servicesSelection}
            onSelectionChange={setServicesStepSelection}
          />
        </div>
      );
    }
    // congrats
    //
    // 🕊️ THE ONLY SCREEN IN THIS FILE WHOSE WORDS ARE ITS OWN — every other one
    // renders copy that comes down from the resolved spec, which is why the
    // solemn register is otherwise a pure data swap. A wake must not be closed
    // with a sparkle and "You're all set", so this screen carries the register's
    // two arms. The celebratory arm is BYTE-IDENTICAL to what shipped and is
    // pinned as a frozen literal by solemn-onboarding.test.ts.
    const solemn = register === 'solemn';
    return (
      <div className="text-center">
        <div className="mb-4 text-5xl" aria-hidden>
          {solemn ? '🕊️' : '✨'}
        </div>
        <Eyebrow>{solemn ? 'Everything is in one place' : 'You’re all set'}</Eyebrow>
        <Title>
          {solemn
            ? displayName.trim()
              ? `“${displayName.trim()}” is arranged.`
              : 'The arrangements are in one place.'
            : `${displayName.trim() ? `“${displayName.trim()}”` : `Your ${label.toLowerCase()}`} is ready.`}
        </Title>
        <p className="mt-4 text-ink/60">
          {solemn
            ? `We’ll open your page${authed ? '' : ' — no account needed to start'}. Take whatever time you need with it.`
            : `We’ll set up your dashboard${authed ? '' : ' — no account needed to start'}.`}
        </p>
        {commitNote}
      </div>
    );
  }

  // 🧭 In the run the last of the three questions makes the event (drawing § Steps 3–5: "Create my event").
  const isLast = run ? step === screens.length - 1 : screen === 'congrats';
  const runStep = run ? otherRunStep(screen) : null;
  const exit = onboardingExit(authed);

  return (
    <main className="flex min-h-screen flex-col bg-page">
      {/* 👣 First-run step record (lib/first-run-steps.ts): the type they picked, then each screen as it is reached —
          a fire-and-forget beacon, signed-in only. */}
      <FirstRunStepSeen step="type_picked" detail={eventType} eventType={eventType} when={authed} />
      <FirstRunStepSeen step="wizard" detail={firstRunScreen(eventType, screen)} eventType={eventType} when={authed} />
      {/* Brand lockup — the Setnayan mark + wordmark, so the non-wedding onboarding
          carries the brand from the first screen (the "brand visible" onboarding rule),
          matching the wedding flow's header. Gold mark + mono champagne wordmark. */}
      {/* The brand line (owner 2026-10-21, "make sure there is Setnayan"): the SHIPPED wordmark — mark + SETNAYAN,
          the same one every first-run screen carries — not a hand-drawn copy of the mark. */}
      <header className="mx-auto flex w-full max-w-xl items-center gap-2 px-5 pb-3 pt-5">
        {/* 🚪 The top-left control (owner 2026-10-26, "doesn't have a cancel"), the same as the
            wedding flow's: ✕ on step 0 leaves for the event-type picker (nothing is created —
            the commit is the final button); ‹ on every later step goes back one. ONE shape in
            ONE slot, so the brand never moves between steps. The bottom Back stays too. */}
        {step === 0 ? (
          <Link
            href={exit.href}
            replace
            aria-label={exit.label}
            data-onboarding-exit=""
            className={TOP_RING}
          >
            <span aria-hidden className={TOP_RING_FACE}>
              <X size={16} strokeWidth={2} />
            </span>
          </Link>
        ) : (
          <button /* button-ok: the step frame's ‹ Back ring in the header (T32 head — first-screen-can-cancel.test.ts) */ type="button" onClick={() => go(-1)} disabled={committing} aria-label="Back" className={TOP_RING}>
            <span aria-hidden className={TOP_RING_FACE}>
              <ChevronLeft size={16} strokeWidth={2} />
            </span>
          </button>
        )}
        <FirstRunBrand color="rgb(var(--color-ink))" size={13} />
      </header>

      {/* progress — in the run the step line below is the one count (drawing: "One counter") */}
      <div className="h-1 w-full bg-ink/5" hidden={run}>
        <div
          className="h-full bg-mulberry transition-all"
          style={{ width: `${Math.round(((step + 1) / screens.length) * 100)}%` }}
        />
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-10">
        {/* "n of N" on every question once the engine runs (the approved phone
            design); the setup cards print their own. */}
        {/* 🧭 The guided first login: "Step 3 of 5" and its bar, in place of "n of N" (`lib/first-run-path.ts`). */}
        {runStep !== null ? (
          <FirstRunStepLine step={runStep} total={OTHER_RUN_TOTAL} className="mb-3" />
        ) : engine && screen !== 'welcome' && screen !== 'congrats' && screen !== 'needs' && !screen.startsWith('setup_') ? (
          <p className="mb-2 font-mono text-xs uppercase tracking-[0.2em] text-ink/70">
            {screens.filter((s) => s !== 'welcome' && s !== 'congrats' && s !== 'needs').indexOf(screen) + 1} of{' '}
            {screens.filter((s) => s !== 'welcome' && s !== 'congrats' && s !== 'needs').length}
          </p>
        ) : null}
        {renderScreen()}
        {run && isLast ? commitNote : null}
      </div>

      {/* nav — absent on "What do you need?", whose button sits under its rows (frame 3) */}
      <div data-glass-row="onboarding-nav" className="sn-glass-row sticky bottom-0" hidden={screen === 'needs'}>
        <div className="mx-auto flex w-full max-w-xl items-center justify-between gap-3 px-5 py-4">
          {/* 🔘 THE ONE BOTTOM BAR (step-bar.tsx, Lane P slice 5): Back + the main verb are the house ActionButton,
              the same bar the wedding draws. Back keeps its slot on step 0 (drawn invisible) so the verb never jumps. */}
          <StepBar
            stepKey={step}
            back={{ onClick: () => go(-1), disabled: step === 0 || committing, hidden: step === 0 }}
            main={
              isLast
                ? {
                    onClick: () => void handleCreate(),
                    // The run's last question is still a question: "Create my event" waits for its answer.
                    disabled: committing || (run && !blockedTerminal && !canContinue),
                    label: blockedTerminal
                      ? 'Go to my dashboard'
                      : committing
                        ? 'Creating…'
                        : run ? 'Create my event' : `Create my ${label.toLowerCase()}`,
                  }
                : { onClick: () => go(1), disabled: !canContinue, label: 'Continue' }
            }
          />
        </div>
      </div>
    </main>
  );
}
