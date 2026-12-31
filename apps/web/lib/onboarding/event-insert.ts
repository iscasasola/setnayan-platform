/**
 * Iteration 0053 Phase 3 — the events INSERT row builder for a GENERIC
 * (non-wedding) onboarding commit. Pure + deterministic so it is unit-testable
 * (the safety-critical invariant: every wedding-only CHECK column is NULL/false,
 * which is exactly what `events_wedding_fields_consistency` requires for a
 * non-wedding type — mirrors createWeddingEvent's proven non-wedding branch).
 * Mirrors `commitOnboardingWedding`'s generic onboarding-v2 + style_preferences
 * columns. The wedding commit is NOT touched.
 */
import { addDaysIso, clampDays, cleanDateMonths } from '../event-date-options';
import type { GenericOnboardingPayload } from './types';
import { anchorForType, isAnchorOrigin, onePickedDay, resolveCadence } from '../event-anchor';
import { initialLandingVisibility } from './initial-visibility';
import { sanitizeRsvpAskConfig, type RsvpAskConfig } from '../rsvp-ask';
import type { SetupAnswers } from './setup-answers';
import { answerColumnsFromSetup, type EventAnswerColumn } from '../event-answers';
import { forWhomToStore } from '../event-for-whom';

/** What `style_preferences.setup` keeps: every answer EXCEPT the four that have their own column. */
export type StoredSetupAnswers = Omit<SetupAnswers, 'papic' | 'gifts' | 'logo' | 'photo'>;

/**
 * 🎟 THE SETUP CARDS' ANSWERS → the event's own columns (G1). Pure; the caller
 * has already re-read the answers off the wire (`sanitizeSetupAnswers`, against
 * the type's view — which is also where the theme fence was applied). Each
 * answer lands in its REAL home, so the Maker, the Guest list and the guest
 * side read it with no second setting:
 *   · where  → `venue_name`
 *   · look   → `invite_theme` (a Pro look is the couple's pick; guests see it
 *              once Pro is applied — `resolveInviteTheme`, never blocked here)
 *   · "How do guests get in?" → `rsvp_ask_config`: No → `guestsReply: false`
 *              + who may come in (personal QR = their list; one QR / both =
 *              anyone, through the shipped join link). Yes → nothing: the Guest
 *              list's default reads "Only people on my list" with no write (owner d23,
 *              2026-10-02 — no first-visit pop-up). Sign-up no longer ASKS how
 *              guests get in (owner d24): a personal QR for each guest is the
 *              default and Event Details changes it.
 *   · Papic · gifts · logo · photo → their OWN columns (`papic_on`,
 *              `gifts_on`, `logo_wanted`, `cover_photo_wanted` — owner
 *              2026-10-02, "EVERY ANSWER … LIVES IN EVENT DETAILS"), shown
 *              and changed in Your info, obeyed by the app (lib/event-answers.ts).
 *   · the rest → `style_preferences.setup`, the record Home's "Set up" line
 *              reads — WITHOUT those four, so no answer is kept twice.
 * The guests are an intent (the guests card picks the landing — `setupLanding`).
 */
export function setupColumns(a: SetupAnswers): {
  venue_name: string | null;
  invite_theme: string;
  rsvp_ask_config: RsvpAskConfig | null;
  answers: Record<EventAnswerColumn, boolean>;
  setup: StoredSetupAnswers;
} {
  const rsvp =
    a.reply === 'no'
      ? sanitizeRsvpAskConfig({
          guestsReply: false,
          whoCanRsvp: a.entry === 'personal' ? 'guest_list' : 'anyone',
        })
      : a.requests
        ? sanitizeRsvpAskConfig({ whoCanRsvp: 'anyone' })
        : null;
  return {
    venue_name: a.where === 'place' ? a.whereText.trim() || null : a.where === 'home' ? 'At home' : null,
    invite_theme: a.look,
    rsvp_ask_config: rsvp,
    answers: answerColumnsFromSetup(a),
    setup: storedSetup(a),
  };
}

/** The blob's copy of the answers, the four column answers taken out. */
function storedSetup(a: SetupAnswers): StoredSetupAnswers {
  const { papic: _papic, gifts: _gifts, logo: _logo, photo: _photo, ...rest } = a;
  return rest;
}

export type GenericInsertOpts = {
  slug: string;
  now: string;
  userId: string;
  isAnonymous: boolean;
  /** NEXT_PUBLIC_EXPERIENCE_QUIZ_ENABLED — guards the experience_* columns so the
   *  insert never references them before migration 20270208703382 is applied. */
  experienceEnabled: boolean;
  /** The `home_activity_signals` data-privacy control (RA 10173). When false,
   *  the per-type SPI signal (signature_details — e.g. a christening honoree's
   *  DOB/gender) is stripped to NULL. Fail-closed: the event is still created. */
  homeSignalsEnabled: boolean;
  /** 📅 The type's cap (`event_type_profiles.max_days`) — the payload's `eventDays` is clamped to it. Absent = 1. */
  maxDays?: number;
  /**
   * The setup cards' answers, already re-read by the caller
   * (`sanitizeSetupAnswers`). Absent / null = the engine did not run for this
   * type — the row is byte-identical to before.
   */
  setup?: SetupAnswers | null;
};

