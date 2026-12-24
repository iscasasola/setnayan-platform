'use client';

import { dateMonthsWords } from '@/lib/event-date-options';
import { EVENT_DATE_FLOOR_MESSAGE } from '@/lib/event-date-floor';
import { daysToGoCount } from '@/lib/countdown-target';
import { DateCalendar, M_FULL } from '@/app/onboarding/_shared/date-calendar';

/**
 * /onboarding/wedding — Onboarding shell (Phases 1-3 of 5).
 *
 * PROTOTYPE-DIRECT PORT (owner directive 2026-06-02: "port the prototype's
 * actual CSS/HTML, not a Tailwind rewrite"). This mirrors the locked prototype
 * Onboarding_Wedding_Flow_2026-06-01.html one-for-one: the same .onbw > .phone >
 * .top / .body / .bottom chrome, the same .screen sections with verbatim class
 * names, the same gold SETNAYAN mark + progress bar + Continue CTA. The CSS in
 * ../_styles/onboarding.css IS the prototype CSS, scoped under `.onbw`
 * (onboarding-wedding). NOT `.pba` — that generic scope collided with the
 * Services Plan+Budget accordion's own global `.pba` styles (2026-06-03); each
 * surface now owns a unique root class. When re-porting, scope under `.onbw`.
 *
 * What changed vs the prototype: the imperative JS state machine (screens[] +
 * go()/render() + DOM toggles + buildFaith()/buildPax()/buildBudget()/initCal())
 * is re-wired into React state + localStorage resume. Behaviour is identical:
 *   - .active toggles by step index
 *   - Civil weddings skip the faith screen (index 3)
 *   - faith adapts to kind (single-pick Religious · pick-2 Mixed · note for Civil)
 *   - name screen: live monogram from the couple's names + Frame/Font cyclers
 *   - date screen: 2-mode calendar (specific 1-4 dates within a 90-day cluster ·
 *     flexible window ≤30 days)
 *   - region screen: top-5 + "Somewhere else" expand + 13 more
 *   - pax screen: slider (10-500) + always-on exact box (any number) + tier photo
 *   - budget screen: feel-band chips + a look photo keyed to pax-tier × band
 *   - picker screen: 53 services grouped by the 10 parents + sticky preview +
 *     budget-appropriate auto-highlight (essentials first, scaling with budget)
 *   - style sub-stepper: one focused screen per picked dimension (reception ·
 *     ceremony · catering · photo/video · music · palette) · multi-pick photo
 *     cards · the 100-song picker · faith dietary pre-lock · budget-tiered feel photo
 *
 * Phases 1-3 ship screens 0-10 (welcome…prefs). Captured DATA is lifted into the
 * persisted OnboardingState (ephemeral UI state stays local); no DB write until
 * Phase 4's account-or-skip commit. Route stays noindex + unlinked until Phase 5.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronsRight, Heart, Infinity as InfinityIcon, Minus, Pencil, Plus, RotateCw, Send, ShoppingBag, Sparkles, Trash2, Wallet, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { StepBar } from '@/app/onboarding/_shared/step-bar';
import { PickMenu } from '@/app/dashboard/[eventId]/website/editor/_components/pick-menu';
import { StepPick } from '@/app/onboarding/_shared/step-field';
import { onboardingExit } from '@/app/onboarding/_shared/onboarding-exit';
import '../_styles/onboarding.css';
// Desktop-only editorial canvas around the locked phone frame (owner 2026-06-13).
// Layered ON TOP of the prototype CSS — see onboarding-desktop.css header.
import '../_styles/onboarding-desktop.css';
// Phase-5 cutover: the lazy DB commit + the existing auth server actions reused
// at the account gate (no new auth code — same OAuth/signup the marketing site uses).
import {
  commitOnboardingWedding,
  searchOnboardingReceptionVenues,
  getOnboardingVendorCounts,
  type OnboardingCommitPayload,
  type OnboardingVenueResult,
} from '../actions';
import { ANY_OAUTH_ENABLED, OAuthButtonRow } from '@/app/_components/oauth-button-row';
import { OAuthTermsLine } from '@/app/_components/auth/oauth-terms-line';
import { GoogleAddressDoor } from '@/app/_components/auth/google-address-door';
import { TERMS_FIELD } from '@/lib/terms-agreement';
import { signUp } from '@/app/signup/actions';
import { onboardingDraftFor } from '@/lib/onboarding/draft';
import { TurnstileField } from '@/app/_components/auth/turnstile-field';
import { mintTurnstileToken } from '@/lib/turnstile-client';
import { SubmitButton } from '@/app/_components/submit-button';
import { anonOnboardingEnabled } from '@/lib/anon-onboarding';
import { experienceQuizEnabled } from '@/lib/experience-quiz';
import { onboardingServicesStepEnabled } from '@/lib/onboarding/services-step-flag';
// The customer-facing category words. Imported, never re-typed: this file used
// to carry its own hand-written copy of all ten group names, so the 2026-08-12
// rename had to be applied here a THIRD time or the wizard would have kept
// showing `Documentary` / `Feast` after the marketplace stopped. One source.
import { WEDDING_FOLDER_LABEL } from '@/lib/taxonomy';
import type { ServicesStepView } from '@/lib/onboarding/services-step-data';
import { ServicesStep } from '@/app/onboarding/_shared/services-step';
import {
  EMPTY_SERVICES_SELECTION,
  type ServicesStepSelection,
} from '@/lib/onboarding-services-selection';
import {
  EMPTY_ONBOARDING_STATE,
  ONBOARDING_DRAFT_KEY,
  type OnboardingFaith,
  type OnboardingKind,
  type OnboardingRole,
  type OnboardingState,
} from '../types';
import { FAITH_REGISTRY, FAITH_LABELS } from '@/lib/faith-registry';
import { allRegions } from '@/lib/region-source';
import { cityByKey } from '../_data/wedding-cities';
import { LocationStep } from './location-step';
import type { OnboardingPricing } from './onboarding-pricing';
import { MonoLockup, type MonoDesign } from './mono-lockup';
import { SongBankStep } from './song-bank-step';
import { OnboardingMusic } from './onboarding-music';
import { REFINEMENTS_BY_KEY, REFINEMENTS_DATA, type RefineLeaf, type RefineOption } from '../_data/refinements';
import { EXP_AXES, EXP_DIALS, EXP_PERSONA_BY_KEY, resolvePersona, derivePlanFromPersona, type ExpAxisId, type ExpForWhom } from '../_data/experience-personas';
import { type OnboardingPickChip } from '@/lib/onboarding-refinements';
import { type BudgetBand, BUDGET_BANDS_FALLBACK } from '@/lib/budget-bands-shared';
import { BAND_ROUNDING_PHP, bandRangePhp } from '@/lib/budget-band-money';
import {
  weaveStory,
  masthead as weaveMasthead,
  pullQuote as weavePullQuote,
  timelineHtml as weaveTimeline,
  milestoneRows,
  fmtMomentYear,
  toneLine,
  type StoryTone,
  type WeaveContext,
} from './weave-story';
import { WelcomeMoments } from './welcome-moments';
import { resolvePick } from '../_data/wedding-cities';
import { trackFailure } from '@/lib/telemetry/track-error';
import { SDLoader } from '@/components/sd-loader';
import { countNoun, formatCount } from '@/lib/format-number';
import { moveSelf, seatCouple, seatSelf, takeCouple, type CoupleCarry, type SelfName } from '@/lib/onboarding/couple-handoff';
import { SetupCard, SetupFrame } from '@/app/onboarding/_shared/setup-card';
import { WeddingCard } from './wedding-cards';
import { narrowedByVenues } from '@/lib/onboarding/venue-picks';
import { joinCoupleNames, sanitizeName } from '@/lib/typed-names';
import { PasswordField } from '@/app/_components/password-field';
import { slugify } from '@/lib/slugs';
import { weddingRunStep, WEDDING_RUN_TOTAL } from '@/lib/first-run-path';
import { ceremonyChoiceToState } from '@/lib/onboarding/wedding-cards';
import { ESTIMATE_START, WEDDING_CARD_IDS, WEDDING_QUESTION_SCREENS, WEDDING_SELF_SIDES, weddingEventName, weddingEventNameReady, weddingFlowScreens, weddingNamesReady, type WeddingCardId } from '@/lib/onboarding/wedding-cards';
import {
  setupCardAnswered,
  setupDefaults,
  setupLanding,
  type SetupAnswers,
  type SetupCardId,
  type SetupView,
} from '@/lib/onboarding/setup-answers';
import { formatRecordedAt } from '@/lib/recorded-at';
import { sendFirstRunStep } from '@/app/_components/first-run-beacon';
import { firstRunScreen } from '@/lib/first-run-steps';

/** No setup cards — the stable default, so the sequence memo never churns. */
const NO_SETUP_STEPS: readonly SetupCardId[] = [];

/* ── string-id navigation model (replaces integer-step `step === N` addressing) ──
 * The 17 screens are addressed by a stable string id. The two forks that used to
 * be index arithmetic in go() are now array MEMBERSHIP: buildSequence() drops the
 * faith screen for Civil weddings and the account gate for signed-in users, so
 * state.step is the index into that FILTERED sequence (still a plain number — the
 * persisted draft stays readable). Same 17 screens, same order, same behaviour. */
/* The 6-screen LOVE STAGE is inserted after `name` (the couple has names + a mark to
   show) and before `date` — the website "Our Love Story" beats. love_intro is the skip
   GATE (always shown); the other 5 collection screens drop when the couple taps
   "Add it later" (loveSkipped). COVERT: every id is story-shaped, never editorial/song. */
/* The "Your Dream Team" chapter (4 NEW chrome screens · team_intro / reception_setting /
   team_payoff / aigate) is inserted after `budget`. `find` MOVES earlier — out of its old
   post-`account` slot into the chapter (right after reception_setting), matching the
   prototype's s1search position. The AI-gated team screens follow `aigate`:
   team_basics (4-card pax-style basics carousel) → team_extras (expandable parent→tiles
   browser of the full taxonomy minus the basics) → songs (Song Bank) → mood (feel picker).
   `account` follows the AI screens (prototype order).
   ⚠ ACCOUNT-REPOSITION flagged to owner — see PR-2 ownerFlags.
   PR-3: the interim flat `picker`+`prefs` ids are RETIRED. team_basics/team_extras both call
   the EXISTING pickChip → state.picks stays ONE flat array (Option-A bridge); songs/mood
   re-house the StyleSubStepper's music + palette dimensions (now standalone, still AI-gated).
   PR-4: the two-pass UNIFORM refine engine lands — refine_basic (right after team_basics) +
   refine_extras (right after team_extras) walk the picked leaves that have a REFINEMENTS entry
   ("what kind of X?"). Both are AI-gated; an empty pass is skipped (go() re-entry loop). */
/* Flow order (owner 2026-06-08): the wedding DATE is picked RIGHT AFTER the name +
   monogram, BEFORE the love stage ("choose the wedding date first before the love
   story because the date needs to be picked first") — so the love-story timeline can
   anchor to the real wedding year. The old single `love_met` (which crammed the Spark
   AND the Almost onto one page) is split into `love_spark` + `love_almost` so each page
   is ONE clearly-titled story (owner 2026-06-08 — "set each page to be 1 story"). */
/* Experience-persona reorientation (iteration 0016 · flag-gated · owner 2026-06-21):
   the 5-axis experience quiz (exp_for_whom…exp_effort) + the persona reveal (exp_reveal)
   are inserted RIGHT AFTER budget, BEFORE team_intro (which is the venue intro). When
   NEXT_PUBLIC_EXPERIENCE_QUIZ_ENABLED is ON, buildSequence drops the legacy picker chain
   (aigate + team_basics/refine_basic/team_extras/refine_extras + songs/mood) and the
   persona DERIVES picks/refinements/feel/services on the reveal. When OFF, the exp_*
   screens are filtered out and the flow is byte-identical to today. Order: the couple
   designs the EXPERIENCE first, then locks the venue (team_intro → reception_setting → find). */
/* `services_step` (the Papic + Setnayan AI cards, flag-gated · 2026-07-29) sits
   immediately BEFORE `congrats`. It is NOT a paywall screen and is deliberately
   not added to PAYWALL_SCREENS: it takes no money and adds nothing to a cart —
   it is the first time this funnel tells a couple that Papic exists at all. The
   2026-06-21 "no paywall in onboarding" lock is untouched; `plan`/`services`/
   `summary` stay filtered out exactly as before. */
const FLOW_IDS = ['welcome','role','kind','faith','name','date','love_intro','love_spark','love_almost','love_proposal','love_milestones','love_tone','love_preview','alaala_promise','region','pax','budget','exp_for_whom','exp_feel','exp_energy','exp_roots','exp_effort','exp_help','exp_source','exp_reveal','team_intro','reception_setting','find','team_payoff','aigate','team_basics','refine_basic','team_extras','refine_extras','songs','mood','account','setup_where','setup_photo','setup_look','setup_guests','setup_more','w_names','w_eventname','w_kind','w_area','w_pax','w_budget','w_colours','services_step','congrats','plan','services','summary'] as const;
type ScreenId = typeof FLOW_IDS[number];
/* The love collection screens dropped when the couple skips the stage (love_intro,
   the gate, always stays). */
const LOVE_SKIPPABLE: ReadonlySet<ScreenId> = new Set(['love_spark','love_almost','love_proposal','love_milestones','love_tone','love_preview']);
/* Dream Team AI-gated screens — shown only when the couple opts into AI matching on
   `aigate` (state.ai === true). team_basics (the 4 essentials) + team_extras (the full
   taxonomy browser) capture state.picks; songs + mood re-house the music + feel
   dimensions that the retired StyleSubStepper used to own (they were AI-gated as part of
   prefs, so they stay AI-gated here). PR-4: refine_basic/refine_extras (the two-pass "what
   kind of X?" engine) are present too — both AI-gated, so AI=No (or undecided) skips straight
   past all six to account → congrats. */
const TEAM_AI_ONLY: ReadonlySet<ScreenId> = new Set(['team_basics','refine_basic','team_extras','refine_extras','songs','mood']);
/* `songs` shows only when the couple picked a live-music maker (owner 2026-06-09 — "only
   show when Band/Orchestra/Wedding Singer is picked"); `mood` shows only when they picked a
   Stylist/Decorator (mood IS that refinement now). Both still ride the AI gate above; picks
   are known by these screens (they follow team_basics/team_extras in the flow). */
const SONG_PICK_CATS: ReadonlySet<string> = new Set(['live_band', 'orchestra', 'wedding_singer']);
// Anon-draft onboarding (flag-gated · 2026-06-20): when ON, NOBODY hits the
// mid-flow account wall — account-less visitors finish and the commit action
// mints a Supabase anonymous session, dropping them in the dashboard with a
// "secure your plan" nudge instead of a signup gate. Module-level so every
// buildSequence call site reads the same value. NEXT_PUBLIC_* → inlined at build.
const ANON_DRAFT_ENABLED = anonOnboardingEnabled();
// Experience-persona reorientation (0016 · flag-gated · owner 2026-06-21). ON → the
// exp_* experience quiz + reveal run and the legacy manual-picker chain is dropped (the
// persona DERIVES the plan); OFF → exp_* are filtered out and the flow is byte-identical
// to today. Module-level so every buildSequence call site reads the same value.
const EXPERIENCE_QUIZ_ENABLED = experienceQuizEnabled();
const EXP_SCREENS: ReadonlySet<ScreenId> = new Set(['exp_for_whom', 'exp_feel', 'exp_energy', 'exp_roots', 'exp_effort', 'exp_help', 'exp_source', 'exp_reveal']);
// The manual "dream team" picker chain the experience quiz REPLACES when the flag is on
// (the persona derives picks/refinements/feel/services instead of the couple hand-picking
// 53 tiles + per-leaf refinements + music + palette).
const LEGACY_PICKER_SCREENS: ReadonlySet<ScreenId> = new Set(['aigate', 'team_basics', 'refine_basic', 'team_extras', 'refine_extras', 'songs', 'mood']);
// Paywall tail dropped from onboarding when the flag is ON (owner 2026-06-21 "no paywall in
// onboarding"): the Setnayan AI upsell (`plan`), the bundle offer, the à-la-carte services
// carousel + the purchase summary all move to the dashboard. Onboarding then ends FREE on
// `congrats` (the dashboard-bloom reveal) → "Go to my dashboard". The persona's derived
// services are still STORED (style_preferences.interested_services) for the dashboard to
// surface — they're just not sold here.
const PAYWALL_SCREENS: ReadonlySet<ScreenId> = new Set(['plan', 'services', 'summary']);
// The services step (Papic + Setnayan AI cards). Module-level so every
// buildSequence call site reads the same value, exactly like the flags above.
// OFF (default) → the id is filtered out of FLOW_IDS and the wedding flow is
// byte-identical to today: same screens, same indices, same progress fractions.
const SERVICES_STEP_ENABLED = onboardingServicesStepEnabled();
// Screens filtered OUT of the flow. REVERSIBLE — empty this set to restore every screen.
//   • Owner 2026-06-22: pure no-input interstitials removed to run question→question —
//     welcome · alaala_promise · team_intro · team_payoff · exp_reveal.
//   • Owner 2026-07-12: the LOVE-STORY arc is RESTORED (it was removed 2026-06-22). It feeds the
//     richer Event Brief (the taste/story signals behind the now-free budget/faith matching) plus
//     the website editorial + the Pakanta song. It stays OPT-IN — `love_intro` is the "tell it /
//     add it later" fork and its 5 questions are LOVE_SKIPPABLE — so it never forces a longer flow
//     ("easier, not more complex").
// The persona derive that used to run on `exp_reveal` now fires when the 5 quiz answers complete
// (see the derive effect). JSX sections stay in place (just never become active).
const REMOVED_SCREENS: ReadonlySet<ScreenId> = new Set([
  'welcome', 'alaala_promise', 'team_intro', 'team_payoff', 'exp_reveal',
]);
/* 🔒 THE APP STORE / PLAY STORE SHELL SELLS NOTHING (guideline 3.1.1; lib/store-shell.ts).
   `storeShell` drops every screen that prices or sells a paid feature — the paywall tail
   AND the services step's Papic / Setnayan AI cards — whatever the flags say. The page
   resolves it server-side (`isStoreShellRequest`) and passes it down; every call site below
   passes the same prop, so resume and the progress bar count the same screens. */
const STORE_SHELL_DROPPED_SCREENS: ReadonlySet<ScreenId> = new Set(['plan', 'services', 'summary', 'services_step']);
function buildSequence(kind: OnboardingState['kind'], authed: boolean, loveSkipped: boolean, ai: boolean | null, picks: string[], setupSteps: readonly string[], storeShell: boolean): ScreenId[] {
  // 🧭 THE APPROVED WEDDING ONBOARDING (owner 2026-10-01). Once the seed admits
  // weddings to the engine (`setupSteps` non-empty) the flow is the approved
  // cards, in the approved order — `weddingFlowScreens`, one list. Not admitted
  // → the legacy sequence below, byte-identical to yesterday.
  if (setupSteps.length > 0) {
    const screens = weddingFlowScreens({
      engineCards: setupSteps,
      skipAccount: authed || ANON_DRAFT_ENABLED,
      services: SERVICES_STEP_ENABLED && !storeShell,
    });
    return screens as ScreenId[];
  }
  const hasMusician = picks.some((p) => SONG_PICK_CATS.has(p));
  const hasStylist = picks.includes('stylist');
  return FLOW_IDS.filter((id) =>
    !REMOVED_SCREENS.has(id) &&                     // owner 2026-06-22 — info-only steps + love-story arc removed for now
    !(storeShell && STORE_SHELL_DROPPED_SCREENS.has(id)) && // the store shell never shows a price or a buy (see above)
    !(id === 'faith' && kind === 'civil') &&        // Civil skips the faith screen
    !(EXP_SCREENS.has(id) && !EXPERIENCE_QUIZ_ENABLED) &&         // exp_* experience quiz only when the flag is ON
    !(EXPERIENCE_QUIZ_ENABLED && LEGACY_PICKER_SCREENS.has(id)) && // flag ON drops the manual picker chain (the persona derives it)
    !(EXPERIENCE_QUIZ_ENABLED && PAYWALL_SCREENS.has(id)) &&       // flag ON drops the in-onboarding paywall tail (moves to the dashboard)
    !(id === 'services_step' && !SERVICES_STEP_ENABLED) &&         // the Papic + Setnayan AI cards, dark until the owner flips the flag
    !(id === 'account' && (authed || ANON_DRAFT_ENABLED)) &&  // signed-in users — and, with anon-draft on, everyone — skip the account gate
    !(loveSkipped && LOVE_SKIPPABLE.has(id)) &&     // "Add it later" drops the 5 love collection screens
    !(ai !== true && TEAM_AI_ONLY.has(id)) &&       // team_basics/team_extras/songs/mood only when the couple opted into AI matching (aigate=Yes)
    !(id === 'songs' && !hasMusician) &&            // songs only when a Band / Orchestra / Wedding Singer is picked
    !(id === 'mood' && !hasStylist) &&              // mood (= the stylist refinement) only when Stylist/Decorator is picked
    !(id.startsWith('setup_') && !setupSteps.includes(id)) // 🎟 the setup cards (G1) only as the profile resolves them — none until the seed admits weddings
  );
}

/* Primary-button label per screen (prototype nextLabel[]). 'plan' flips to
 * "Continue to checkout" once the bundle is added. `mood` (the last AI screen) carries the
 * "Looks good" flourish the retired prefs sub-stepper used to supply on its final screen. */
const NEXT_LABEL_BY_ID: Record<ScreenId, string> = {
  welcome:'Build my free plan', role:'Continue', kind:'Continue', faith:'Continue', name:'Continue',
  // Love stage: love_intro + love_preview carry their OWN in-screen buttons (no chrome CTA);
  // the three middle collection screens advance with "Continue", love_tone leads to the reveal.
  love_intro:'Continue', love_spark:'Continue', love_almost:'Continue', love_proposal:'Continue', love_milestones:'Continue',
  love_tone:'See our story', love_preview:'This is us',
  date:'Continue', region:'Continue', pax:'Continue', budget:'Continue',
  // alaala_promise: a brand moment after the love story (names the pillar +
  // states the guardrail); chrome Continue advances, canContinue defaults true.
  alaala_promise:'Continue',
  account:'Create account', find:'Continue', congrats:'Continue', plan:'Continue',
  // The services step informs; it never asks for money — so its CTA is a plain
  // acknowledgement, not "Add" or "Continue to checkout".
  services_step:'Continue — guest photos are on',
  services:'Review my picks', summary:'Done',
  // Dream Team chapter. aigate carries its OWN two in-screen CTAs (chrome CTA hidden
  // via AIGATE_NOCTA) — its key is required only to satisfy the exhaustive Record.
  team_intro:'Continue', reception_setting:'Continue', team_payoff:'Continue', aigate:'Continue',
  // AI-gated team screens (PR-3). mood is terminal of the AI fork → "Looks good".
  team_basics:'Continue', team_extras:'Continue', songs:'Continue', mood:'Looks good',
  // PR-4 refine passes — these keys exist only to satisfy the exhaustive Record; the
  // CHROME CTA label for a refine screen is computed dynamically ("Next service" mid-queue,
  // "Continue" on the last leaf) in the `nextLabel` derivation, never read from here.
  refine_basic:'Continue', refine_extras:'Continue',
  // Experience-persona quiz (0016 · flag-gated). Each axis advances with Continue;
  // exp_effort leads into the reveal; exp_reveal continues on to reception_setting.
  exp_for_whom:'Continue', exp_feel:'Continue', exp_energy:'Continue', exp_roots:'Continue', exp_effort:'Continue',
  exp_help:'Continue', exp_source:'Continue', exp_reveal:'Continue',
  // 🎟 The setup cards (G1) — the shared SetupCard, advanced by the chrome Continue.
  setup_where:'Continue', setup_photo:'Continue', setup_look:'Continue', setup_guests:'Continue', setup_more:'Continue',
  // 🧭 The approved wedding cards (lib/onboarding/wedding-cards.ts).
  w_names:'Continue', w_eventname:'Continue', w_kind:'Continue', w_area:'Continue', w_pax:'Continue', w_budget:'Continue', w_colours:'Continue',
};
/* Which screens show a Skip button. Skippable: team_extras · songs · mood · find · the
   à-la-carte services review — they sort/refine, never gate. The love collection screens
   (met/proposal/milestones/tone) are all optional → Skip advances. Everything that drives
   matching is required: role/kind/faith/name/date/region/pax/budget/team_basics. (owner
   2026-06-05 — removed Skip from faith · date · pax · budget; Continue already gates each.)
   team_basics is NOT skippable — it seeds state.picks (a Yes-to-AI couple always picks ≥1
   essential). songs/mood sort matches the way the retired prefs sub-stepper did, so they
   stay Skip-able. */
const CAN_SKIP_BY_ID: Partial<Record<ScreenId, boolean>> = {
  love_spark:true, love_almost:true, love_proposal:true, love_milestones:true, love_tone:true,
  team_extras:true, songs:true, mood:true, find:true, services:true,
};
/* The love gate + reveal carry their OWN button rows (a primary CTA + a ghost) — the chrome
   Continue is hidden for these, the same way the account gate + summary are (data-nocta). */
const LOVE_NOCTA: ReadonlySet<ScreenId> = new Set(['love_intro','love_preview']);
/* The AI gate carries its OWN two in-screen CTAs (Yes / No thanks) — the chrome Continue
   is hidden for it, the same data-nocta pattern as the love gate + account + summary. */
const AIGATE_NOCTA: ReadonlySet<ScreenId> = new Set(['aigate']);

const ASSET = (name: string) => `/onboarding/${name}.webp`;
/* picker per-service photo + prefs photo + bundle thumbnail subdirs (mirror the pax/budget/mono pattern). */
const PICKER_ASSET = (key: string) => `/onboarding/picker/${key}.webp`;
const PREFS_ASSET = (key: string) => `/onboarding/prefs/${key}.webp`;
const BUNDLE_ASSET = (key: string) => `/onboarding/bundle/${key}.webp`;

/* Kind → hero photo + caption (prototype setKindPhoto). */
const KIND_PHOTO: Record<OnboardingKind, { img: string; cap: string }> = {
  religious: { img: 'wed_catholic', cap: 'A faith ceremony' },
  civil: { img: 'wed_civil', cap: 'A city-hall ceremony' },
  mixed: { img: 'wed_mixed', cap: 'A blended event' },
};

/* Faith → hero photo + caption (prototype setFaithPhoto, religious mode).
   Derived from lib/faith-registry — the single faith source (2026-06-12);
   new faiths reuse the closest existing scene asset until per-faith imagery
   is produced. */
const FAITH_PHOTO: Record<OnboardingFaith, { img: string; cap: string }> =
  Object.fromEntries(
    FAITH_REGISTRY.map((e) => [e.key, { img: e.photoImg, cap: e.photoCap }]),
  ) as Record<OnboardingFaith, { img: string; cap: string }>;

const ROLE_OPTIONS: { value: OnboardingRole; title: string; desc: string }[] = [
  // The couple's two rows are the names card's "Which one is you?" rows — one set of words.
  ...WEDDING_SELF_SIDES.map((o) => ({ value: o.key, title: o.label, desc: o.hint })),
  { value: 'helper', title: 'Someone helping', desc: 'A parent, planner, or part of the entourage.' },
];

const KIND_OPTIONS: { value: OnboardingKind; title: string; desc: string }[] = [
  { value: 'religious', title: 'Religious', desc: 'One faith — church, mosque, chapel, or temple.' },
  { value: 'civil', title: 'Civil', desc: 'A judge or registrar officiates.' },
  { value: 'mixed', title: 'Mixed', desc: 'Two faith traditions — an interfaith wedding (e.g. Catholic & Muslim).' },
];

/* Reception "setting" pref key (screen-10 multi-pick) → friendly label for the
 * find-vendor heading (step 12). Mirrors actions.ts RECEPTION_TO_VENUE_SETTING. */
const RECEPTION_SETTING_LABEL: Record<string, string> = {
  setting_ballroom: 'Hotel ballroom',
  setting_events_place: 'Events-place',
  setting_heritage: 'Heritage',
  setting_restaurant: 'Restaurant',
  setting_garden: 'Garden',
  setting_beach: 'Beach',
  setting_resort: 'Resort',
};

// Derived from lib/faith-registry (the single faith source, 2026-06-12) —
// registry order = chip order. `defaultSoon` is only the offline/error
// fallback: the live answer comes from `wedding_type_launch_status` (read at
// mount, filtered at render), so the owner flips faiths live in
// /admin/wedding-types without a code change.
const FAITH_CHIPS: { value: OnboardingFaith; label: string; soon: boolean }[] =
  FAITH_REGISTRY.map((e) => ({ value: e.key, label: e.label, soon: e.defaultSoon }));

/* ── monogram designs (owner 2026-06-05 — kept 3 live-typography lockups: bar · duo ·
   infinity. Dropped #2 (script) + #4 (framed) for now; more designs to come. MonoLockup
   (./mono-lockup) still renders all five styles by its .lk-* class from the couple's real
   initials + first names — these three are pure typography (no image frame), so the mark
   stays crisp at any size. "Generate another design" cycles these; commit still derives
   monogram_frame/font_key. */
const MONO_DESIGNS: MonoDesign[] = [
  { style: 'bar', font: 'cormorant' },                  // serif caps | & | caps + names
  { style: 'duo', font: 'playfair' },                   // serif caps, close / overlapping
  { style: 'infinity', font: 'cormorant' },             // two caps linked by a gold ∞
];

/* ── pax tier photos (prototype PAXTIERS) ── */
const PAXTIERS = [
  { max: 25, t: 't1', tag: 'Intimate · civil', line: 'Just you and your closest few — an unhurried, personal day.' },
  { max: 80, t: 't2', tag: 'Warm & intimate', line: 'Family and close friends, in a room where you can greet everyone.' },
  { max: 200, t: 't3', tag: 'The classic size', line: 'The most-loved Filipino wedding — full, lively, complete.' },
  { max: 400, t: 't4', tag: 'Grand', line: 'Extended family and the whole barkada — a big, joyful day.' },
  { max: 1e9, t: 't5', tag: 'A grand fiesta', line: 'A community-scale event — the whole town, it feels like.' },
];
const paxTierFor = (n: number) => PAXTIERS.find((x) => n <= x.max) ?? PAXTIERS[PAXTIERS.length - 1]!;

/* ── budget feel-band ladder (prototype buildBudget B{} + budgetTier) ──
   The BUDGET_BANDS literal moved to a DB-backed prop (owner 2026-06-19): the bands
   now come from budget_band_config via getBudgetBands(), DB-first with
   BUDGET_BANDS_FALLBACK as the in-code fallback. Because the band ladder is no
   longer a module-level const, the helpers that read it (PRICED_BANDS,
   budgetFloor, budgetCeiling, nearestBand, effectiveBudgetPesos) are derived
   INSIDE the component from the `budgetBands` prop — see OnboardingShell. */
const budgetTierBand = (band: string) =>
  band === 'essentials' || band === 'simple' ? 'lean' : band === 'premium' || band === 'luxury' || band === 'no_limit' ? 'lavish' : 'mid';

/* ── budget AMOUNT math (owner 2026-06-02: text box + line picker + min-floor + max-of-range) ──
   Per-head median × pax, ±20%, rounded to the nearest ₱50k. These are pure (no band
   array dependency), so they stay module-scope; the band-aware helpers live in-component. */
/* The band range the couple reads under the pills. The arithmetic moved to
   lib/budget-band-money (ONE home — create-event derives a budget from the same
   ladder and used to do it with its own copy); these two stay as the local
   names the ~10 call sites below already use, and produce byte-identical
   figures — the fallbacks reproduce the OLD degenerate answers exactly (an
   unusable band/pax pair used to round to lo ₱0 and hi ₱0 + one ₱50k step), so
   this is a refactor with no behaviour in it. Every real caller is already
   guarded by `budgetSet` / `no_limit` / the PRICED_BANDS filter. */
const bandLo = (med: number, pax: number) => bandRangePhp(med, pax)?.lowPhp ?? 0;
const bandHi = (med: number, pax: number) =>
  bandRangePhp(med, pax)?.highPhp ?? BAND_ROUNDING_PHP;
const fmtPeso = (n: number) =>
  n >= 1e6 ? `₱${(n / 1e6).toFixed(2).replace(/\.?0+$/, '')}M` : `₱${Math.round(n / 1000)}K`;

/* ── region labels (recap) — region key → display label for the screen-13 recap.
   Now sourced from the CANONICAL region source (lib/region-source) instead of a
   hand-maintained literal: built once from allRegions() keyed by canonical slug,
   so the recap label always matches the picker + validator vocabulary. Reads the
   static fallback table when the DB is empty (this cycle), so it's identical to
   the prior literal. The three lookup sites below (REGLABEL[rk] ?? …) are
   unchanged — this stays an indexable Record<string,string>. ── */
const REGLABEL: Record<string, string> = Object.fromEntries(
  allRegions().map((r) => [r.slug, r.display_label]),
);
/* Region picker (REGNUG / REGION_TOP / REGION_MORE) retired 2026-06-04 — replaced by the
   Top-30 location step (location-step.tsx). REGLABEL above is kept for the recap label. */

/* ════════════ PHASE 3 — picker (screen 9) + style sub-stepper (screen 10) ════════════ */