export function buildGenericEventInsert(
  payload: GenericOnboardingPayload,
  opts: GenericInsertOpts,
): Record<string, unknown> {
  const setup = opts.setup ? setupColumns(opts.setup) : null;
  // 🗓 "Some months" (owner 2026-11-17): stored only when at least one month survives the clean-up — else the
  // shipped specific/window path, exactly as before.
  const dateMonths = payload.dateMode === 'months' ? cleanDateMonths(payload.dateMonths ?? []) : [];
  const dateMode = dateMonths.length > 0 ? 'months' : payload.dateMode === 'window' ? 'window' : 'specific';
  const candidates = dateMode === 'specific' ? (payload.dateCandidates ?? []).filter(Boolean) : [];
  // 📅 ONE PICKED DATE IS THE DATE (owner 2026-10-08). A hangout with one day
  // picked used to land as `event_date: null` + `date_candidates: [d]`, and Home
  // — which reads `event_date` — showed no date. A single pick is written exactly
  // as onboarding/simple writes it: `event_date = d`, precision 'day', no
  // candidates. Two or more picks keep the candidate flow.
  // 🎂 For EVERY type (walk 31 Dec 2026): a birthday's one day was kept as an option, so its host read the date on every
  // page while the shop read "they haven't chosen their day" and agreed with no check of that day.
  const pickedDate = onePickedDay({ event_type: payload.eventType, date_candidates: candidates });
  const windowStart = dateMode === 'window' ? payload.windowStart : null;
  const windowEnd = dateMode === 'window' ? payload.windowEnd : null;
  // 📅 How many days (owner 2026-11-13): clamped to the type's cap, never trusted from the wire. A single picked day
  // of an N-day event is the start of the one main span — its last day is written beside it.
  const eventDays = clampDays(payload.eventDays ?? 1, opts.maxDays ?? 1);
  const eventEndDate = pickedDate && eventDays > 1 ? addDaysIso(pickedDate, eventDays - 1) : null;
  // Normalize legacy 'nolimit' → DB canonical 'no_limit' (matches the wedding commit).
  const budgetBand = payload.budgetBand === 'nolimit' ? 'no_limit' : payload.budgetBand;

  // Anon couples: outbound inquiry intent is HELD, not fired, until they secure
  // the account (a reply would bounce to the placeholder email). Same shape +
  // replay path as the wedding commit (lib/pending-inquiries.ts).
  const pendingInquiryDispatch =
    opts.isAnonymous && payload.sendTopInquiries
      ? { perCategory: Math.max(1, Math.min(5, Math.round(payload.inquiriesPerCategory ?? 3))) }
      : null;

  return {
    event_type: payload.eventType,
    display_name: payload.displayName,
    // Life-event gate (2026-07-17): the cardinality key. The generic onboarding
    // did not collect this until 2026-07-31, so every gated life event it
    // created was UNLABELED and contended for the same per-type singleton slot.
    honoree_label: payload.honoreeLabel?.trim() || null,
    // …and WHICH alaga that is, when the create step's who question named one
    // (2026-08-01). Until then this column was written by NOTHING — only
    // event-recurrence copied it forward — so the gate's strongest branch could
    // never fire and the cap always keyed on the label STRING, which meant
    // renaming an alaga silently changed which events it capped against.
    //
    // ⚠ This builder is PURE: it writes what it is handed. The ownership check
    // lives in the caller (commitOnboardingEvent → resolveHonoreeDependentId),
    // because verifying it needs a DB read. A new caller of this function MUST
    // resolve the id the same way — passing a raw client value here would write
    // an unowned dependent_id.
    honoree_dependent_id: payload.honoreeDependentId?.trim() || null,
    // ⚖ Who it is for (owner 2026-11-23): only 'self' lets a booking fee be waived; locked once a supplier joins.
    // 'self' beside a name or an alaga is stored as 'someone' — toward the fee (lib/event-for-whom.ts).
    for_whom: forWhomToStore({
      claimed: payload.forWhom ?? null,
      honoreeLabel: payload.honoreeLabel,
      honoreeDependentId: payload.honoreeDependentId,
    }),
    // Date-anchor model (2026-07-12): per-type default anchor_kind from the
    // authored map. Keeps the generic path consistent with createWeddingEvent.
    anchor_kind: anchorForType(payload.eventType).kind,
    // Date-anchor model — the generic flow did not write these until
    // 2026-07-31, so an anniversary created here landed with no commemorated
    // date and no yearly flag and NEVER appeared on the Year view, with no
    // screen anywhere to fix it afterwards.
    //
    // ⚠ COUNSEL GATE, enforced HERE and not only in the UI: an anchor kind of
    // `person_birthdate` (birthday · debut · christening) must never carry a
    // date, because that date IS a person's birthdate and events do not store
    // those. A future screen that starts asking cannot leak through this path.
    anchor_date:
      anchorForType(payload.eventType).kind === 'person_birthdate'
        ? null
        : (payload.anchorDate || null),
    // Positive origins only — mirrors the DB CHECK. An unrecognized value is
    // dropped rather than passed through to fail the insert.
    anchor_origin: isAnchorOrigin(payload.anchorOrigin) ? payload.anchorOrigin : null,
    recurs: payload.recurs === true,
    // The cadence beside the switch. `resolveCadence` is the ONE decider — the
    // create path and the edit path call the same function, which is what stops
    // the three-way disagreement that left birthdays invisible on the Year view.
    recur_cadence: resolveCadence(payload.eventType, payload.recurCadence ?? payload.recurs),
    event_date: pickedDate,
    // The column DEFAULTs to 'year'; an exact picked day is day precision.
    ...(pickedDate ? { event_date_precision: 'day' } : {}),
    venue_name: setup?.venue_name ?? null,
    venue_address: null,
    ...(setup ? { invite_theme: setup.invite_theme } : {}),
    ...(setup?.rsvp_ask_config ? { rsvp_ask_config: setup.rsvp_ask_config } : {}),
    // 🗂 Papic · gifts · logo · photo — each to its one column (Your info).
    ...(setup ? setup.answers : {}),
    slug: opts.slug,
    // Visible by link from the moment it exists — unless this is still an
    // anonymous draft, which stays private until the account is secured.
    // See initial-visibility.ts: the RLS anon-publish guard does NOT fire on
    // this path, because the insert runs as service-role.
    landing_page_visibility: initialLandingVisibility({ isAnonymous: opts.isAnonymous }),
    is_primary: true,
    // -- Wedding-only CHECK columns: NULL/false by construction for a non-wedding
    //    type. events_wedding_fields_consistency (migration 20260521080000)
    //    requires these populated IFF event_type='wedding', NULL otherwise.
    ceremony_type: null,
    venue_setting: null,
    ceremony_sub_type: null,
    is_mixed_ceremony: false,
    secondary_ceremony_type: null,
    ceremony_type_locked_at: null,
    ceremony_type_locked_by: null,
    // Generic events carry no bride/groom identity.
    bride_name: null,
    groom_name: null,
    // -- onboarding-v2 columns (migration 20260719000000 · nullable, not wedding-gated) --
    region: payload.region,
    venue_latitude: payload.venueLatitude,
    venue_longitude: payload.venueLongitude,
    date_mode: dateMode,
    ...(dateMonths.length > 0 ? { date_months: dateMonths } : {}),
    event_days: eventDays,
    ...(eventEndDate ? { event_end_date: eventEndDate } : {}),
    date_candidates: pickedDate || !candidates.length ? null : candidates,
    date_window_start: windowStart,
    date_window_end: windowEnd,
    budget_band: budgetBand,
    estimated_budget_centavos:
      typeof payload.budgetAmountCentavos === 'number' ? payload.budgetAmountCentavos : null,
    monogram_frame_key: null,
    monogram_font_key: null,
    monogram_style: null,
    mood_feel_key: payload.moodFeelKey,
    music_playlist_seed: null,
    estimated_pax: typeof payload.pax === 'number' ? payload.pax : null,
    // A generic event has no "Our Love Story" (PR1) — empty/NULL, never wedding-shaped.
    love_story: {},
    story_tone: null,
    story_language: null,
    special_message: null,
    together_since: null,
    // Per-type signature answers (the generalised love_story). NULL when nothing
    // was captured, so the Brief's specialty richness gate reads "not
    // personalised yet" rather than "answered with {}". Gated by the
    // home_activity_signals control — stripped to NULL when it isn't Active.
    signature_details:
      opts.homeSignalsEnabled &&
      payload.signatureDetails &&
      Object.keys(payload.signatureDetails).length > 0
        ? payload.signatureDetails
        : null,
    // Experience-persona intent — flag-guarded (absent before the migration lands).
    ...(opts.experienceEnabled
      ? {
          experience_persona: payload.experiencePersona,
          experience_for_whom: payload.experienceForWhom,
          experience_axes: payload.experienceAxes ?? {},
        }
      : {}),
    // Display blob for the dashboard "Personalized for you" card (migration
    // 20260724000000) — NOT vendor matching.
    style_preferences: {
      guidance_opt_in: payload.guidanceOptIn ?? true,
      interested_services: payload.interestedServices ?? [],
      search_areas: payload.places ?? [],
      interested_categories: payload.picks ?? [],
      basic_moodboard: payload.basicMoodboard ?? null,
      refinements: payload.refinements ?? {},
      ...(pendingInquiryDispatch ? { pending_inquiry_dispatch: pendingInquiryDispatch } : {}),
      ...(setup ? { setup: setup.setup } : {}),
    },
  };
}