/* ── "What would you love?" picker — 53 services grouped by the 10 taxonomy parents (prototype lines 780-830). Rows = chip rows (solo or pair). `s` = default-selected. ── */
type PickChip = { cat: string; label: string; photoUrl?: string | null };
type PickGroup = { label: string; rows: PickChip[][] };
const PICK_GROUPS_FALLBACK: PickGroup[] = [
  { label: WEDDING_FOLDER_LABEL.venue, rows: [[{ cat: 'reception', label: 'Reception venue' }, { cat: 'ceremony', label: 'Ceremony venue' }]] },
  { label: WEDDING_FOLDER_LABEL.planning, rows: [[{ cat: 'coordinator', label: 'Coordinator / planner' }]] },
  { label: WEDDING_FOLDER_LABEL.feast, rows: [[{ cat: 'catering', label: 'Catering' }], [{ cat: 'cake', label: 'Cake' }, { cat: 'stations', label: 'Food stations' }]] },
  { label: WEDDING_FOLDER_LABEL.design, rows: [[{ cat: 'stylist', label: 'Stylist / decorator' }], [{ cat: 'lights_sound', label: 'Lights & sounds' }, { cat: 'florist', label: 'Florist' }], [{ cat: 'dance_floor', label: 'Dance floor' }, { cat: 'led_wall', label: 'LED wall' }], [{ cat: 'fireworks', label: 'Fireworks' }, { cat: 'outdoor', label: 'Outdoor setup' }]] },
  { label: WEDDING_FOLDER_LABEL.program, rows: [[{ cat: 'host_mc', label: 'Host / MC' }], [{ cat: 'live_band', label: 'Live band' }, { cat: 'orchestra', label: 'Orchestra' }], [{ cat: 'choir', label: 'Choir' }, { cat: 'wedding_singer', label: 'Wedding singer' }], [{ cat: 'dj', label: 'DJ' }, { cat: 'choreographer', label: 'Choreographer' }], [{ cat: 'performers', label: 'Performers' }]] },
  { label: WEDDING_FOLDER_LABEL.documentary, rows: [[{ cat: 'photo_video', label: 'Photo & Video' }], [{ cat: 'livestream', label: 'Livestream' }, { cat: 'editorial', label: 'Editorial feature' }]] },
  { label: WEDDING_FOLDER_LABEL.look, rows: [[{ cat: 'bride_attire', label: "Bride's attire" }], [{ cat: 'groom_attire', label: "Groom's attire" }, { cat: 'grooming', label: 'Grooming' }], [{ cat: 'hmua', label: 'Hair & makeup' }, { cat: 'wellness', label: 'Wellness & fitness' }], [{ cat: 'filipiniana', label: 'Filipiniana & Barong' }], [{ cat: 'women_attire', label: "Women's attire" }, { cat: 'men_attire', label: "Men's attire" }], [{ cat: 'jewelry', label: 'Jewellery & accessories' }]] },
  { label: WEDDING_FOLDER_LABEL.booths, rows: [[{ cat: 'photo_booth', label: 'Photo booth' }], [{ cat: 'coffee', label: 'Coffee / espresso' }, { cat: 'mocktail', label: 'Mocktail bar' }], [{ cat: 'mobile_bar', label: 'Mobile bar' }, { cat: 'dessert', label: 'Dessert' }], [{ cat: 'food_cart', label: 'Food cart' }, { cat: 'food_truck', label: 'Food truck' }], [{ cat: 'massage_chair', label: 'Massage chair' }, { cat: 'nail_bar', label: 'Mini nail bar' }], [{ cat: 'caricature', label: 'Calligraphy / Caricature / Live Art' }, { cat: 'tarot', label: 'Tarot / astrology' }], [{ cat: 'perfume_bar', label: 'Perfume bar' }, { cat: 'arcade', label: 'Arcade / games' }], [{ cat: 'henna', label: 'Henna / tattoo' }, { cat: 'engraving', label: 'Engraving / embroidery' }]] },
  { label: WEDDING_FOLDER_LABEL.prints, rows: [[{ cat: 'printing', label: 'Printing' }, { cat: 'souvenirs', label: 'Souvenirs / giveaways' }]] },
  { label: WEDDING_FOLDER_LABEL.transport, rows: [[{ cat: 'bridal_car', label: 'Bridal car' }], [{ cat: 'guest_shuttle', label: 'Guest shuttle' }, { cat: 'escort', label: 'Escort' }]] },
];
/* Dream Team chapter (PR-3) — the 4 ESSENTIAL services rendered on `team_basics`, in the
   canonical BASIC order (ceremony → catering → coordinator → photo_video; owner ISSUE-1).
   These are PRODUCTION PICK_GROUPS keys (NOT the prototype's `ceremony_venue`) so
   CATEGORY_MAP + the auto-inquire loop keep resolving. `team_extras` renders every other
   PICK_GROUPS leaf EXCEPT these AND except `reception` (captured on reception_setting).
   BRIDGE: basics vs extras is a RENDER-TIME partition of ONE flat state.picks — both
   screens call the same pickChip(cat); there is no basicPicks/enhancePicks. */
const BASIC_CATS = ['ceremony', 'catering', 'coordinator', 'photo_video'] as const;
const BASIC_SET = new Set<string>(BASIC_CATS);
const PICK_INFO: Record<string, { d: string }> = {
  reception: { d: 'Where your event happens — the dinner, the program, and the dancing.' },
  ceremony: { d: 'Where you exchange vows — church, mosque, temple, garden, or civil hall.' },
  coordinator: { d: 'Runs your timeline and suppliers so you can just enjoy the day.' },
  catering: { d: 'Food and service for your guests — buffet, plated, or family-style.' },
  cake: { d: 'Your wedding cake and dessert centerpiece.' },
  stations: { d: 'Live food stations — carving, pasta, lechon, and more.' },
  stylist: { d: 'Designs and styles the whole look — venue, stage, and tables.' },
  florist: { d: 'Bouquets, centerpieces, and floral styling throughout.' },
  lights_sound: { d: 'Lighting design and the sound system for the day.' },
  dance_floor: { d: 'A proper dance floor for the first dance and the party.' },
  outdoor: { d: 'Tents, draping, and setup for an outdoor event.' },
  fireworks: { d: 'A fireworks or pyro send-off for the big moment.' },
  led_wall: { d: 'An LED video wall for visuals, the live feed, and your monogram.' },
  live_band: { d: 'A live band to play your reception.' },
  choir: { d: 'A choir for your ceremony.' },
  orchestra: { d: 'A string ensemble or orchestra for an elegant ceremony.' },
  wedding_singer: { d: 'A soloist for your processional and special moments.' },
  dj: { d: 'A DJ to keep the party going all night.' },
  choreographer: { d: 'Choreographs your first dance or entourage number.' },
  performers: { d: 'Special performers — cultural acts, dancers, or a surprise.' },
  host_mc: { d: 'A host or emcee to run your reception program.' },
  photo_video: { d: 'Photo and video teams to capture the whole day.' },
  editorial: { d: 'A styled editorial feature of your wedding.' },
  livestream: { d: 'Livestream the ceremony for guests who cannot be there.' },
  bride_attire: { d: 'The bride’s gown — bought, made, or rented.' },
  groom_attire: { d: 'The groom’s suit or formalwear.' },
  women_attire: { d: 'Gowns for your bridesmaids and women’s entourage.' },
  men_attire: { d: 'Suits for your groomsmen and men’s entourage.' },
  filipiniana: { d: 'Filipiniana gowns and Barong Tagalog for a heritage look.' },
  hmua: { d: 'Hair and makeup for the bride and the entourage.' },
  grooming: { d: 'Grooming for the groom and the men.' },
  wellness: { d: 'Skin, fitness, and wellness prep before the day.' },
  jewelry: { d: 'Rings, veil, and the finishing accessories.' },
  photo_booth: { d: 'A photo booth for instant guest keepsakes.' },
  mobile_bar: { d: 'A mobile bar serving cocktails and drinks.' },
  coffee: { d: 'A coffee and espresso cart for your guests.' },
  mocktail: { d: 'A mocktail bar — alcohol-free, all the fun.' },
  food_truck: { d: 'A food truck for a fun late-night bite.' },
  dessert: { d: 'A dessert cart or a sweets table.' },
  food_cart: { d: 'A classic Filipino food cart — fishball, ice cream, and more.' },
  massage_chair: { d: 'Massage chairs to pamper your guests.' },
  perfume_bar: { d: 'A perfume bar — guests blend a scent to take home.' },
  arcade: { d: 'Arcade and games to keep the crowd entertained.' },
  henna: { d: 'A henna or temporary-tattoo station.' },
  nail_bar: { d: 'A mini nail bar for quick pampering.' },
  tarot: { d: 'Tarot, astrology, or palm reading — just for fun.' },
  caricature: { d: 'A live caricature or calligraphy artist.' },
  engraving: { d: 'On-the-spot engraving or embroidery favors.' },
  printing: { d: 'Invitations, signage, and printed pieces.' },
  souvenirs: { d: 'Giveaways and souvenirs for your guests.' },
  bridal_car: { d: 'The bridal car for your grand entrance and exit.' },
  guest_shuttle: { d: 'Shuttles to bring your guests to the venue.' },
  escort: { d: 'A security or motorcade escort for the convoy.' },
};
/* ── feel/palette data (prototype FEELS) — re-housed into the standalone `mood` screen
   (PR-3) after the StyleSubStepper was retired. Still read by buildCommitPayload
   (moodFeelKey + basicMoodboard) + the congrats recap. ── */
const FEELS: Record<string, string[] | null> = {
  timeless: ['#f3ece0', '#e8d6b8', '#c5a059', '#8a6d3b', '#ffffff'],
  modern: ['#ffffff', '#1e2229', '#cfd3d6', '#3a5746', '#9aa0a6'],
  boho: ['#c98a5e', '#9c6b4f', '#d9b8a0', '#8a9a6b', '#e6d6c0'],
  rustic: ['#8a9a6b', '#b5a285', '#d9cbb0', '#6b7a8a', '#efe7d6'],
  glam: ['#7a1f2b', '#c5a059', '#1e2229', '#d9b8bd', '#f3ece0'],
  royalty: ['#3a5746', '#c5a059', '#5c2542', '#1e2540', '#e8d6b8'],
  filipiniana: ['#e8d6b8', '#c5a059', '#7a1f2b', '#3a5746', '#ffffff'],
  others: null,
};
const FEELLBL: Record<string, string> = { timeless: 'Timeless', modern: 'Modern', boho: 'Boho', rustic: 'Rustic', glam: 'Glam', royalty: 'Royalty', filipiniana: 'Filipiniana', others: 'Others' };
/* mood `stylist` refinement option → existing palette feel (owner 2026-06-09 — "keep the
   palette, mapped per stylist style"). The stylist option keys (=== labels, from the DB
   `stylist` leaf) map onto the FEELS palettes + feel_*_<tier> photos so the swatch reveal +
   the commit's moodFeelKey/basic_moodboard are unchanged. `Themed` → 'others' (no fixed palette).
   An unmapped (admin-added) style falls back to the timeless palette so it never breaks. */
const STYLE_TO_FEEL: Record<string, string> = {
  'Modern minimalist': 'modern',
  'Traditional classic': 'timeless',
  'Rustic / industrial': 'rustic',
  Bohemian: 'boho',
  'Luxe glamour': 'glam',
  'Garden / organic': 'boho',
  Themed: 'others',
};
const feelForStyle = (styleKey: string): string => STYLE_TO_FEEL[styleKey] ?? 'timeless';
/* photo-card option sets: [emoji, label, prefs-photo-key] */
const RECEPTION_SETTINGS: [string, string, string][] = [['✨', 'Hotel ballroom', 'setting_ballroom'], ['🎪', 'Events place', 'setting_events_place'], ['🏛️', 'Heritage', 'setting_heritage'], ['🍽️', 'Restaurant', 'setting_restaurant'], ['🌿', 'Garden', 'setting_garden'], ['🏖️', 'Beach', 'setting_beach'], ['🌴', 'Resort / destination', 'setting_resort']];
// Ceremony venue options are FAITH-ADAPTIVE — Setnayan caters every tradition,
// not just church weddings. Each picked faith contributes its house of worship
// (deduped); the universal settings always follow. Civil / no-faith couples get
// the universal set only. (owner-directed 2026-06-03 "cater all religious weddings".)
const WORSHIP_OPT: Partial<Record<OnboardingFaith, [string, string, string]>> = {
  catholic: ['⛪', 'Church', 'ceremony_church'],
  christian: ['⛪', 'Church', 'ceremony_church'],
  inc: ['⛪', 'Chapel', 'ceremony_church'],
  muslim: ['🕌', 'Mosque', 'ceremony_mosque'],
  chinese: ['🛕', 'Temple', 'ceremony_temple'],
  jewish: ['🕍', 'Synagogue', 'ceremony_synagogue'],
  born_again: ['⛪', 'Church', 'ceremony_church'],
  // cultural: indigenous Filipino ceremonies are outdoor / ancestral — no single
  //   house of worship; the universal options below cover them.
};
const UNIVERSAL_CEREMONY_OPTS: [string, string, string][] = [
  ['🌿', 'Garden', 'ceremony_garden'],
  ['🏖️', 'Beach', 'ceremony_beach'],
  ['🏛️', 'Civil registrar', 'ceremony_civil'],
  ['🎪', 'Same as reception', 'ceremony_same_reception'],
];
function ceremonyOptsFor(faith: OnboardingFaith[]): [string, string, string][] {
  const worship: [string, string, string][] = [];
  const seen = new Set<string>();
  for (const f of faith) {
    const w = WORSHIP_OPT[f];
    if (w && !seen.has(w[2])) {
      seen.add(w[2]);
      worship.push(w);
    }
  }
  return [...worship, ...UNIVERSAL_CEREMONY_OPTS];
}
const CUISINE_OPTS: [string, string, string][] = [['🍲', 'Filipino', 'cuisine_filipino'], ['🥢', 'Asian', 'cuisine_asian'], ['🌍', 'International', 'cuisine_international'], ['🥘', 'Spanish', 'cuisine_spanish'], ['🍝', 'Italian', 'cuisine_italian'], ['✨', 'Fusion', 'cuisine_fusion']];
const SERVICE_STYLES = ['Plated', 'Buffet', 'Family-style', 'Stations'];
const PV_LOOKS: [string, string, string][] = [['📸', 'Photojournalistic', 'pv_photojournalistic'], ['🤍', 'Classic', 'pv_classic'], ['📰', 'Editorial', 'pv_editorial'], ['🎞️', 'Fine-art / film', 'pv_fineart'], ['🎬', 'Cinematic', 'pv_cinematic']];
const PV_NEEDS = ['Both photo & video', 'Photo only', 'Video only'];
const PV_INCLUDED = ['Pre-nup', 'Wedding day', 'Same-day edit', 'Drone', 'Save-the-date', 'Album'];

/* ════════════ PR-4 · REFINEMENTS — the two-pass UNIFORM "what kind of X?" engine ════════════
   REFINEMENTS maps a PICK_GROUPS leaf key → { label, options }. ONLY leaves with an entry
   get a refine screen; a picked leaf with NO entry (host_mc, lights_sound, …) is skipped
   silently ("nothing to refine"). Options are [emoji, label, optionKey] tuples — the SAME
   shape the ceremony / cuisine / pv carousels already use, so RefineStep renders every leaf
   identically (owner 2026-06-07 "one template, same for all").

   THREE leaves are PROJECTABLE — their option KEYS are reused verbatim from the existing
   production consts so projectRefinementsToPrefs can map them back onto prefs (the recap +
   commit read prefs, not the raw refinements blob):
     • ceremony   → faith-adaptive at render via ceremonyOptsFor(faith) → prefs.ceremony
       (the option keys are ceremony_church/mosque/…, the SAME keys the ceremony recap reads).
     • catering   → CUISINE_OPTS keys (cuisine_*) → prefs.cuisine, plus a SYNTHETIC
       'cuisine_halal' option that the projector routes to prefs.dietary 'halal' (NOT cuisine).
     • photo_video → PV_LOOKS keys (pv_*) → prefs.pvLook.
   Every OTHER leaf is NON-projectable — its options carry the prototype's verbatim strings
   as [emoji, label, label] triples (key === label); those ride only the refinements JSONB. */
/* The leaf catalogue (labels · descriptions · options · 4:3 photos) now lives in DATA
   (app/onboarding/wedding/_data/refinements.ts — the seed source + fallback), read DB-first via
   getOnboardingRefinements() and threaded in as the `refinements` prop (owner 2026-06-08, items
   8 + 9 — de-hardcoded + admin-editable). REFINEMENTS_BY_KEY is the STATIC fallback map; it drives
   only the QUEUE (which leaves are refinable — the onboarding's fixed PICK_GROUPS taxonomy), while
   per-leaf CONTENT renders from the DB-or-fallback `refinements` prop. The 3 PROJECTABLE leaves keep
   their production option keys (cuisine_/pv_/ceremony_) so projectRefinementsToPrefs still maps them. */

/* ── refine pass order (§5.1) ──────────────────────────────────────────────────
   BASIC pass = canonical BASIC order (ceremony → catering → coordinator → photo_video),
   NOT pick order. EXTRAS pass = the FLAT PICK_GROUPS taxonomy order minus the basics +
   minus reception (captured on reception_setting). A leaf is QUEUED only if it's both
   picked AND has a REFINEMENTS entry → an extras-pick like host_mc (no entry) drops out,
   and a pass can end up empty → the go() re-entry loop skips it. */
const REFINE_BASIC_ORDER: readonly string[] = BASIC_CATS;
// Exclude reception (captured on reception_setting) AND stylist (captured on the `mood`
// screen — it IS the stylist refinement now, owner 2026-06-09) so neither is re-asked here.
function refineBasicQueueFor(picks: string[]): string[] {
  return REFINE_BASIC_ORDER.filter((k) => picks.includes(k) && k in REFINEMENTS_BY_KEY);
}
function refineExtrasQueueFor(picks: string[], extrasOrder: string[], refinementKeys: ReadonlySet<string>): string[] {
  return extrasOrder.filter((k) => picks.includes(k) && refinementKeys.has(k));
}
function queueFor(id: ScreenId, picks: string[], extrasOrder: string[], refinementKeys: ReadonlySet<string>): string[] {
  return id === 'refine_basic' ? refineBasicQueueFor(picks) : refineExtrasQueueFor(picks, extrasOrder, refinementKeys);
}
/* the two refine passes (used by the go() re-entry loop + the render dispatch). */
const REFINE_SCREENS: ReadonlySet<ScreenId> = new Set(['refine_basic', 'refine_extras']);

/* ── projector (§3.3) ──────────────────────────────────────────────────────────
   Map the 3 PROJECTABLE refine leaves back onto prefs so the recap + commit reflect the
   refine picks. The other ~35 leaves are NOT touched — they ride only refinements JSONB.
   Returns a Partial<prefs> so it spreads cleanly over { ...s.prefs }; only writes a key
   when there's a value, so it never clobbers prefs.reception/feel/music/serviceStyle/etc. */
function projectRefinementsToPrefs(refinements: Record<string, string[]>, faith: OnboardingFaith[]): Partial<OnboardingState['prefs']> {
  const out: Partial<OnboardingState['prefs']> = {};
  // ceremony → single key (LAST valid pick; prefs.ceremony is string|null + the recap is single-value).
  const cer = refinements.ceremony ?? [];
  if (cer.length) {
    const valid = new Set(ceremonyOptsFor(faith).map((o) => o[2]));
    const last = [...cer].reverse().find((k) => valid.has(k));
    if (last) out.ceremony = last;
  }
  // catering → cuisine_* keys (EXCLUDING the synthetic Halal) + push 'halal' into dietary.
  const cat = refinements.catering ?? [];
  const cuisine = cat.filter((k) => k.startsWith('cuisine_') && k !== 'cuisine_halal');
  if (cuisine.length) out.cuisine = cuisine;
  if (cat.includes('cuisine_halal')) out.dietary = ['halal'];
  // photo_video → pv_* keys.
  const pv = (refinements.photo_video ?? []).filter((k) => k.startsWith('pv_'));
  if (pv.length) out.pvLook = pv;
  return out;
}

/* ── RefineStep — the DB-backed "what kind of X?" card (owner 2026-06-08, item 8) ──
   ONE component renders BOTH passes + EVERY leaf identically from the `leafData` (DB-or-fallback
   RefineLeaf): a 4:3 MAIN photo on top + a one-line description + a 4:3 OPTION carousel. The
   ceremony leaf is faith-adaptive (options from ceremonyOptsFor, reusing the /prefs photos).
   COVERT: copy is "what kind of X?" service-shaped only — never love/song/pricing. */
function RefineStep({
  scope = 'extras',
  queue = [],
  idx = 0,
  leafData,
  faith,
  chosen,
  onToggle,
  hideProgress = false,
  eyebrow: eyebrowProp,
  title: titleProp,
}: {
  scope?: 'basic' | 'extras';
  queue?: string[];
  idx?: number;
  leafData: RefineLeaf;
  faith: OnboardingFaith[];
  chosen: string[];
  onToggle: (leaf: string, optKey: string) => void;
  /** Standalone (non-queue) use — hides the "Service N of M" progress + dots. */
  hideProgress?: boolean;
  /** Override eyebrow / title for a standalone screen (reception, mood). */
  eyebrow?: string;
  title?: string;
}) {
  const leaf = leafData.key;
  // Ceremony is faith-adaptive: resolve its options from ceremonyOptsFor + reuse the /prefs photos.
  const options: RefineOption[] =
    leafData.dynamic === 'ceremony'
      ? ceremonyOptsFor(faith).map(([emoji, label, key]) => ({ emoji, label, key, photo: PREFS_ASSET(key) }))
      : leafData.options;
  const eyebrow = eyebrowProp ?? (scope === 'basic' ? 'Refine your essentials' : 'Refine the extras you love');
  const title = titleProp ?? `What kind of ${leafData.label.toLowerCase()}?`;
  return (
    <div className="prefstep refinestep">
      <div className="viewzone">
        {hideProgress ? null : (
          <div className="prefprog">
            <span className="prefcount">Service {formatCount(idx + 1)} of {formatCount(queue.length)} · {leafData.label}</span>
            <span className="prefdots">{queue.map((_, d) => <i key={d} className={d <= idx ? 'on' : ''} />)}</span>
          </div>
        )}
        {/* MAIN photo on top + description (owner 2026-06-08, item 8) */}
        {leafData.mainPhoto ? (
          <figure className="refine-hero">
            <HeroImg src={leafData.mainPhoto} alt={leafData.label} />
          </figure>
        ) : null}
        <div className="eyebrow">{eyebrow}</div>
        <h1 className="q">{title}</h1>
      </div>
      <div className="tapzone">
        <Rail className="car refine-rail">
          {options.map((o) => (
            <RefineCard
              key={o.key}
              emoji={o.emoji}
              label={o.label}
              photo={o.photo}
              selected={chosen.includes(o.key)}
              onClick={() => onToggle(leaf, o.key)}
            />
          ))}
        </Rail>
      </div>
    </div>
  );
}

/** A 4:3 photo-card option (owner 2026-06-08) — the photo is a URL from the data; emoji glyph
    is the graceful fallback when no photo is set / it 404s before generation. */
function RefineCard({ emoji, label, photo, selected, onClick }: { emoji: string; label: string; photo: string | null; selected: boolean; onClick: () => void }) {
  return (
    <button /* button-ok: a photo choice tile — the picture is the answer */ type="button" className={`pcard refine-card${selected ? ' sel' : ''}`} aria-pressed={selected} onClick={onClick}>
      <div className={`pimg refine-img ${photo ? 'haspic' : 'imgph'}`} style={photo ? { backgroundImage: `url(${photo})` } : undefined}>
        {photo ? null : <span className="g">{emoji}</span>}
      </div>
      <div className="plbl">
        {label}
        <span className="ck" />
      </div>
    </button>
  );
}

/** A photo-card option keyed by a /prefs asset (prototype PGRID .pcard) — used by the
    reception-setting + AI-team basics pickers (the refine cards use RefineCard above). */
function PCard({ emoji, label, photoKey, selected, onClick }: { emoji: string; label: string; photoKey?: string; selected: boolean; onClick: () => void }) {
  return (
    <button /* button-ok: a photo choice tile — the picture is the answer */ type="button" className={`pcard${selected ? ' sel' : ''}`} aria-pressed={selected} onClick={onClick}>
      <div className={`pimg ${photoKey ? 'haspic' : 'imgph'}`} style={photoKey ? { backgroundImage: `url(${PREFS_ASSET(photoKey)})` } : undefined}>
        {photoKey ? null : <span className="g">{emoji}</span>}
      </div>
      <div className="plbl">
        {label}
        <span className="ck" />
      </div>
    </button>
  );
}

/* ── Reusable horizontal carousel with edge affordances ── applied to every
   onboarding carousel (owner 2026-06-05): a "more →" chevron + edge fades while
   there's more to scroll either way, and a vertical end-line once you reach the
   end. Rows that already fit show none of it ('flat'). */
function Rail({ children, className, wrapClassName }: { children: ReactNode; className?: string; wrapClassName?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const sync = useCallback(() => {
    const el = railRef.current;
    const w = wrapRef.current;
    if (!el || !w) return;
    const max = el.scrollWidth - el.clientWidth;
    const flat = max <= 6;
    w.classList.toggle('flat', flat);
    w.classList.toggle('canl', !flat && el.scrollLeft > 4);
    w.classList.toggle('canr', !flat && el.scrollLeft < max - 4);
  }, []);
  useEffect(() => {
    sync();
    const el = railRef.current;
    if (!el) return;
    el.addEventListener('scroll', sync, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    const t = setTimeout(sync, 350); // re-measure once card photos settle
    return () => {
      el.removeEventListener('scroll', sync);
      ro?.disconnect();
      clearTimeout(t);
    };
  }, [sync]);
  return (
    <div className={`railwrap${wrapClassName ? ` ${wrapClassName}` : ''}`} ref={wrapRef}>
      <div className={`rail${className ? ` ${className}` : ''}`} ref={railRef}>
        {children}
        <span className="railend" aria-hidden="true" />
      </div>
      <span className="fade l" aria-hidden="true" />
      <span className="fade r" aria-hidden="true" />
      <span className="chev" aria-hidden="true">›</span>
    </div>
  );
}

/* Picker service card — per-service photo + label + select check (owner 2026-06-05).
   `photoUrl` (Taxonomy Studio · PR 4) is the DB-first tile photo from
   service_categories.sample_photo_r2_key; when set it wins over the static
   /onboarding/picker/<cat>.webp asset, and a missing DB photo falls back to the
   static asset — never a broken image (a failed bg just shows the neutral tint). */
function PickCard({ cat, label, desc, selected, photoUrl, onClick }: { cat: string; label: string; desc?: string; selected: boolean; photoUrl?: string | null; onClick: () => void }) {
  const bg = photoUrl || PICKER_ASSET(cat);
  return (
    // key flips with `selected` so the button remounts on each pick → the .sn-bounce
    // selection-feedback animation replays every time this card becomes selected.
    <button /* button-ok: a service photo tile — the picture is the answer */ key={selected ? 'on' : 'off'} type="button" className={`svccard${selected ? ' sel sn-bounce' : ''}`} onClick={onClick} aria-pressed={selected} title={desc} aria-label={desc ? `${label} — ${desc}` : label}>
      <span className="svcph" style={{ backgroundImage: `url("${bg}")` }} />
      <span className="svcck" aria-hidden="true">✓</span>
      <span className="svclb">{label}</span>
    </button>
  );
}

/** A tap chip (prototype .chip), optionally locked (faith dietary pre-lock). */
function PrefChip({ label, selected, locked, lk, onClick }: { label: string; selected: boolean; locked?: boolean; lk?: string; onClick: () => void }) {
  return (
    <span className={`chip${selected ? ' sel' : ''}${locked ? ' locked' : ''}`} onClick={locked ? undefined : onClick}>
      {label}
      {lk ? <span className="lk">{lk}</span> : null}
    </span>
  );
}

/** A labelled preference block (prototype PB). */
function PBlock({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="pblock">
      <div className="plabel">
        <span className="picon" /> {label}
      </div>
      {children}
    </div>
  );
}





/** Fade-in hero image (prototype setHero: add `loaded` on load; gradient shows on error/missing). */
function HeroImg({ src, alt = '' }: { src: string; alt?: string }) {
  const [loaded, setLoaded] = useState(false);
  // Several screens pass src='' as a deliberate "no image yet" state (pax/budget
  // before a value, the faith placeholder, etc.). Rendering <img src=""> trips a
  // React warning AND makes the browser re-request the whole current page — so
  // render nothing until there's a real src; the figure's own placeholder styling
  // already fills the space. (Hooks stay above the guard — rules-of-hooks safe.)
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={src}
      src={src}
      alt={alt}
      className={loaded ? 'loaded' : undefined}
      onLoad={() => setLoaded(true)}
      onError={() => setLoaded(false)}
    />
  );
}



/* ── In-app service display metadata (BUNDLE_ITEMS name · BUNDLE_BENEFIT blurb · BUNDLE_ASSET poster).
   Prices are NOT here — they come live from the admin catalog via the `pricing` prop (owner 2026-06-08,
   onboarding-pricing.ts → buildOnboardingPricing reading platform_retail_catalog_v2). These maps carry
   only display copy + posters; pricing.svc[k] carries the numbers. */
const BUNDLE_ITEMS: Record<string, string> = {
  advanced_website: 'Advanced Website', papic_guest: 'Papic — add credits', guest_stories: 'Guest Stories', papic_seats: 'Papic — a camera with its own shots', animated_monogram: 'Animated Monogram', thank_you: 'Thank-You Video', panood: 'Live Watch livestream', live_background: 'Live Background', live_photowall: 'Memory lane', indoor_blueprint: 'Indoor Blueprint', high_res: 'High-Res Archive',
};
/* Plain-language benefit copy — functional outcome + emotional anchor (JTBD · Bundle_Benefits_Best_Practices_2026-06-02.md). */
const BUNDLE_BENEFIT: Record<string, string> = {
  advanced_website: "One link replaces 200 group-chat messages. RSVP, schedule, dress code, photos — your guests find their own answers, you stay present.",
  papic_guest: "One shared pool of credits that every guest's phone can spend from — their candids land in your Memories live, so you keep the unposed moments a single photographer would miss. Top it up any time; what you add stacks on what you already have.",
  guest_stories: "Tito Boy's joke, Lola's blessing, your maid of honor's tears — short video greetings captured at the event, before the night blurs.",
  papic_seats: "A camera of its own for the friend who always sees the moment first — its own QR, its own shots that nobody else can spend. Add as many as you like, reload any of them whenever one runs low.",
  animated_monogram: "Your monogram drawn in gold the moment a guest opens the invite — the small detail that says we took our wedding seriously.",
  thank_you: "A personalised thank-you video to send after the wedding — beats handwriting 200 cards, feels more like you.",
  panood: "Livestream your day to family abroad — multi-camera, broadcast quality, so Lolo in California feels like he was in the front row.",
  live_background: "An LED stage backdrop with your palette and monogram — your story on the wall, instead of generic venue draping.",
  live_photowall: "Memory lane at the venue — the night writes itself, guest pictures appearing on it minutes after each moment.",
  indoor_blueprint: "A venue floor map — guests find their seats in seconds. Zero confused tito wandering around looking for table 7.",
  high_res: "Full-quality archive of all your originals, stored safely. Free with Setnayan — yours to keep, no subscription fees.",
};
/* Bundle tiers/groups removed 2026-06-05 — Your Plan v2 replaces the one-shot bundle with the
   à-la-carte in-app-services flow (screens 15–16). BUNDLE_ITEMS/BUNDLE_BENEFIT/BUNDLE_ASSET
   stay (above + below) and are reused by INAPP_SERVICES. */
/* Pricing source (owner directive 2026-06-08): the hardcoded SVC {out,set} table was REMOVED —
   onboarding now reads live SELLING prices from the admin-managed catalog. Each service's price
   arrives as `pricing.svc[inappKey]` (built in page.tsx by buildOnboardingPricing from
   platform_retail_catalog_v2 + platform_package_catalog — the SAME source /pricing reads).
   `pricing.svc[k].set` = Setnayan price (pesos · catalog), `.label` = display string
   ("₱X"; "from ₱X" only if a pax curve is ever switched back on — none is live), `.out` =
   illustrative "if hired elsewhere" market anchor (NOT a Setnayan price · lives in
   onboarding-pricing.ts OUT_ANCHORS, no DB column exists for it; 0 = no anchor). */
const pesoB = (n: number) => '₱' + Math.round(n).toLocaleString('en-US');
/* Comma thousands-separators for the numeric text boxes (guest count + budget).
   Strips non-digits then groups, so the box shows "1,355,000" live while typing
   (owner 2026-06-02). Native type="number" can't render commas — those boxes are
   type="text" + inputMode="numeric" so the digits-only buffer formats on display. */
const groupDigits = (raw: string) => {
  const d = raw.replace(/[^\d]/g, '');
  return d ? Number(d).toLocaleString('en-US') : '';
};
/* In-app paid services offered on screen 15 (Boost & enhance) — replaces the removed bundle.
   Curated keys reuse BUNDLE_ITEMS (name) · BUNDLE_BENEFIT (blurb) · pricing.svc (set/out/label) ·
   BUNDLE_ASSET (poster); ordered by savings/wow. high_res excluded (free baseline). Prices are
   live from the admin catalog via the `pricing` prop (lib/v2-catalog.ts → buildOnboardingPricing);
   the inapp keys here map 1:1 to service_codes in onboarding-pricing.ts INAPP_TO_SERVICE_CODE. */
// indoor_blueprint RETIRED from the catalog (owner 2026-06-08) → removed from the offered set
// (a retired SKU drops out of fetchV2CustomerCatalog → would otherwise render at ₱0).
// live_background dropped 2026-07-22: Live Background is bundle-only (folded into
// Monogram PRO = animated_monogram), so it is no longer a standalone onboarding
// pick (its SKU is is_active=false → the card would otherwise render as ₱0).
// animated_monogram dropped 2026-10-22: the standalone Animated Monogram is retired into Event Pro's Logo & QR
// part (is_active=false → the card would otherwise render as ₱0), and onboarding keeps ONE Pro offer (Full Pro).
const INAPP_KEYS = ['papic_seats', 'advanced_website', 'panood', 'papic_guest', 'guest_stories', 'thank_you', 'live_photowall'];
// Onboarding pick → its in-app add-on checkout route (the InlineCheckoutDrawer · BDO/GCash QR +
// reference card). Only services with a BUILT checkout page are listed; Purchase Now jumps to the
// first picked one of these, else falls back to the Services tab (owner 2026-06-06).
const INAPP_TO_ADDON_SLUG: Record<string, string> = {
  papic_seats: 'papic',
  animated_monogram: 'animated-monogram',
  panood: 'panood',
  indoor_blueprint: 'indoor-blueprint',
};
/* "You save ₱X vs <this>" — only rendered when the service HAS a market anchor
   (onboarding-pricing.ts OUT_ANCHORS) worth more than the Setnayan price.
   Both Papic keys are deliberately absent: their anchors were removed with the
   2026-07-29 two-type reprice ("5 hired photographers" / "20+ disposable cams"
   were sized against a ₱2,999 five-seat pack and a pax-priced guest pass,
   neither of which exists any more), so no savings line renders for them. */
const INAPP_VS: Record<string, string> = {
  advanced_website: 'a hired web developer', animated_monogram: 'a motion studio', panood: 'a livestream crew', indoor_blueprint: 'a floor-plan service', live_background: 'an LED wall rental + crew', guest_stories: 'per-guest manual editing', thank_you: 'a hired cinematographer', live_photowall: 'an onsite slideshow team',
};


/* Pick → recommended in-app add-ons (owner 2026-06-05 · "recommended services for the other
   services" → "Matched to their picks"). For each vendor category the couple picks, suggest the
   Setnayan add-ons that complement it. EVERY leaf category maps to ≥1 add-on (owner 2026-06-05:
   "recommended services for all the chosen leaf categories"); the deduped union is pre-added to
   the services summary, each removable, feeding the 20%-off total. */
const PICK_TO_INAPP: Record<string, string[]> = {
  // Venue
  reception: ['live_photowall', 'papic_seats'], ceremony: ['panood'],
  // Planning
  coordinator: ['advanced_website'],
  // Feast
  cake: ['papic_guest'], stations: ['papic_guest'],
  // Design
  // live_background folded into Monogram PRO (animated_monogram) 2026-07-22, so
  // vendors that used to point at the LED Background now recommend Monogram PRO,
  // which includes it.
  stylist: ['animated_monogram'], florist: ['animated_monogram'], lights_sound: ['animated_monogram'],
  dance_floor: ['live_photowall'], led_wall: ['animated_monogram'], fireworks: ['thank_you'], outdoor: ['panood'],
  // Program
  // host_mc / mobile_bar / arcade pointed at the Pabati video guestbook until it
  // was retired 2026-08-21. The greeting they suggest is now recorded as an
  // ordinary Papic clip, so they point at Papic rather than at nothing — a leaf
  // that recommends an empty list silently stops recommending anything.
  // The music suppliers pointed at Music Maker (pakanta) until it was RETIRED 2026-11-20 (owner: "Retire Patiktok and
  // Music Maker"; lib/retired-products.ts). Nothing we sell replaces it, so they recommend nothing rather than a ₱0 row.
  host_mc: ['papic_guest'], live_band: [], orchestra: [], choir: [], wedding_singer: [],
  dj: [], performers: ['thank_you'], choreographer: ['thank_you'],
  // Documentary
  photo_video: ['thank_you', 'guest_stories', 'papic_guest'], livestream: ['panood'], editorial: ['advanced_website'],
  // Look
  bride_attire: ['animated_monogram'], groom_attire: ['animated_monogram'], women_attire: ['animated_monogram'],
  men_attire: ['animated_monogram'], filipiniana: ['animated_monogram'], jewelry: ['animated_monogram'],
  hmua: ['guest_stories'], grooming: ['guest_stories'], wellness: ['guest_stories'],
  // Booths
  photo_booth: ['papic_seats', 'papic_guest'], coffee: ['papic_guest'], mocktail: ['papic_guest'],
  dessert: ['papic_guest'], food_cart: ['papic_guest'], food_truck: ['papic_guest'], mobile_bar: ['papic_guest'],
  massage_chair: ['guest_stories'], nail_bar: ['guest_stories'], perfume_bar: ['guest_stories'], henna: ['guest_stories'],
  tarot: ['guest_stories'], caricature: ['guest_stories'], arcade: ['papic_guest'], engraving: [],
  // Prints
  printing: ['animated_monogram'], souvenirs: ['animated_monogram'],
  // Transport
  bridal_car: ['thank_you'], guest_shuttle: [], escort: [],
};
/* Priority order for the recommended set. Dedup against the picks bounds the union to the ≤14
   in-app services, so every chosen leaf surfaces its matched add-on(s) — no cap (owner 2026-06-05). */
const REC_PRIORITY = ['papic_seats', 'thank_you', 'animated_monogram', 'panood', 'live_photowall', 'papic_guest', 'guest_stories', 'advanced_website'];
function recommendedInappFor(picks: string[]): string[] {
  const set = new Set<string>();
  for (const p of picks) for (const k of (PICK_TO_INAPP[p] ?? [])) set.add(k);
  return REC_PRIORITY.filter((k) => set.has(k));
}

/* Faith key → display label for the congrats recap — lib/faith-registry. */
const FAITH_LABEL: Record<string, string> = FAITH_LABELS;

/* Live wedding countdown (owner 2026-06-05 · congrats screen) — anchors on PH-midnight of the
   nearest picked date (same as Home) and ticks HH:MM:SS each second while the screen is active. */
function WeddingCountdown({ iso, active }: { iso: string; active: boolean }) {
  const target = useMemo(() => new Date(`${iso}T00:00:00+08:00`).getTime(), [iso]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active || !Number.isFinite(target)) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active, target]);
  if (!Number.isFinite(target)) return null;
  const ms = target - now;
  if (ms <= 0) {
    return (
      <div className="cd"><span className="cd-days">Today</span><span className="cd-lbl">it’s your wedding day</span></div>
    );
  }
  const days = Math.floor(ms / 86400000);
  const rem = ms % 86400000;
  const pad = (n: number) => String(n).padStart(2, '0');
  const clock = `${pad(Math.floor(rem / 3600000))}:${pad(Math.floor((rem % 3600000) / 60000))}:${pad(Math.floor((rem % 60000) / 1000))}`;
  return (
    <div className="cd" role="timer" aria-label={`${countNoun(days, 'day', 'days')} until your wedding`}>
      <div className="cd-main"><span className="cd-days">{days}</span><span className="cd-dayslbl">{days === 1 ? 'day' : 'days'} to go</span></div>
      <div className="cd-clock" aria-hidden="true">{clock}</div>
    </div>
  );
}

/* MatchedBundle removed 2026-06-05 — the paid upsell is now the à-la-carte in-app-services flow on
   screens 15–16 (browse + detail + savings → interested summary → Purchase Now). See INAPP_* above. */

/* Name fields (bride/groom · screen 4) accept letters only — no digits, no symbols
   (owner 2026-06-02). Allows Unicode letters (Filipino ñ + accents), spaces (compound
   names + spaced surnames like "Dela Cruz"/"De Leon"), hyphens ("Anne-Marie") and
   apostrophes ("D'Souza"); strips everything else live as the couple types. */
/* …the ONE rule, `sanitizeName` in lib/typed-names.ts (imported above; this file's copy was identical). */

/* Everything a couple gets free — the LIST only (owner tracker d12, 2026-10-02:
   *"keep the list, drop the ₱ and hours total … this is not a real measurement."*).
   The old `FREE_TOOL_DRIVERS` priced each row (~₱63.5K + ~290 h) from figures with no
   cited source; corpus FREE_TOOLS_MARKET_VALUE_2026-10-02.md found only 4 of 19 rows
   priceable and no source for any time saving. So there is no money, no hours and no
   total here — a value line returns only with cited figures. */
type FreeTool = { key: string; label: string; blurb: string };
const FREE_TOOLS: ReadonlyArray<FreeTool> = [
  { key: 'website', label: 'Basic website', blurb: 'RSVP, your event site, and an editorial page — built for you.' },
  { key: 'drive', label: 'Photos on your Google Drive', blurb: 'Every original synced to your own Drive, yours to keep.' },
  { key: 'mood', label: 'Mood board', blurb: 'One styled board your suppliers actually follow.' },
  { key: 'budget', label: 'Budget tracker', blurb: 'Live spend and payment reminders — never a missed due date.' },
  { key: 'dashboard', label: 'Your planning dashboard', blurb: 'Checklist, schedule, and every supplier in one hub.' },
  { key: 'guest', label: 'Guest list + seat plan', blurb: 'Guests, RSVPs, and seating in one connected place.' },
  { key: 'marketplace', label: 'Verified supplier marketplace', blurb: 'Every verified PH supplier, in your pocket.' },
  { key: 'comparison', label: 'Side-by-side compare', blurb: 'Line up quotes and pick with clarity.' },
  { key: 'dayof', label: 'Day-of guest portal', blurb: 'Guests self-serve their table, schedule, and photos on the day.' },
  { key: 'contract', label: 'Contract organizer', blurb: 'Upload, track key terms, e-sign, and never miss a deadline.' },
  { key: 'songlist', label: 'Songlist maker', blurb: 'Your must-play and do-not-play list for the band or DJ.' },
  { key: 'foodplanner', label: 'Food planner', blurb: 'Menu plus dietary, allergy, and halal prefs for your caterer.' },
  { key: 'monogram', label: 'Basic monogram', blurb: 'A custom mark for your wedding, generated in seconds.' },
  { key: 'qr', label: 'Branded QR', blurb: 'One scan opens everything for your guests.' },
  { key: 'fanout', label: 'One-tap inquiries', blurb: 'Reach your top matches in one tap — not one chat at a time.' },
  { key: 'chat', label: 'All chats in one place', blurb: 'Every supplier thread in one app, not scattered across Viber and email.' },
  { key: 'invite', label: 'Bring your own supplier', blurb: 'Already love a supplier? Invite them — they plug right in.' },
  { key: 'trust', label: 'Verified-supplier safety', blurb: 'Real reviews and verified badges — no guessing, no scams.' },
];

/* The free list on Your Plan — a swipeable row of cards, each tool with a "Free" mark.
   No total, no per-card price, no hours (d12 above). Horizontal scroll-snap keeps the
   no-scroll golden rule. */
function FreeValueSlider({ tools }: { tools: ReadonlyArray<FreeTool> }) {
  return (
    <section className="freeblock" aria-label="What you get free">
      <div className="fb-pad">
        <div className="fb-eyebrow">Everything you get · free</div>
      </div>
      <div className="fvs-track">
        {tools.map((t, i) => (
          <article className="fvs-card" key={t.key} data-i={String(i + 1).padStart(2, '0')}>
            <div className="fvs-label">{t.label}</div>
            <div className="fvs-blurb">{t.blurb}</div>
            <div className="fvs-foot">
              <div className="fvs-price">
                <span className="fvs-free">Free</span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/* Onboarding-completion overlay (owner 2026-06-02). Once the couple taps the final
   button we lock the whole screen with a "creating your dashboard" overlay so they
   can't touch anything, preload the dashboard + its tabs, then navigate. The hold
   is a deliberate beat that lets the prefetches warm before we release — the
   dashboard then appears warm + instant ("make sure everything is preloaded before
   we release the loading screen to make it feel fast"). */
const ANALYZING_HOLD_MS = 2200;
// Narration steps for the completion overlay's <SDLoader> (it adds its own
// "thinking" dots, so no trailing "…"). The loader cycles these internally.
const ANALYZING_STAGES = [
  'Analyzing your preferences',
  'Matching your suppliers',
  'Building your personalized dashboard',
];

export function OnboardingShell({
  authed,
  draftOwner,
  resume,
  pickup = false,
  activeFaiths = null,
  religionDefault = null,
  pricing,
  bgMusicUrl = null,
  bgMusicUrls,
  refinements = REFINEMENTS_DATA,
  hiddenCats = [],
  dynamicTiles = [],
  budgetBands = BUDGET_BANDS_FALLBACK,
  nextPath = null,
  selfName = null,
  servicesStepView = null,
  servicesStepAiValue = null,
  storeShell = false,
  areaCounts = null,
  setupView = null,
  setupSteps = NO_SETUP_STEPS,
  dateExempt = false,
}: {
  /** 💍 The founders' (is_internal) account — any date; everyone else from December 19, 2026. */
  dateExempt?: boolean;
  authed: boolean;
  /** The signed-in account's id, or null — whose draft this is (lib/onboarding/draft.ts). */
  draftOwner: string | null;
  resume: boolean;
  /** 🧭 A sign-in landed here to resume the guided first login (`?pickup=1`, the account's own step record): the
   *  screen it opens on says "Pick up where you left off" (drawing § Resume). */
  pickup?: boolean;
  /** Date-anchor model: the user's profile religion (already validated against
   *  activeFaiths by the page). Pre-selects the faith when they choose a
   *  Religious wedding; null = no pre-select. Never overrides a resumed draft. */
  religionDefault?: string | null;
  /** Picker EXTRAS cats to hide (no live marketplace supply) — spec §0 available-only. */
  hiddenCats?: string[];
  /**
   * Active wedding religions from wedding_type_launch_status (the per-religion
   * launch gate, admin-controlled at /admin/wedding-types). When provided, a
   * faith chip is greyed/non-selectable unless its value is in this list. Null
   * (read failed) → fall back to the built-in `soon` flags on FAITH_CHIPS.
   */
  activeFaiths?: string[] | null;
  /**
   * Live onboarding pricing view-model, built server-side from the admin-managed
   * catalog (platform_retail_catalog_v2 + platform_package_catalog) by
   * buildOnboardingPricing in page.tsx. The à-la-carte services screens (15/16)
   * read SELLING prices from here — NO hardcoded prices (owner 2026-06-08).
   */
  pricing: OnboardingPricing;
  /**
   * Resolved stream URL for the owner-uploaded onboarding background music
   * (owner 2026-06-08 — admin uploads an owned/AI-generated track at
   * /admin/settings). Null when unset/disabled → the player never mounts.
   */
  bgMusicUrl?: string | null;
  bgMusicUrls?: string[];
  /**
   * DB-backed refinement catalogue (owner 2026-06-08, items 8 + 9) — fetched
   * server-side via getOnboardingRefinements() in page.tsx (DB-first, falls back
   * to the REFINEMENTS_DATA module). Drives the "what kind of X?" cards. Defaults
   * to the static module so the shell renders without the prop.
   */
  refinements?: RefineLeaf[];
  /**
   * Taxonomy-driven picker tiles (2026-06-17) — all active tier-2 service_categories
   * tiles scoped to weddings, fetched by getOnboardingTiles('wedding') in page.tsx.
   * Merged with PICK_GROUPS_FALLBACK so new admin-added taxonomy categories
   * auto-appear in the onboarding PICK step without a deploy. [] / undefined →
   * shell falls back to the static PICK_GROUPS_FALLBACK unchanged.
   */
  dynamicTiles?: OnboardingPickChip[];
  /**
   * Admin-tunable budget feel-bands (owner 2026-06-19, screen 9) — fetched
   * server-side via getBudgetBands() in page.tsx (DB-first, falls back to
   * BUDGET_BANDS_FALLBACK). Drives the budget step's bands + amount math.
   * Defaults to the in-code fallback so the shell renders without the prop.
   */
  budgetBands?: BudgetBand[];
  /**
   * Optional internal return path (vendor-invite claim loop, 2026-06-30). When a
   * 0-event couple is sent here from /vendor-invite/[slug] to create their first
   * event, the plain-finish navigation returns them to it (so they can finish
   * shortlisting the vendor) instead of landing on Home. Purchase/bundle CTAs
   * keep precedence. Already safeNext()-validated in page.tsx.
   */
  nextPath?: string | null;
  /** The signed-in account's own name (formal first + last, else the display name) — seats THEIR slot once they say bride or groom. */
  selfName?: SelfName;
  /**
   * Services-step view-model (Papic + Setnayan AI), resolved server-side in
   * page.tsx. NULL = the flag is off; the screen is already filtered out of the
   * sequence by SERVICES_STEP_ENABLED, so this is the belt to that braces.
   */
  servicesStepView?: ServicesStepView | null;
  /**
   * The already-rendered <SetnayanAiValue mode="preview" …/> Server Component
   * node. Forwarded verbatim to the step so its type-aware capability copy
   * (#3865) is never re-authored — and so its server-only transitive imports
   * never enter this client bundle.
   */
  servicesStepAiValue?: ReactNode;
  /**
   * The App Store / Play Store shell (`isStoreShellRequest()`, resolved by the
   * page). True drops every priced screen from the sequence — see
   * STORE_SHELL_DROPPED_SCREENS. Defaults false: web, PWA and desktop unchanged.
   */
  storeShell?: boolean;
  /** 📍 area key → suppliers there (`readAreaSupplierCounts`); null = the read was refused. */
  areaCounts?: Record<string, number> | null;
  /**
   * 🎟 THE SETUP ENGINE (G1). Server-resolved from the wedding profile
   * (`setupViewForProfile`) — NULL until the seed admits weddings, and then
   * the flow is exactly yesterday's.
   */
  setupView?: SetupView | null;
  /** The engine's cards, after what this flow already asked (`resolveSetupSteps(view, CREATION_ASKS.wedding)`). */
  setupSteps?: readonly SetupCardId[];
}) {
  const router = useRouter();
  // The setup cards' answers, pre-filled with the wedding's defaults (the
  // default IS an answer). Kept out of `state` like the Papic picks: a draft
  // resumed later starts from the defaults again, never a stale pick.
  const [setupAnswers, setSetupAnswers] = useState<SetupAnswers | null>(
    setupView ? setupDefaults(setupView) : null,
  );
  // The approved wedding opens its guest estimate on the drawn start (150) rather than the
  // legacy 200; a resumed draft keeps whatever the couple had (it is spread over this).
  const [state, setState] = useState<OnboardingState>(
    setupSteps.length > 0 ? { ...EMPTY_ONBOARDING_STATE, pax: ESTIMATE_START } : EMPTY_ONBOARDING_STATE,
  );
  const [hydrated, setHydrated] = useState(false);
  // 💾 Whose draft this is, and which one they may see: lib/onboarding/draft.ts.
  const [draft] = useState(() => onboardingDraftFor<OnboardingState>(ONBOARDING_DRAFT_KEY, draftOwner));
  const draftRestored = useRef(false);

  /* ── budget feel-band ladder (DB-backed prop · owner 2026-06-19) ────────────
     The band ladder now arrives as the `budgetBands` prop (DB-first via
     getBudgetBands, falling back to BUDGET_BANDS_FALLBACK). All band-aware budget
     helpers are derived from it INSIDE the component so an admin edit at
     /admin/budget-planner propagates with no code change. Behaviour is identical
     to the old module-level consts; only the source of the bands moved. */
  const BUDGET_BANDS = budgetBands;
  const PRICED_BANDS = useMemo(() => BUDGET_BANDS.filter((b) => b.med > 0), [BUDGET_BANDS]);
  // Floor = the essentials low (recommended-lowest for this pax); ceiling = the
  // luxury high. Per-head medians come from the bands (fallback 2000 / 15000 if a
  // band is missing — never invents below/above the known ladder).
  const budgetFloor = useCallback(
    (p: number) => bandLo(BUDGET_BANDS.find((b) => b.value === 'essentials')?.med ?? 2000, p),
    [BUDGET_BANDS],
  );
  const budgetCeiling = useCallback(
    (p: number) => bandHi(BUDGET_BANDS.find((b) => b.value === 'luxury')?.med ?? 15000, p),
    [BUDGET_BANDS],
  );
  const nearestBand = useCallback(
    (amount: number, p: number) =>
      PRICED_BANDS.reduce(
        (best, b) => (Math.abs(b.med * p - amount) < Math.abs(best.med * p - amount) ? b : best),
        PRICED_BANDS[2] ?? PRICED_BANDS[0]!,
      ),
    [PRICED_BANDS],
  );
  /* the working-budget value the couple effectively chose: their typed/dragged
     amount, else the current band's MAX for the pax (the "set to max of the
     range chosen" default). */
  const effectiveBudgetPesos = useCallback(
    (band: string, amount: number | null, p: number): number | null => {
      if (band === 'no_limit') return null;
      if (typeof amount === 'number' && amount > 0) return amount;
      const b = PRICED_BANDS.find((x) => x.value === band) ?? PRICED_BANDS[2] ?? PRICED_BANDS[0]!;
      return bandHi(b.med, p);
    },
    [PRICED_BANDS],
  );

  /* ── Taxonomy-driven PICK step (2026-06-17) ────────────────────────────────
     `pickGroups` merges the static PICK_GROUPS_FALLBACK with any NEW tiles from
     the taxonomy DB (dynamicTiles prop). Existing cats are never duplicated —
     only tiles whose `cat` key is NOT already in the fallback are appended to
     their folder's group. New folders get their own group at the end.
     When dynamicTiles is empty/undefined the fallback is returned as-is (zero
     overhead — the useMemo short-circuits on the first branch). */
  const pickGroups = useMemo((): PickGroup[] => {
    if (!dynamicTiles?.length) return PICK_GROUPS_FALLBACK;
    const existingCats = new Set(PICK_GROUPS_FALLBACK.flatMap((g) => g.rows.flat().map((c) => c.cat)));
    const newChips = dynamicTiles.filter((c) => !existingCats.has(c.cat));
    if (!newChips.length) return PICK_GROUPS_FALLBACK;
    // Deep-copy so we can safely push without mutating the module-level const.
    const result: PickGroup[] = PICK_GROUPS_FALLBACK.map((g) => ({ label: g.label, rows: g.rows.map((r) => [...r]) }));
    // Folder id → group label. Reads WEDDING_FOLDER_LABEL directly; this used
    // to be a hand-typed mirror of it, which is precisely how a rename lands in
    // one place and not the other.
    for (const chip of newChips) {
      const groupLabel =
        WEDDING_FOLDER_LABEL[chip.folder as keyof typeof WEDDING_FOLDER_LABEL] ?? chip.folder;
      let group = result.find((g) => g.label === groupLabel);
      if (!group) { group = { label: groupLabel, rows: [] }; result.push(group); }
      // Append as its own row (single-chip row) so layout stays clean.
      // Carry the DB-resolved tile photo (Taxonomy Studio · PR 4) so the
      // PickCard shows the seeded editorial photo instead of a missing static
      // /onboarding/picker/<db_tile_id>.webp for these DB-only tiles.
      group.rows.push([{ cat: chip.cat, label: chip.label, photoUrl: chip.photoUrl ?? null }]);
    }
    return result;
  }, [dynamicTiles]);

  /* Flat cat order for the EXTRAS refine pass — same as the old module-level
     EXTRAS_ORDER, but derived from the dynamic pickGroups so new tiles are
     included automatically. Excludes reception (captured on reception_setting),
     stylist (captured on mood screen), and the 4 BASIC_SET cats. */
  const extrasOrder = useMemo(
    () => pickGroups.flatMap((g) => g.rows.flat().map((c) => c.cat)).filter((c) => c !== 'reception' && c !== 'stylist' && !BASIC_SET.has(c)),
    [pickGroups],
  );

  /* Union of static + dynamic refinement leaf keys — used by refineExtrasQueueFor
     to gate which picked cats have a style sub-step. Static REFINEMENTS_BY_KEY
     covers all seed leaves; the `refinements` prop adds any DB-only leaves
     (admin-added style questions for new taxonomy tiles). */
  const refinementKeys = useMemo(
    () => new Set([...Object.keys(REFINEMENTS_BY_KEY), ...refinements.map((l) => l.key)]),
    [refinements],
  );

  /* Picker cat key → chip label for recap + basics hero caption.
     Built from the dynamic pickGroups so new tiles get correct labels. */
  const PICK_LABEL = useMemo(
    () => Object.fromEntries(pickGroups.flatMap((g) => g.rows.flat().map((c) => [c.cat, c.label] as const))),
    [pickGroups],
  );

  // Pure-moment conversational welcome (owner 2026-06-05): the intro plays once on
  // first arrival at step 0, collecting role/kind/faith inline, then hands off to the
  // Name screen. Re-entering step 0 (back-nav) shows the plain hero so it never traps.
  const [momentsDone, setMomentsDone] = useState(false);
  const [monoPop, setMonoPop] = useState(false);
  const popTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /* Dream Team picker local UI (PR-3): team_basics' focused service (drives the hero
     photo + caption) + team_extras' single-open accordion parent index. Neither persists —
     only state.picks does (the flat pick array both screens mutate via pickChip). */
  const [basicFocus, setBasicFocus] = useState<string>(BASIC_CATS[0]);
  const [extrasOpen, setExtrasOpen] = useState<number | null>(null);
  /* PR-4 refine engine: position WITHIN the active pass's queue. The two passes
     (refine_basic / refine_extras) re-enter the same screen index for each queued leaf;
     refineIdx is the cursor go() walks. Both queues are pure fns of state.picks. */
  const [refineIdx, setRefineIdx] = useState(0);
  /* Phase-4 local UI: BYO bottom-sheet (12) · in-app-services detail focus (15) */
  const [focusedService, setFocusedService] = useState('');
  /* Step-14 "Reach my best matches" gate: matchAvail = did the AI find best-fit
     vendors (getOnboardingVendorCounts ≠ null)? null = not yet fetched → card hidden. */
  const [matchAvail, setMatchAvail] = useState<boolean | null>(null);
  const [matchTried, setMatchTried] = useState(false);
  const toggleInterested = (key: string) =>
    patch({
      interestedServices: state.interestedServices.includes(key)
        ? state.interestedServices.filter((x) => x !== key)
        : [...state.interestedServices, key],
    });
  // Your Plan opt-ins (screen 14) live in OnboardingState so they reach buildCommitPayload(s)
  // without a stale-closure read. state.guidanceOptIn (default ON) is still a toggle via `patch`.
  // sendTopInquiries is NO LONGER a toggle (owner 2026-06-05) — it's driven by match availability:
  // the matchAvail fetch sets it true iff the AI found best-fit vendors (else false → no fan-out).
  /* WAVE 2 (find-vendor, step 12): REAL reception venues, fetched once on entry
     (criteria-based search — the event doesn't exist yet). null = not loaded. */
  const [venues, setVenues] = useState<OnboardingVenueResult[] | null>(null);
  const [venuesLoading, setVenuesLoading] = useState(false);
  // "Expand search" reveals the "Farther afield" ring — real out-of-area venues
  // that still pass every other leaf dim (owner-locked 2026-06-05 · region rings,
  // it no longer hard-drops). Collapsed until tapped.
  const [showFarther, setShowFarther] = useState(false);
  const [byoOpen, setByoOpen] = useState(false);
  const [byoDone, setByoDone] = useState<string | null>(null);
  const [byoAdded, setByoAdded] = useState(false);
  const [byoName, setByoName] = useState('');
  const [byoPerson, setByoPerson] = useState('');
  const [byoEmail, setByoEmail] = useState('');
  /* ── love-stage ephemeral UI state (the love-story DATA lives in OnboardingState) ──
     openAnchor = which of the 4 anchor tiles is inline-editing; the moment mini-form +
     its edit index. None of this persists — only state.loveStory does. */
  const [openAnchor, setOpenAnchor] = useState<keyof OnboardingState['loveStory']['anchors'] | null>(null);
  const [momentOpen, setMomentOpen] = useState(false);
  const [momentEditIdx, setMomentEditIdx] = useState<number | null>(null);
  const [mfTitle, setMfTitle] = useState('');
  const [mfYear, setMfYear] = useState('');
  const [mfMonth, setMfMonth] = useState('');
  const [mfDay, setMfDay] = useState('');
  const [committedEventId, setCommittedEventId] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);
  /**
   * What the couple picked on the Papic services step (owner 2026-08-11).
   *
   * Held OUTSIDE `state` on purpose, so it is NOT written into the localStorage
   * onboarding draft: it is a purchase intent, and a draft resumed days later
   * that silently still carried "buy the biggest pool" would mint a charge
   * nobody just agreed to. Starting empty means a resumed draft is free until
   * the couple presses + on this visit — the free floor is always the default.
   */
  const [servicesSelection, setServicesStepSelection] = useState<ServicesStepSelection>(
    EMPTY_SERVICES_SELECTION,
  );
  const [commitError, setCommitError] = useState<string | null>(null);
  /**
   * Set only on a `wedding_exists` refusal (owner-locked one-wedding-at-a-time
   * rule, 2026-07-12). `true` once we know the account has an in-planning
   * wedding; carries its event id when the server could read it cheaply off
   * the same guard row (absent ⇒ send them to the dashboard launcher, which
   * picks it for them). From here on every "finish" CTA MUST navigate instead
   * of re-committing — the server will only ever answer `wedding_exists` again,
   * which is the dead end this fixes (owner report 2026-09-11). The unsaved
   * onboarding draft is deliberately left untouched: the message tells them
   * they can put the other wedding away and come back to this one.
   */
  const [weddingExists, setWeddingExists] = useState<{ eventId: string | null } | null>(null);
  const committingRef = useRef(false);
  /* Finishing overlay — blocking "creating your dashboard" screen shown the instant
     the couple taps the final button (owner 2026-06-02). The completion overlay's
     <SDLoader> narrates the "analyzing" steps internally while the dashboard
     preloads. */
  const [finishing, setFinishing] = useState(false);

  /* Hydrate the kept draft on mount — this person's, or the signed-out one they have just signed in from. */
  const hydratedOnce = useRef(false);
  useEffect(() => {
    if (hydratedOnce.current) return;
    hydratedOnce.current = true;
    try {
      const found = draft.read(resume);
      if (found) {
        const { owner: _owner, ...saved } = found;
        // Keep the original start time on resume UNLESS the draft sat idle a while (a fresh
        // sitting) — so "you did all this in X min" reflects active time, not wall-clock.
        const idleGap = Date.now() - new Date(saved.lastSavedAt).getTime();
        const startedAt = saved.startedAt && idleGap < 30 * 60 * 1000 ? saved.startedAt : Date.now();
        // Clamp the restored step into the current sequence so a stale index (e.g. a
        // draft saved before a fork flipped) can't point past the end. authed may be
        // false at hydrate — that's fine, activeId re-derives the filtered seq each render.
        const clampedStep = Math.min(
          Math.max(0, saved.step ?? 0),
          // Pass saved.ai (PR-1 field; legacy drafts saved before PR-1 fall back to null
          // = AI not yet asked → picker/prefs filtered out until they tap Yes on aigate).
          buildSequence(saved.kind, authed, saved.loveSkipped ?? false, saved.ai ?? null, saved.picks ?? [], setupSteps, storeShell).length - 1,
        );
        setState({ ...EMPTY_ONBOARDING_STATE, ...saved, step: clampedStep, startedAt });
        draftRestored.current = true;
      }
    } catch {
      /* corrupt draft — ignore, start fresh */
    }
    setHydrated(true);
  }, []);

  /* Persist on every change (after hydration, so we don't clobber the draft on mount).
     Once committed (committedEventId set in handleFinish, right before navigating to the
     dashboard), STOP persisting — otherwise a late re-render during the soft navigation
     could resurrect the draft we just removed, and re-opening onboarding would show the
     just-created wedding's data (owner 2026-06-02: "the data on the onboarding still
     persisted"). handleFinish removes the key; this guard keeps it removed. */
  useEffect(() => {
    if (!hydrated || committedEventId) return;
    draft.keep({ ...state, lastSavedAt: new Date().toISOString() });
  }, [state, hydrated, committedEventId, draft]);

  /* Phase-5 resume: an anonymous visitor authenticated at the account gate and
     bounced back via ?resume=1. The hydrate effect restored their draft (parked at
     the account gate); now authed, advance past the now-satisfied gate.
     ⚠ account now follows the Dream Team chapter (find → team_payoff → aigate → …
     → account), so jumping back to 'find' would re-walk the chapter. Target 'congrats'
     instead — the first screen AFTER the (now-later) account gate — so an authenticated
     returner lands past the gate, not before it (account-reposition consequence · PR-2).
     Only with the draft: another account on this address, or a link opened on another device, has no answers to finish
     with and starts at the first question. */
  useEffect(() => {
    if (hydrated && resume && authed && draftRestored.current) {
      setState((s) => {
        const sq = buildSequence(s.kind, authed, s.loveSkipped, s.ai, s.picks, setupSteps, storeShell);
        // 🧭 The guided first login has no congrats screen (the Home welcome replaced it): a returner lands on the
        // run's last question, whose "Create my event" makes the event.
        const ci = sq.includes('congrats') ? sq.indexOf('congrats') : sq.length - 1;
        return ci >= 0 && s.step < ci ? { ...s, step: ci } : s;
      });
    }
  }, [hydrated, resume, authed, storeShell, setupSteps]);

  /* Stamp the onboarding start once hydrated (a fresh draft has no startedAt yet) so the
     services summary can show "you did all this in X minutes" (owner 2026-06-05). */
  useEffect(() => {
    if (!hydrated) return;
    setState((s) => (s.startedAt == null ? { ...s, startedAt: Date.now() } : s));
  }, [hydrated]);

  const { role, kind, faith } = state;
  const patch = useCallback((p: Partial<OnboardingState>) => setState((s) => ({ ...s, ...p })), []);

  /* The active screen id, derived from state.step (an index into the FILTERED
     sequence). buildSequence drops faith for Civil + account for signed-in users,
     so the same numeric step addresses a different screen depending on those forks —
     exactly the old skip behaviour, now via array membership. */
  const seq = useMemo(() => buildSequence(state.kind, authed, state.loveSkipped, state.ai, state.picks, setupSteps, storeShell), [state.kind, authed, state.loveSkipped, state.ai, state.picks, storeShell, setupSteps]);
  const stepClamped = Math.min(Math.max(0, state.step), seq.length - 1);
  const activeId: ScreenId = seq[stepClamped] ?? 'welcome';
  // 👣 First-run step record (lib/first-run-steps.ts): the type they picked, then each screen as it is reached — a
  // fire-and-forget beacon, signed-in only, never in the screen's way.
  useEffect(() => {
    if (!hydrated || !authed) return;
    sendFirstRunStep({ step: 'type_picked', detail: 'wedding', eventType: 'wedding' });
    sendFirstRunStep({ step: 'wizard', detail: firstRunScreen('wedding', activeId), eventType: 'wedding' });
  }, [hydrated, authed, activeId]);
  // 🚪 The first screen is the first index of the sequence, whatever screen that is today
  // (`w_names` on the approved flow). Its top-left control is the way OUT, not a step back.
  const onFirstScreen = stepClamped === 0;
  const exit = onboardingExit(authed);
  // 🧭 The approved wedding flow is on once the engine resolved cards for the wedding.
  const approvedFlow = setupSteps.length > 0;
  // "n of N" counts the question cards only (the account gate and the services step are not questions).
  const questionScreens = useMemo(() => seq.filter((id) => WEDDING_QUESTION_SCREENS.has(id)), [seq]);
  const questionN = Math.max(1, questionScreens.indexOf(activeId) + 1);
  const questionTotal = Math.max(1, questionScreens.length);
  // 🧭 THE GUIDED FIRST LOGIN (DECISION_LOG 2026-12-07): on the approved flow the three questions are Steps 3–5 of
  // the run's 9 (`lib/first-run-path.ts`) — one count, never "n of N" beside it.
  const runStep = approvedFlow ? weddingRunStep(activeId) : null;
  // 🧭 Resume (drawing § Resume): the screen a resumed sign-in opens on carries the strip, with what they already gave.
  const [pickupAt, setPickupAt] = useState<number | null>(null);
  useEffect(() => {
    if (pickup && hydrated && pickupAt === null) setPickupAt(state.step);
  }, [pickup, hydrated, pickupAt, state.step]);
  const pickupWhere =
    pickupAt !== null && pickupAt === state.step
      ? ['Wedding', joinCoupleNames(state.brideFirstName, state.groomFirstName)].filter(Boolean).join(' · ')
      : null;
  const runPlace = runStep === null ? null : { step: runStep, total: WEDDING_RUN_TOTAL, pickup: pickupWhere };

  /* PR-4 refine queues — pure derivations of state.picks (the basics in canonical BASIC
     order, the extras in flat-taxonomy order; each filtered to picked ∩ has-a-REFINEMENTS-
     entry). activeRefineQueue selects the one the current refine screen walks. */
  const refineBasicQueue = useMemo(() => refineBasicQueueFor(state.picks), [state.picks]);
  const refineExtrasQueue = useMemo(() => refineExtrasQueueFor(state.picks, extrasOrder, refinementKeys), [state.picks, extrasOrder, refinementKeys]);
  const activeRefineQueue = activeId === 'refine_basic' ? refineBasicQueue : activeId === 'refine_extras' ? refineExtrasQueue : [];
  const refinePosClamped = Math.min(Math.max(0, refineIdx), Math.max(0, activeRefineQueue.length - 1));
  const activeRefineLeaf = activeRefineQueue[refinePosClamped];
  // DB-backed refinement catalogue → O(1) lookup; resolve the active leaf's data
  // (DB-first via the `refinements` prop, static fallback for safety).
  const refinementsByKey = useMemo<Record<string, RefineLeaf>>(
    () => Object.fromEntries(refinements.map((l) => [l.key, l])),
    [refinements],
  );
  const activeRefineLeafData: RefineLeaf | undefined =
    (activeRefineLeaf ? refinementsByKey[activeRefineLeaf] : undefined) ??
    (activeRefineLeaf ? REFINEMENTS_BY_KEY[activeRefineLeaf] : undefined);

  const isCivil = kind === 'civil';

  // Loop the monogram Trace (owner 2026-06-04 "make the animation of monogram
  // loop"): while the name screen (4) is shown, replay the self-draw every few
  // seconds by bumping the lockup key below — reusing the tuned one-shot Trace
  // as a clean draw → hold → redraw loop. Gated to step 4 + prefers-reduced-
  // motion (reduced-motion users keep the static filled mark, no replay).
  const [monoReplay, setMonoReplay] = useState(0);
  useEffect(() => {
    if (activeId !== 'name') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setMonoReplay((n) => n + 1), 4500);
    return () => window.clearInterval(id);
  }, [activeId]);

  // Auto-restyle (owner 2026-06-05 "animation loop every 30 seconds"): while the
  // name screen (4) is shown, advance to the next monogram DESIGN every 30s so
  // couples see the curated styles without tapping "Generate another design".
  // The design change re-keys the mark → the self-draw Trace replays + a gentle
  // pop. Gated to step 4 + prefers-reduced-motion (reduced-motion = one static
  // design, no auto-restyle). Separate from the 4.5s self-draw replay above.
  useEffect(() => {
    if (activeId !== 'name') return;
    // Freeze the auto-restyle once the couple locks a design (owner 2026-06-08) — the
    // chosen mark must not change out from under a finalized choice.
    if (state.monogramFinalized) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let popT: number | undefined;
    const id = window.setInterval(() => {
      setState((s) => ({ ...s, monogramDesign: (s.monogramDesign + 1) % MONO_DESIGNS.length }));
      setMonoPop(true);
      popT = window.setTimeout(() => setMonoPop(false), 170);
    }, 30000);
    return () => {
      window.clearInterval(id);
      if (popT) window.clearTimeout(popT);
    };
  }, [activeId, state.monogramFinalized]);

  /* ── navigation (prototype go(d)) ──
     Navigate by INDEX within the filtered sequence. The Civil-skips-faith +
     signed-in-skips-account + AI-gated-team forks are automatic (those ids aren't in the
     seq), so there's no skip arithmetic here. PR-4 re-adds a sub-stepper: the two refine
     passes (refine_basic / refine_extras) re-enter the SAME screen index for each queued
     leaf, so go() walks refineIdx within the active pass BEFORE stepping the screen index.
     Entering a refine pass seeds the cursor (idx 0 forward · last item backward) — or skips
     the whole pass if its queue is empty. Both queues are pure fns of s.picks, computed
     inside the SAME setState updater. */
  const go = useCallback(
    (d: number) => {
      if (d === 0) return;
      setState((s) => {
        const sq = buildSequence(s.kind, authed, s.loveSkipped, s.ai, s.picks, setupSteps, storeShell);
        const activeIdNow = sq[Math.min(Math.max(0, s.step), sq.length - 1)] ?? 'welcome';
        // ── refine re-entry: walk the queued leaves within the active pass before leaving ──
        if (REFINE_SCREENS.has(activeIdNow) && s.ai === true) {
          const q = queueFor(activeIdNow, s.picks, extrasOrder, refinementKeys);
          if (d > 0 && refineIdx < q.length - 1) { setRefineIdx(refineIdx + 1); return s; } // forward within the pass
          if (d < 0 && refineIdx > 0) { setRefineIdx(refineIdx - 1); return s; }            // backward within the pass
          // else: fall through to leave the pass (generic step below)
        }
        let n = Math.max(0, Math.min(sq.length - 1, s.step + d));
        const targetId = sq[n] ?? 'welcome';
        // entering a refine pass FORWARD → seed idx 0, or skip past it if the queue is empty
        if (REFINE_SCREENS.has(targetId) && d > 0) {
          const q = queueFor(targetId, s.picks, extrasOrder, refinementKeys);
          if (q.length === 0) { n = Math.min(sq.length - 1, n + 1); } else { setRefineIdx(0); }
        }
        // entering a refine pass BACKWARD → land on its LAST item, or keep stepping back if empty
        if (REFINE_SCREENS.has(targetId) && d < 0) {
          const q = queueFor(targetId, s.picks, extrasOrder, refinementKeys);
          if (q.length === 0) { n = Math.max(0, n - 1); } else { setRefineIdx(q.length - 1); }
        }
        return { ...s, step: n };
      });
    },
    [authed, refineIdx, extrasOrder, refinementKeys, storeShell, setupSteps],
  );

  /* Absolute jump to a screen by id (resolves to its index in the filtered seq).
     Used by the two non-linear transitions: the ?resume bounce + the account gate. */
  const goToId = useCallback(
    (id: ScreenId) => {
      setState((s) => {
        const sq = buildSequence(s.kind, authed, s.loveSkipped, s.ai, s.picks, setupSteps, storeShell);
        const i = sq.indexOf(id);
        return i >= 0 ? { ...s, step: i } : s;
      });
    },
    [authed, storeShell, setupSteps],
  );

  /* ── Hardware / browser / swipe Back interception (owner bug 2026-06-15) ──────
     The screens are React state (go(d)), so without this the device hardware Back
     button, the browser Back button, and the mobile swipe-back gesture are NOT
     intercepted — they pop the whole page out of onboarding, landing the couple on
     whatever loaded before it (for dashboard-entry that was the legacy
     /dashboard/create-event picker = "the old onboarding"). We make every form of
     Back WALK the onboarding steps instead, exactly like the on-screen "‹" button.

     Pattern: keep exactly ONE sentinel history entry on top of the stack while the
     shell is mounted. Each Back press pops the sentinel → we step the flow back one
     screen (go(-1), which already handles the refine / style sub-steps) and re-arm a
     fresh sentinel so the NEXT Back is caught too. On the first screen (step 0) we
     let the pop through so the couple leaves onboarding cleanly. Forward navigation
     stays pure state (no pushState), so the sentinel always sits on top. The on-screen
     "‹" button is unchanged — it still calls go(-1) directly and already works. */
  const goRef = useRef(go);
  goRef.current = go;
  // canGoBack mirrors the on-screen "‹" rule: Back is a step-back on every screen except
  // the first, where it exits onboarding.
  // 🚪 "THE FIRST SCREEN" IS STEP 0, NEVER A SCREEN ID (owner 2026-10-26, "doesn't have a
  // cancel"). This used to read `activeId !== 'welcome'` — but 'welcome' is in
  // REMOVED_SCREENS and is never in the approved list either, so it is NEVER active: the
  // "exit on the first screen" branch was dead, the "‹" on the real first screen
  // (`w_names`) called go(-1) and clamped to 0 (a button that did nothing), and the
  // hardware/browser Back on that screen re-armed the sentinel forever — no way out at all.
  const canGoBackRef = useRef(false);
  canGoBackRef.current = !onFirstScreen;
  // 🔙 The "Add your own supplier" sheet open → Back closes the sheet and stays on this screen (QA 15 Dec 2026).
  const byoOpenRef = useRef(false);
  byoOpenRef.current = byoOpen;
  // Flipped true the instant the final commit→dashboard navigation begins, so a
  // popstate fired during teardown is ignored (never re-steps the flow as we leave).
  const exitingOnbRef = useRef(false);
  useEffect(() => {
    if (finishing) exitingOnbRef.current = true;
  }, [finishing]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Spread the existing state so Next's internal history markers ride along on the
    // sentinel entry (keeps the App Router's popstate handling happy).
    const arm = () =>
      window.history.pushState({ ...(window.history.state ?? {}), snOnboarding: true }, '');
    arm();
    const onPop = () => {
      if (exitingOnbRef.current) return;
      if (byoOpenRef.current) {
        setByoOpen(false);
        arm();
        return;
      }
      if (canGoBackRef.current) {
        goRef.current(-1);
        arm(); // re-arm — same URL, so the address bar never changes
      } else {
        // First screen — allow the real exit. The sentinel is already gone; pop the
        // original /onboarding entry to return to the page that preceded onboarding.
        exitingOnbRef.current = true;
        window.history.back();
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // Mount-once: go + canGoBack are read through refs (always current) so the
    // listener stays stable and the sentinel isn't re-pushed on every step.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* The "What would you love?" picker starts empty — nothing pre-selected (owner 2026-06-05). */

  /* Find-vendor (step 12): fetch REAL reception venues once on entry — the same
     criteria-based engine the dashboard reception search uses (no eventId). Cached
     after the first load (no re-fetch on back/forward) so the screen doesn't flicker. */
  useEffect(() => {
    if (activeId !== 'find' || venues !== null || venuesLoading) return;
    setVenuesLoading(true);
    // Hold the "Finding the best venues for you…" skeleton for a beat so the search
    // always reads as a deliberate moment as vendors populate, never a flash (owner 2026-06-05).
    const startedAt = Date.now();
    const MIN_SKELETON_MS = 700;
    searchOnboardingReceptionVenues({
      kind: state.kind,
      faith: state.faith,
      receptionSettings: state.prefs.reception,
      region: state.region,
      pax: state.pax,
      // Only the discrete "specific" dates schedule-filter venues; a flexible
      // window-mode couple isn't date-constrained, so leave it unscoped.
      dateCandidates: state.dateMode === 'specific' ? state.dateCandidates : undefined,
    })
      .then((rows) => setVenues(rows))
      .catch(() => setVenues([]))
      .finally(() => {
        const wait = Math.max(0, MIN_SKELETON_MS - (Date.now() - startedAt));
        setTimeout(() => setVenuesLoading(false), wait);
      });
  }, [activeId, venues, venuesLoading, state.kind, state.faith, state.prefs.reception, state.region, state.pax, state.dateMode, state.dateCandidates]);

  /* Step-14 "Reach my best matches" gate (owner 2026-06-05): the card only shows when
     the AI actually found best-fit vendors. getOnboardingVendorCounts returns null when
     there are no real matches (it never reports a discouraging "0 fit you"), so a non-null
     result = matches exist → show the card + drive the inquiry fan-out (sendTopInquiries);
     null / error → hide it + never fan out. Fetched once on the congrats→plan stretch
     (step ≥ 13) so it's ready by step 14. */
  useEffect(() => {
    // Only a flow that still walks the congrats stretch asks (the guided first login's 3 questions never do).
    if (!seq.includes('congrats') || seq.indexOf(activeId) < seq.indexOf('congrats') || matchTried) return;
    setMatchTried(true);
    getOnboardingVendorCounts({
      kind: state.kind,
      faith: state.faith,
      receptionSettings: state.prefs.reception,
      picks: state.picks,
      region: state.region,
      pax: state.pax,
    })
      .then((c) => { const ok = c !== null; setMatchAvail(ok); setState((s) => ({ ...s, sendTopInquiries: ok })); })
      .catch(() => { setMatchAvail(false); setState((s) => ({ ...s, sendTopInquiries: false })); });
  }, [activeId, seq, matchTried, state.kind, state.faith, state.prefs.reception, state.picks, state.region, state.pax]);

  /* Pre-add the pick-matched recommended in-app services when the couple reaches Boost &
     enhance (owner 2026-06-05 · "Matched to their picks"). One-time latch (servicesSeeded) so a
     removed recommendation isn't re-added; they become normal, removable entries that feed the
     services-summary 20%-off total. */
  useEffect(() => {
    if (activeId !== 'services' || state.servicesSeeded) return;
    const rec = recommendedInappFor(state.picks);
    setState((s) => ({
      ...s,
      interestedServices: Array.from(new Set([...rec, ...s.interestedServices])),
      servicesSeeded: true,
    }));
  }, [activeId, state.servicesSeeded, state.picks]);

  /* Experience-persona derive (0016 · flag-gated · owner 2026-06-21). On entering the
     reveal, resolve the persona from the 5 axes and derive the WHOLE plan — picks +
     refinements + palette feel + signature in-app services. Deterministic + idempotent
     (re-runs only when an axis answer changes), so going back to edit an answer re-derives.
     pickerTouched is latched so applyBudgetHighlight can't re-seed picks over the derived
     set. The legacy 53-tile picker is dropped from the flow when the flag is on — the persona
     IS the plan; the existing commit already reads picks/refinements/feel/interestedServices. */
  useEffect(() => {
    // Fires as soon as the 5 quiz answers are complete (was gated to the `exp_reveal`
    // screen, which the owner removed 2026-06-22 — so we derive on answer-complete instead).
    // Idempotent + re-runs when an axis answer changes, so editing an answer re-derives.
    if (!EXPERIENCE_QUIZ_ENABLED) return;
    const axes = state.experienceAxes;
    if (EXP_AXES.some((a) => !axes[a.id])) return; // wait until all 5 axes are answered
    const personaKey = resolvePersona(axes);
    const plan = derivePlanFromPersona(personaKey, axes);
    setState((s) => {
      if (s.experiencePersona === personaKey && s.picks.length > 0) return s; // already derived for this persona
      return {
        ...s,
        experiencePersona: personaKey,
        picks: plan.picks,
        pickerTouched: true,
        refinements: plan.refinements,
        interestedServices: Array.from(new Set([...plan.services, ...s.interestedServices])),
        prefs: { ...s.prefs, feel: plan.feel },
      };
    });
  }, [state.experienceAxes]);

  /* picker card tap — toggles the pick (multi); latches pickerTouched. */
  const pickChip = (cat: string) => {
    setState((s) => {
      const has = s.picks.includes(cat);
      return { ...s, picks: has ? s.picks.filter((x) => x !== cat) : [...s.picks, cat], pickerTouched: true };
    });
  };

  /* ════ LOVE STAGE handlers (prototype loveStart · loveSkipStage · onLove · drop · pick ·
     anchors · milestones · pickTone) — the love-story DATA writes into state.loveStory /
     storyTone. COVERT: only the couple's wedding-website "Our Love Story". ════ */

  /* love_intro gate — "Tell it" enters the stage (loveSkipped false → forward). */
  const loveStart = useCallback(() => {
    setState((s) => (s.loveSkipped ? { ...s, loveSkipped: false } : s));
    go(1);
  }, [go]);
  /* love_intro gate — "Add it later" drops the love collection screens + jumps to
     'region' (the screen right after the love stage — date now PRECEDES the stage,
     owner 2026-06-08 reorder). Single setState so the recomputed sequence already
     excludes the love screens when we resolve 'region''s index. */
  const loveSkip = useCallback(() => {
    setState((s) => {
      const sq = buildSequence(s.kind, authed, true, s.ai, s.picks, setupSteps, storeShell);
      const i = sq.indexOf('region');
      return { ...s, loveSkipped: true, step: i >= 0 ? i : s.step };
    });
  }, [authed, storeShell, setupSteps]);

  /* ════ DREAM TEAM · the AI gate (prototype aiAnswer) ════
     The two in-screen CTAs on `aigate`. Yes → state.ai=true reveals the AI-gated
     picker+prefs (PR-2 interim set); No → state.ai=false skips them straight to
     account → congrats. go(1) then re-derives the sequence with the fork set, so the
     next screen is picker (Yes) or account (No) automatically. */
  const aiAnswer = useCallback(
    (yes: boolean) => {
      setState((s) => ({ ...s, ai: yes }));
      go(1);
    },
    [go],
  );

  /* small typed writers into state.loveStory.* (mirror onLoveText / onLoveYear). */
  const patchLove = useCallback(
    (p: Partial<OnboardingState['loveStory']>) =>
      setState((s) => ({ ...s, loveStory: { ...s.loveStory, ...p } })),
    [],
  );
  const setLoveText = (k: keyof OnboardingState['loveStory'], v: string) =>
    patchLove({ [k]: v } as Partial<OnboardingState['loveStory']>);
  const setLoveYear = (k: keyof OnboardingState['loveStory'], v: string) =>
    patchLove({ [k]: (v || '').replace(/[^0-9]/g, '') } as Partial<OnboardingState['loveStory']>);

  /* S1 · Spark sensory chip — drops a stem opener into spark only if it's still empty. */
  const dropSpark = (stem: string) => {
    setState((s) => {
      const ls = s.loveStory;
      const spark = ls.spark.trim() ? ls.spark : stem;
      return { ...s, loveStory: { ...ls, spark_anchor: stem, spark } };
    });
  };
  /* S1 · Almost cue — sets the obstacle_kind enum (the couple still finishes the sentence). */
  const pickCue = (kind: string) => patchLove({ obstacle_kind: kind });
  /* S1 · guilt-free Almost exit — clears the obstacle so the reveal gracefully omits it. */
  const skipAlmost = () => {
    patchLove({ obstacle: '', obstacle_kind: '', obstacle_kept: '' });
    go(1);
  };

  /* S2 · setting chip — seeds the proposal stem's OPENING only if still empty. */
  const PROP_OPENING: Record<string, string> = {
    beach: 'on the beach, ', surprise: 'completely out of nowhere, ', home: 'at home, ',
    trip: 'on a trip, ', meaningful: 'somewhere that already meant everything, ',
  };
  const pickProposal = (setting: string) => {
    setState((s) => {
      const ls = s.loveStory;
      const open = PROP_OPENING[setting] || '';
      const proposal = ls.proposal.trim() ? ls.proposal : open;
      return { ...s, loveStory: { ...ls, proposal_setting: setting, proposal } };
    });
  };
  /* S2 · who-asked — proposal_voice (unlocks the two-voice braid + re-points the feel prompt). */
  const pickProposalVoice = (voice: string) => patchLove({ proposal_voice: voice });

  /* S3 · 2×2 anchor tile inline value. */
  const setAnchor = (k: keyof OnboardingState['loveStory']['anchors'], v: string) =>
    setState((s) => ({ ...s, loveStory: { ...s.loveStory, anchors: { ...s.loveStory.anchors, [k]: v } } }));

  /* S4 · tone chip — storyTone (the website story voice). */
  const pickTone = (t: 'warm' | 'playful' | 'formal') => patch({ storyTone: t });

  /* S3 · milestone mini-form (add / edit / remove). Auto-sorts on every change. */
  const sortLoveMilestones = (ms: OnboardingState['loveStory']['milestones']) =>
    [...ms].sort((a, b) => {
      const k = (m: { year?: string; month?: string; day?: string }) =>
        (parseInt(m.year || '', 10) || 0) * 10000 + (parseInt(m.month || '', 10) || 0) * 100 + (parseInt(m.day || '', 10) || 0);
      return k(a) - k(b);
    });
  const weddingYearLocal = () => {
    const iso = state.dateCandidates[0] || state.windowStart || '';
    if (iso) { const y = parseInt(String(iso).slice(0, 4), 10); if (y) return y; }
    return new Date().getFullYear() + 1;
  };
  const openMomentForm = (editIdx?: number) => {
    if (typeof editIdx === 'number') {
      const m = state.loveStory.milestones[editIdx];
      setMomentEditIdx(editIdx);
      setMfTitle(m?.title || ''); setMfYear(m?.year || ''); setMfMonth(m?.month || ''); setMfDay(m?.day || '');
    } else {
      setMomentEditIdx(null);
      setMfTitle(''); setMfYear(String(Math.max(2000, weddingYearLocal() - 1))); setMfMonth(''); setMfDay('');
    }
    setMomentOpen(true);
  };
  const closeMomentForm = () => { setMomentOpen(false); setMomentEditIdx(null); };
  const submitMoment = () => {
    const title = mfTitle.trim();
    if (!title) return;
    let year = mfYear.replace(/[^0-9]/g, '').slice(0, 4);
    let month = mfMonth.replace(/[^0-9]/g, '').slice(0, 2);
    let day = mfDay.replace(/[^0-9]/g, '').slice(0, 2);
    if (parseInt(month, 10) < 1 || parseInt(month, 10) > 12) month = '';
    if (parseInt(day, 10) < 1 || parseInt(day, 10) > 31) day = '';
    if (!year) year = String(weddingYearLocal());
    setState((s) => {
      const ms = [...s.loveStory.milestones];
      if (momentEditIdx != null && ms[momentEditIdx]) ms[momentEditIdx] = { title, year, month, day };
      else ms.push({ title, year, month, day });
      return { ...s, loveStory: { ...s.loveStory, milestones: sortLoveMilestones(ms) } };
    });
    closeMomentForm();
  };
  const removeMoment = () => {
    if (momentEditIdx != null) {
      setState((s) => {
        const ms = s.loveStory.milestones.filter((_, i) => i !== momentEditIdx);
        return { ...s, loveStory: { ...s.loveStory, milestones: sortLoveMilestones(ms) } };
      });
    }
    closeMomentForm();
  };
  const MOMENT_CHIPS = ['First date', 'Pamamanhikan', 'Moved in together', 'Reunited', 'Got a pet', 'Met the family'];

  const patchPrefs = useCallback(
    (p: Partial<OnboardingState['prefs']>) => setState((s) => ({ ...s, prefs: { ...s.prefs, ...p } })),
    [],
  );

  /* PR-4 refine toggle — multi-select a leaf's option AND live-project the 3 projectable
     leaves (ceremony/catering/photo_video) onto prefs in the SAME setState so refinements +
     prefs stay atomically consistent (the recap + commit read prefs, never the raw blob).
     state.picks is NEVER mutated here — refine reads it, the picker writes it. */
  const patchRefine = useCallback((leaf: string, optKey: string) => {
    setState((s) => {
      const cur = s.refinements[leaf] ?? [];
      const nextLeaf = cur.includes(optKey) ? cur.filter((x) => x !== optKey) : [...cur, optKey];
      const refinements = { ...s.refinements, [leaf]: nextLeaf };
      return { ...s, refinements, prefs: { ...s.prefs, ...projectRefinementsToPrefs(refinements, s.faith) } };
    });
  }, []);

  /* mood = the stylist refinement (owner 2026-06-09). SINGLE-select: store the chosen style in
     refinements.stylist (taxonomy) AND derive prefs.feel via STYLE_TO_FEEL in the SAME setState so
     the palette swatches + the commit's moodFeelKey/basic_moodboard keep working. Tapping the
     selected style again clears both (lets the couple un-pick). */
  const pickStyle = useCallback((optKey: string) => {
    setState((s) => {
      const isOn = s.refinements.stylist?.[0] === optKey;
      return {
        ...s,
        refinements: { ...s.refinements, stylist: isOn ? [] : [optKey] },
        prefs: { ...s.prefs, feel: isOn ? null : feelForStyle(optKey) },
      };
    });
  }, []);

  /* find-vendor (step 12): toggle a reception venue in the shortlist (powers the
     recap count on screen 13). */
  const toggleShortlist = useCallback((vendorId: string, name: string) => {
    setState((s) => {
      const has = s.shortlist.some((v) => v.vendorId === vendorId);
      return {
        ...s,
        shortlist: has
          ? s.shortlist.filter((v) => v.vendorId !== vendorId)
          : [...s.shortlist, { vendorId, name }],
      };
    });
  }, []);

  /*
   * "PLAN AN EVENT TOGETHER" (owner 2026-09-29: "add partner (to become a
   * couple)"). A couple who confirmed each other on People arrive here with
   * both first names carried in sessionStorage (lib/onboarding/couple-handoff —
   * never the URL). Taken ONCE on mount; each name is seated only when the
   * person says whether they are the bride or the groom, and never over a name
   * they already typed. We do not guess who walks down the aisle.
   */
  const coupleCarry = useRef<CoupleCarry | null>(null);
  useEffect(() => {
    coupleCarry.current = takeCouple();
  }, []);
  /*
   * 🪪 THE SIDE ALREADY PICKED IS FILLED TOO (Lane P, owner 10 Nov, verbatim: *"It asked me who i am and
   * it did not fill it up."*). `selectRole` seats your row only at the moment of a pick — so a resumed
   * draft (or a role carried from the old role screen) arrived with "Groom" already chosen and the
   * GROOM · YOU boxes empty, and nothing ever filled them. Once, after the draft is read, the picked
   * side takes the account name through the SAME seat (`seatSelf`: own row only, empty boxes only,
   * never the partner's, never over anything typed). A carried couple still wins, through `seatCouple`.
   */
  const seatedOnArrival = useRef(false);
  useEffect(() => {
    if (!hydrated || seatedOnArrival.current) return;
    seatedOnArrival.current = true;
    setState((s) => {
      const seated: Partial<Record<'brideFirstName' | 'groomFirstName' | 'brideLastName' | 'groomLastName', string>> =
        coupleCarry.current ? seatCouple(s.role ?? '', coupleCarry.current, s) : seatSelf(s.role ?? '', selfName, s);
      if (Object.keys(seated).length === 0) return s;
      return {
        ...s,
        ...(seated.brideFirstName !== undefined ? { brideFirstName: sanitizeName(seated.brideFirstName) } : {}),
        ...(seated.groomFirstName !== undefined ? { groomFirstName: sanitizeName(seated.groomFirstName) } : {}),
        ...(seated.brideLastName !== undefined ? { brideLastName: sanitizeName(seated.brideLastName) } : {}),
        ...(seated.groomLastName !== undefined ? { groomLastName: sanitizeName(seated.groomLastName) } : {}),
      };
    });
  }, [hydrated, selfName]);

  const selectRole = (r: OnboardingRole) =>
    setState((s) => {
      // A carried couple wins; otherwise the person's OWN slot starts from their account name
      // (owner 2026-11-08 — own data starts filled, stays editable; the partner's slot never is).
      // A re-pick MOVES the untouched account name to the new own slot (moveSelf) — typed text never moves.
      const seated: Partial<Record<'brideFirstName' | 'groomFirstName' | 'brideLastName' | 'groomLastName', string>> =
        coupleCarry.current ? seatCouple(r, coupleCarry.current, s) : moveSelf(s.role, r, selfName, s);
      return {
        ...s,
        role: r,
        ...(seated.brideFirstName !== undefined ? { brideFirstName: sanitizeName(seated.brideFirstName) } : {}),
        ...(seated.groomFirstName !== undefined ? { groomFirstName: sanitizeName(seated.groomFirstName) } : {}),
        ...(seated.brideLastName !== undefined ? { brideLastName: sanitizeName(seated.brideLastName) } : {}),
        ...(seated.groomLastName !== undefined ? { groomLastName: sanitizeName(seated.groomLastName) } : {}),
      };
    });

  // No faith is pre-selected — the couple picks their tradition on the faith screen
  // (owner 2026-06-05: no prefilled onboarding values).
  const selectKind = (k: OnboardingKind) =>
    patch({
      kind: k,
      // Date-anchor pre-select: a Religious wedding pre-fills the faith from the
      // user's profile religion (page-validated as an active faith). Civil/Mixed
      // reset to empty as before. They can still change it on the faith screen.
      faith: k === 'religious' && religionDefault ? [religionDefault as OnboardingFaith] : [],
    });

  /* Experience-quiz axis pick (0016) — store the answer; the persona resolves on the reveal.
     setState (not patch) so the nested experienceAxes object merges instead of replacing. */
  const selectExp = (axis: ExpAxisId, key: string) =>
    setState((s) => ({ ...s, experienceAxes: { ...s.experienceAxes, [axis]: key } }));

  /* Intent dials (0016) — help level + vendor sourcing; captured after the quiz, before the reveal. */
  const selectHelp = (k: OnboardingState['helpLevel']) => patch({ helpLevel: k });
  const selectSource = (k: OnboardingState['vendorSourcing']) => patch({ vendorSourcing: k });

  const selectFaith = (f: OnboardingFaith) => {
    if (kind === 'mixed') {
      setState((s) => {
        const has = s.faith.includes(f);
        const next = has ? s.faith.filter((x) => x !== f) : [...s.faith, f];
        return { ...s, faith: next.length > 2 ? next.slice(next.length - 2) : next };
      });
    } else {
      patch({ faith: [f] });
    }
  };

  /* Pure-moment welcome handoff (owner 2026-06-05): the conversation collected
     role/kind/faith inline → jump straight to the Name screen (step 4). Stable
     identity so the WelcomeMoments effect dep doesn't re-fire. */
  const finishMoments = useCallback(() => {
    setMomentsDone(true);
    goToId('name'); // jump past the screens the moments intro already answered (id-addressed, civil-safe)
  }, [goToId]);

  /* Active faith chips the moment player offers — mirror the standalone faith
     screen's gate (admin /admin/wedding-types when available, else the soon flag),
     so coverage never narrows below what the couple could otherwise pick. */
  const momentFaithOptions = useMemo(
    () =>
      FAITH_CHIPS.filter((c) => (activeFaiths ? activeFaiths.includes(c.value) : !c.soon)).map((c) => ({
        value: c.value,
        label: c.label,
      })),
    [activeFaiths],
  );

  /* The conversational welcome plays only on the first arrival at step 0. */
  const momentsActive = activeId === 'welcome' && !momentsDone;

  /* ── name / monogram ── */
  const firstInitial = (s: string) => {
    const w = (s || '').replace(/[^A-Za-z]/g, '');
    return w ? w[0]!.toUpperCase() : '';
  };
  const bumpMono = () => {
    setMonoPop(true);
    if (popTimer.current) clearTimeout(popTimer.current);
    popTimer.current = setTimeout(() => setMonoPop(false), 170);
  };

  /* Couple display name for screens 13 (congrats) + 14 (Your Plan) — prototype [data-couple-name]. */
  const coupleDisplay = joinCoupleNames(state.brideFirstName, state.groomFirstName) || 'Maria & Juan'; // the one composition

  /* BYO vendor send — name required → accumulate into state.byoVendors (persisted
     to the draft + the commit payload), confirm truthfully, relabel the add button. */
  const sendByo = () => {
    const name = byoName.trim();
    if (!name) return;
    const person = byoPerson.trim();
    const email = byoEmail.trim();
    setByoOpen(false);
    // Functional update so two quick "Send" taps can't clobber each other's entry.
    setState((s) => ({ ...s, byoVendors: [...s.byoVendors, { name, person, email }] }));
    setByoDone(
      `✓ ${name} added to your wedding. They'll appear in your dashboard's supplier list, where you can track and manage them.`,
    );
    setByoAdded(true);
    setByoName('');
    setByoPerson('');
    setByoEmail('');
  };
  const monoDesign = MONO_DESIGNS[state.monogramDesign] ?? MONO_DESIGNS[0]!;
  /* Only show the live monogram once BOTH first-name initials exist (owner 2026-06-05) —
     before that the figure shows a quiet hint instead of a "· & ·" placeholder. */
  const monoBi = firstInitial(state.brideFirstName);
  const monoGi = firstInitial(state.groomFirstName);
  const monoReady = monoBi !== '' && monoGi !== '';
  const cycleDesign = () => {
    // Cycling to a new design un-finalizes (owner 2026-06-08) — a fresh mark must be
    // re-confirmed via "Use this monogram" before Continue re-enables.
    patch({ monogramDesign: (state.monogramDesign + 1) % MONO_DESIGNS.length, monogramFinalized: false });
    bumpMono();
  };

  /* ── love stage derived ── */
  // The render context the weaver needs beyond the love-story blob (names + date + place).
  const lovePlaceLabel = (() => {
    const k = state.places[0];
    if (!k) return null;
    const c = cityByKey(k);
    if (c) return c.n;
    const rk = resolvePick(k).rk;
    return rk ? (REGLABEL[rk] ?? null) : null;
  })();
  /* The wedding YEAR(S) for the love timeline + reveal dateline (owner 2026-06-08 — "the
     year will be the year on the wedding date. if there are two years, then show both
     until … one is chosen"). Distinct calendar years across the couple's candidate dates
     (specific mode) or the flexible window (window mode). One year → "2027"; two →
     "2026 / 2027" until they narrow to a single year. With the date step now placed BEFORE
     the love stage, this is set by the time the timeline renders. */
  const weddingYearLabel = (() => {
    const years = new Set<number>();
    const add = (iso: string | null | undefined) => {
      const y = iso ? parseInt(String(iso).slice(0, 4), 10) : 0;
      if (y) years.add(y);
    };
    if (state.dateMode === 'specific') state.dateCandidates.forEach(add);
    else { add(state.windowStart); add(state.windowEnd); }
    const sorted = [...years].sort((a, b) => a - b);
    if (sorted.length === 0) return null; // no date yet → weave-story falls back to weddingYear()
    return sorted.slice(0, 2).join(' / ');
  })();
  const weaveCtx: WeaveContext = {
    brideFirst: state.brideFirstName,
    groomFirst: state.groomFirstName,
    brideLast: state.brideLastName,
    groomLast: state.groomLastName,
    weddingDateIso: state.dateCandidates[0] || state.windowStart || null,
    weddingYearLabel,
    placeLabel: lovePlaceLabel,
  };
  const loveTone: StoryTone = state.storyTone ?? 'warm';
  // S4 live one-line preview + S5 reveal HTML — all pure, instant (no fake "weaving" delay).
  const tonePreviewHtml = `&ldquo;${toneLine(loveTone, state.loveStory)}&rdquo;`;
  const lovePreviewMasthead = weaveMasthead(state.loveStory, weaveCtx);
  const lovePreviewPull = weavePullQuote(state.loveStory);
  const lovePreviewProse = weaveStory(loveTone, state.loveStory, weaveCtx);
  const lovePreviewTimeline = weaveTimeline(state.loveStory, weaveCtx);
  // S3 milestone rows for the in-screen (collection) timeline — derived anchors + user moments.
  const loveTLRows = milestoneRows(state.loveStory, weaveCtx);
  // The greyed duet name-pills on the hook (display-only).
  const loveDuetBride = state.brideFirstName.trim() || 'You';
  const loveDuetGroom = state.groomFirstName.trim() || 'Them';
  // S2 other-side feel prompt — name the partner when we can.
  const feelPrompt = (() => {
    const v = state.loveStory.proposal_voice;
    const b = state.brideFirstName.trim();
    const g = state.groomFirstName.trim();
    const other = v === 'me' ? b : v === 'them' ? g : '';
    return other ? `${other} — how did it actually feel right then?` : 'How did you actually feel right then?';
  })();

  /* ── pax ── */
  const pax = state.pax ?? 150;
  const paxTier = paxTierFor(pax);
  const paxFill = ((Math.min(500, Math.max(10, pax)) - 10) / (500 - 10)) * 100;

  /* ── budget (text box + line picker + band-on-photo · owner 2026-06-02) ── */
  const budgetBandValue = state.budgetBand ?? 'classic';
  const budgetFloorV = budgetFloor(pax); // recommended-lowest for this guest count
  const budgetCeilingV = budgetCeiling(pax);
  const budgetSet = state.budgetBand != null; // false until the couple sets a budget — drives the unset (empty) display
  const budgetView = (() => {
    const tier = paxTier.t;
    if (budgetBandValue === 'no_limit') {
      return { dataBand: 'luxury', img: `budget/${tier}_luxury`, label: 'No limit', tag: 'No ceiling', rangeText: 'The best of everything' };
    }
    const b = BUDGET_BANDS.find((x) => x.value === budgetBandValue) ?? BUDGET_BANDS[2]!;
    const lo = bandLo(b.med, pax);
    const hi = bandHi(b.med, pax);
    return { dataBand: budgetBandValue, img: `budget/${tier}_${budgetBandValue}`, label: b.label, tag: b.tag, rangeText: `${fmtPeso(lo)} – ${fmtPeso(hi)}` };
  })();
  /* The working-budget value shown in the text box + slider. Their typed/dragged
     amount, else the current band's MAX for the pax (the "set to max of range" default). */
  const budgetEff = effectiveBudgetPesos(budgetBandValue, state.budgetAmount, pax);
  const budgetSliderVal = Math.min(budgetCeilingV, Math.max(budgetFloorV, budgetEff ?? bandHi(5000, pax)));
  const budgetFill =
    budgetCeilingV > budgetFloorV
      ? ((budgetSliderVal - budgetFloorV) / (budgetCeilingV - budgetFloorV)) * 100
      : 0;
  /* Apply a budget choice. Re-seeds the picker (cascade) only when the BAND changes —
     "when i press back and click a new working budget, the recommended on what you love
     need to change as well" (owner 2026-06-02). Amount nudges within a band don't re-seed. */
  const applyBudget = useCallback(
    (band: string, amount: number | null) => {
      const bandChanged = (state.budgetBand ?? 'classic') !== band;
      patch({
        budgetBand: band,
        budgetAmount: amount,
        ...(bandChanged ? { pickerTouched: false } : {}),
      });
    },
    [patch, state.budgetBand],
  );
  const onBudgetBandPill = useCallback(
    (b: { value: string; med: number }) => {
      applyBudget(b.value, b.value === 'no_limit' ? null : bandHi(b.med, pax));
    },
    [applyBudget, pax],
  );
  const onBudgetAmount = useCallback(
    (raw: number) => {
      if (!Number.isFinite(raw)) return;
      const clamped = Math.max(budgetFloorV, Math.min(budgetCeilingV, Math.round(raw)));
      applyBudget(nearestBand(clamped, pax).value, clamped);
    },
    [applyBudget, budgetFloorV, budgetCeilingV, pax, nearestBand],
  );
  /* Text-box buffer: free typing while focused, clamp-to-floor on commit (blur/Enter)
     so the box "won't accept anything lower than the recommended floor" without
     fighting the keystrokes (owner 2026-06-02). When unfocused it mirrors the slider. */
  const [budgetInput, setBudgetInput] = useState('');
  const [budgetFocused, setBudgetFocused] = useState(false);
  const commitBudgetInput = useCallback(() => {
    setBudgetFocused(false);
    const n = Number(budgetInput.replace(/[^\d]/g, ''));
    if (budgetInput.trim() !== '' && Number.isFinite(n) && n > 0) onBudgetAmount(n);
  }, [budgetInput, onBudgetAmount]);

  /* Budget starts HALFWAY (owner 2026-06-08 — "working budget must start half way"):
     the first time the couple reaches the budget screen with no budget set yet, seed it
     to the midpoint of the recommended [floor, ceiling] range for their pax. onBudgetAmount
     clamps + snaps to the nearest band, so budgetSet flips true and the slider opens
     centered. They can still drag/type or choose "No limit" from there. */
  useEffect(() => {
    if (activeId !== 'budget') return;
    if (state.budgetBand != null) return; // already set / chose "No limit"
    if (state.pax == null) return; // need a guest count to derive the range
    onBudgetAmount(Math.round((budgetFloorV + budgetCeilingV) / 2));
  }, [activeId, state.budgetBand, state.pax, budgetFloorV, budgetCeilingV, onBudgetAmount]);

  /* ── per-step chrome ── */
  const canContinue = (() => {
    switch (activeId) {
      case 'welcome':
        return true;
      case 'role':
        return role !== null;
      case 'kind':
        return kind !== null;
      case 'faith':
        return isCivil ? true : faith.length >= 1;
      case 'name':
        // All four name fields required — they auto-register the couple as the
        // bride + groom guests at commit, and go on the invitation/website/monogram.
        // PLUS the monogram must be finalized (owner 2026-06-08 — "the monogram …
        // must finalize before they can click continue").
        return (
          state.brideFirstName.trim().length > 0 &&
          state.brideLastName.trim().length > 0 &&
          state.groomFirstName.trim().length > 0 &&
          state.groomLastName.trim().length > 0 &&
          state.monogramFinalized
        );
      case 'w_names':
        // "Which one is you?" answered, and both first names (they go on the invitation); last names optional.
        return weddingNamesReady(state);
      case 'w_eventname':
        // "Name your wedding" (Lane P): a name with a letter or digit — prefilled from the names, so it starts ready.
        return weddingEventNameReady(state);
      case 'w_kind':
        return state.kind !== null && (state.kind === 'civil' || state.faith.length >= 1);
      case 'w_area':
        return state.places.length >= 1;
      case 'w_pax':
      case 'w_budget':
      case 'w_colours':
        return true;
      case 'date':
        // 🗓 "Not sure yet" never ends blank: it ends in a 1–3 month pick (owner 2026-11-17).
        if (state.dateMode === 'months') return (state.dateMonths ?? []).length >= 1;
        return state.dateMode === 'specific' ? state.dateCandidates.length >= 1 : state.windowStart !== null && state.windowEnd !== null;
      case 'region':
        return state.places.length >= 1;
      case 'pax':
        return state.pax !== null;
      case 'budget':
        return state.budgetBand !== null;
      case 'team_basics':
        // Seeds state.picks — a Yes-to-AI couple always picks at least one essential.
        return state.picks.length > 0;
      // Love stage — every screen is optional, nothing blocks Continue.
      case 'love_intro':
      case 'love_spark':
      case 'love_almost':
      case 'love_proposal':
      case 'love_milestones':
      case 'love_tone':
      case 'love_preview':
        return true;
      // Experience-persona quiz (0016) — each axis must be answered before Continue
      // (the persona resolves from all 5); the reveal is read-only.
      case 'exp_for_whom':
      case 'exp_feel':
      case 'exp_energy':
      case 'exp_roots':
      case 'exp_effort': {
        const axisId = activeId.slice(4) as ExpAxisId; // strip the 'exp_' prefix
        return state.experienceAxes[axisId] != null;
      }
      case 'exp_help':
        return state.helpLevel != null;
      case 'exp_source':
        return state.vendorSourcing != null;
      case 'exp_reveal':
        return true;
      default:
        // 🎟 A setup card waits for its answer (a quick answer counts).
        if (activeId.startsWith('setup_') && setupAnswers) return setupCardAnswered(activeId as SetupCardId, setupAnswers);
        return true;
    }
  })();

  /* ── budget tier + label for the palette feel photo (prototype budgetTier/budgetBandLabel) ── */
  const budgetTier = budgetTierBand(state.budgetBand ?? 'classic');
  const budgetLabel = (BUDGET_BANDS.find((x) => x.value === (state.budgetBand ?? 'classic')) ?? BUDGET_BANDS[2]!).label;

  /* Continue label per screen. `mood` (the terminal AI screen) carries the "Looks good"
     flourish via NEXT_LABEL_BY_ID (PR-3 — the retired prefs sub-stepper supplied it before).
     PR-4: a refine screen's CHROME CTA reads "Next service" while there are more queued
     leaves in the pass, then "Continue" on the last leaf (go() walks refineIdx, then steps). */
  /* When the flag is ON the paywall tail (plan/bundle/services/summary) is dropped, so the LAST
     screen (congrats) is the free terminal — its chrome CTA commits → dashboard, not advance. */
  const isLastScreen = stepClamped === seq.length - 1;
  // 🧭 The run's last question makes the event (drawing § Steps 3–5: "Area's Continue becomes Create my event").
  const nextLabel = isLastScreen && approvedFlow
    ? 'Create my event'
    : isLastScreen && EXPERIENCE_QUIZ_ENABLED
    ? 'Go to my dashboard'
    : REFINE_SCREENS.has(activeId)
    ? (refinePosClamped < activeRefineQueue.length - 1 ? 'Next service' : 'Continue')
    : (NEXT_LABEL_BY_ID[activeId] ?? 'Continue');

  /* ── kind hero ── */
  const kindPhoto = KIND_PHOTO[kind ?? 'religious'];

  /* ── faith adaptive content (prototype buildFaith) ── */
  const faithView = (() => {
    if (kind === 'civil') {
      return {
        mode: 'civil' as const,
        eyebrow: 'Civil ceremony',
        h1: 'No tradition to set',
        sub: 'A judge or registrar officiates — we’ll skip the faith step.',
        photo: { img: 'wed_civil', cap: 'A civil ceremony' },
      };
    }
    if (kind === 'mixed') {
      return {
        mode: 'mixed' as const,
        eyebrow: 'Your two traditions',
        h1: 'Which two traditions?',
        sub: 'Pick the two faiths you’ll both honor — we’ll match suppliers for each.',
        photo: { img: 'wed_mixed', cap: 'An interfaith wedding' },
      };
    }
    const firstF = faith[0] as OnboardingFaith | undefined;
    return {
      mode: 'religious' as const,
      eyebrow: 'Your tradition',
      h1: 'Your ceremony tradition',
      sub: 'We’ll match suppliers who know your faith’s protocols.',
      // No faith picked yet → neutral placeholder (gradient) instead of defaulting to Catholic.
      photo: firstF ? FAITH_PHOTO[firstF] : { img: 'wed_none', cap: 'Pick your tradition' },
    };
  })();

  /* ── region nugget ── */
  // (region nugget retired — the Top-30 location step renders its own carousel + per-city nuggets)

  const sel = (cond: boolean) => (cond ? ' sel' : '');

  /* ── find-vendor (step 12) + recap (step 13) derived values · WAVE 2 real data ── */
  const receptionKey = state.prefs.reception[0];
  const findSettingLabel = receptionKey ? (RECEPTION_SETTING_LABEL[receptionKey] ?? null) : null;
  const findHeading = findSettingLabel
    ? `${findSettingLabel} venues that fit your wedding.`
    : 'Reception venues that fit your wedding.';

  /* ── Dream Team payoff stats (team_payoff + aigate proof line) ──
     FACTUAL only (no inflation): `matched` = the reception venues the find search
     actually returned; `shortlisted` = venues the couple tapped onto their shortlist;
     `hoursSaved` is a transparent derived estimate (~2.8 hrs of legwork per matched
     venue, floored at 8). `venuePool` is the plausible total pool we searched within
     (admin-tunable constant; never below `matched`). NO login on team_payoff (owner
     stripped it 2026-06-07). */
  const teamMatched = venues?.length ?? 0;
  const teamShortlisted = state.shortlist.length;
  const teamHoursSaved = Math.max(8, Math.round(teamMatched * 2.8));
  const starStr = (r: number) => {
    const full = Math.max(0, Math.min(5, Math.round(r)));
    return '★★★★★'.slice(0, full) + '☆☆☆☆☆'.slice(0, 5 - full);
  };
  const cap = (s: string | null | undefined) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : null);
  const recapDate = (() => {
    if (state.dateMode === 'window' && state.windowStart && state.windowEnd) return 'A flexible window';
    if (state.dateMode === 'months') return dateMonthsWords(state.dateMonths ?? []);
    const cands = (state.dateCandidates ?? []).filter(Boolean);
    if (cands.length === 1) {
      try {
        return formatRecordedAt(cands[0]!) ?? cands[0]!;
      } catch {
        return cands[0]!;
      }
    }
    if (cands.length > 1) return `${cands.length} possible dates`;
    return 'To be set';
  })();
  const recapWhere = REGLABEL[state.region ?? 'ncr'] ?? 'Philippines';
  const recapGuests = state.pax != null ? formatCount(state.pax) : '—';

  /* ── Full congrats recap + services-summary extras (owner 2026-06-05) ── */
  const isHelper = state.role === 'helper';
  const recapType = (() => {
    if (state.kind === 'civil') return 'Civil';
    const fl = state.faith.map((f) => FAITH_LABEL[f] ?? cap(f)).filter((x): x is string => Boolean(x));
    if (state.kind === 'mixed') return `Mixed${fl.length ? ' · ' + fl.join(' & ') : ''}`;
    if (state.kind === 'religious') return `Religious${fl[0] ? ' · ' + fl[0] : ''}`;
    return null;
  })();
  const recapLocations = (() => {
    const names = (state.places ?? [])
      .map((k) => {
        const c = cityByKey(k);
        if (c) return c.n;
        const rk = resolvePick(k).rk;
        return rk ? (REGLABEL[rk] ?? null) : null;
      })
      .filter((x): x is string => Boolean(x));
    return names.length ? Array.from(new Set(names)).join(' · ') : null;
  })();
  const recapBudget = (() => {
    if (!state.budgetBand) return null;
    if (state.budgetBand === 'no_limit') return 'No limit';
    const band = BUDGET_BANDS.find((b) => b.value === state.budgetBand);
    const eff = effectiveBudgetPesos(state.budgetBand, state.budgetAmount, state.pax ?? 150);
    return [band?.label, eff ? fmtPeso(eff) : null].filter(Boolean).join(' · ') || null;
  })();
  const recapServices = state.picks.length
    ? `${state.picks.length} chosen — ${state.picks.slice(0, 6).map((p) => PICK_LABEL[p] ?? p).join(', ')}${state.picks.length > 6 ? '…' : ''}`
    : null;
  const recapReception = state.prefs.reception.length
    ? state.prefs.reception.map((k) => RECEPTION_SETTINGS.find((x) => x[2] === k)?.[1] ?? k).join(', ')
    : null;
  const recapMood = state.prefs.feel ? (FEELLBL[state.prefs.feel] ?? cap(state.prefs.feel)) : null;
  /* countdown anchor — the nearest picked date (earliest candidate · window start) */
  const earliestDateISO =
    state.dateMode === 'window'
      ? state.windowStart
      : ((state.dateCandidates ?? []).filter(Boolean).slice().sort()[0] ?? null);

  /* ════ THE DASHBOARD BLOOM (congrats screen) ════ the reveal that makes the couple feel
     their wedding website already exists (prototype buildDashboard · port plan §3). All values
     derive from captured state — no new authoritative state. COVERT: the love block is titled
     ONLY "Our Love Story"; never a song / editorial / Pakanta surface. */
  // Surnames for the identity headline — prefer captured last names, else fall back to first names.
  const bloomSurnameA = state.brideLastName.trim() || state.brideFirstName.trim() || 'Maria';
  const bloomSurnameB = state.groomLastName.trim() || state.groomFirstName.trim() || 'Juan';
  // Partner first name for the share footer "Show {partner} 💍" row (groom side, mirrors prototype).
  const bloomPartnerName = state.groomFirstName.trim() || 'them';
  // 🔗 THE ADDRESS STEP 2 PROMISED (walk 13 Nov 2026, F-W2-12). This was its own "display-only" spelling
  // (bride + "and" + groom → setnayan.com/wandaandindigo), an address that never exists — a 404 — while "Name your
  // wedding" showed, and the commit mints, `slugify(event name)` (`generateUniqueSlug(displayName)` →
  // setnayan.com/wanda-indigo). One spelling now: the same `slugify(weddingEventName(state))` as step 2.
  const coupleSlug = slugify(weddingEventName(state)) || 'yourwedding';
  // Does the couple actually have a love story, or did they skip / leave it blank?
  const bloomHasStory =
    !state.loveSkipped &&
    Boolean(
      state.loveStory.spark.trim() ||
        state.loveStory.how_we_met.trim() ||
        state.loveStory.spark_why.trim() ||
        state.loveStory.proposal.trim(),
    );
  // The woven "Our Love Story" prose — same call the love-stage reveal uses (loveTone + weaveCtx).
  const bloomStoryProse = bloomHasStory ? weaveStory(loveTone, state.loveStory, weaveCtx) : null;

  /* services summary (16): pick-matched recommendations */
  const recommendedSet = useMemo(() => new Set(recommendedInappFor(state.picks)), [state.picks]);

  /* ════ THE MIRROR ════ a live wedding-website preview ribbon that accretes one real
     element with every answer (prototype Onboarding_Wedding_Adaptive_Flow §3 · port plan §4).
     Born at the `name` screen (the moment the couple has names + a mark to show); hidden on
     the welcome moments, the love reveal, and the final recap/plan/summary screens (those are
     themselves full previews, so the mini-mirror would be redundant). It is a pure read-model
     of OnboardingState — no new authoritative state, no interaction beyond an optional caption
     peek. COVERT: it surfaces only wedding-website-shaped facts (names, mark, tone-voice, kind,
     place, guests, date, reception) — never a song / editorial / Pakanta chip. */
  const mirror = useMemo(() => {
    const nameAt = seq.indexOf('name');
    const here = seq.indexOf(activeId);
    const show =
      nameAt >= 0 &&
      here >= nameAt &&
      !momentsActive &&
      activeId !== 'love_preview' &&
      activeId !== 'congrats' &&
      activeId !== 'plan' &&
      activeId !== 'summary';

    // countdown days to the nearest picked date (earliest candidate · window start)
    const days = (() => {
      if (!earliestDateISO) return null;
      // 🔢 Home's own count, on Manila's day (it rounded the phone's clock, and could say one day more than Home).
      const n = daysToGoCount(earliestDateISO.slice(0, 10), null, Date.now());
      return n !== null && n > 0 ? n : null;
    })();

    // the live wedding page is "live" the moment names exist — always the first chip,
    // so the row reads left→right like "look how far you've come".
    const hasNames = state.brideFirstName.trim().length > 0 || state.groomFirstName.trim().length > 0;
    // date chip is present once any date intent exists (specific candidate(s) or a window)
    const hasDate =
      (state.dateMode === 'specific' && (state.dateCandidates ?? []).filter(Boolean).length > 0) ||
      (state.dateMode === 'window' && state.windowStart !== null) ||
      (state.dateMode === 'months' && (state.dateMonths ?? []).length > 0);

    // chips accrete IN ORDER; each carries a stable key (for the pop-once animation) +
    // a payoff caption that flashes over the row the first time the chip lands.
    const chips = [
      hasNames && { k: 'page', t: '♥ Page', cap: "That's your wedding page — it fills in as you go." },
      // love-story tone = the website's "Our Love Story" VOICE (the only love chip allowed)
      !state.loveSkipped &&
        state.storyTone && {
          k: 'voice',
          t: '“Our Love Story”',
          cap: `${cap(state.storyTone)} — your Love Story voice is set on your page.`,
        },
      recapType && { k: 'kind', t: recapType, cap: 'Your ceremony is on your page.' },
      lovePlaceLabel && { k: 'loc', t: '📍 ' + lovePlaceLabel, cap: 'Your guests get directions from your page.' },
      state.pax != null && { k: 'pax', t: `${state.pax} guests`, cap: 'Your guest count is set.' },
      hasDate && {
        k: 'date',
        t: days ? `⏱ ${days}d` : '⏱ Date',
        cap: days ? `${countNoun(days, 'day', 'days')} until you become one.` : 'Your countdown is on your page.',
      },
      recapReception && { k: 'venue', t: '🏛 ' + recapReception, cap: 'Your reception — with a map — is on your page.' },
    ].filter((c): c is { k: string; t: string; cap: string } => Boolean(c));

    return {
      show,
      monoA: monoBi || 'M',
      monoB: monoGi || 'C',
      names: hasNames ? coupleDisplay : 'Your Event Hub',
      chips,
    };
  }, [
    seq,
    activeId,
    momentsActive,
    earliestDateISO,
    state.brideFirstName,
    state.groomFirstName,
    state.dateMode,
    state.dateCandidates,
    state.windowStart,
    state.loveSkipped,
    state.storyTone,
    state.pax,
    recapType,
    lovePlaceLabel,
    recapReception,
    monoBi,
    monoGi,
    coupleDisplay,
  ]);

  /* Mirror accretion: track which chip keys have been seen so each pops only the first
     time it lands, and flash its caption over the row on arrival (mirrors the prototype's
     mirrorSeen + mir-cap behaviour). seenChips is a ref (no re-render); newest drives the
     caption via a short-lived piece of state. */
  const mirSeen = useRef<Set<string>>(new Set());
  const [mirCap, setMirCap] = useState<string | null>(null);
  const mirCapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mirPoppedKeys = useMemo(() => {
    if (!mirror.show) return new Set<string>();
    const fresh = new Set<string>();
    let newestCap: string | null = null;
    for (const c of mirror.chips) {
      if (!mirSeen.current.has(c.k)) {
        mirSeen.current.add(c.k);
        fresh.add(c.k);
        newestCap = c.cap; // last new chip in order wins the caption
      }
    }
    if (newestCap) {
      // defer the caption flash out of render (avoids a setState-in-render warning)
      queueMicrotask(() => {
        setMirCap('✨ ' + newestCap);
        if (mirCapTimer.current) clearTimeout(mirCapTimer.current);
        mirCapTimer.current = setTimeout(() => setMirCap(null), 1800);
      });
    }
    return fresh;
  }, [mirror.show, mirror.chips]);
  const peekMirror = () => {
    setMirCap('✨ Keep going — your whole website appears at the end');
    if (mirCapTimer.current) clearTimeout(mirCapTimer.current);
    mirCapTimer.current = setTimeout(() => setMirCap(null), 1400);
  };

  /* ── Phase-5 lazy DB commit (events + event_members), then to the dashboard ──
     The account gate's OAuth/email actions round-trip back here via this `next`. */
  const RESUME_NEXT = '/onboarding/wedding?resume=1';
  /* 🧭 THE GUIDED FIRST LOGIN asks three questions (names · date · area — DECISION_LOG 2026-12-07 "THE 8 QUESTIONS"):
     what it did not ask is never committed as if it were the couple's answer. The ceremony becomes the DB's own
     "not picked yet" (`ceremonyChoiceToState('undecided')` → `ceremony_type_locked_at` stays NULL, a "Pick your
     ceremony" row on Home); the guest count is null (the shipped starting size is never their answer); the budget
     is no target (Budget says "Not set", never ₱0). A flow that still asks them commits them exactly as before. */
  const asksPax = seq.includes('w_pax') || seq.includes('pax');
  const buildCommitPayload = useCallback(
    (s: OnboardingState): OnboardingCommitPayload => {
      const unpicked = s.kind === null && !s.ceremonyUndecided ? ceremonyChoiceToState('undecided') : null;
      const unbudgeted = s.budgetBand == null && s.budgetAmount == null;
      return {
      // "Name your wedding" (Lane P) — exactly what the step showed: the couple's words, or the names it follows.
      eventName: weddingEventName(s),
      brideFirstName: s.brideFirstName,
      brideLastName: s.brideLastName,
      groomFirstName: s.groomFirstName,
      groomLastName: s.groomLastName,
      kind: unpicked ? unpicked.kind : s.kind,
      faith: unpicked ? unpicked.faith : s.faith,
      ceremonyUndecided: unpicked ? true : s.ceremonyUndecided,
      region: s.region,
      venueLatitude: s.places[0] ? resolvePick(s.places[0]).lat : null,
      venueLongitude: s.places[0] ? resolvePick(s.places[0]).lon : null,
      pax: asksPax ? s.pax : null,
      budgetBand: s.budgetBand,
      budgetAmountCentavos: unbudgeted
        ? null
        : (() => {
          const pesos = effectiveBudgetPesos(s.budgetBand ?? 'classic', s.budgetAmount, s.pax ?? 150);
          return pesos == null ? null : Math.round(pesos * 100);
        })(),
      dateMode: s.dateMode,
      dateMonths: s.dateMode === 'months' ? (s.dateMonths ?? []) : [],
      // A picked venue narrows the couple's candidate dates to the ones it is not marked busy on
      // (DECISION_LOG 2026-10-01 — the chain); a window-mode couple has no candidate dates to narrow.
      dateCandidates: s.dateMode === 'specific' ? narrowedByVenues(s.dateCandidates, s.venues) : s.dateCandidates,
      windowStart: s.windowStart,
      windowEnd: s.windowEnd,
      monogramFrameKey: MONO_DESIGNS[s.monogramDesign]?.frame ?? null,
      monogramFontKey: MONO_DESIGNS[s.monogramDesign]?.font ?? null,
      monogramStyle: MONO_DESIGNS[s.monogramDesign]?.style ?? null,
      moodFeelKey: s.prefs.feel,
      musicPlaylistSeed: s.prefs.music,
      // Phase A: persist the picker selections (auto-inquired best-fit per
      // category at commit) + the reception setting (seeds venue_setting).
      picks: s.picks,
      receptionSettings: s.prefs.reception,
      // owner 2026-06-05 canonical-fields close-out: screen-2 role (G1) → event_moderators,
      // the up-to-2 area picks (G2), and the FEELS palette derived from the feel (G4).
      role: s.role,
      places: s.places,
      basicMoodboard: s.prefs.feel ? (FEELS[s.prefs.feel] ?? null) : null,
      // The find-vendor shortlist (real reception venues the couple tapped) —
      // persisted as event_vendors 'considering' so they show on the Services tab.
      shortlist: s.shortlist.map((v) => ({ vendorId: v.vendorId, name: v.name })),
      venues: s.venues,
      // The full style sub-stepper prefs blob → events.style_preferences for
      // DISPLAY on the Home "Personalized for you" card (the features that
      // matter for the different services). Display only, not vendor matching.
      // Cast: OnboardingPrefs is a fixed-key interface (no index signature),
      // so it needs an explicit widen to the payload's Record<string, unknown>.
      // PR-4: the refine projection is re-applied here IDEMPOTENTLY so the commit carries
      // the projected ceremony/cuisine/pvLook/dietary even if a resumed draft never ran a
      // live patchRefine. Re-projecting an already-projected state yields the same keys.
      stylePreferences: { ...s.prefs, ...projectRefinementsToPrefs(s.refinements, s.faith) } as Record<string, unknown>,
      // Your Plan opt-ins (screen 14) — free-guidance flag + top-3 inquiry fan-out choice.
      guidanceOptIn: s.guidanceOptIn,
      sendTopInquiries: s.sendTopInquiries,
      inquiriesPerCategory: s.inquiriesPerCategory,
      interestedServices: s.interestedServices,
      // Dream Team chapter — per-leaf refinement detail (the raw multi-select blob; the
      // 3 projectable leaves ALSO ride prefs via the projection above). Projection onto
      // prefs landed PR-4 (live in patchRefine + idempotent in stylePreferences above).
      refinements: s.refinements,
      // Experience-persona profile (0016 · flag-gated) — the resolved persona + the
      // for-whom axis + the raw 5-axis answers. The derived picks/refinements/feel/
      // services already ride the fields above; these carry the intent for the columns.
      experiencePersona: s.experiencePersona,
      experienceForWhom: (s.experienceAxes.for_whom as 'couple' | 'guests' | 'both' | undefined) ?? null,
      experienceAxes: { ...s.experienceAxes, ...(s.helpLevel ? { help: s.helpLevel } : {}), ...(s.vendorSourcing ? { source: s.vendorSourcing } : {}) } as Record<string, string>,
      // BYO vendors (screen-12 "Add your own vendor" sheet) — off-platform contacts
      // the couple typed in. Persisted at commit as event_vendors 'considering'
      // freeform rows so they show on the dashboard Services tab.
      byoVendors: s.byoVendors,
      // LOVE STAGE → the couple's wedding-website "Our Love Story". The full told-back
      // blob (every love_* field, incl. the together_since YEAR) rides events.love_story;
      // the chosen voice → story_tone. specialMessage / togetherSince stay top-level
      // (their own events columns) — null unless explicitly set, so the DATE/TEXT inserts
      // never choke on an empty string. A SKIPPED stage leaves love_story largely blank
      // but still persists the (empty) shape, which is harmless. COVERT: story-shaped only.
      loveStory: s.loveSkipped ? {} : (s.loveStory as unknown as Record<string, unknown>),
      storyTone: s.loveSkipped ? null : s.storyTone,
      storyLanguage: s.storyLanguage,
      specialMessage: s.specialMessage.trim() ? s.specialMessage : null,
      // The dedicated togetherSince state has no UI input — the "together since" YEAR
      // the couple types in the love stage only ever lands in state.loveStory.together_since
      // (screen love_spark). Fall back to it so events.together_since stops committing NULL.
      togetherSince:
        (s.togetherSince.trim() || s.loveStory.together_since.trim()) || null,
      };
    },
    [effectiveBudgetPesos, asksPax],
  );

  const handleFinish = useCallback(async (purchase = false, addonSlugOverride?: string) => {
    if (committingRef.current) return;
    setCommitError(null);

    // Preload the dashboard + every tab the couple might click, then hold the
    // analyzing overlay a beat so the prefetches warm before we navigate. The
    // overlay covers everything until the dashboard actually swaps in — no flash
    // of the onboarding underneath + no click-lag on Home/Guests/Services/Website/
    // More once they land (owner 2026-06-02).
    const goToDashboard = (
      eventId: string,
      toServices = false,
      /**
       * Set only when the couple bought something on the services step — the
       * order's own BILL page, carrying the amount, the reference and the
       * BDO/GCash instructions.
       *
       * It still sits BELOW the explicit pay destinations below (Purchase Now
       * and the AI keep-card both take the couple to a checkout already), but
       * it now sits ABOVE `nextPath`: the vendor-invite errand's destination is
       * an ordinary public vendor page, permanently reachable, while a bill is
       * time-sensitive and was promised one screen earlier. It previously
       * yielded to `nextPath` on the reasoning that "the payment banner is
       * waiting for them in the studio either way" — that banner named no
       * amount, so it was not.
       */
      papicPaymentPath: string | null = null,
    ) => {
      const base = `/dashboard/${eventId}`;
      // The guests card picks where a free finish lands (`setupLanding`): a
      // way to add them opens the Guest list; "later" (or no engine) is Home.
      const home = setupLanding(eventId, setupView ? setupAnswers : null);
      // Purchase Now jumps straight to the in-app checkout card (InlineCheckoutDrawer · BDO/GCash QR
      // + reference) for the FIRST picked service that has a built checkout page (owner 2026-06-06)
      // — the couple pays there; the rest stay payable on the Services tab. Falls back to the
      // Services tab when no pick is mappable; continue-free lands on Home.
      const paySlug = toServices
        ? state.interestedServices.map((k) => INAPP_TO_ADDON_SLUG[k]).find(Boolean)
        : undefined;
      // AI keep-card override (Your Plan screen): commit then land straight on the
      // Setnayan AI checkout card. Highest precedence — takes the couple to pay for
      // the planner regardless of pick state.
      const dest = addonSlugOverride
        ? `${base}/studio/${addonSlugOverride}`
        : paySlug
          ? `${base}/studio/${paySlug}`
          : toServices
            ? `${base}/vendors`
            // Plain "continue free" finish: the BILL first when they bought
            // something (see papicPaymentPath's doc above); else the
            // vendor-invite errand they were sent here mid-way through
            // (vendor-invite/[slug], to finish shortlisting); else Home.
            : (papicPaymentPath ?? nextPath ?? home);
      try {
        router.prefetch(base); // Home
        router.prefetch(`${base}/guests`); // Guests
        router.prefetch(`${base}/vendors`); // Services
        router.prefetch(`${base}/website`); // Website
        router.prefetch(`${base}/more`); // More
        if (paySlug || addonSlugOverride) router.prefetch(dest); // the checkout card we're landing on
      } catch {
        /* prefetch is best-effort */
      }
      // Warm SPA transition after the deliberate hold.
      window.setTimeout(() => {
        try {
          router.push(dest);
        } catch (err) {
          // SPA push threw — fall back to a hard navigation (backup route).
          // Report it: a recurring router wedge here is exactly the "stuck on
          // Creating your dashboard" class the watchdog below guards against.
          void trackFailure({
            eventType: 'BLANK_FALLBACK',
            elementName: 'Onboarding · post-commit router.push (hard-nav fallback)',
            filePath: 'app/onboarding/wedding/_components/onboarding-shell.tsx',
            error: err,
            payload: { dest },
          });
          window.location.assign(dest);
        }
      }, ANALYZING_HOLD_MS);
      // Stranding watchdog (owner report 2026-06-03: stuck forever on "Creating
      // your personalized dashboard"). If the client router wedges or the push
      // silently no-ops, force a hard navigation — a real page load always works
      // even when the SPA router is stuck, so the couple can never be trapped on
      // the overlay. A successful push has already left /onboarding by now, so on
      // the happy path this is a no-op.
      window.setTimeout(() => {
        if (
          typeof window !== 'undefined' &&
          window.location.pathname.startsWith('/onboarding')
        ) {
          window.location.assign(dest);
        }
      }, ANALYZING_HOLD_MS + 4000);
    };

    // Wedding cardinality dead end (owner report 2026-09-11): a previous tap
    // already told us this account has a wedding in planning. Committing again
    // can only answer `wedding_exists` again — every "finish" CTA on this
    // screen must navigate instead, never re-commit. The draft stays exactly
    // as it is (NOT removed) — the message tells them they can put the other
    // wedding away and come back to this one; never mint a second wedding.
    if (weddingExists) {
      setFinishing(true);
      // Straight navigation — never goToDashboard's eventId-templated prefetch
      // set, which is tuned for a FRESH commit (nextPath errand, Papic bill,
      // Purchase Now checkout). This is someone else's already-existing
      // wedding; the only right destination is that wedding's dashboard, or
      // the launcher when the id wasn't cheaply readable.
      const dest = weddingExists.eventId ? `/dashboard/${weddingExists.eventId}` : '/dashboard';
      try {
        router.prefetch(dest);
      } catch {
        /* prefetch is best-effort */
      }
      try {
        router.push(dest);
      } catch {
        window.location.assign(dest);
      }
      return;
    }

    // Idempotent: event already exists (back-then-forward) — show the overlay + go.
    if (committedEventId) {
      setFinishing(true);
      draft.forget();
      goToDashboard(committedEventId, purchase);
      return;
    }

    // Lock the screen the instant they tap finish — the overlay covers the whole
    // commit + preload so the customer can't touch anything (owner 2026-06-02).
    setFinishing(true);
    committingRef.current = true;
    setCommitting(true);
    try {
      const payload = buildCommitPayload(state);
      // Purchase Now carries the couple's selected paid services into the commit (persisted to
      // events.style_preferences.interested_services); "continue with the free plan" drops them.
      if (!purchase) payload.interestedServices = [];
      // Anon-draft commit mints a Supabase anonymous session, which global
      // Supabase captcha gates. Mint a Turnstile token so the commit succeeds
      // under captcha. No-op (undefined, instant) when Turnstile is unconfigured.
      payload.captchaToken = await mintTurnstileToken('onboarding');
      // The Papic picks. Attached HERE rather than inside the memoized payload
      // builder because the selection deliberately lives outside `state` (it
      // must not reach the localStorage draft — see the useState above). A CLAIM
      // only: the commit re-parses it and re-prices every rung from the live
      // catalog, and no amount is sent from here.
      payload.servicesSelection = servicesSelection;
      // The setup cards (G1) — a CLAIM only; the commit re-reads every key
      // against the wedding's own view before writing anything.
      if (setupView && setupAnswers) payload.setup = setupAnswers;
      const res = await commitOnboardingWedding(payload);
      committingRef.current = false;
      setCommitting(false);
      if (res.ok) {
        setCommittedEventId(res.eventId);
        draft.forget();
        // DON'T reset the in-memory state here. setState({...EMPTY_ONBOARDING_STATE})
        // flips step→0, which flashed the welcome screen under the overlay before
        // navigation (owner 2026-06-02: "it initially loaded to the first screen of
        // the onboarding before it proceeded to the dashboard"). Clearing the draft
        // above already makes a re-open blank; the committedEventId guard keeps the
        // persist effect from re-writing it. The overlay stays up, then we navigate.
        goToDashboard(res.eventId, purchase, res.paymentPath ?? null);
      } else if (res.error === 'not_authenticated') {
        setFinishing(false);
        if (ANON_DRAFT_ENABLED) {
          // Anon-draft is on but the server couldn't mint an anonymous session
          // (Supabase enable_anonymous_sign_ins not flipped, or the null-email
          // trigger migration not applied yet). The account gate has been
          // dropped from the sequence, so there's nowhere to bounce — surface
          // an inline retry instead of stranding them.
          setCommitError('Something went wrong saving your plan. Please try again.');
        } else {
          // Session lost mid-flow — drop the overlay + bounce to the account gate.
          setCommitError('Please create your account to save your plan.');
          goToId('account');
        }
      } else if (res.error === 'event_date_before_first_event') {
        // 💍 No event before December 19, 2026 (lib/event-date-floor.ts): back to the date,
        // with the owner's words.
        setFinishing(false);
        setCommitError(EVENT_DATE_FLOOR_MESSAGE);
        goToId('date');
      } else if (res.error === 'wedding_exists') {
        // Wedding cardinality (owner-locked 2026-07-12, wired into this commit
        // path 2026-07-17): one wedding in planning at a time — same rule the
        // create-event picker already explains with its guided router.
        //
        // Record it so the CTA stops re-committing (owner report 2026-09-11:
        // pressing "Go to my dashboard" here just re-asked the server, which
        // can only ever answer wedding_exists again — a dead end). Every
        // subsequent tap of this button now navigates instead; see the
        // `weddingExists` guard at the top of this callback.
        setFinishing(false);
        setWeddingExists({ eventId: res.existingEventId ?? null });
        setCommitError(
          'You already have a wedding in planning — you can only plan one at a time. Open it from your dashboard and choose “Put this away”, or finish it first.',
        );
      } else {
        // Surface the error + let them retry — don't strand them on the overlay.
        setFinishing(false);
        setCommitError('Something went wrong saving your plan. Please try again.');
      }
    } catch (err) {
      // The server action REJECTED outright — a 500, a serverless function
      // timeout, or a dropped RSC transport on a wobbly mobile connection. With
      // no catch the awaited promise rejected unhandled, so committingRef stayed
      // locked and the overlay stayed up forever with no error + no way to retry
      // (owner report 2026-06-03: "never loaded"). Unwind everything + let them
      // tap finish again.
      console.error('[onboarding] commit rejected', err);
      void trackFailure({
        eventType: 'SUPABASE_SAVE_ERROR',
        elementName: 'Onboarding · commit wedding plan (rejected)',
        filePath: 'app/onboarding/wedding/_components/onboarding-shell.tsx',
        error: err,
        payload: { action: 'commitOnboardingWedding', hadCommittedEventId: Boolean(committedEventId) },
      });
      committingRef.current = false;
      setCommitting(false);
      setFinishing(false);
      setCommitError('Something went wrong saving your plan. Please try again.');
    }
    // ⚠ `servicesSelection` MUST stay in this list. It deliberately lives outside
    // `state` (so it never reaches the localStorage draft), which means pressing
    // + on the services step changes NO other dependency here. Without it this
    // callback is never rebuilt after a pick and commits the selection it
    // captured on its last render — in practice the empty one, so the couple's
    // choice silently evaporates and they are charged nothing. Nothing errors;
    // the order simply never exists. Caught by react-hooks/exhaustive-deps.
  }, [committedEventId, state, buildCommitPayload, router, goToId, nextPath, servicesSelection, weddingExists, setupView, setupAnswers, draft]);

  return (
    // data-flow-screen — the Problems list counts how far couples get through
    // these screens (lib/telemetry/flows.ts, "create_event"), read from here.
    <div className="onbw" data-flow-screen={activeId}>
      {/* Blocking completion overlay — covers the whole viewport so the customer
          can't touch anything while we create the event + preload the dashboard
          (owner 2026-06-02). Stays up until the dashboard navigation swaps in. */}
      {finishing && (
        <div className="fin-overlay" role="status" aria-live="polite" aria-busy="true">
          <div className="fin-inner">
            {/* Honest label: this overlay also covers the wedding_exists
                redirect, which creates nothing — it opens the couple's
                existing wedding (owner report 2026-09-11 fix). */}
            <div className="fin-title">
              {weddingExists ? 'Opening your dashboard' : 'Creating your personalized dashboard'}
            </div>
            {/*
              Shared brand loader (Organic loaders handoff 2026-06-07) — the
              animated mark gathers + the status line narrates the stages while
              we create the event and preload the dashboard. Replaces the old
              ring spinner + static mark + cycling sub-text.
            */}
            <SDLoader steps={ANALYZING_STAGES} hint="Personalizing" />
          </div>
        </div>
      )}
      <div className="phone" data-welcome={activeId === 'welcome' ? '' : undefined}>
        {/* top — brand + progress */}
        <div className="top">
          <div className="brandrow">
            {/* 🚪 First screen: ✕ leaves (back to the event-type picker — a misclicked type is
                one tap from the right one); every later screen: ‹ steps back. Same slot, so the
                brand never moves. `replace` + exitingOnbRef: leaving never re-steps the flow. */}
            {onFirstScreen ? (
              <Link
                className="btn-back btn-ring btn-exit"
                href={exit.href}
                replace
                aria-label={exit.label}
                data-onboarding-exit=""
                onClick={() => {
                  exitingOnbRef.current = true;
                }}
              >
                <span className="btn-ring-face" aria-hidden>
                  <X size={16} strokeWidth={2} />
                </span>
              </Link>
            ) : (
              <button className="btn-back btn-ring" type="button" onClick={() => go(-1)} aria-label="Back"> {/* button-ok: the step frame's ‹ Back ring in the header (T32 head, shared btn-ring — first-screen-can-cancel.test.ts) */}
                <span className="btn-ring-face" aria-hidden>
                  <ChevronLeft size={16} strokeWidth={2} />
                </span>
              </button>
            )}
            <span className="brandlock">
              <svg className="blmark-img" viewBox="0 0 5333.3335 5333.3335" role="img" aria-label="Setnayan">
                <path
                  d="M 1859.526,3749.781 C 1458.028,3717.757 1065.454,3548.554 758.3406,3241.44 451.2286,2934.328 282.2397,2541.742 250.2195,2140.255 l 1326.8215,1.536 V 661.7647 C 1368.543,727.4195 1172.067,841.5416 1006.804,1006.804 768.3191,1245.29 633.8543,1548.261 602.7217,1859.526 H 250 C 282.024,1458.028 451.2265,1065.455 758.3406,758.3406 1065.453,451.2287 1458.039,282.2396 1859.526,250.2195 V 2422.739 H 661.7647 c 65.6549,208.498 179.7773,404.975 345.0393,570.237 238.486,238.486 541.457,372.95 852.722,404.083 z m 280.948,0 1.537,-1609.307 h 280.948 v 1197.761 c 208.498,-65.655 404.974,-179.776 570.237,-345.039 238.485,-238.486 372.95,-541.457 404.082,-852.722 H 3750 c -32.024,401.498 -201.226,794.071 -508.341,1101.185 -307.112,307.112 -699.697,476.101 -1101.185,508.122 z m 0,-1890.255 c 32.025,-401.498 201.227,-794.073 508.341,-1101.1854 0.658,-0.6584 1.316,-1.3173 1.975,-1.9754 -80.395,-42.041 -163.892,-76.0428 -249.331,-101.7389 -85.439,-25.696 -172.821,-43.0864 -260.985,-51.9046 V 250.2195 c 401.497,32.0253 794.073,201.0094 1101.185,508.1211 307.114,307.1134 476.317,699.6874 508.341,1101.1854 h -352.722 c -31.132,-311.265 -165.597,-614.236 -404.082,-852.722 -15.719,-15.7189 -32.464,-29.741 -48.727,-44.5564 -15.975,14.4789 -31.774,29.1397 -47.191,44.5564 -238.485,238.486 -372.95,541.457 -404.082,852.722 z"
                  fill="#cb9e4b"
                  fillRule="nonzero"
                  transform="matrix(1.3333333,0,0,-1.3333333,0,5333.3333)"
                />
              </svg>
              <span className="wm">SETNAYAN</span>
            </span>
            {/* Owner-uploaded background music (owner 2026-06-08) — only when admin set a
                track. margin-left:auto right-aligns it; sits beside Skip when shown. */}
            {bgMusicUrl ? <OnboardingMusic src={bgMusicUrl} srcs={bgMusicUrls} /> : null}
            {/* 🔘 THE BUTTON RULE (T19 · owner 10 Nov: "the rule or uniform buttons … is not followed yet"): Skip is the
                house ActionButton, quiet — a secondary that does not compete with the step's Continue. */}
            {CAN_SKIP_BY_ID[activeId] ? (
              <ActionButton tone="neutral" quiet icon={ChevronsRight} label="Skip" className="ml-auto" onClick={() => go(1)} />
            ) : null}
          </div>
          {activeId === 'welcome' && !momentsActive && <div className="brandtag">Wedding planning, simplified</div>}
          {/* 🧭 On the run's three questions the card's "Step N of 9" line and bar is the one count (drawing § The run:
              "One counter"), so this second bar is not drawn. */}
          <div className="bar" hidden={runPlace !== null} style={momentsActive ? { visibility: 'hidden' } : undefined}>
            <div className="barfill" style={{ width: `${((stepClamped + 1) / seq.length) * 100}%` }} />
          </div>
          {/* THE MIRROR — pinned live wedding-website preview ribbon (never in the scrollable
              body, so it can't grow the frame). Accretes one chip per answer from the `name`
              screen onward. Tap flashes a "keep going" caption (peekMirror). */}
          {mirror.show && (
            <div
              className="mirror"
              onClick={peekMirror}
              role="button"
              tabIndex={0}
              aria-label="Your Event Hub preview"
            >
              <div className="mir-card">
                <div className="mir-mono">
                  {mirror.monoA}
                  <span className="amp">&amp;</span>
                  {mirror.monoB}
                </div>
                <div className="mir-mid">
                  <div className="mir-top">
                    <span className="mir-names">{mirror.names}</span>
                    <span className="mir-badge">
                      <span className="dot" />
                      building
                    </span>
                  </div>
                  <div className="mir-r2">
                    <div className="mir-chips">
                      {mirror.chips.map((c) => (
                        <span key={c.k} className={`mir-chip${mirPoppedKeys.has(c.k) ? ' pop' : ''}`}>
                          {c.t}
                        </span>
                      ))}
                    </div>
                    <div className={`mir-cap${mirCap ? ' show' : ''}`}>{mirCap}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* body — only the active screen displays */}
        <div className="body">
          {/* 1 WELCOME — pure-moment conversation on first arrival (owner 2026-06-05);
              plain hero on back-nav re-entry so the screen never traps. */}
          <section className={`screen welcomescreen${activeId === 'welcome' ? ' active' : ''}${momentsActive ? ' moments-on' : ''}`}>
            {momentsActive ? (
              <div className="viewzone momentwrap">
                <WelcomeMoments
                  faithOptions={momentFaithOptions}
                  onPickRole={selectRole}
                  onPickKind={selectKind}
                  onPickFaith={selectFaith}
                  onDone={finishMoments}
                />
              </div>
            ) : (
              <div className="welcomehero">
                <HeroImg src={ASSET('welcome')} />
                <div className="welcomeoverlay">
                  <h1>Start with the view. We{'’'}ll handle the details.</h1>
                  <p>Tell us your date. Get a free wedding plan + matched suppliers in minutes.</p>
                </div>
              </div>
            )}
          </section>

          {/* 2 ROLE */}
          <section className={`screen onb-twopane${activeId === 'role' ? ' active' : ''}`} id="screen-role">
            <div className="viewzone">
              <div className="eyebrow">About you</div>
              <h1 className="q">Who are you in this wedding?</h1>
              <figure className="rolephoto">
                <HeroImg src={ASSET('role')} />
                <figcaption className="rolecap">
                  <span className="rolecapline">You and your people.</span>
                </figcaption>
              </figure>
            </div>
            <div className="tapzone">
              <div className="stack" data-single="">
                {/* 🔘 ONE DROPDOWN (Lane P slice 5 — any set of choices is ONE PickMenu, owner 10 Nov); each choice keeps its line as the hint. */}
                <StepPick
                  label="You are"
                  value={role ?? null}
                  options={ROLE_OPTIONS.map((o) => ({ key: o.value, label: o.title, hint: o.desc }))}
                  onPick={(k) => selectRole(k as Parameters<typeof selectRole>[0])}
                  dataAttr="data-wedding-role"
                />
              </div>
            </div>
          </section>

          {/* 3 KIND */}
          <section className={`screen onb-twopane${activeId === 'kind' ? ' active' : ''}`} id="screen-kind">
            <div className="viewzone">
              <div className="eyebrow">Your wedding</div>
              <h1 className="q">What kind of wedding?</h1>
              <figure className="kindphoto">
                <HeroImg src={ASSET(kindPhoto.img)} />
                <figcaption className="kindcap">
                  <span className="kindcapline">{kindPhoto.cap}</span>
                </figcaption>
              </figure>
            </div>
            <div className="tapzone">
              <div className="stack" data-single="">
                {/* 🔘 ONE DROPDOWN (Lane P slice 5 — any set of choices is ONE PickMenu, owner 10 Nov); each choice keeps its line as the hint. */}
                <StepPick
                  label="What kind of wedding?"
                  value={kind ?? null}
                  options={KIND_OPTIONS.map((o) => ({ key: o.value, label: o.title, hint: o.desc }))}
                  onPick={(k) => selectKind(k as Parameters<typeof selectKind>[0])}
                  dataAttr="data-wedding-kind-pick"
                />
              </div>
            </div>
          </section>

          {/* 4 FAITH — adaptive */}
          <section className={`screen onb-twopane${activeId === 'faith' ? ' active' : ''}`} id="screen-faith">
            <div className="viewzone">
              <div className="eyebrow">
                {faithView.eyebrow}
                {faithView.mode === 'mixed' && <span className="tag new">Interfaith</span>}
              </div>
              <h1 className="q">{faithView.h1}</h1>
              <figure className="faithphoto">
                <HeroImg src={ASSET(faithView.photo.img)} />
                <figcaption className="faithcap">
                  <span className="faithcapline">{faithView.photo.cap}</span>
                </figcaption>
              </figure>
            </div>
            <div className="tapzone">
              {faithView.mode === 'civil' ? null : (
                <div className="stack" data-single="">
                  {/* 🔘 ONE DROPDOWN (Lane P fix — any set of choices is ONE PickMenu, owner 10 Nov; it was a row of
                      chips). An interfaith wedding ticks two (`picked`, the list stays open until Done); a single
                      tradition is one pick. A not-yet faith is listed greyed with "Coming soon" — and left out inside
                      the iPhone/Android app (the chips' `data-coming-soon`), unless NO faith is pickable (a failed
                      status read), when hiding them all would leave the step with nothing on it. */}
                  {(() => {
                    const isSoon = (c: (typeof FAITH_CHIPS)[number]) => (activeFaiths ? !activeFaiths.includes(c.value) : c.soon);
                    const anyPickable = FAITH_CHIPS.some((c) => !isSoon(c));
                    const options = FAITH_CHIPS.filter((c) => !(storeShell && anyPickable && isSoon(c))).map((c) => ({
                      key: c.value,
                      label: c.label,
                      ...(isSoon(c) ? { disabledNote: 'Coming soon' } : {}),
                    }));
                    return (
                      <StepPick
                        label={faithView.h1}
                        value={faithView.mode === 'mixed' ? null : (faith[0] ?? null)}
                        {...(faithView.mode === 'mixed' ? { picked: faith, placeholder: 'Pick two' } : {})}
                        options={options}
                        onPick={(k) => selectFaith(k as OnboardingFaith)}
                        dataAttr="data-wedding-faith"
                      />
                    );
                  })()}
                </div>
              )}
            </div>
          </section>

          {/* 5 NAME — live monogram + Frame/Font cyclers + bride/groom */}
          <section className={`screen onb-twopane${activeId === 'name' ? ' active' : ''}`} id="screen-name">
            <div className="viewzone">
              <div className="eyebrow">Your wedding</div>
              <h1 className="q">The two of you.</h1>
              <figure className="monogram">
                {/* Only render the monogram once BOTH first-name initials are in
                    (owner 2026-06-05) — until then a quiet hint holds the space, so
                    the couple never sees a "· & ·" mark with no values. key by design
                    index + a periodic replay tick so the Trace effect (letters draw
                    themselves) LOOPS: it replays on "Generate another design" AND every
                    ~4.5s while this screen is shown (monoReplay). The mark propagates to
                    the couple's invitation, website, save-the-date, live background,
                    livestream + videos. */}
                {monoReady ? (
                  <MonoLockup
                    key={`${state.monogramDesign}:${monoReplay}`}
                    design={monoDesign}
                    bi={monoBi}
                    gi={monoGi}
                    brideName={state.brideFirstName}
                    groomName={state.groomFirstName}
                    pop={monoPop}
                  />
                ) : (
                  <div className="mono-empty" aria-hidden="true">Your monogram appears here</div>
                )}
              </figure>
            </div>
            <div className="tapzone">
              {/* Monogram controls (owner 2026-06-08): the couple must FINALIZE the mark
                  before Continue unlocks. While unconfirmed → cycle designs + "Use this
                  monogram". Once set → a calm confirmation + "Change design" to re-open. */}
              <div className="mono-controls">
                {monoReady && state.monogramFinalized ? (
                  <div className="mono-locked">
                    <span className="mono-locked-tag"><span className="ic" aria-hidden="true">✓</span> Monogram set</span>
                    <ActionButton tone="neutral" icon={RotateCw} label="Change design" onClick={cycleDesign} />
                  </div>
                ) : (
                  <>
                    <ActionButton tone="neutral" icon={RotateCw} label="Generate another design" onClick={cycleDesign} />
                    <ActionButton
                      tone="brand"
                      main
                      icon={Check}
                      label="Use this monogram"
                      onClick={() => patch({ monogramFinalized: true })}
                      disabled={!monoReady}
                      title={monoReady ? undefined : 'Add both first names to see your monogram'}
                    />
                  </>
                )}
              </div>
              <div className="namepair">
                <label className="nl">
                  <span className="nlk">Bride</span>
                  <input
                    className="field nf"
                    placeholder="First"
                    autoComplete={state.role === 'bride' ? 'given-name' : 'off'}
                    autoCapitalize="words"
                    inputMode="text"
                    required
                    aria-required="true"
                    value={state.brideFirstName}
                    onChange={(e) => {
                      // Editing a first name changes the mark → require re-confirming it.
                      patch({ brideFirstName: sanitizeName(e.target.value), monogramFinalized: false });
                      bumpMono();
                    }}
                  />
                  <input
                    className="field nf"
                    placeholder="Last"
                    autoComplete={state.role === 'bride' ? 'family-name' : 'off'}
                    autoCapitalize="words"
                    inputMode="text"
                    required
                    aria-required="true"
                    value={state.brideLastName}
                    onChange={(e) => patch({ brideLastName: sanitizeName(e.target.value) })}
                  />
                </label>
                <label className="nl">
                  <span className="nlk">Groom</span>
                  <input
                    className="field nf"
                    placeholder="First"
                    autoComplete={state.role === 'groom' ? 'given-name' : 'off'}
                    autoCapitalize="words"
                    inputMode="text"
                    required
                    aria-required="true"
                    value={state.groomFirstName}
                    onChange={(e) => {
                      // Editing a first name changes the mark → require re-confirming it.
                      patch({ groomFirstName: sanitizeName(e.target.value), monogramFinalized: false });
                      bumpMono();
                    }}
                  />
                  <input
                    className="field nf"
                    placeholder="Last"
                    autoComplete={state.role === 'groom' ? 'family-name' : 'off'}
                    autoCapitalize="words"
                    inputMode="text"
                    required
                    aria-required="true"
                    value={state.groomLastName}
                    onChange={(e) => patch({ groomLastName: sanitizeName(e.target.value) })}
                  />
                </label>
              </div>
            </div>
          </section>

          {/* ════════════════ LOVE STAGE (6 screens · website "Our Love Story") ════════════════
              COVERT: couple-facing copy names ONLY "your Event Hub" / "…Event Hub story".
              S0 hook · S1 spark+almost · S2 the yes · S3 little things · S4 voice · S5 reveal.
              Ported faithfully from Onboarding_Wedding_Adaptive_Flow_2026-06-07.html. ════════ */}

          {/* S0 · THE HOOK (love_intro) — twin-ghost threshold; "Add it later" skips the stage. */}
          <section className={`screen${activeId === 'love_intro' ? ' active' : ''}`} id="screen-love-intro">
            <div className="viewzone">
              <div className="loveglyph">{'♡'}</div>
              <div className="eyebrow">Your Event Hub</div>
              <h1 className="q">How did the two of you happen?</h1>
              <div className="duet">
                <span className="vpill muted"><span className="dot her" />{loveDuetBride}</span>
                <span className="vpill muted"><span className="dot" />{loveDuetGroom}</span>
              </div>
            </div>
            <div className="tapzone">
              <ActionButton tone="brand" main icon={ArrowRight} label="Tell it" className="mb-1.5 w-full justify-center" onClick={loveStart} />
              <ActionButton tone="neutral" quiet icon={ChevronsRight} label="Add it later" onClick={loveSkip} />
            </div>
          </section>

          {/* S1a · THE SPARK (love_spark) — ONE story per page (owner 2026-06-08 "set each
              page to be 1 story"): how you two met + the detail that stuck. */}
          <section className={`screen${activeId === 'love_spark' ? ' active' : ''}`} id="screen-love-spark">
            <div className="viewzone">
              <div className="eyebrow">Your love story · 1 of 4 · how you met</div>
              <h1 className="q">How you two met</h1>
              {/* the Spark stem */}
              <div className="stem">
                <span className="stem-pre">The first thing I noticed was{'…'}</span>
                <textarea
                  className="field"
                  rows={2}
                  placeholder="his hands — shaking as he handed me the wrong coffee"
                  value={state.loveStory.spark}
                  onChange={(e) => setLoveText('spark', e.target.value)}
                />
              </div>
              <div className="sparkchips">
                <PickMenu label="What do you remember first?" value={state.loveStory.spark_anchor || null} buttonText="Pick one" options={[
                  { stem: '☂ the weather — ', label: '☂ the weather' },
                  { stem: '🎵 the song that was playing — ', label: '🎵 a song' },
                  { stem: '📍 the place — ', label: '📍 the place' },
                  { stem: '😅 the awkward part — ', label: '😅 the awkward part' },
                ].map((c) => ({ key: c.stem, label: c.label }))} onPick={(k) => dropSpark(k as Parameters<typeof dropSpark>[0])} dataAttr="data-love-spark" />
              </div>
              <div className={`followup${state.loveStory.spark.trim() ? ' show' : ''}`}>
                <div className="fu-q">Why did that stick?</div>
                <textarea
                  className="field"
                  rows={2}
                  placeholder="she held the cup with both hands like it was the only warm thing in Baguio"
                  value={state.loveStory.spark_why}
                  onChange={(e) => setLoveText('spark_why', e.target.value)}
                />
              </div>
              <div className="tinyyear">
                <label>+ when did you meet?</label>
                <input inputMode="numeric" maxLength={4} placeholder="2018" value={state.loveStory.met_year} onChange={(e) => setLoveYear('met_year', e.target.value)} />
                <label>together since{'…'}</label>
                <input inputMode="numeric" maxLength={4} placeholder="2019" value={state.loveStory.together_since} onChange={(e) => setLoveYear('together_since', e.target.value)} />
              </div>
            </div>
          </section>

          {/* S1b · THE ALMOST (love_almost) — its OWN page now (owner 2026-06-08). */}
          <section className={`screen${activeId === 'love_almost' ? ' active' : ''}`} id="screen-love-almost">
            <div className="viewzone">
              <div className="eyebrow">Your love story · 2 of 4 · the almost</div>
              <h1 className="q">The almost</h1>
              <div className="stem tight">
                <span className="stem-pre">There was a moment we almost didn{'’'}t make it because{'…'}</span>
                <textarea
                  className="field"
                  rows={2}
                  placeholder="finish it in your own words"
                  value={state.loveStory.obstacle}
                  onChange={(e) => setLoveText('obstacle', e.target.value)}
                />
              </div>
              <div className="sparkchips">
                <PickMenu label="What almost kept you apart?" value={state.loveStory.obstacle_kind || null} buttonText="Pick one" options={[
                  { kind: 'distance', label: 'Time apart?' },
                  { kind: 'family', label: 'Family questions?' },
                  { kind: 'different_paths', label: 'Different dreams?' },
                  { kind: 'doubt', label: 'Just wasn’t sure?' },
                ].map((c) => ({ key: c.kind, label: c.label }))} onPick={(k) => pickCue(k as Parameters<typeof pickCue>[0])} dataAttr="data-love-almost" />
              </div>
              <div className={`followup${state.loveStory.obstacle.trim() ? ' show' : ''}`}>
                <div className="fu-q">What kept you going?</div>
                <textarea
                  className="field"
                  rows={2}
                  placeholder="we kept counting down to the next time we’d be in the same room"
                  value={state.loveStory.obstacle_kept}
                  onChange={(e) => setLoveText('obstacle_kept', e.target.value)}
                />
              </div>
              <ActionButton tone="neutral" quiet icon={ChevronsRight} label="Ours was easy — skip" className="mt-2" onClick={skipAlmost} />
            </div>
          </section>

          {/* S2 · THE YES (love_proposal) — setting chips + stem + who-asked + required feel. */}
          <section className={`screen${activeId === 'love_proposal' ? ' active' : ''}`} id="screen-love-proposal">
            <div className="viewzone">
              <div className="eyebrow">Your love story · 3 of 4 · the yes</div>
              <h1 className="q">The proposal</h1>
              <div className="sparkchips">
                <PickMenu label="Where was the proposal?" value={state.loveStory.proposal_setting || null} buttonText="Pick one" options={[
                  { prop: 'beach', label: 'Beach' },
                  { prop: 'surprise', label: 'A surprise' },
                  { prop: 'home', label: 'At home' },
                  { prop: 'trip', label: 'On a trip' },
                  { prop: 'meaningful', label: 'Somewhere meaningful' },
                ].map((c) => ({ key: c.prop, label: c.label }))} onPick={(k) => pickProposal(k as Parameters<typeof pickProposal>[0])} dataAttr="data-love-proposal" />
              </div>
              <div className="stem">
                <span className="stem-pre">I knew the moment{'…'}</span>
                <textarea
                  className="field"
                  rows={2}
                  placeholder="we were back at the same pew where we first really talked — I forgot every word I'd practiced"
                  value={state.loveStory.proposal}
                  onChange={(e) => setLoveText('proposal', e.target.value)}
                />
              </div>
              <div className="walbl">Who asked?</div>
              <div className="whoasked">
                <PickMenu label="Who asked?" value={state.loveStory.proposal_voice || null} buttonText="Pick one" options={[
                  { voice: 'me', label: 'I asked' },
                  { voice: 'them', label: 'They asked' },
                  { voice: 'both', label: 'We both knew' },
                ].map((c) => ({ key: c.voice, label: c.label }))} onPick={(k) => pickProposalVoice(k as Parameters<typeof pickProposalVoice>[0])} dataAttr="data-love-voice" />
              </div>
              <div className="stem tight" style={{ marginTop: 12 }}>
                <span className="stem-pre">{feelPrompt}</span>
                <textarea
                  className="field"
                  rows={2}
                  placeholder="zero idea it was coming — annoyed they were walking so slow"
                  value={state.loveStory.proposal_feel}
                  onChange={(e) => setLoveText('proposal_feel', e.target.value)}
                />
              </div>
              <div className="tinyyear">
                <label>+ when?</label>
                <input inputMode="numeric" maxLength={4} placeholder="2024" value={state.loveStory.proposal_year} onChange={(e) => setLoveYear('proposal_year', e.target.value)} />
              </div>
            </div>
          </section>

          {/* S3 · THE LITTLE THINGS (love_milestones) — 2×2 anchor tiles + auto-sorted timeline. */}
          <section className={`screen${activeId === 'love_milestones' ? ' active' : ''}`} id="screen-love-milestones">
            <div className="viewzone">
              <div className="eyebrow">Your love story · 4 of 4 · the little things</div>
              <h1 className="q">The stuff only you two would know.</h1>
              <div className="lovetiles">
                {([
                  { k: 'song' as const, ic: '🎵', lbl: 'Our song', ph: 'the song that was always playing' },
                  { k: 'place' as const, ic: '📍', lbl: 'Our place', ph: 'the milk-tea place on Maginhawa' },
                  { k: 'injoke' as const, ic: '😂', lbl: 'What we call each other', ph: 'he calls me Gwapa, sarcastically' },
                  { k: 'food' as const, ic: '🍜', lbl: 'Our food', ph: 'strawberry taho, lagi' },
                ]).map((t) => {
                  const v = state.loveStory.anchors[t.k];
                  const isOpen = openAnchor === t.k;
                  return (
                    <div
                      key={t.k}
                      className={`lovetile${v.trim() ? ' filled' : ''}${isOpen ? ' open' : ''}`}
                      onClick={() => { if (!isOpen) setOpenAnchor(t.k); }}
                    >
                      {isOpen ? (
                        <>
                          <div className="lt-lbl" style={{ marginBottom: 6 }}>{t.ic} {t.lbl}</div>
                          <input
                            className="lt-in"
                            autoFocus
                            value={v}
                            placeholder={t.ph}
                            onChange={(e) => setAnchor(t.k, e.target.value)}
                            onBlur={() => setOpenAnchor(null)}
                            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
                          />
                        </>
                      ) : (
                        <>
                          <div className="lt-ic">{t.ic}</div>
                          <div className="lt-lbl">{t.lbl}</div>
                          <div className="lt-val">{v}</div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="lovetl">
                {loveTLRows.map((r, i) => (
                  <div
                    key={i}
                    className="tl"
                    {...(r.seed ? {} : { onClick: () => openMomentForm(r.idx), style: { cursor: 'pointer' } })}
                  >
                    <span className="d" />
                    <div>
                      <div className="yr">{fmtMomentYear(r)}</div>
                      <div className="mm">{r.title || 'A moment'}</div>
                    </div>
                  </div>
                ))}
              </div>
              {!momentOpen && (
                <ActionButton tone="neutral" icon={Plus} label="a moment that mattered" onClick={() => openMomentForm()} />
              )}
              {momentOpen && (
                <div className="momentform">
                  <div className="mf-lbl">{momentEditIdx != null ? 'Edit this moment' : 'Add a moment'}</div>
                  <div className="mf-chips">
                    <PickMenu label="A moment" value={null} buttonText="Pick a moment" options={MOMENT_CHIPS.map((c) => ({ key: c, label: c }))} onPick={(k) => setMfTitle(k)} dataAttr="data-love-moment" />
                  </div>
                  <input className="field mf-title" placeholder="Our first trip together…" maxLength={48} autoComplete="off" value={mfTitle} onChange={(e) => setMfTitle(e.target.value)} />
                  <div className="mf-when">
                    <input className="field mf-num" inputMode="numeric" placeholder="Year" maxLength={4} autoComplete="off" value={mfYear} onChange={(e) => setMfYear(e.target.value)} />
                    <input className="field mf-num mf-mini" inputMode="numeric" placeholder="Mo" maxLength={2} autoComplete="off" value={mfMonth} onChange={(e) => setMfMonth(e.target.value)} />
                    <input className="field mf-num mf-mini" inputMode="numeric" placeholder="Day" maxLength={2} autoComplete="off" value={mfDay} onChange={(e) => setMfDay(e.target.value)} />
                    <span className="mf-opt">month &amp; day optional</span>
                  </div>
                  <div className="mf-actions">
                    <ActionButton tone="brand" main icon={Heart} label={momentEditIdx != null ? 'Save ♥' : 'Add to our story ♥'} onClick={submitMoment} />
                    {momentEditIdx != null && <ActionButton tone="danger" icon={Trash2} label="Remove" onClick={removeMoment} />}
                    <ActionButton tone="neutral" quiet icon={X} label="Cancel" onClick={closeMomentForm} />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* S4 · THE VOICE (love_tone) — 3 tone chips + a LIVE one-line preview. */}
          <section className={`screen${activeId === 'love_tone' ? ' active' : ''}`} id="screen-love-tone">
            <div className="viewzone">
              <div className="eyebrow">Your love story · the voice</div>
              <h1 className="q">How should it sound?</h1>
              <div className="sitecard" style={{ marginBottom: 14 }}>
                <div className="sc-inner" style={{ padding: '18px 18px' }}>
                  <div className="sc-pull" style={{ fontSize: 20, margin: 0 }} dangerouslySetInnerHTML={{ __html: tonePreviewHtml }} />
                </div>
              </div>
              <div className="chips">
                <PickMenu label="The tone" value={loveTone} buttonText="Pick one" options={([
                  { tone: 'warm' as const, label: 'Warm' },
                  { tone: 'playful' as const, label: 'Playful' },
                  { tone: 'formal' as const, label: 'Formal' },
                ]).map((c) => ({ key: c.tone, label: c.label }))} onPick={(k) => pickTone(k as Parameters<typeof pickTone>[0])} dataAttr="data-love-tone" />
              </div>
              <div className="lovebadge">● Appears as &quot;Our Love Story&quot;</div>
            </div>
          </section>

          {/* S5 · THE REVEAL (love_preview) — the told-back published page; twin-ghost CTA. */}
          <section className={`screen${activeId === 'love_preview' ? ' active' : ''}`} id="screen-love-preview">
            <div className="viewzone">
              <div className="eyebrow">Your love story · the reveal</div>
              <h1 className="q">Here{'’'}s the two of you.</h1>
              <div className="sitecard">
                <div className="sc-inner">
                  <div className="sc-masthead" dangerouslySetInnerHTML={{ __html: lovePreviewMasthead }} />
                  <div className="sc-pull" dangerouslySetInnerHTML={{ __html: lovePreviewPull }} />
                  <div className="sc-prose" dangerouslySetInnerHTML={{ __html: lovePreviewProse }} />
                  <div className="sc-tl" dangerouslySetInnerHTML={{ __html: lovePreviewTimeline }} />
                </div>
              </div>
              <div className="livecap"><span className="pulse" />Updates live as you tell it</div>
            </div>
            <div className="tapzone">
              <ActionButton tone="brand" main icon={ArrowRight} label="This is us" className="mb-1.5 w-full justify-center" onClick={() => go(1)} />
              <ActionButton tone="neutral" quiet icon={Pencil} label="Change a line" onClick={() => goToId('love_spark')} />
            </div>
          </section>

          {/* 6 DATE — 2-mode calendar (DateCalendar owns its viewzone title). onb-twopane:
              DateCalendar renders the standard .viewzone + .tapzone skeleton, so on desktop the
              headline goes LEFT and the toggle+calendar fill the RIGHT column (was a narrow
              centred column in a wide sheet). Mobile (<1024) unaffected. */}
          {/* 📐 Walk 14 Nov 2026: on the approved flow the date is step 4 of the question cards — it wears the SAME
              SetupFrame as every other step ("4 of 10", the house title), never the old serif viewzone header. */}
          <section className={`screen${approvedFlow ? '' : ' onb-twopane'}${activeId === 'date' ? ' active' : ''}`} id="screen-date">
            {approvedFlow ? (
              <SetupFrame
                skin="wedding"
                n={questionN}
                total={questionTotal}
                run={runPlace}
                dataCard="date"
                footer=""
                title="When’s the big day?"
                line="Pick one day, or a few you are choosing between."
                info="Still deciding? Pick the few days you are weighing — you can settle on one later."
              >
                <DateCalendar
                  chrome="bare"
                  allowMonths
                  months={state.dateMonths ?? []}
                  dateExempt={dateExempt}
                  mode={state.dateMode}
                  candidates={state.dateCandidates}
                  windowStart={state.windowStart}
                  windowEnd={state.windowEnd}
                  onChange={patch}
                />
              </SetupFrame>
            ) : (
              <DateCalendar
                allowMonths
                months={state.dateMonths ?? []}
                dateExempt={dateExempt}
                mode={state.dateMode}
                candidates={state.dateCandidates}
                windowStart={state.windowStart}
                windowEnd={state.windowEnd}
                onChange={patch}
              />
            )}
          </section>

          {/* ALAALA PROMISE — a brand moment after the love story, before the
              practical questions: name the pillar + state the guardrail. The
              chrome Continue advances (canContinue defaults true). */}
          <section className={`screen${activeId === 'alaala_promise' ? ' active' : ''}`} id="screen-alaala-promise">
            <div className="viewzone">
              <div className="eyebrow">Our promise</div>
              <h1 className="q">Your day, kept alive.</h1>
            </div>
          </section>

          {/* 7 REGION — top-5 + Somewhere-else expand + 13 more */}
          <section className={`screen${activeId === 'region' ? ' active' : ''}`} id="screen-region">
            <LocationStep
              storeShell={storeShell}
              areaCounts={areaCounts}
              value={state.places}
              onChange={(places) =>
                patch({ places, region: places[0] ? resolvePick(places[0]).rk : null })
              }
            />
          </section>

          {/* 8 PAX — slider + exact box + tier photo */}
          <section className={`screen onb-twopane${activeId === 'pax' ? ' active' : ''}`} id="screen-pax">
            <div className="viewzone">
              <div className="eyebrow">The day</div>
              <h1 className="q">How many guests?</h1>
              <figure className="paxphoto" data-tier={state.pax == null ? 'none' : paxTier.t}>
                <HeroImg src={state.pax == null ? '' : ASSET(`pax/${paxTier.t}`)} />
                <figcaption className="paxcap">
                  {state.pax == null ? (
                    <span className="paxcapline">Drag or type your headcount to preview the day.</span>
                  ) : (
                    <>
                      <span className="paxcaptag">{paxTier.tag}</span>
                      <span className="paxcapline">{paxTier.line}</span>
                    </>
                  )}
                </figcaption>
              </figure>
            </div>
            <div className="tapzone">
              {/* Number box on top, slider beneath it (owner 2026-06-05). */}
              <div className="numbox">
                <input
                  type="text"
                  inputMode="numeric"
                  className="numbox-input"
                  placeholder="Number of guests"
                  value={state.pax == null ? '' : state.pax.toLocaleString('en-US')}
                  onChange={(e) => {
                    const d = e.target.value.replace(/[^\d]/g, '');
                    patch({ pax: d === '' ? null : parseInt(d, 10) });
                  }}
                />
                {state.pax != null && (
                  <span className="numbox-suffix">{state.pax === 1 ? 'guest' : 'guests'}</span>
                )}
              </div>
              <input
                type="range"
                min={10}
                max={500}
                value={state.pax == null ? 10 : Math.min(500, Math.max(10, state.pax))}
                className="paxslider"
                data-sn-hint
                aria-label="Guest count slider"
                style={{ background: `linear-gradient(to right,var(--gold) 0%,var(--gold) ${state.pax == null ? 0 : paxFill}%,#e7dfce ${state.pax == null ? 0 : paxFill}%,#e7dfce 100%)` }}
                onChange={(e) => patch({ pax: parseInt(e.target.value, 10) })}
              />
              <div className="paxends"><span>10{'−'}</span><span>500+</span></div>
            </div>
          </section>

          {/* 9 BUDGET — feel-band chips + a look photo keyed to pax-tier × band */}
          <section className={`screen onb-twopane${activeId === 'budget' ? ' active' : ''}`} id="screen-budget">
            <div className="viewzone">
              <div className="eyebrow">The day</div>
              <h1 className="q">Your working budget?</h1>
              <figure className="budgetphoto budgetphoto--compact" data-band={budgetSet ? budgetView.dataBand : 'none'}>
                <HeroImg src={budgetSet ? ASSET(budgetView.img) : ''} />
                <figcaption className="budgetcap">
                  {budgetSet ? (
                    <>
                      <span className="budgetcaptag">{budgetView.label} budget · {formatCount(pax)} pax</span>
                      <span className="budgetcapsub">{budgetView.tag}</span>
                      <span className="budgetcaprange">{budgetView.rangeText}</span>
                    </>
                  ) : (
                    <span className="budgetcapsub">Set your number to preview the feel it buys.</span>
                  )}
                </figcaption>
              </figure>
            </div>
            <div className="tapzone">
              {budgetBandValue === 'no_limit' ? (
                <div className="bdg-nolimit-row">
                  <span className="bdg-nolimit-note">No ceiling — the best of everything.</span>
                  <ActionButton tone="neutral" icon={Wallet} label="Set a budget instead" onClick={() => onBudgetAmount(budgetCeilingV)} />
                </div>
              ) : (
                <>
                  {/* Slider under the number box (owner 2026-06-05): precise amount box on top,
                      line picker (slider + its min/max labels) below — matches the guest-count
                      screen's numbox→slider→ends order. (Reverses the 2026-06-02 slider-on-top swap.) */}
                  <div className="bdg-row">
                    <div className="numbox numbox--peso">
                      <span className="numbox-prefix">₱</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="numbox-input bdg-amtinput"
                        aria-label="Working budget in pesos"
                        placeholder="Your budget"
                        value={budgetFocused ? groupDigits(budgetInput) : budgetSet ? budgetSliderVal.toLocaleString('en-US') : ''}
                        onFocus={() => {
                          setBudgetFocused(true);
                          setBudgetInput(budgetSet ? String(budgetSliderVal) : '');
                        }}
                        onChange={(e) => setBudgetInput(e.target.value.replace(/[^\d]/g, ''))}
                        onBlur={commitBudgetInput}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                        }}
                      />
                    </div>
                    <ActionButton tone="neutral" quiet icon={InfinityIcon} label="No limit" onClick={() => applyBudget('no_limit', null)} />
                  </div>
                  <input
                    type="range"
                    min={budgetFloorV}
                    max={budgetCeilingV}
                    step={10000}
                    value={budgetSet ? budgetSliderVal : budgetFloorV}
                    className="paxslider"
                    data-sn-hint
                    aria-label="Working budget slider"
                    style={{
                      background: `linear-gradient(to right,var(--gold) 0%,var(--gold) ${budgetSet ? budgetFill : 0}%,#e7dfce ${budgetSet ? budgetFill : 0}%,#e7dfce 100%)`,
                    }}
                    onChange={(e) => onBudgetAmount(Number(e.target.value))}
                  />
                  <div className="paxends">
                    <span>{fmtPeso(budgetFloorV)} min</span>
                    <span>{fmtPeso(budgetCeilingV)}+</span>
                  </div>
                </>
              )}
            </div>
          </section>

          {/* ════════════════ "YOUR DREAM TEAM" CHAPTER (4 chrome screens) ════════════════
              team_intro (education) · reception_setting (photo-cards → prefs.reception) ·
              [find moves into the chapter here, after reception_setting] · team_payoff
              (factual stats) · aigate (the AI offer · two in-screen CTAs). PR-2 = chrome
              only; the picks split + refine engine are PR-3 / PR-4. COVERT: openly
              service/vendor-shaped copy — no song / editorial / pricing leak. ════════ */}

          {/* TEAM_INTRO — education: the reception is home base (prototype s1edu). */}
          {/* ════ EXPERIENCE QUIZ (iteration 0016 · flag-gated · owner 2026-06-21) ════
              5 single-pick axes (for_whom · feel · energy · roots · effort) rendered with
              the SAME .screen/.stack[data-single]/.opt markup as role/kind. The persona
              resolves + the plan derives on exp_reveal (see the derive effect). These
              sections are filtered out of the sequence entirely when the flag is OFF. */}
          {EXP_AXES.map((axis) => {
            const picked = state.experienceAxes[axis.id] ?? null;
            return (
              <section key={axis.id} className={`screen onb-twopane${activeId === `exp_${axis.id}` ? ' active' : ''}`} id={`screen-exp-${axis.id}`}>
                <div className="viewzone">
                  <div className="eyebrow">{axis.eyebrow}</div>
                  <h1 className="q">{axis.question}</h1>
                </div>
                <div className="tapzone">
                  <div className="stack" data-single="">
                    {axis.options.map((o) => (
                      // key includes the selection so the card remounts on re-pick → .sn-bounce replays.
                      <div
                        key={picked === o.key ? `${o.key}-sel-${picked}` : o.key}
                        className={`opt${sel(picked === o.key)}${picked === o.key ? ' sn-bounce' : ''}`}
                        onClick={() => selectExp(axis.id, o.key)}
                      >
                        <div className="otrow"><div className="ot">{o.title}</div><span className="check" /></div>
                        <div className="od">{o.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}

          {/* EXPERIENCE DIALS (0016) — help level + vendor sourcing; single-pick like the axes
              but driven by state.helpLevel / state.vendorSourcing. Flag-gated via EXP_SCREENS. */}
          {EXP_DIALS.map((dial) => {
            const picked = dial.id === 'help' ? state.helpLevel : state.vendorSourcing;
            return (
              <section key={dial.id} className={`screen onb-twopane${activeId === `exp_${dial.id}` ? ' active' : ''}`} id={`screen-exp-${dial.id}`}>
                <div className="viewzone">
                  <div className="eyebrow">{dial.eyebrow}</div>
                  <h1 className="q">{dial.question}</h1>
                </div>
                <div className="tapzone">
                  <div className="stack" data-single="">
                    {dial.options.map((o) => (
                      <div
                        key={picked === o.key ? `${o.key}-sel-${picked}` : o.key}
                        className={`opt${sel(picked === o.key)}${picked === o.key ? ' sn-bounce' : ''}`}
                        onClick={() => (dial.id === 'help' ? selectHelp(o.key as OnboardingState['helpLevel']) : selectSource(o.key as OnboardingState['vendorSourcing']))}
                      >
                        <div className="otrow"><div className="ot">{o.title}</div><span className="check" /></div>
                        <div className="od">{o.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}

          {/* EXPERIENCE REVEAL (0016) — the resolved persona + the plan it derived. The derive
              effect has already written picks/refinements/feel/interestedServices into state;
              this screen just shows the couple what their answers built. */}
          <section className={`screen${activeId === 'exp_reveal' ? ' active' : ''}`} id="screen-exp-reveal">
            {activeId === 'exp_reveal' && (() => {
              const persona = state.experiencePersona ? EXP_PERSONA_BY_KEY[state.experiencePersona] : null;
              const forWhom = state.experienceAxes.for_whom as ExpForWhom | undefined;
              const focusLabel = forWhom === 'couple' ? 'You two' : forWhom === 'guests' ? 'Your guests' : forWhom === 'both' ? 'Both' : '—';
              const help = state.helpLevel ?? 'build';
              const helpHead = help === 'options' ? 'Here are your options.' : help === 'self' ? 'Your canvas is ready.' : 'Here’s your complete plan.';
              return (
                <>
                  <div className="viewzone">
                    <div className="loveglyph">{'✶'}</div>
                    <div className="eyebrow">Your experience</div>
                    {/* Editorial-title reveal (owner 2026-06-22): the persona NAME stands alone as
                        the hero, its tagline beneath, and the help dial outcome as a gold kicker —
                        replaces the old "You’re a {name} couple" frame (clunky + an a/an bug). */}
                    <h1 className="q" style={{ fontSize: 32 }}>{persona ? persona.name : 'Your plan is ready.'}</h1>
                    {persona && (
                      <p style={{ fontFamily: 'var(--sans)', fontSize: 13.5, lineHeight: 1.5, color: 'var(--ink-soft)', margin: '4px 0 0', maxWidth: 360 }}>
                        {persona.tagline}
                      </p>
                    )}
                    <div className="statstrip">
                      <div className="stat"><b>{state.picks.length}</b><span>suppliers<br />lined up</span></div>
                      <div className="stat"><b>{state.interestedServices.length}</b><span>Setnayan<br />add-ons</span></div>
                      <div className="stat"><b>{focusLabel}</b><span>built<br />around</span></div>
                    </div>
                    {persona && (
                      <p style={{ fontFamily: 'var(--sans)', fontSize: 12.5, fontWeight: 600, color: 'var(--gold-deep)', margin: '12px 0 0' }}>
                        {helpHead}
                      </p>
                    )}
                  </div>
                  <div className="tapzone" />
                </>
              );
            })()}
          </section>

          <section className={`screen${activeId === 'team_intro' ? ' active' : ''}`} id="screen-team-intro">
            <div className="viewzone">
              <div className="loveglyph">{'⛬'}</div>
              <div className="eyebrow">Your venue</div>
              <h1 className="q">Let{'’'}s start with your reception.</h1>
            </div>
            <div className="tapzone" />
          </section>

          {/* RECEPTION_SETTING — now the FIRST taxonomy refinement, rendered with the UNIFORM
              RefineStep template (4:3 hero + 4:3 option carousel · owner 2026-06-09), DB-sourced
              from the `reception` leaf (getOnboardingRefinements → refinementsByKey, static fallback).
              Option keys stay `setting_*` and write straight to prefs.reception (NOT state.refinements)
              so the `find` venue match + the recap keep working unchanged. Standalone (early, pre-aigate,
              always shown) → hideProgress + custom copy. */}
          <section className={`screen${activeId === 'reception_setting' ? ' active' : ''}`} id="screen-reception-setting">
            {activeId === 'reception_setting' && (() => {
              const receptionLeaf = refinementsByKey['reception'] ?? REFINEMENTS_BY_KEY['reception'];
              return receptionLeaf ? (
                <RefineStep
                  leafData={receptionLeaf}
                  faith={state.faith}
                  chosen={state.prefs.reception}
                  onToggle={(_leaf, key) =>
                    patchPrefs({
                      reception: state.prefs.reception.includes(key)
                        ? state.prefs.reception.filter((x) => x !== key)
                        : [...state.prefs.reception, key],
                    })
                  }
                  hideProgress
                  eyebrow="Reception"
                  title="What setting do you love?"
                />
              ) : null;
            })()}
          </section>

          {/* TEAM_BASICS — pax-style: a maximized hero photo of the focused essential (top)
              + the 4 BASIC_CATS as a multi-select carousel (bottom · prototype s2pick).
              BRIDGE: cards call the EXISTING pickChip(cat) → state.picks stays ONE flat
              array; basicFocus only drives the hero swap (local UI). */}
          <section className={`screen${activeId === 'team_basics' ? ' active' : ''}`} id="screen-team-basics">
            <div className="viewzone">
              <div className="eyebrow">Your essentials</div>
              <h1 className="q">Your basic services.</h1>
              <figure className="styhero" style={{ backgroundImage: `url(${PICKER_ASSET(basicFocus)})` }}>
                <figcaption className="styhcap">
                  <span className="bft">{PICK_LABEL[basicFocus] ?? basicFocus}</span>
                  <span className="bfd">{PICK_INFO[basicFocus]?.d ?? ''}</span>
                </figcaption>
              </figure>
            </div>
            <div className="tapzone">
              <Rail className="pgrid car">
                {BASIC_CATS.map((cat) => (
                  <PickCard
                    key={cat}
                    cat={cat}
                    label={PICK_LABEL[cat] ?? cat}
                    desc={PICK_INFO[cat]?.d}
                    selected={state.picks.includes(cat)}
                    onClick={() => { pickChip(cat); setBasicFocus(cat); }}
                  />
                ))}
              </Rail>
            </div>
          </section>

          {/* REFINE_BASIC (PR-4) — the FIRST refine pass: "What kind of X?" for each picked
              BASIC leaf that has a REFINEMENTS entry, in canonical BASIC order. The go()
              re-entry loop walks refineIdx through refineBasicQueue; RefineStep renders the
              active leaf with the UNIFORM template. An empty queue is skipped by go(). */}
          <section className={`screen${activeId === 'refine_basic' ? ' active' : ''}`} id="screen-refine-basic">
            {activeId === 'refine_basic' && activeRefineLeaf && activeRefineLeafData && (
              <RefineStep
                scope="basic"
                queue={activeRefineQueue}
                idx={refinePosClamped}
                leafData={activeRefineLeafData}
                faith={state.faith}
                chosen={state.refinements[activeRefineLeaf] ?? []}
                onToggle={patchRefine}
              />
            )}
          </section>

          {/* TEAM_EXTRAS — expandable parent → tiles browser of the FULL taxonomy MINUS the
              4 basics AND minus `reception` (captured on reception_setting · prototype s3pick).
              Single-open accordion; each open parent reveals a Rail.car of PickCards. BRIDGE:
              tiles call the EXISTING pickChip(cat) → flat state.picks; extrasOpen is local UI.
              An empty parent (e.g. Venue after ceremony+reception are excluded) is hidden. */}
          <section className={`screen${activeId === 'team_extras' ? ' active' : ''}`} id="screen-team-extras">
            <div className="viewzone">
              <div className="eyebrow">The extras</div>
              <h1 className="q">The extras you love.</h1>
            </div>
            <div className="tapzone">
              <div className="exscroll">
                {(() => {
                  const hiddenSet = new Set(hiddenCats);
                  const extrasGroups = pickGroups
                    .map((g) => ({ label: g.label, leaves: g.rows.flat().filter((c) => c.cat !== 'reception' && !BASIC_SET.has(c.cat) && !hiddenSet.has(c.cat)) }))
                    .filter((g) => g.leaves.length > 0);
                  // default-open the first group with a selection, else the first group
                  const openIdx = extrasOpen !== null
                    ? extrasOpen
                    : Math.max(0, extrasGroups.findIndex((g) => g.leaves.some((c) => state.picks.includes(c.cat))));
                  return extrasGroups.map((g, gi) => {
                    const open = gi === openIdx;
                    const sel = g.leaves.filter((c) => state.picks.includes(c.cat)).length;
                    return (
                      <div className={`exgroup${open ? ' open' : ''}`} key={g.label}>
                        <button /* button-ok: an accordion head — the group's own row (its name, its count, its chevron) */ type="button" className="exhead" onClick={() => setExtrasOpen(open ? -1 : gi)}>
                          <span className="exname">{g.label}</span>
                          <span className="exmeta">
                            {sel > 0
                              ? <span className="excount">{sel} selected</span>
                              : <span className="extiles">{g.leaves.length}</span>}
                            <span className="exchev">{'›'}</span>
                          </span>
                        </button>
                        <div className="exbody">
                          {open && (
                            <Rail className="pgrid car">
                              {g.leaves.map((c) => (
                                <PickCard key={c.cat} cat={c.cat} label={c.label} desc={PICK_INFO[c.cat]?.d} selected={state.picks.includes(c.cat)} photoUrl={c.photoUrl} onClick={() => pickChip(c.cat)} />
                              ))}
                            </Rail>
                          )}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </section>

          {/* REFINE_EXTRAS (PR-4) — the SECOND refine pass: "What kind of X?" for each picked
              EXTRA leaf that has a REFINEMENTS entry, in flat-taxonomy order. Same UNIFORM
              RefineStep template as refine_basic — only the eyebrow + the queue differ. An
              extras-pick with no REFINEMENTS entry (host_mc, lights_sound, …) drops out; an
              empty queue is skipped by the go() re-entry loop. */}
          <section className={`screen${activeId === 'refine_extras' ? ' active' : ''}`} id="screen-refine-extras">
            {activeId === 'refine_extras' && activeRefineLeaf && activeRefineLeafData && (
              <RefineStep
                scope="extras"
                queue={activeRefineQueue}
                idx={refinePosClamped}
                leafData={activeRefineLeafData}
                faith={state.faith}
                chosen={state.refinements[activeRefineLeaf] ?? []}
                onToggle={patchRefine}
              />
            )}
          </section>

          {/* SONGS — the music dimension, lifted out of the retired StyleSubStepper into a
              standalone AI-gated screen. SongBankStep is unchanged; picks stay "Title|Artist"
              labels in prefs.music → buildCommitPayload.musicPlaylistSeed (syncEventSongPicks). */}
          <section className={`screen${activeId === 'songs' ? ' active' : ''}`} id="screen-songs">
            <div className="viewzone">
              <div className="eyebrow">Music</div>
              <h1 className="q">Your songs</h1>
            </div>
            <div className="tapzone">
              <SongBankStep
                picked={state.prefs.music}
                onToggle={(lbl) =>
                  patchPrefs({
                    music: state.prefs.music.includes(lbl)
                      ? state.prefs.music.filter((x) => x !== lbl)
                      : [...state.prefs.music, lbl],
                  })
                }
              />
            </div>
          </section>

          {/* MOOD — now the Stylist / Decorator refinement (owner 2026-06-09), DB-sourced from the
              `stylist` leaf (taxonomy-driven options · getOnboardingRefinements, static fallback),
              SINGLE-select. The colour-palette reveal is KEPT: each style maps to a FEELS palette via
              STYLE_TO_FEEL, so prefs.feel still seeds buildCommitPayload.moodFeelKey + basicMoodboard.
              Gated to couples who picked Stylist (buildSequence) + dropped from the refine_extras
              queue (EXTRAS_ORDER) so it's never asked twice. */}
          {(() => {
            const stylistLeaf = refinementsByKey['stylist'] ?? REFINEMENTS_BY_KEY['stylist'];
            const styleOpts = stylistLeaf?.options ?? [];
            const selectedStyle = state.refinements.stylist?.[0] ?? null;
            const feel = state.prefs.feel ?? 'timeless';
            const cols = FEELS[feel];
            return (
              <section className={`screen${activeId === 'mood' ? ' active' : ''}`} id="screen-mood">
                <div className="viewzone">
                  <div className="eyebrow">Your overall feel</div>
                  <h1 className="q">Set the mood</h1>
                  {FEELS[feel] ? (
                    <figure className="feelphoto">
                      <HeroImg src={PREFS_ASSET(`feel_${feel}_${budgetTier}`)} />
                      <figcaption className="feelcap">
                        <span>{`${selectedStyle ?? FEELLBL[feel] ?? ''} · ${budgetLabel}`}</span>
                      </figcaption>
                    </figure>
                  ) : null}
                </div>
                <div className="tapzone">
                  <div className="feelsw">
                    {cols ? cols.map((c, j) => <span key={j} className="fsw" style={{ background: c }} />) : <div className="feelnote">We{'’'}ll build your palette together in the mood board.</div>}
                  </div>
                  <div className="pgrid strip" data-feel>
                    {styleOpts.map((o) => {
                      const cf = STYLE_TO_FEEL[o.key];
                      return (
                        <PCard
                          key={o.key}
                          emoji={o.emoji || '🎨'}
                          label={o.label}
                          photoKey={cf && FEELS[cf] ? `feel_${cf}_${budgetTier}` : undefined}
                          selected={selectedStyle === o.key}
                          onClick={() => pickStyle(o.key)}
                        />
                      );
                    })}
                  </div>
                </div>
              </section>
            );
          })()}

          {/* 11 ACCOUNT — the auth gate for anonymous marketing visitors. Signed-in
              customers (dashboard "Add event → Wedding") skip this screen (see go()).
              Reuses the site's existing OAuth + signup server actions; `next`
              round-trips back to /onboarding/wedding?resume=1 so the shell restores
              the localStorage draft + advances to find-vendor. The DB commit fires
              later at the final button (handleFinish), always with an authed user. */}
          <section className={`screen${activeId === 'account' ? ' active' : ''}`} id="screen-account">
            <div className="welcome" style={{ paddingTop: 24 }}>
              <div className="mark">✓</div>
              <h1 style={{ fontSize: 34 }}>Your plan is ready.</h1>
              <p style={{ marginBottom: 24 }}>Create your free account to keep it {'—'} and start finding your suppliers.</p>
            </div>
            {/* ONE DOOR, ONE ORDER (owner 2026-09-25: "When a new account is created via
                website must be similar to the event invitation"). The same order the
                invitation door and /signup use: Google / Apple FIRST (a provider
                redirect under a half-filled form loses the form — DECISION_LOG
                2026-09-10), then the email form, one Terms line, Stay signed in. The
                buttons are the shared <OAuthButtonRow>, env-gated exactly as /signup
                gates them, so this screen can no longer offer a provider that 404s —
                and, like /signup, not inside the phone app (the store shell), where
                Google refuses OAuth in an embedded WebView. */}
            {!storeShell ? (
              <div className="stack">
                <OAuthButtonRow next={RESUME_NEXT} withAccountType defaultAccountType="customer" />
                {ANY_OAUTH_ENABLED ? <OAuthTermsLine /> : null}
              </div>
            ) : null}
            {ANY_OAUTH_ENABLED && !storeShell ? (
              <div className="ghost" style={{ margin: '12px 0 0', textAlign: 'center' }}>
                or create a password with your email
              </div>
            ) : null}
            <form action={signUp} style={{ margin: '10px 0 4px', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <input type="hidden" name="next" value={RESUME_NEXT} />
              <input type="hidden" name="account_type" value="customer" />
                {/* 🔒 NO HIDDEN CONSENT HERE — this posted `public_summary_consent="yes"`
                    as a hidden field, with no checkbox and nothing on screen saying so.
                    It opts the couple into having their wedding published on
                    setnayan.com/realstories 30 days after the event. The owner already
                    ruled on this exact field (commit 7f933ece1, 2026-07-12): it "starts
                    UNTICKED — affirmative consent, not pre-selected", and /signup has
                    honoured that as a real checkbox beside explanatory copy ever since.
                    This door missed the ruling.

                    Deleted rather than re-drawn as a checkbox, for two reasons: the
                    Google button directly above posts no consent field at all, so
                    silence is what this screen already says on its other path; and the
                    couple has two shipped places to opt in deliberately and reversibly
                    (Website → Privacy, Website → Editorial). Consent taken without a
                    sentence is not consent, and this screen has no room for the
                    sentence. */}
              <TurnstileField action="signup" />
              <input
                className="field"
                name="email"
                type="email"
                required
                autoComplete="email"
                inputMode="email"
                placeholder="your@email.com"
                style={{ fontFamily: 'var(--sans)', fontStyle: 'normal', fontSize: 15 }}
              />
              {/* A TYPED Google address takes the Google button's own door, the
                  same row as above (owner 2026-10-18); the password part folds. */}
              <GoogleAddressDoor
                enabled={!storeShell}
                next={RESUME_NEXT}
                accountType="customer"
                withTerms
              />
              <PasswordField
                mode="new"
                wrapperProps={{ 'data-password-only': '' }}
                className="field"
                name="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder="Create a password (8+ characters)"
                style={{ fontFamily: 'var(--sans)', fontStyle: 'normal', fontSize: 15 }}
              />
              {/* 🔒 THE AGREEMENT — the same clickwrap /signup carries (CTRL-B3):
                  a checkbox the person ticks, UNTICKED, `required`, ABOVE the
                  button. This form posted no Terms field at all, so `signUp`
                  refused every submission and bounced the couple to
                  /signup?error=terms_required to retype everything. Never a
                  hidden field: consent posted for someone is not consent. */}
              <label data-password-only="" style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14, textAlign: 'left' }}>
                <input name={TERMS_FIELD} type="checkbox" required style={{ marginTop: 3 }} />
                <span>
                  I agree to the <a href="/terms" target="_blank" rel="noreferrer" style={{ color: 'inherit' }}><u>Terms</u></a>{' '}
                  and <a href="/privacy" target="_blank" rel="noreferrer" style={{ color: 'inherit' }}><u>Privacy Policy</u></a>.
                </span>
              </label>
              {/* "Stay signed in" — defaults CHECKED, exactly as on /signup; `signUp`
                  downgrades the session to browser-only when it is unticked. Without
                  this field the login only lasted until the browser closed. */}
              <label data-password-only="" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14, textAlign: 'left' }}>
                <input name="remember" type="checkbox" defaultChecked />
                <span>Stay signed in</span>
              </label>
              <SubmitButton className="byo-send" pendingLabel="Creating account…" data-password-only="">Create account</SubmitButton>
            </form>
            <div className="ghost" style={{ marginTop: 4 }}>
              <a href={`/login?next=${encodeURIComponent(RESUME_NEXT)}`} style={{ color: 'inherit' }}>
                Already have an account? <u>Sign in</u>
              </a>
            </div>
          </section>

          {/* 12 FIND FIRST VENDOR — REAL reception venues from the marketplace
              (criteria search, no eventId · WAVE 2). Tap to shortlist → recap count. */}
          <section className={`screen${activeId === 'find' ? ' active' : ''}`} id="screen-find">
            <div className="eyebrow">Find your first supplier</div>
            <h1 className="q" style={{ fontSize: 30 }}>{findHeading}</h1>
            {venuesLoading && (
              <div className="vskel-wrap" aria-live="polite" aria-busy="true">
                <div className="grouplbl">★ Finding the best venues for you…</div>
                {[0, 1, 2].map((i) => (
                  <div className="vcard vskel" key={i}>
                    <div className="vimg vskel-box" />
                    <div className="vbody">
                      <div className="vskel-line vskel-box" style={{ width: '64%' }} />
                      <div className="vskel-line sm vskel-box" style={{ width: '46%' }} />
                      <div className="vskel-line sm vskel-box" style={{ width: '30%' }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {!venuesLoading && venues && venues.length > 0 && (() => {
              // Serviceability rings (owner-locked 2026-06-05): natives serve the
              // couple's area (rings 1-2); travels still pass every other leaf dim
              // but sit outside the region — shown behind "Expand search".
              const natives = venues.filter((v) => v.tier === 'native');
              const travels = venues.filter((v) => v.tier === 'travel');
              const card = (v: OnboardingVenueResult, isTravel: boolean) => {
                const picked = state.shortlist.some((s) => s.vendorId === v.vendorId);
                const hasRating = v.rating != null && v.reviewCount != null && v.reviewCount > 0;
                return (
                  <div
                    key={v.vendorId}
                    className={`vcard${picked ? ' picked' : ''}`}
                    onClick={() => toggleShortlist(v.vendorId, v.name)}
                  >
                    <div
                      className="vimg"
                      style={v.photoUrl ? { backgroundImage: `url(${v.photoUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
                    >
                      <div className="vbadges">{v.verified && <span className="vbadge green">Verified</span>}</div>
                    </div>
                    <div className="vbody">
                      <div className="vname">{v.name}</div>
                      <div className="vmeta">
                        {hasRating && (
                          <>
                            <span className="stars">{starStr(v.rating!)}</span> {v.rating!.toFixed(1)} ({formatCount(v.reviewCount)})
                            {v.city ? ' · ' : ''}
                          </>
                        )}
                        {v.city && <span>{v.city}</span>}
                        {isTravel && <span className="softflag">Outside your area</span>}
                      </div>
                      <div className="eyeing">
                        {picked ? <span className="shortpill">✓ Shortlisted</span> : <span className="shorthint">Tap to shortlist</span>}
                      </div>
                    </div>
                  </div>
                );
              };
              return (
                <>
                  {natives.length > 0 && <div className="grouplbl">★ Matches your preference</div>}
                  {natives.map((v) => card(v, false))}
                  {travels.length > 0 && natives.length > 0 && !showFarther && (
                    <ActionButton tone="neutral" icon={ChevronDown} label={`Expand search — see ${travels.length} farther ${travels.length === 1 ? 'venue' : 'venues'}`} onClick={() => setShowFarther(true)} />
                  )}
                  {travels.length > 0 && (natives.length === 0 || showFarther) && (
                    <>
                      <div className="grouplbl muted">
                        {natives.length === 0 ? 'Venues near your region' : 'Farther afield — outside your area'}
                      </div>
                      {travels.map((v) => card(v, true))}
                    </>
                  )}
                  <div className="removednote">🚫 <span>Venues that can’t fit your guest count, aren’t free on your date, or don’t match your ceremony aren’t shown — change those details to see more.</span></div>
                </>
              );
            })()}
            {!venuesLoading && venues && venues.length === 0 && (
              <div className="vempty">
                We{'’'}re still onboarding reception venues for your area. Add your own below, or browse the full marketplace from your dashboard anytime.
              </div>
            )}
            <div className="byowrap">
              <ActionButton tone="neutral" icon={Plus} label={byoAdded ? 'Add another venue' : 'Add your own venue'} onClick={() => setByoOpen(true)} />
              {byoDone && <div className="byo-done">{byoDone}</div>}
            </div>
          </section>

          {/* TEAM_PAYOFF — factual stats celebration, NO login (owner stripped it 2026-06-07).
              matched/shortlisted derive from the real find search; hours saved is a transparent
              estimate. (prototype s1payoff) */}
          <section className={`screen${activeId === 'team_payoff' ? ' active' : ''}`} id="screen-team-payoff">
            <div className="viewzone">
              <div className="eyebrow">The payoff</div>
              <h1 className="q" style={{ fontSize: 30 }}>Look how far you are.</h1>
              <div className="statstrip">
                <div className="stat"><b>{teamMatched}</b><span>venues<br />matched</span></div>
                <div className="stat"><b>~{teamHoursSaved}</b><span>hours<br />saved</span></div>
                <div className="stat"><b>{teamShortlisted}</b><span>on your<br />shortlist</span></div>
              </div>
            </div>
            <div className="tapzone" />
          </section>

          {/* AIGATE — the AI offer · TWO in-screen CTAs (Yes / No thanks) · chrome Continue
              hidden via AIGATE_NOCTA. COVERT: only ₱0 / no-obligation framing — no pricing,
              editorial or song copy. (prototype aigate) */}
          <section className={`screen${activeId === 'aigate' ? ' active' : ''}`} id="screen-aigate">
            <div className="viewzone">
              <div className="eyebrow">Setnayan AI <span className="tag new">New</span></div>
              <h1 className="q">You did the venue. Let us do the rest.</h1>
              <div className="aibenefits">
                <div className="aibene"><div className="ic">✓</div><div className="tx"><b>Verified suppliers, matched to you</b><span>Region · date · guest count · budget · venue · style — checked all at once, every supplier confirmed real.</span></div></div>
                <div className="aibene"><div className="ic">⚡</div><div className="tx"><b>Tuned to your taste</b><span>One quick {'“'}what kind?{'”'} per service narrows it to exactly your style.</span></div></div>
                <div className="aibene"><div className="ic">💬</div><div className="tx"><b>Free to browse — no obligation</b><span>Shortlist, compare &amp; message suppliers at ₱0. Book only if you love them.</span></div></div>
              </div>
            </div>
            <div className="tapzone">
              <ActionButton tone="brand" main icon={Sparkles} label="Yes — match the rest of my suppliers" className="mb-2.5 w-full justify-center" onClick={() => aiAnswer(true)} />
              <div className="stayfree"><u onClick={() => aiAnswer(false)}>No thanks, I{'’'}ll browse on my own</u></div>
            </div>
          </section>

          {/* 12b YOUR SERVICES — the Papic + Setnayan AI cards (flag-gated 2026-07-29).
              Informational: Papic is already on and free, the assistant is introduced and
              routed. No checkout, no cart — the paywall tail (plan/services/summary) stays
              filtered out exactly as before. The screen is absent from the sequence unless
              SERVICES_STEP_ENABLED, so the flag-off flow is byte-identical. */}
          {/* Guarded on the VIEW, not just on the sequence: the other filtered-out
              screens keep an inert <section> in the tree, but this one is new, so
              rendering nothing at all is what makes flag-off emit byte-identical DOM
              rather than one extra hidden node. */}
          {/* 🎟 THE SETUP CARDS (G1) — the same SetupCard every type draws, one per
              screen, after everything this flow already asks and before the
              services step. Rendered only when the profile resolves them, so a
              wedding the seed has not admitted emits byte-identical DOM. */}
          {setupView && setupAnswers
            ? setupSteps.map((card, i) => (
                <section key={card} className={`screen${activeId === card ? ' active' : ''}`} id={`screen-${card}`}>
                  {activeId === card ? (
                    <SetupCard
                      card={card}
                      view={setupView}
                      answers={setupAnswers}
                      onChange={(patch) => setSetupAnswers((a) => (a ? { ...a, ...patch } : a))}
                      onNext={() => go(1)}
                      n={approvedFlow ? questionN : i + 1}
                      total={approvedFlow ? questionTotal : setupSteps.length}
                    />
                  ) : null}
                </section>
              ))
            : null}

          {/* 🧭 THE APPROVED WEDDING CARDS (owner 2026-10-01) — the wedding's own
              questions, in the same frame as the engine's cards. Drawn only while the
              engine is on, so a wedding the seed has not admitted is byte-identical. */}
          {approvedFlow
            ? WEDDING_CARD_IDS.map((card) => (
                <section key={card} className={`screen${activeId === card ? ' active' : ''}`} id={`screen-${card}`}>
                  {activeId === card && setupView ? (
                    <WeddingCard
                      card={card as WeddingCardId}
                      state={state}
                      patch={patch}
                      pickSelf={selectRole}
                      n={questionN}
                      total={questionTotal}
                      run={runPlace}
                      activeFaiths={activeFaiths}
                      budgetBands={BUDGET_BANDS}
                      searchVenues={searchOnboardingReceptionVenues}
                    />
                  ) : null}
                </section>
              ))
            : null}

          {servicesStepView ? (
            <section className={`screen${activeId === 'services_step' ? ' active' : ''}`} id="screen-services_step">
              <div className="eyebrow">Your services</div>
              <h1 className="q" style={{ fontSize: 29, lineHeight: 1.06 }}>Your memories are already being kept.</h1>
              <ServicesStep
                className="mt-5"
                view={servicesStepView}
                /* interested_services' first reader (spec § 1.3) — the persona's derived
                   service list orders the two Papic products, and nothing more. */
                interestedServices={state.interestedServices}
                aiValue={servicesStepAiValue}
                /* The picker (owner 2026-08-11). Safe to pass HERE because this
                   flow's commit carries the selection through to a real order —
                   see commitOnboardingWedding. Do not copy these two props to a
                   mount whose commit ignores them. */
                selection={servicesSelection}
                onSelectionChange={setServicesStepSelection}
                /* The approved wedding gets the − [pack] + / Add Papic picker. No guest-count
                   recommendation (owner 2026-10-15) — each pack states its own estimate. */
                packPicker={approvedFlow}
              />
            </section>
          ) : null}

          {/* 13 THE DASHBOARD BLOOM — congrats reveal: the couple's wedding website, already built.
              Hero masthead (MonoLockup + names + identity headline) → countdown → covert "Our Love
              Story" → the full recap → share footer. The viewzone scrolls internally; chrome's
              Continue still flows to the plan/services screens (nav unchanged). */}
          <section className={`screen${activeId === 'congrats' ? ' active' : ''}`} id="screen-congrats">
            <div className="viewzone">
              <div className="eyebrow">You did the hard part</div>
              <div className="dash-site">
                {/* Two-pane (owner 2026-06-22): hero + countdown LEFT, recap + share RIGHT on desktop
                    so the finish fits a laptop without scrolling; `.dash-col-*` are plain blocks, so
                    on mobile (<1024) they simply stack — the single-column compact card. */}
                <div className="dash-col dash-col-l">
                {/* HERO — the live monogram + initials/names + the identity headline */}
                <div className="dash-sec dash-hero">
                  {monoReady ? (
                    <figure className="dash-mono">
                      <MonoLockup
                        design={monoDesign}
                        bi={monoBi}
                        gi={monoGi}
                        brideName={state.brideFirstName}
                        groomName={state.groomFirstName}
                      />
                    </figure>
                  ) : null}
                  <div className="dash-cnames">{coupleDisplay}</div>
                  {/* 🔑 THE CLAIM IS GATED ON THE FACT (2026-09-07). This line
                      read "…and it already exists" for everyone. Measured live:
                      at the moment this screen renders, NO event row exists —
                      the commit runs in `handleFinish`, when they tap through.
                      A query at that exact moment returned nothing platform-wide.
                      It becomes true ~30 seconds later, which is precisely the
                      window in which the sentence was false.
                      `committedEventId` is the only thing that knows: it is set
                      in handleFinish right before navigating, so it is non-null
                      exactly on the back-then-forward path where the wedding
                      really does already exist. Same shape as every other read
                      on this codebase — say what was measured, not what is
                      about to be true. */}
                  <div className="dash-head"><span className="setna">Set na&nbsp;&rsquo;yan.</span> &#10024; This is the {bloomSurnameA}&ndash;{bloomSurnameB} wedding &mdash; {committedEventId ? <>and it already exists.</> : <>ready when you are.</>}</div>
                </div>
                {/* COUNTDOWN — the existing live HH:MM:SS timer, anchored on the nearest picked date */}
                {earliestDateISO ? (
                  <div className="dash-sec dash-count">
                    <WeddingCountdown iso={earliestDateISO} active={activeId === 'congrats'} />
                  </div>
                ) : null}
                </div>
                <div className="dash-col dash-col-r">
                {/* OUR LOVE STORY — woven in the couple's chosen voice (COVERT: titled only "Our Love
                    Story"). Omitted gracefully if the love stage was skipped or left empty. */}
                {bloomStoryProse ? (
                  <div className="dash-sec">
                    <div className="dash-eb">Our Love Story</div>
                    <div className="dash-story sc-prose" dangerouslySetInnerHTML={{ __html: bloomStoryProse }} />
                  </div>
                ) : null}
                {/* THE RECAP — "here's your wedding", every captured answer */}
                <div className="dash-sec">
                  <div className="dash-eb">Your Wedding</div>
                  {/* Compacted to the essential, non-redundant facts so the whole congrats card
                      fits one screen (owner 2026-06-22). The per-service rows (Reception/Ceremony/
                      Catering/Photo&Video) + Song list + Shortlisted are dropped — they're already
                      covered by the "Services" line (and live in full on the dashboard). The short
                      rows flow into a 2-column grid on desktop; Services spans full width. */}
                  <div className="recap tight">
                    {recapType ? <div className="recapline"><span className="rk">Type</span><span className="rv">{recapType}</span></div> : null}
                    <div className="recapline"><span className="rk">Date</span><span className="rv">{recapDate}</span></div>
                    <div className="recapline"><span className="rk">Where</span><span className="rv">{recapLocations ?? recapWhere}</span></div>
                    <div className="recapline"><span className="rk">Guests</span><span className="rv">{recapGuests}</span></div>
                    {recapBudget ? <div className="recapline"><span className="rk">Budget</span><span className="rv">{recapBudget}</span></div> : null}
                    {recapMood ? <div className="recapline"><span className="rk">Mood board</span><span className="rv">{recapMood}</span></div> : null}
                    {recapServices ? <div className="recapline col"><span className="rk">Services</span><span className="rv">{recapServices}</span></div> : null}
                  </div>
                </div>
                {/* SHARE footer — covert, website-framed (display-only; the real link lives on the dashboard) */}
                <div className="dash-sec dash-share">
                  <div className="dash-shrow">
                    <span className="dash-shbtn">Show {bloomPartnerName} &#128141;</span>
                    <span className="dash-shbtn">your page <span className="lnk">setnayan.com/{coupleSlug}</span></span>
                  </div>
                  <div className="dash-guests">{state.pax != null ? `${formatCount(state.pax)} guests` : 'Your guests'} will see this page</div>
                </div>
                </div>
              </div>
            </div>
          </section>

          {/* 14 YOUR PLAN — freebies + the budget-matched bundle */}
          <section className={`screen${activeId === 'plan' ? ' active' : ''}`} id="screen-plan">
            <div className="eyebrow">Your plan</div>
            <h1 className="q" style={{ fontSize: 31, lineHeight: 1.08 }}><span>{coupleDisplay}</span></h1>
            <FreeValueSlider tools={FREE_TOOLS} />
            <div className="grouplbl">The part that did the work</div>
            <div className="aikeep">
              <div className="aikeep-top">
                <span className="aikeep-mark" aria-hidden="true">✦</span>
                <span className="aikeep-name">Setnayan AI</span>
                <span className="aikeep-tag">your planning brain</span>
              </div>
              <div className="aikeep-lede">The <b>{teamMatched}</b> {teamMatched === 1 ? 'venue' : 'venues'} we just matched to your date, budget &amp; style? That was <b>Setnayan AI</b>. Keep it for every other supplier.</div>
              <ul className="aikeep-bens">
                <li><span className="ic" aria-hidden="true">✓</span><span><b>Matches every supplier to you</b> — region, date, guests, budget, venue &amp; style, checked at once.</span></li>
                <li><span className="ic" aria-hidden="true">◷</span><span><b>Your deadline timeline</b> — what to book next, and by when, so nothing slips.</span></li>
                <li><span className="ic" aria-hidden="true">➤</span><span><b>Reaches your best matches</b> — first inquiries sent for you, plus last-minute access.</span></li>
              </ul>
              {pricing.setnayanAi && (
                <div className="aikeep-price">
                  <span className="aikeep-now">{pricing.setnayanAi.label}</span>
                  <span className="aikeep-unit">active until your wedding day</span>
                  <span className="aikeep-anchor">instead of a hired coordinator</span>
                </div>
              )}
              <ActionButton tone="brand" main icon={Sparkles} label={committing ? 'Setting up…' : `Keep Setnayan AI${pricing.setnayanAi ? ` · ${pricing.setnayanAi.label}` : ''}`} className="w-full justify-center" disabled={committing} onClick={() => { void handleFinish(true, 'setnayan-ai'); }} />
              <div className="aikeep-later"><u onClick={() => go(1)}>Maybe later — I&apos;ll browse on my own (free)</u></div>
            </div>
            {matchAvail === true && (
              <div className="optcard optcard-col">
                <div className="opt-main">
                  <div className="opt-h">Reach my best matches</div>
                  <div className="opt-d">We&apos;ll send your first inquiry to the best-fit suppliers we found. You can always do this yourself later.</div>
                </div>
                <div className="opt-step">
                  <span className="opt-step-l">inquiries per category</span>
                  <ActionButton tone="neutral" iconOnly icon={Minus} label="Fewer inquiries" onClick={() => patch({ inquiriesPerCategory: Math.max(1, state.inquiriesPerCategory - 1) })} />
                  <span className="opt-step-v">{state.inquiriesPerCategory}</span>
                  <ActionButton tone="neutral" iconOnly icon={Plus} label="More inquiries" onClick={() => patch({ inquiriesPerCategory: Math.min(5, state.inquiriesPerCategory + 1) })} />
                </div>
              </div>
            )}
          </section>

          {/* 14b THE BUNDLE OFFER (Essentials/Complete) was RETIRED 2026-06-29 ("no more
              essentials and complete"; model is Free → Setnayan AI → à-la-carte). The inert
              screen, its state, and the /studio/bundle checkout route were deleted 2026-07-15
              (dead-route cleanup). Historical bundle-order activation still lives in
              entitlements.ts / sku-activation.ts. */}

          {/* 15 BOOST & ENHANCE — paid in-app services: focused detail + bottom carousel (owner 2026-06-05) */}
          <section className={`screen${activeId === 'services' ? ' active' : ''}`} id="screen-services">
            <div className="eyebrow">Boost &amp; enhance your wedding</div>
            <h1 className="q" style={{ fontSize: 29, lineHeight: 1.06 }}>Make it unforgettable</h1>
            {(() => {
              const fk = focusedService || INAPP_KEYS[0]!;
              const p = pricing.svc[fk] ?? { set: 0, out: 0, label: '', isPax: false, buildStatus: 'not_built' as const };
              const save = Math.max(0, p.out - p.set);
              const added = state.interestedServices.includes(fk);
              return (
                <div className="svc-detail">
                  <div className="svc-poster" style={{ backgroundImage: `url('${BUNDLE_ASSET(fk)}')` }}>
                    <button type="button" className={`svc-heart${added ? ' on' : ''}`} aria-pressed={added} aria-label={added ? 'Saved to your wedding' : 'Save to your wedding'} onClick={() => toggleInterested(fk)}>
                      <svg viewBox="0 0 24 24" width="20" height="20" fill={added ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 21s-7.5-4.6-10-9.3C.6 8.7 2 5.5 5 5.5c1.9 0 3.2 1.1 4 2.3.8-1.2 2.1-2.3 4-2.3 3 0 4.4 3.2 3 6.2C19.5 16.4 12 21 12 21z" /></svg>
                    </button>
                  </div>
                  <div className="svc-dpad">
                    <div className="svc-dnm">{BUNDLE_ITEMS[fk] ?? fk}</div>
                    <div className="svc-ddesc">{BUNDLE_BENEFIT[fk] ?? ''}</div>
                    {/* The struck-through compare-at renders ONLY when there is a real
                        anchor above our price. It used to render unconditionally, so any
                        service without an OUT_ANCHOR — the two Papic cards since the
                        2026-07-29 reprice, and every SKU taking the missing-row degrade
                        path — showed a crossed-out "₱0" beside its price, which reads as
                        "this used to be free". Same condition as the savings line below. */}
                    <div className="svc-dprice"><span className="svc-dset">{p.label || pesoB(p.set)}</span>{save > 0 && <span className="svc-dwas">{pesoB(p.out)}</span>}</div>
                    {save > 0 && <div className="svc-dsave">You save {pesoB(save)} vs {INAPP_VS[fk] ?? 'hiring it elsewhere'}</div>}
                    <ActionButton tone="ok" icon={Heart} aria-pressed={added} label={added ? '♥ Saved to your wedding' : '♡ Save to my wedding'} className="w-full justify-center" onClick={() => toggleInterested(fk)} />
                  </div>
                </div>
              );
            })()}
            <div className="svc-car">
              {INAPP_KEYS.map((k) => {
                const pp = pricing.svc[k] ?? { set: 0, out: 0, label: '', isPax: false, buildStatus: 'not_built' as const };
                const on = (focusedService || INAPP_KEYS[0]) === k;
                const added = state.interestedServices.includes(k);
                return (
                  <button /* button-ok: a service photo chip in the carousel — the picture is the choice */ type="button" key={k} className={`svc-chip${on ? ' on' : ''}`} onClick={() => setFocusedService(k)}>
                    <div className="svc-chip-p" style={{ backgroundImage: `url('${BUNDLE_ASSET(k)}')` }}>{added && <span className="svc-chip-chk" aria-label="Saved">♥</span>}</div>
                    <div className="svc-chip-i"><div className="svc-chip-n">{BUNDLE_ITEMS[k] ?? k}</div><div className="svc-chip-pr">{pp.label || pesoB(pp.set)}</div></div>
                  </button>
                );
              })}
            </div>
            <div className="svc-carlbl">{state.interestedServices.length > 0 ? `${state.interestedServices.length} added · swipe for more →` : 'Swipe to explore · tap a card to view →'}</div>
          </section>

          {/* 16 SERVICES YOU'RE INTERESTED IN — summary + Purchase Now + continue-free (TERMINAL · owner 2026-06-05) */}
          <section className={`screen${activeId === 'summary' ? ' active' : ''}`} id="screen-services-summary">
            <div className="eyebrow">Your picks</div>
            <h1 className="q" style={{ fontSize: 28, lineHeight: 1.08 }}>Services you&apos;re interested in</h1>
            {state.interestedServices.length === 0 ? (
              <div className="svc-empty">No add-ons selected — and that&apos;s perfectly fine. Your free plan already has everything you need to start.</div>
            ) : (
              <>
                <div className="svc-rows-scroll">
                  {state.interestedServices.map((k) => {
                    const p = pricing.svc[k] ?? { set: 0, out: 0, label: '', isPax: false, buildStatus: 'not_built' as const };
                    const save = Math.max(0, p.out - p.set);
                    return (
                      <div className="svc-row" key={k}>
                        <div className="svc-row-th" style={{ backgroundImage: `url('${BUNDLE_ASSET(k)}')` }} />
                        <div className="svc-row-m"><div className="svc-row-n">{BUNDLE_ITEMS[k] ?? k}{recommendedSet.has(k) ? <span className="svc-rec">Recommended</span> : null}</div>{save > 0 && <div className="svc-row-save">save {pesoB(save)}</div>}</div>
                        <div className="svc-row-p">{p.label || pesoB(p.set)}</div>
                        <ActionButton tone="neutral" quiet iconOnly icon={X} label={`Remove ${BUNDLE_ITEMS[k] ?? k}`} onClick={() => toggleInterested(k)} />
                      </div>
                    );
                  })}
                </div>
                {(() => {
                  // Live catalog SELLING prices. Every live SKU is flat-priced since
                  // the 2026-07-29 Papic reprice; the authoritative charge is still
                  // recomputed at order time. This is an onboarding estimate — do NOT
                  // "fix" it into a hardcode.
                  const setTotal = state.interestedServices.reduce((s, k) => s + (pricing.svc[k]?.set ?? 0), 0);
                  const promo = Math.round(setTotal * pricing.promo);
                  const due = setTotal - promo;
                  return (
                    <div className="svc-totals">
                      <div className="svc-tot-k">{state.interestedServices.length} {state.interestedServices.length === 1 ? 'service' : 'services'} · total</div>
                      <div className="svc-tot-promo"><span className="svc-tot-was">{pesoB(setTotal)}</span><span className="svc-tot-tag">−{Math.round(pricing.promo * 100)}% at sign-up</span></div>
                      <div className="svc-tot-a">{pesoB(due)}</div>
                    </div>
                  );
                })()}
              </>
            )}
            {state.interestedServices.length > 0 ? (
              <>
                <ActionButton tone="ok" main icon={ShoppingBag} label={committing ? 'Setting up…' : 'Purchase Now'} className="w-full justify-center" onClick={() => void handleFinish(true)} disabled={committing} />
                <ActionButton tone="neutral" quiet icon={ArrowRight} label="Will purchase later, continue for FREE" className="w-full justify-center" onClick={() => void handleFinish(false)} disabled={committing} />
              </>
            ) : (
              <ActionButton tone="brand" main icon={ArrowRight} label={committing ? 'Setting up…' : 'Go to my dashboard'} className="w-full justify-center" onClick={() => void handleFinish(false)} disabled={committing} />
            )}
          </section>
        </div>

        {/* bottom — primary CTA. Screens 14 & 15 advance via go(1). The TERMINAL
            commit moved to step 16 (Services summary), which renders its OWN
            Purchase Now / continue-free buttons → the global button is hidden there
            (like the account gate at 11, hidden for anonymous visitors). */}
        {/* The refusal takes its own row (`basis-full`): beside the button it pushed "Create my event" off a phone. */}
        <div className="bottom flex-wrap">
          {commitError && (
            <p role="alert" className="basis-full text-center text-sn-md text-danger-700" data-commit-error="">
              {commitError}
            </p>
          )}
          {!((activeId === 'account' && !authed) || activeId === 'summary' || LOVE_NOCTA.has(activeId) || AIGATE_NOCTA.has(activeId) || momentsActive) && (
            /* 🔘 THE STEP'S MAIN VERB IS THE HOUSE ActionButton (T19 + T32 bottom bar: "main verb filled terracotta"),
               the full width of the bar — never a hand-styled `.btn-primary`. */
            <StepBar
              wide
              className="flex-1"
              stepKey={activeId}
              main={{
                label: committing ? 'Creating your plan…' : nextLabel,
                'data-testid': 'onboarding-continue',
                onClick: () => {
                  if (!canContinue || committing) return;
                  // Flag ON: the paywall tail is gone, so the last screen (congrats) is the free
                  // terminal — commit straight to the dashboard instead of advancing.
                  if (isLastScreen && (EXPERIENCE_QUIZ_ENABLED || approvedFlow)) { void handleFinish(false); return; }
                  go(1);
                },
                disabled: !canContinue || committing,
              }}
            />
          )}
        </div>

        {/* BYO vendor — bottom-sheet popup (prototype #byoSheet/#byoBackdrop · vendor_invites auto-connect, CLAUDE.md 2026-05-19) */}
        <div className={`sheet-backdrop sn-popup-dark${byoOpen ? ' open' : ''}`} onClick={() => setByoOpen(false)} />
        <div className={`sheet${byoOpen ? ' open' : ''}`} role="dialog" aria-label="Add your own supplier">
          <div className="sheet-handle" />
          <div className="sheet-h">Add your own supplier</div>
          <div className="sheet-sub">We&apos;ll connect you to them on Setnayan.</div>
          <label className="byo-l"><span className="byo-lk">Supplier name</span><input className="field" autoComplete="off" value={byoName} onChange={(e) => setByoName(e.target.value)} /></label>
          <label className="byo-l"><span className="byo-lk">Contact person</span><input className="field" autoComplete="off" value={byoPerson} onChange={(e) => setByoPerson(e.target.value)} placeholder="Who you talk to" /></label>
          <label className="byo-l"><span className="byo-lk">Email address</span><input className="field" type="email" autoComplete="off" value={byoEmail} onChange={(e) => setByoEmail(e.target.value)} placeholder="name@email.com" /></label>
          <ActionButton tone="brand" main icon={Send} label="Send invite & connect" className="w-full justify-center" onClick={sendByo} />
          <ActionButton tone="neutral" quiet icon={X} label="Cancel" className="w-full justify-center" onClick={() => setByoOpen(false)} />
        </div>
      </div>
    </div>
  );
}
