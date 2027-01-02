/**
 * Couple planning checklist — template, persistence, and the urgency filter.
 *
 * A lightweight, deterministic planning checklist for the couple dashboard.
 * Owner-authorized 2026-06-13 as a NEW surface — see the lineage note below.
 *
 * ── Relationship to the retired "Today's Focus" wizard ──────────────────────
 * The single-thing "Today's Focus" wizard was owner-retired 2026-06-03 (/today
 * redirects; lib/wizard.ts + lib/todays-one-thing.ts are dormant). This is a
 * DIFFERENT surface: a multi-item checklist the couple checks off at their own
 * pace, with a pure ranking filter that surfaces only the few most time-urgent
 * items for wherever they are in the runway. It does NOT revive the wizard.
 * ────────────────────────────────────────────────────────────────────────────
 *
 * Split, mirroring lib/guests.ts:
 *   - The TEMPLATE + pure helpers (daysUntilEvent / dueDateForItem /
 *     rankUrgentChecklistItems) are integration-agnostic — no Supabase, no
 *     React. Same inputs → same output; safe on server and client.
 *   - The fetcher reads persisted rows (a couple can complete / un-complete
 *     items, and the done-state must survive reloads — hence a table, not a
 *     derived list).
 *
 * The ranking is the feature the brief asks for: given the days remaining until
 * the event, surface only the top-N most urgent OPEN items for that window. Each
 * template item carries a `dueOffsetDays` (how many days BEFORE the event it
 * should be done); the item's due date = event_date − offset, and "most urgent"
 * = soonest (or most overdue) due date among still-open items.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { earliestKnownEventDate, type EventDateFields } from '@/lib/event-dates';
import { isMissingRelationError, logQueryError } from '@/lib/supabase/error-detect';
import { manilaDayKey } from './manila-clock';
import { routes } from './routes';
import { budgetPageHref, schedulePageHref } from './pillar-parts';
import { guestsViewHref } from './guests-views';
import { eventSettingsHref } from './people-with-access-href';
import { paperworkDocAnchor, type PaperworkDocumentType } from './paperwork';

export type ChecklistCategory =
  | 'foundations'
  | 'vendors'
  | 'guests'
  | 'paperwork'
  | 'attire'
  | 'design'
  | 'logistics'
  | 'final_week';

export const CHECKLIST_CATEGORY_LABELS: Record<ChecklistCategory, string> = {
  foundations: 'Foundations',
  vendors: 'Suppliers',
  guests: 'Guests',
  paperwork: 'Paperwork',
  attire: 'Attire',
  design: 'Design',
  logistics: 'Logistics',
  final_week: 'Final week',
};

export type ChecklistStatus = 'pending' | 'done';

export type ChecklistTemplateItem = {
  /** Stable key — the link between the seeded row and this template entry. */
  key: string;
  title: string;
  category: ChecklistCategory;
  /**
   * Days BEFORE the event this item should be done by (its planning window).
   * May exceed 365 (18-month-out tasks) or go <= 0 (wedding day & after).
   */
  dueOffsetDays: number;
  /**
   * Deterministic ceremony-tailoring (the free "Setnayan AI" personalization):
   * when present and it returns false for the couple's ceremony_type, the item
   * is NOT seeded for that event. Omit for universal tasks. Church-specific
   * steps (banns, canonical interview, Pre-Cana) use {@link isChurchCeremony}.
   */
  appliesTo?: (ceremonyType: string | null | undefined) => boolean;
};

/**
 * Church-path predicate for ceremony-specific tailoring. True for a Catholic
 * ceremony OR when the type isn't set yet (don't hide guidance prematurely);
 * false once the couple has chosen a non-church path (civil, etc.). Matches the
 * `applies_to = 'catholic'` precedent in lib/upcoming-items statutory deadlines.
 */
export function isChurchCeremony(ceremonyType: string | null | undefined): boolean {
  return ceremonyType == null || ceremonyType === 'catholic';
}

/**
 * Whether a checklist item belongs on an event whose type profile is
 * `marketplaceEnabled: false` and/or has the `budget` surface off
 * (event-type-profile.ts — owner 2026-09-25: "the simple event is only for
 * our own services"). A `vendors`-category task ("Book a photographer") is
 * meaningless where there is no vendor marketplace to book through; a
 * `foundations` budget task ("Set your budget") is meaningless where the
 * type's profile never turns the budget surface on. Matches the existing
 * `/budget/.test(key)` convention this file already uses to spot a budget
 * task by its template key (see `checklistItemHref`).
 *
 * Gated on the profile FLAGS, never on the type's name, and shared by two
 * call sites for two different reasons:
 *  - the SEED path (checklist-actions.ts) filters the template BEFORE
 *    building rows, so a new event never gets one of these in the first
 *    place;
 *  - the READ path (checklist/page.tsx) filters the rows AFTER fetching them,
 *    because seeding is top-up-only and never deletes — an event seeded
 *    before this gate existed keeps its old rows in the database forever,
 *    and this is what hides them without touching that data.
 */
export function checklistItemAllowedForProfile(
  category: ChecklistCategory | string | null,
  templateKey: string | null | undefined,
  profile: { marketplaceEnabled: boolean; enabledSurfaces: readonly string[] },
): boolean {
  if (!profile.marketplaceEnabled && category === 'vendors') return false;
  if (
    !profile.enabledSurfaces.includes('budget') &&
    category === 'foundations' &&
    !!templateKey &&
    /budget/i.test(templateKey)
  ) {
    return false;
  }
  return true;
}

/**
 * True when this event should receive the PH-WEDDING checklist template.
 * `CHECKLIST_TEMPLATE` is entirely wedding-shaped (marriage license, pre-Cana,
 * ninong/ninang, reception-vs-ceremony venue). Null/unset `event_type` is
 * treated as a wedding for backward-compatibility — historic events created
 * before the `event_type` column was populated are weddings, and this mirrors
 * the `isChurchCeremony(null) === true` "don't hide guidance prematurely"
 * precedent. Explicit non-wedding types (birthday, debut, christening,
 * corporate, …) must NOT be seeded the wedding list — until their own per-type
 * templates land they seed nothing rather than a confidently-wrong
 * Catholic-wedding checklist.
 */
export function isWeddingEvent(eventType: string | null | undefined): boolean {
  return eventType == null || eventType === 'wedding';
}

/**
 * A Muslim (Nikah) wedding. Used to DROP the Catholic-Filipino sponsor tasks
 * (ninong/ninang, candle/veil/cord) for Muslim couples — a Nikah has no
 * sponsors; its principals are the wali/witnesses/imam, managed in the guest
 * list + the Five-essentials card. Gated narrowly on 'muslim' (not via
 * isChurchCeremony) so Christian/INC/civil couples, who DO use sponsors, keep
 * those tasks.
 */
export function isMuslimCeremony(ceremonyType: string | null | undefined): boolean {
  return ceremonyType === 'muslim';
}

/**
 * INC (Iglesia ni Cristo) path predicate. The Catholic church steps above
 * (Pre-Cana, banns, canonical interview, parish) are doctrinally Catholic and
 * are correctly hidden from INC by {@link isChurchCeremony}. INC has its own
 * congregation-coordination steps (lokal coordination, ministry pre-marital
 * guidance, minister/chapel confirmation) — gated here so they seed ONLY for
 * an INC ceremony, never leaking Catholic wording to INC or INC wording to
 * Catholic. See 02_Specifications/INC_Wedding_Practices_Reference_2026-06-28.md.
 */
export function isIncCeremony(ceremonyType: string | null | undefined): boolean {
  return ceremonyType === 'inc';
}

/**
 * 🤝 WHICH RITES HAVE NINONG & NINANG (P6a, 2026-10-01 — audit 2026-09-30 §3
 * "Ninong/Ninang to faiths that don't use them"). Read from the traditions guide
 * in this repo (`WEDDING_TRADITIONS_GUIDE`, lib/wedding-traditions.ts): the
 * Catholic and Aglipayan rites name principal + secondary sponsors; Filipino
 * Christian / Born Again weddings keep them; INC allows ONE non-member pair
 * (its own task below). A civil rite has two witnesses, a Nikah its wali and
 * witnesses, and the JW · LDS · SDA · Orthodox · Jewish · Hindu · Sikh ·
 * Buddhist · Chinese · indigenous rites none of this — so none of them is
 * seeded "Invite your principal sponsors".
 *
 * Unset (null) and the literal 'mixed' stay PERMISSIVE — the
 * `isChurchCeremony(null)` "don't hide guidance prematurely" posture.
 */
const PRINCIPAL_SPONSOR_RITES: ReadonlySet<string> = new Set(['catholic', 'aglipayan', 'christian', 'born_again', 'inc']);
/** The candle · veil · cord pairs — only where the rite drapes them (not INC: one pair, no entourage). */
const SECONDARY_SPONSOR_RITES: ReadonlySet<string> = new Set(['catholic', 'aglipayan', 'christian', 'born_again']);

export function usesPrincipalSponsors(ceremonyType: string | null | undefined): boolean {
  return ceremonyType == null || ceremonyType === 'mixed' || PRINCIPAL_SPONSOR_RITES.has(ceremonyType);
}

/** The many-pairs ninong/ninang tasks — every sponsor rite except INC (one pair, its own task). */
export function usesSponsorPairs(ceremonyType: string | null | undefined): boolean {
  return usesPrincipalSponsors(ceremonyType) && !isIncCeremony(ceremonyType);
}

export function usesSecondarySponsors(ceremonyType: string | null | undefined): boolean {
  return ceremonyType == null || ceremonyType === 'mixed' || SECONDARY_SPONSOR_RITES.has(ceremonyType);
}

/** A civil rite: two witnesses of legal age, not ninong/ninang (the guide's civil entry). */
export function isCivilCeremony(ceremonyType: string | null | undefined): boolean {
  return ceremonyType === 'civil';
}

/**
 * The standard PH-wedding planning checklist, ordered from earliest planning
 * runway (≈12 months out) to the final-week tasks. `dueOffsetDays` places each
 * item on the countdown; the ranking filter reads it to know what's urgent now.
 * The host can complete, skip, or ignore any item — this is a guide, not a gate.
 *
 * Seeded into `event_checklist_items` on first open (see actions.ensureSeeded).
 */
export const CHECKLIST_TEMPLATE: ReadonlyArray<ChecklistTemplateItem> = [
  // ══ 18–12 months before — Finding your date & the big decisions ══
  { key: 'decide_type', title: 'Decide your wedding type & overall vibe (church, civil, garden, destination)', category: 'foundations', dueOffsetDays: 540 },
  { key: 'who_pays', title: 'Agree on the budget split — who pays for what', category: 'foundations', dueOffsetDays: 530 },
  { key: 'shortlist_dates', title: 'Share your rough timing preference — a window, not a locked date', category: 'foundations', dueOffsetDays: 520 },
  { key: 'draft_guest_list', title: 'Draft a rough guest list (start lean — it always grows)', category: 'guests', dueOffsetDays: 510 },
  { key: 'pick_party', title: 'Choose your wedding party (maid of honour, best man, entourage)', category: 'foundations', dueOffsetDays: 500 },
  { key: 'guest_estimate', title: 'Confirm your guest count — set during setup, adjust here if needed', category: 'guests', dueOffsetDays: 495 },
  { key: 'set_budget', title: 'Set your budget', category: 'foundations', dueOffsetDays: 490 },
  // Reception venue first — it sets the date window, the capacity ceiling, and the
  // budget anchor. Ceremony venue follows once the reception shortlist exists.
  { key: 'shortlist_reception_venue', title: 'Research & shortlist reception venues (hall, hotel, or garden)', category: 'vendors', dueOffsetDays: 480 },
  { key: 'shortlist_venues', title: 'Research & shortlist ceremony venues (church, chapel, or garden)', category: 'vendors', dueOffsetDays: 470 },
  { key: 'ask_parish', title: 'Ask your parish for its full requirements list & timeline', category: 'paperwork', dueOffsetDays: 460, appliesTo: isChurchCeremony },
  { key: 'inc_lokal_coordinate', title: 'Coordinate your wedding with your local INC congregation (lokal)', category: 'paperwork', dueOffsetDays: 460, appliesTo: isIncCeremony },
  { key: 'find_date', title: 'Find the date both venues share — use the date finder', category: 'foundations', dueOffsetDays: 420 },
  { key: 'set_date', title: 'Lock your date — the day your ceremony and reception venue both agree on', category: 'foundations', dueOffsetDays: 400 },

  // ══ 12–9 months before — Lock your look & key vendors ══
  { key: 'lock_theme', title: 'Choose your theme, palette & overall style', category: 'design', dueOffsetDays: 340 },
  // Reception deposit first — mirrors the shortlisting priority.
  { key: 'book_reception_venue', title: 'Pay your first payment & sign the contract with your reception venue', category: 'vendors', dueOffsetDays: 330 },
  { key: 'book_venue', title: 'Pay your first payment & sign the contract with your ceremony venue', category: 'vendors', dueOffsetDays: 325 },
  { key: 'book_host', title: 'Book your host / emcee', category: 'vendors', dueOffsetDays: 320 },
  { key: 'book_ceremony_music', title: 'Book your ceremony musicians (string quartet, choir, soloist)', category: 'vendors', dueOffsetDays: 310 },
  { key: 'book_reception_music', title: 'Book your reception music (band, DJ, or mobile bar)', category: 'vendors', dueOffsetDays: 305 },
  { key: 'book_florist', title: 'Book your florist / stylist', category: 'vendors', dueOffsetDays: 300 },
  { key: 'hotel_block', title: 'Reserve hotel room blocks for out-of-town guests', category: 'logistics', dueOffsetDays: 290 },
  { key: 'honeymoon_plan', title: 'Start planning your honeymoon (visas, peak-season bookings)', category: 'logistics', dueOffsetDays: 285 },
  { key: 'invite_sponsors', title: 'Personally invite your principal sponsors (Ninong & Ninang)', category: 'guests', dueOffsetDays: 280, appliesTo: usesSponsorPairs },
  { key: 'inc_invite_sponsor_pair', title: 'Invite your sponsor pair — one Ninong and one Ninang if they are not INC members', category: 'guests', dueOffsetDays: 280, appliesTo: isIncCeremony },
  { key: 'choose_witnesses', title: 'Choose your two witnesses (of legal age) for the civil ceremony', category: 'guests', dueOffsetDays: 280, appliesTo: isCivilCeremony },

  // ══ 9–6 months before — The details take shape ══
  { key: 'book_caterer', title: 'Book your caterer', category: 'vendors', dueOffsetDays: 270 },
  { key: 'collect_contacts', title: 'Collect complete contact details for your guest list', category: 'guests', dueOffsetDays: 265 },
  { key: 'book_photo', title: 'Book photographer & videographer', category: 'vendors', dueOffsetDays: 260 },
  { key: 'save_the_dates', title: 'Design & send your Save-the-Dates', category: 'guests', dueOffsetDays: 255 },
  { key: 'order_cake', title: 'Order your wedding cake', category: 'vendors', dueOffsetDays: 250 },
  { key: 'book_photobooth', title: 'Book a photobooth', category: 'vendors', dueOffsetDays: 245 },
  { key: 'book_hmua', title: 'Book hair & makeup artist', category: 'vendors', dueOffsetDays: 240 },
  { key: 'book_lights_sound', title: 'Book your lights & sounds', category: 'vendors', dueOffsetDays: 235 },
  { key: 'book_coordinator', title: 'Book your coordinator', category: 'vendors', dueOffsetDays: 230 },
  { key: 'book_bridal_car', title: 'Book your bridal car / transportation', category: 'logistics', dueOffsetDays: 225 },
  { key: 'book_groom_attire', title: 'Book groom & groomsmen attire (barong / suit)', category: 'attire', dueOffsetDays: 215 },
  { key: 'choose_secondary_sponsors', title: 'Choose your secondary sponsors (candle, veil, cord) & bearers', category: 'guests', dueOffsetDays: 205, appliesTo: usesSecondarySponsors },

  // ══ 6–4 months before — Invitations, fittings & flow ══
  { key: 'attire', title: 'Order wedding attire (gown & suit)', category: 'attire', dueOffsetDays: 180 },
  { key: 'psa_cenomar', title: 'Request PSA / CENOMAR documents', category: 'paperwork', dueOffsetDays: 180 },
  { key: 'order_invitations', title: 'Design & order your invitations', category: 'guests', dueOffsetDays: 175 },
  { key: 'mood_board', title: 'Finalize your mood board & palette', category: 'design', dueOffsetDays: 170 },
  { key: 'prenup_shoot', title: 'Book your prenup / engagement shoot', category: 'vendors', dueOffsetDays: 165 },
  { key: 'first_fitting', title: 'First gown fitting & makeup trial', category: 'attire', dueOffsetDays: 160 },
  { key: 'pre_cana', title: 'Book a pre-Cana / marriage seminar', category: 'paperwork', dueOffsetDays: 150, appliesTo: isChurchCeremony },
  { key: 'inc_premarital_guidance', title: 'Complete your INC pre-marital guidance with the ministry', category: 'paperwork', dueOffsetDays: 150, appliesTo: isIncCeremony },
  { key: 'choose_favours', title: 'Choose your guest favours', category: 'design', dueOffsetDays: 145 },
  { key: 'reception_flow', title: 'Finalize your reception flow with your coordinator', category: 'logistics', dueOffsetDays: 140 },
  { key: 'pick_songs', title: 'Pick your processional, first-dance & parents’ songs', category: 'design', dueOffsetDays: 135 },
  { key: 'work_leave', title: 'Apply for time off / leave from work', category: 'logistics', dueOffsetDays: 130 },
  { key: 'canonical_interview', title: 'Schedule your canonical interview with the priest', category: 'paperwork', dueOffsetDays: 125, appliesTo: isChurchCeremony },

  // ══ 4–2 months before — Legal crunch time ══
  { key: 'marriage_license', title: 'Apply for your marriage license', category: 'paperwork', dueOffsetDays: 120 },
  { key: 'invitations', title: 'Send your invitations (set the RSVP deadline ~3 weeks out)', category: 'guests', dueOffsetDays: 120 },
  { key: 'submit_church_reqs', title: 'Submit your church requirements to your parish', category: 'paperwork', dueOffsetDays: 115, appliesTo: isChurchCeremony },
  { key: 'monogram', title: 'Finalize your monogram', category: 'design', dueOffsetDays: 110 },
  { key: 'confirm_banns', title: 'Confirm your church banns are posted', category: 'paperwork', dueOffsetDays: 108, appliesTo: isChurchCeremony },
  { key: 'church_fee', title: 'Pay your church wedding fee / package', category: 'paperwork', dueOffsetDays: 105, appliesTo: isChurchCeremony },
  { key: 'inc_confirm_minister', title: 'Confirm your INC minister and chapel schedule with the lokal', category: 'paperwork', dueOffsetDays: 105, appliesTo: isIncCeremony },
  { key: 'guest_list', title: 'Finalize your guest list', category: 'guests', dueOffsetDays: 90 },
  { key: 'sponsors', title: 'Confirm your principal sponsors', category: 'guests', dueOffsetDays: 90, appliesTo: usesPrincipalSponsors },
  { key: 'second_fitting', title: 'Second gown fitting', category: 'attire', dueOffsetDays: 80 },
  { key: 'menu_tasting', title: 'Do your menu tasting', category: 'vendors', dueOffsetDays: 75 },
  { key: 'party_gifts', title: 'Buy gifts for your wedding party & parents', category: 'design', dueOffsetDays: 70 },

  // ══ 2–1 months before — Tighten every detail ══
  { key: 'schedule', title: 'Build your wedding-day timeline', category: 'logistics', dueOffsetDays: 60 },
  { key: 'rings', title: 'Buy your wedding rings', category: 'attire', dueOffsetDays: 60 },
  { key: 'final_vendor_meetings', title: 'Hold your final supplier meetings (times, deliverables, balances)', category: 'vendors', dueOffsetDays: 45 },
  { key: 'shot_list', title: 'Give your photo & video team your shot list & must-have moments', category: 'vendors', dueOffsetDays: 40 },
  { key: 'final_fittings', title: 'Final attire fittings — no more changes after this', category: 'attire', dueOffsetDays: 36 },
  { key: 'hmua_trial', title: 'Do your hair & makeup trial', category: 'attire', dueOffsetDays: 34 },
  { key: 'write_vows', title: 'Write your vows & any speeches', category: 'logistics', dueOffsetDays: 32 },
  { key: 'confirm_honeymoon', title: 'Confirm honeymoon bookings, tickets & visas (passports valid 6+ months)', category: 'logistics', dueOffsetDays: 31 },

  // ══ 1 month – 2 weeks before — Final confirmations ══
  { key: 'seating', title: 'Finalize your seating chart', category: 'logistics', dueOffsetDays: 30 },
  { key: 'rsvp_followup', title: 'Follow up with pending RSVPs', category: 'guests', dueOffsetDays: 30 },
  { key: 'reconfirm_vendors', title: 'Reconfirm every supplier in writing (date, call-time, address, balance)', category: 'vendors', dueOffsetDays: 22 },
  { key: 'distribute_calltimes', title: 'Distribute call-times & roles to the entire entourage', category: 'logistics', dueOffsetDays: 20 },
  { key: 'master_timeline', title: 'Hand your coordinator the master timeline & emergency contacts', category: 'logistics', dueOffsetDays: 18 },
  { key: 'cash_envelopes', title: 'Prepare labelled cash envelopes for tips & balances', category: 'logistics', dueOffsetDays: 15 },

  // ══ The final 2 weeks — Hand off the wheel ══
  { key: 'final_headcount', title: 'Give caterer your final headcount', category: 'vendors', dueOffsetDays: 14 },
  { key: 'break_in_shoes', title: 'Break in your wedding shoes at home', category: 'attire', dueOffsetDays: 12 },
  { key: 'confirm_officiant', title: 'Confirm the officiant’s fee & church donation', category: 'paperwork', dueOffsetDays: 11, appliesTo: isChurchCeremony },
  { key: 'final_payments', title: 'Settle remaining supplier balances', category: 'vendors', dueOffsetDays: 10 },
  { key: 'confirm_vendors', title: 'Confirm call times with all suppliers', category: 'final_week', dueOffsetDays: 7 },
  { key: 'handoff_docs', title: 'Hand rings, marriage licence & documents to your coordinator', category: 'logistics', dueOffsetDays: 6 },
  { key: 'emcee_script', title: 'Prepare your emcee / host script', category: 'final_week', dueOffsetDays: 5 },
  { key: 'pack_overnight', title: 'Pack for the wedding night & honeymoon', category: 'logistics', dueOffsetDays: 4 },
  { key: 'pack_emergency', title: 'Pack a wedding-day emergency kit', category: 'final_week', dueOffsetDays: 3 },
  { key: 'beauty_prep', title: 'Final beauty prep (nails, grooming)', category: 'attire', dueOffsetDays: 2 },
  { key: 'rehearsal', title: 'Run your ceremony rehearsal', category: 'final_week', dueOffsetDays: 1 },
  { key: 'lay_out_everything', title: 'Lay out everything for the day (attire, shoes, docs, rings, vows)', category: 'final_week', dueOffsetDays: 1 },
  { key: 'confirm_prep_meals', title: 'Confirm morning prep meals are arranged', category: 'logistics', dueOffsetDays: 1 },
  { key: 'early_night', title: 'Get an early night — no late-night stress', category: 'logistics', dueOffsetDays: 1 },

  // ══ Wedding day & after — Be present, then wrap up ══
  { key: 'eat_breakfast', title: 'Eat a real breakfast', category: 'logistics', dueOffsetDays: 0 },
  { key: 'hand_to_coordinator', title: 'Hand the day to your coordinator — just be present', category: 'logistics', dueOffsetDays: 0 },
  { key: 'sign_contract', title: 'Make sure the marriage contract is signed (you, spouse, officiant, sponsors)', category: 'paperwork', dueOffsetDays: 0 },
  { key: 'enjoy_day', title: 'Be present and soak it all in', category: 'logistics', dueOffsetDays: 0 },
  { key: 'settle_after', title: 'Settle balances & tips for any pay-after suppliers', category: 'vendors', dueOffsetDays: -1 },
  { key: 'claim_marriage_cert', title: 'Claim your PSA-registered Marriage Certificate', category: 'paperwork', dueOffsetDays: -21 },
  { key: 'name_change', title: 'Begin your name-change documents (PSA › IDs › bank › SSS/PhilHealth/Pag-IBIG › passport)', category: 'paperwork', dueOffsetDays: -30 },
  { key: 'thank_you_notes', title: 'Write & send your thank-you notes', category: 'guests', dueOffsetDays: -35 },
  { key: 'rate_vendors', title: 'Rate your suppliers & preserve your photos and videos', category: 'vendors', dueOffsetDays: -45 },
];

// ── Countdown phases ─────────────────────────────────────────────────────────
// Nine time-buckets the full checklist is grouped under on the browsable page,
// derived purely from `dueOffsetDays` (no schema column). `maxDays`/`minDays`
// are INCLUSIVE days-before-event bounds. The arc runs 18 months out → the day
// of & beyond (negative offsets = post-wedding tasks).

export type ChecklistPhase = {
  id: string;
  label: string;
  blurb: string;
  /** Inclusive upper bound, in days before the event. */
  maxDays: number;
  /** Inclusive lower bound, in days before the event (may be negative). */
  minDays: number;
};

export const CHECKLIST_PHASES: ReadonlyArray<ChecklistPhase> = [
  { id: 'p1', label: '18–12 months before', blurb: 'Finding your date & the big decisions', maxDays: 100000, minDays: 366 },
  { id: 'p2', label: '12–9 months before', blurb: 'Book your look & key suppliers', maxDays: 365, minDays: 271 },
  { id: 'p3', label: '9–6 months before', blurb: 'The details take shape', maxDays: 270, minDays: 181 },
  { id: 'p4', label: '6–4 months before', blurb: 'Invitations, fittings & flow', maxDays: 180, minDays: 121 },
  { id: 'p5', label: '4–2 months before', blurb: 'Legal crunch time', maxDays: 120, minDays: 61 },
  { id: 'p6', label: '2–1 months before', blurb: 'Tighten every detail', maxDays: 60, minDays: 31 },
  { id: 'p7', label: '1 month – 2 weeks before', blurb: 'Final confirmations', maxDays: 30, minDays: 15 },
  { id: 'p8', label: 'The final 2 weeks', blurb: 'Hand off the wheel', maxDays: 14, minDays: 1 },
  { id: 'p9', label: 'Wedding day & after', blurb: 'Be present — then wrap up', maxDays: 0, minDays: -100000 },
];

/** The phase a days-before-event offset belongs to, or null for undated items. */
/**
 * The SHORT-RUNWAY ladder — for types planned in days, not months (date ·
 * hangout). The wedding ladder above tops out at "18–12 months before" and ends
 * at "Wedding day & after"; captioning a coffee catch-up that way is not just
 * odd, it buries a 3-day task under a heading about next year.
 */
export const CHECKLIST_PHASES_SHORT: ReadonlyArray<ChecklistPhase> = [
  { id: 's1', label: 'This week', blurb: 'Pick the place and the time', maxDays: 100000, minDays: 4 },
  { id: 's2', label: 'A few days before', blurb: 'Confirm the details', maxDays: 3, minDays: 1 },
  { id: 's3', label: 'The day itself', blurb: 'Just show up', maxDays: 0, minDays: -100000 },
];

/** Types whose planning horizon is DAYS. */
const SHORT_RUNWAY_TYPES = new Set(['date', 'hangout']);

/**
 * The phase ladder for an event type. Non-wedding types keep the long ladder's
 * shape (their templates use month-scale offsets) but must not be captioned
 * "Wedding day & after" — see `checklistPhaseLabel`.
 */
export function checklistPhasesFor(
  eventType: string | null | undefined,
): ReadonlyArray<ChecklistPhase> {
  return eventType && SHORT_RUNWAY_TYPES.has(eventType)
    ? CHECKLIST_PHASES_SHORT
    : CHECKLIST_PHASES;
}

/**
 * The last phase is the only wedding-WORDED one ("Wedding day & after" /
 * "Be present — then wrap up"). Every other label is a neutral time window, so
 * one substitution de-weds the whole ladder rather than forking it.
 *
 * ─── AND ONE LABEL IS THE ONLY ONE THAT CAN GO STALE ─────────────────────
 *
 * Every caption on both ladders describes a window relative to THE EVENT —
 * "9–6 months before", "The day itself" — and stays true forever, including
 * long after the day. Exactly one is relative to the READER's calendar:
 * `s1 · "This week"`. On a celebration that has already happened it is simply
 * false, and it was the heading standing over a column of dates in the past.
 *
 * So a finished event re-words that one caption, in the same one-substitution
 * shape as the de-wedding above. Nothing else on either ladder moves, because
 * nothing else on either ladder was wrong.
 */
export function checklistPhaseLabel(
  phase: ChecklistPhase,
  eventType: string | null | undefined,
  /** The celebration is over (`getMenuLifecyclePhase` === 'after'). */
  isOver = false,
): { label: string; blurb: string } {
  if (isOver && phase.id === 's1') {
    return { label: 'The week before', blurb: 'What was settled first' };
  }
  if (phase.id === 'p9' && eventType && eventType !== 'wedding') {
    return { label: 'The day & after', blurb: 'Be present — then wrap up' };
  }
  return { label: phase.label, blurb: phase.blurb };
}

export function phaseForOffset(
  dueOffsetDays: number | null,
  eventType?: string | null,
): ChecklistPhase | null {
  if (dueOffsetDays == null) return null;
  return (
    checklistPhasesFor(eventType).find(
      (p) => dueOffsetDays <= p.maxDays && dueOffsetDays >= p.minDays,
    ) ?? null
  );
}

export type ChecklistItemRow = {
  /** Articles "Save to my event" (Stage 5b): the post this task was saved from — an /articles/ address, or none. */
  source_href?: string | null;
  item_id: string;
  public_id: string;
  event_id: string;
  /** Template key when seeded, null for a host-added custom item. */
  template_key: string | null;
  title: string;
  category: ChecklistCategory;
  /** Days before the event this is due; null = no countdown (manual item). */
  due_offset_days: number | null;
  status: ChecklistStatus;
  sort_order: number;
  completed_at: string | null;
  created_at: string;
  /**
   * The date the host set on this task in Planning Stage (migration 20271300250517). NULL / absent = the template date
   * (`dueDateForItem`). Optional so a row built in a test or fixture without it reads as "not moved".
   */
  due_date_set?: string | null;
};

/** A row enriched with computed due-date + urgency, for ranking + display. */
export type ChecklistItemView = ChecklistItemRow & {
  /** ISO yyyy-mm-dd this item is due by, or null when no offset / no event date. */
  dueDate: string | null;
  /** Whole days from `now` until due. Negative = overdue. Null = no due date. */
  daysUntilDue: number | null;
  /**
   * The authored `due_offset_days` after runway compression — the offset that
   * actually produced `dueDate`, and the one the phase ladder buckets on.
   * IDENTICAL to `due_offset_days` whenever no compression applies (see
   * {@link checklistRunwayFor}), which is the case for every event whose
   * planning runway is at least as long as its template assumes.
   */
  effectiveOffsetDays: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Local-midnight epoch for a YYYY-MM-DD (or full ISO) date string. Mirrors the
 *  tz-safe parse in lib/day-of-mode so countdowns align to the couple's clock. */
function dateToLocalEpoch(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0, 0).getTime();
  }
  return new Date(date).getTime();
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
}

/**
 * Whole days from `now` until the event. Negative once the date has passed,
 * null when no date is set. Pure (clock passed in for deterministic tests).
 */
export function daysUntilEvent(
  eventDate: string | null,
  now: Date = new Date(),
): number | null {
  if (!eventDate) return null;
  const eventMs = dateToLocalEpoch(eventDate);
  if (!Number.isFinite(eventMs)) return null;
  return Math.round((eventMs - venueCalendarDayEpoch(now)) / DAY_MS);
}

// ── The deadline anchor ──────────────────────────────────────────────────────
// THE RULE: both checklist surfaces must date an event the same way.
//
// `events.event_date` is the LOCKED day, and for a wedding it is the only
// honest answer — weddings lock their date through the date-selection ceremony,
// and anchoring one on a mere candidate is a separate flagship decision nobody
// has made. But the non-wedding types (`date`, `hangout`, `birthday`, …) ship
// date-as-OUTPUT: `event_date` stays NULL until it locks, while creation seeds
// `date_candidates` / `date_window_start` with the best-known day. Reading only
// `event_date` for those events yields no anchor, hence no due dates, hence
// "nothing is overdue" — an answer that is wrong rather than merely cautious.
//
// The checklist PAGE already resolved the fuller ladder inline; the launcher
// card did not, so the same event reported different overdue counts on two
// screens a click apart. This helper is that page's shipped predicate lifted
// verbatim — the ladder is unchanged, only its address is.

/**
 * The `events` columns the deadline anchor is resolved from: the three date
 * columns of the shared ladder (`EventDateFields`) plus the one column this
 * surface adds a policy on top of.
 */
export type ChecklistAnchorEvent = EventDateFields & {
  /** `event_type_vocab` key. NULL is treated as wedding — see `isWeddingLike`. */
  event_type?: string | null;
};

/**
 * The day this event's checklist deadlines count back from:
 *
 *     locked `event_date`  →  else earliest `date_candidates`  →  else `date_window_start`  →  else the first month picked
 *     BUT weddings anchor on `event_date` ONLY.
 *
 * A NULL `event_type` counts as wedding-like, matching every other
 * wedding-or-unset guard in the app (the budget gate on this same page, and
 * `isWeddingBudget` beside it) — legacy rows pre-date the column and are all
 * weddings.
 *
 * SCOPE — deliberately narrower than "the event's date". This is the CHECKLIST's
 * anchor and nothing else. Day-of/recap mode, the countdown, `isPast()` on the
 * launcher, and SetDateNudge all keep reading `events.event_date` directly, and
 * must: a candidate date is a guess, and letting a guess flip an event into
 * "day-of" or file it under "completed" would be a real regression. That is why
 * this lives in `lib/checklist.ts` and not in `lib/events.ts` — an
 * `eventAnchorDate()` sitting next to `EventRow` advertises itself as the
 * event's date to every surface that imports events, which is exactly the
 * spread this rule must not have. It also sits beside its only two consumers,
 * `checklistRunwayFor` and `dueDateForItem`, whose composition is documented
 * below.
 *
 * COMPOSITION — the three-step ladder itself is NOT this function's idea. It is
 * `earliestKnownEventDate()` in lib/event-dates.ts, a dependency-free module
 * shared with Studio's recommendation heuristic (which reads the ladder
 * ungated). What lives HERE is the wedding gate, because the gate is the
 * checklist's POLICY while the ladder is a type-agnostic FACT about a row.
 *
 * That split answers the objection this comment used to raise against sharing:
 * borrowing a helper from a module named wedding-roadmap-signals to express
 * "weddings do not use this ladder" would indeed obscure the rule — but the
 * objection was to the NAME and the dependency direction, not to sharing, and a
 * neutral third home dissolves both. This function still states its own rule in
 * its own words; it just stopped carrying a second copy of the arithmetic
 * underneath it. (Copy #1 and copy #2 were equivalent on every input, so this
 * is a pure de-duplication — see lib/event-dates.test.ts.)
 */
export function checklistAnchorDateFor(event: ChecklistAnchorEvent): string | null {
  const isWeddingLike = event.event_type == null || event.event_type === 'wedding';
  // THE GATE: a wedding's anchor is the locked date or nothing. Returning early
  // rather than resolving-then-discarding keeps the rule readable as one line.
  if (isWeddingLike) return event.event_date ?? null;
  return earliestKnownEventDate(event);
}

// ── Runway compression ───────────────────────────────────────────────────────
// THE RULE: a task may never be due before the plan existed.
//
// COMPOSES WITH THE ANCHOR ABOVE, and the order matters: the runway is measured
// from the creation stamp to the ANCHOR, so resolving a different anchor moves
// the runway with it. Both are therefore a single decision — feed
// `checklistAnchorDateFor()` to `checklistRunwayFor()` and to `dueDateForItem()`
// and the two surfaces agree on the due date AND on the compression. Feed the
// anchor to only one of them and they disagree silently, which is the class of
// defect this pairing exists to close.
//
// `dueOffsetDays` encodes INTENT — "a week ahead, if you have a week." Reading
// it as a literal subtraction from the event date breaks the moment the event
// is sooner than the template assumes: a `date` event created for TONIGHT ran
// 7/5/3/1 days backwards and opened 100 % overdue, 0 of 4 done, on a checklist
// twenty minutes old. That teaches the couple that red means nothing.
//
// So the RENDERER adapts the authored offsets to the runway that actually
// exists — the days between the day the event was created and the event day —
// and the templates keep their authored intent untouched. Compression is:
//
//   * PROPORTIONAL, not clipped. Collapsing every over-long offset onto the
//     creation day would stack the whole plan on one date, which is not a plan
//     either; scaling preserves the order and the spacing of the ladder.
//   * OPT-IN by arithmetic. It engages only when the runway is SHORTER than the
//     template span. A wedding booked 18 months out has runway ≥ span, so
//     `checklistRunwayFor` returns null and every due date is byte-identical to
//     what it was before this rule existed.
//   * PRE-EVENT ONLY. Offsets ≤ 0 (the day itself, and the post-event tasks:
//     claim the certificate, thank-you notes) are anchored to the event, not to
//     the runway, and pass through untouched.
//
// The invariant falls out for free: with an effective offset never exceeding
// the runway, `event_date − offset` can never land before the creation day. No
// separate clamp is needed, and none is applied.

export type ChecklistRunway = {
  /** Whole days from the day the event was created to the event day. Never negative. */
  runwayDays: number;
  /** The largest positive authored offset among this event's items. Always > 0. */
  templateSpanDays: number;
};

/**
 * The calendar day a stored value falls on, as a local-midnight epoch.
 *
 * `event_date` is a Postgres `date` — a bare calendar day, read as-is.
 * `created_at` is a `timestamptz` — an INSTANT, which must be resolved to the
 * rendering clock's calendar day so that "created twenty minutes ago" reads as
 * TODAY. Taking its UTC date prefix instead would file a 1 a.m. Manila signup
 * under "yesterday" and hand the plan a day of runway that never existed.
 * Falls back to the date prefix for any timestamp shape this runtime can't
 * parse (Postgres' space-separated text format, notably) — a day of slack is
 * harmless; a NaN is not.
 */
function calendarDayEpoch(value: string): number {
  if (/\d{1,2}:\d{2}/.test(value)) {
    const instant = new Date(value.includes('T') ? value : value.replace(' ', 'T'));
    if (Number.isFinite(instant.getTime())) return venueCalendarDayEpoch(instant);
  }
  return dateToLocalEpoch(value);
}

/**
 * The VENUE'S calendar day for a real instant, as a local-midnight epoch so it
 * is directly comparable with `dateToLocalEpoch(event_date)`.
 *
 * ── WHY THE VENUE AND NOT THE READER ────────────────────────────────────────
 * `created_at` is an instant; `event_date` is a fixed calendar day that means
 * the same thing everywhere. Reducing the instant with the READER's clock made
 * the two incomparable: a plan created at 2 a.m. UTC is 10 a.m. in Manila but
 * 9 p.m. the PREVIOUS day in New York, so the same plan gained a day of runway
 * depending on who opened it — and a task could come out dated the day BEFORE
 * the plan existed.
 *
 * Reading it at the venue keeps the original intent intact for the couple this
 * was written for — a Filipino couple's "twenty minutes ago" still reads as
 * TODAY, because their clock IS the venue's — while making the invariant hold
 * for a relative opening the same plan from abroad.
 */
function venueCalendarDayEpoch(instant: Date): number {
  try {
    return dateToLocalEpoch(manilaDayKey(instant));
  } catch {
    // Intl unavailable or the zone unreadable — the reader's day is a worse
    // answer than the venue's, but far better than NaN.
    return startOfDay(instant);
  }
}


/**
 * The compression to apply to this event's checklist, or **null when none
 * applies** — the signal that every authored offset stands exactly as written.
 *
 * Null is returned (and today's behaviour preserved byte-for-byte) when the
 * event has no date, no creation stamp, no forward-looking tasks at all, or —
 * the common case — a runway at least as long as its template span.
 *
 * `rows` supplies the span rather than a template constant so the measurement
 * is of the event's ACTUAL seeded tasks: ceremony tailoring drops items, hosts
 * add their own, and a top-up can extend the list after creation.
 */
export function checklistRunwayFor(
  rows: ReadonlyArray<{ due_offset_days: number | null }>,
  eventDate: string | null,
  eventCreatedAt: string | null | undefined,
): ChecklistRunway | null {
  if (!eventDate || !eventCreatedAt) return null;

  const eventMs = dateToLocalEpoch(eventDate);
  const createdMs = calendarDayEpoch(eventCreatedAt);
  if (!Number.isFinite(eventMs) || !Number.isFinite(createdMs)) return null;

  let templateSpanDays = 0;
  for (const r of rows) {
    const o = r.due_offset_days;
    if (o != null && o > templateSpanDays) templateSpanDays = o;
  }
  // Nothing scheduled ahead of the event ⇒ nothing to compress. Also the
  // divide-by-zero guard: `templateSpanDays` is the scaling denominator.
  if (templateSpanDays <= 0) return null;

  // Floored at 0 so an event back-filled AFTER it happened yields a same-day
  // plan rather than a negative (order-inverting) scale factor.
  const runwayDays = Math.max(0, Math.round((eventMs - createdMs) / DAY_MS));

  // The plan already fits the runway — leave every authored offset alone.
  if (runwayDays >= templateSpanDays) return null;

  return { runwayDays, templateSpanDays };
}

/**
 * An authored offset scaled into the runway that exists. Returns the input
 * unchanged when `runway` is null (no compression) or the offset is ≤ 0 (the
 * day itself and everything after it are anchored to the event, not the runway).
 */
export function effectiveOffsetDays(
  dueOffsetDays: number | null,
  runway: ChecklistRunway | null | undefined,
): number | null {
  if (dueOffsetDays == null) return null;
  if (!runway || dueOffsetDays <= 0) return dueOffsetDays;
  return Math.round((dueOffsetDays * runway.runwayDays) / runway.templateSpanDays);
}

/**
 * The ISO yyyy-mm-dd an item is due by = event_date − offset days.
 *
 * `runway` is optional and defaults to null (= no compression), so every
 * pre-existing 2-argument call site keeps its exact previous result.
 */
export function dueDateForItem(
  eventDate: string | null,
  dueOffsetDays: number | null,
  runway: ChecklistRunway | null = null,
): string | null {
  if (!eventDate || dueOffsetDays == null) return null;
  const eventMs = dateToLocalEpoch(eventDate);
  if (!Number.isFinite(eventMs)) return null;
  const offset = effectiveOffsetDays(dueOffsetDays, runway) ?? dueOffsetDays;
  const due = new Date(eventMs - offset * DAY_MS);
  const y = due.getFullYear();
  const mo = String(due.getMonth() + 1).padStart(2, '0');
  const d = String(due.getDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

/**
 * 🌱 ITS DAY WAS GONE BEFORE THE EVENT WAS MADE (2 Jan 2027). Counted back from the event day as written, this step fell
 * before the event existed, and the runway above could only move it onto the day the event was made. Nobody was late for
 * it, so it is never "overdue" and says no past date. A step the runway moved to a LATER day keeps that day, and is
 * overdue once it passes.
 */
export function dueBeforeTheEventWasMade(
  eventDate: string | null,
  dueOffsetDays: number | null,
  eventCreatedAt: string | null | undefined,
  runway: ChecklistRunway | null,
): boolean {
  const due = dueDateForItem(eventDate, dueOffsetDays, runway);
  const asWritten = dueDateForItem(eventDate, dueOffsetDays);
  if (!due || !asWritten || !eventCreatedAt) return false;
  const made = calendarDayEpoch(eventCreatedAt);
  return Number.isFinite(made) && dateToLocalEpoch(asWritten) < made && dateToLocalEpoch(due) <= made;
}

/** Enrich a row with its computed due date + days-until-due. */
export function toChecklistView(
  row: ChecklistItemRow,
  eventDate: string | null,
  now: Date = new Date(),
  runway: ChecklistRunway | null = null,
): ChecklistItemView {
  const dueDate = dueDateForItem(eventDate, row.due_offset_days, runway);
  const daysUntilDue =
    dueDate != null
      ? Math.round((dateToLocalEpoch(dueDate) - venueCalendarDayEpoch(now)) / DAY_MS)
      : null;
  return {
    ...row,
    dueDate,
    daysUntilDue,
    effectiveOffsetDays: effectiveOffsetDays(row.due_offset_days, runway),
  };
}

export type RankOptions = {
  /** How many items to surface. The brief asks for the top 3. */
  limit?: number;
  /** Clock, injectable for deterministic tests. */
  now?: Date;
  /**
   * `events.created_at`. Supplying it lets the ranking compress a short-runway
   * plan instead of reporting every task as overdue. Omitting it keeps the
   * previous literal `event_date − offset` behaviour.
   */
  eventCreatedAt?: string | null;
};

/**
 * THE FEATURE: given the days remaining until the event, surface only the most
 * time-urgent OPEN checklist items for that window.
 *
 * Deterministic. Open (pending) items only; done items never resurface. Items
 * are ranked by due date — most overdue first, then soonest-due — so the list
 * naturally tracks the countdown: a couple 9 months out sees venue/caterer
 * tasks; a couple 2 weeks out sees headcount/payments. Items with no due date
 * (custom host items) sort last, after every dated item. Ties broken by
 * sort_order for stability.
 *
 * @example
 * // 60 days out → surfaces seating, RSVP follow-up, final headcount
 * rankUrgentChecklistItems(items, '2026-08-12', { limit: 3 });
 */
export function rankUrgentChecklistItems(
  rows: ReadonlyArray<ChecklistItemRow>,
  eventDate: string | null,
  opts: RankOptions = {},
): ChecklistItemView[] {
  const limit = opts.limit ?? 3;
  const now = opts.now ?? new Date();
  // Measured over ALL rows, not just the open ones: the span is a property of
  // the plan, and it must not shrink as the couple ticks the long-lead tasks off.
  const runway = checklistRunwayFor(rows, eventDate, opts.eventCreatedAt);

  const open = rows
    .filter((r) => r.status === 'pending')
    .map((r) => toChecklistView(r, eventDate, now, runway));

  open.sort((a, b) => {
    // Dated items always rank above undated ones.
    if (a.daysUntilDue == null && b.daysUntilDue == null) {
      return a.sort_order - b.sort_order;
    }
    if (a.daysUntilDue == null) return 1;
    if (b.daysUntilDue == null) return -1;
    // Soonest / most-overdue first.
    if (a.daysUntilDue !== b.daysUntilDue) return a.daysUntilDue - b.daysUntilDue;
    return a.sort_order - b.sort_order;
  });

  return open.slice(0, Math.max(0, limit));
}

const FIELDS =
  'item_id,public_id,event_id,template_key,title,category,due_offset_days,status,sort_order,completed_at,created_at,due_date_set,source_href';

/**
 * THE ONE READ OF THE PLAN'S TASKS, HONEST ABOUT FAILING: `null` when the rows
 * could not be read, `[]` only when the event genuinely has none.
 *
 * ✅ Since the owner merged the Checklist into Planning Stage (2026-11-01) its
 * only caller is the one list (`lib/preparation.ts` · `fetchPreparationAgenda`);
 * every surface reads the tasks through that list, never this directly
 * (`lib/the-plan-is-one-list.test.ts`).
 *
 * A refused read degraded to `[]` is wrong for anything that turns the rows into
 * a NUMBER shown to a person. On the home board `[]` became "no percentage" and
 * "0 tasks overdue": a confident "nothing needs you" printed off a read that
 * never completed. Such callers read this one and render `null` as "couldn't
 * load" (collection template, owner-approved 2026-09-24).
 */
export async function readChecklistItems(
  supabase: SupabaseClient,
  eventId: string,
  /** `fresh`: asked again in the same render, after a write. A signal keeps React from giving back the first answer. */
  opts: { fresh?: boolean } = {},
): Promise<ChecklistItemRow[] | null> {
  const read = supabase
    .from('event_checklist_items')
    .select(FIELDS)
    .eq('event_id', eventId)
    .order('sort_order', { ascending: true });
  const { data, error } = await (opts.fresh ? read.abortSignal(new AbortController().signal) : read);

  if (error) {
    logQueryError(
      'readChecklistItems',
      error,
      { event_id: eventId, missing_relation_match: isMissingRelationError(error) },
      'graceful_degrade',
    );
    return null;
  }
  return (data ?? []) as unknown as ChecklistItemRow[];
}

/**
 * ✓ THE PLAN'S TASKS TICKED SINCE A MOMENT — Today's greyed "done" rows (owner 1 Dec 2026, answer 7 on the simpler
 * event dashboard: *"done rows stay greyed until midnight"*). Read here, beside the one reader, so the table keeps ONE
 * place it is read from (`the-plan-is-one-list.test.ts`). `completed_at` is stamped by the tick's trigger. `null` =
 * the read failed (said by the caller), `[]` = nothing was ticked.
 *
 * 🤫 Several tasks the app ticked in one go are left out (`doneOneByOne`): it only noticed them, they were done before.
 */
export async function readChecklistDoneSince(
  supabase: SupabaseClient,
  eventId: string,
  sinceIso: string,
): Promise<Array<{ item_id: string; title: string | null }> | null> {
  const { data, error } = await supabase
    .from('event_checklist_items')
    .select('item_id, title, completed_at')
    .eq('event_id', eventId)
    .eq('status', 'done')
    .gte('completed_at', sinceIso)
    .order('completed_at', { ascending: true });
  if (error) {
    logQueryError('readChecklistDoneSince', error, { event_id: eventId }, 'graceful_degrade');
    return null;
  }
  return doneOneByOne((data ?? []) as Array<{ item_id: string; title: string | null; completed_at: string }>).map(({ item_id, title }) => ({ item_id, title }));
}

/**
 * The tasks done one by one. The app ticks what it noticed in a single update, so those rows share one `completed_at`
 * to the microsecond; a person's press never does. Compared as the database wrote it: a Date rounds to milliseconds.
 */
export function doneOneByOne<T extends { completed_at: string }>(rows: readonly T[]): T[] {
  const at = new Map<string, number>();
  for (const r of rows) at.set(r.completed_at, (at.get(r.completed_at) ?? 0) + 1);
  return rows.filter((r) => at.get(r.completed_at) === 1);
}

export type ChecklistSeedRow = Pick<
  ChecklistItemRow,
  'event_id' | 'template_key' | 'title' | 'category' | 'due_offset_days' | 'status' | 'sort_order'
>;

/**
 * Build the seed payload (one row per applicable template item) for an event.
 * `sort_order` follows the full template index (the template is ordered by
 * countdown) so the list reads chronologically and the value is STABLE — a row
 * keeps the same sort_order whether it's seeded at creation or topped-up later.
 *
 * `ceremonyType` drives the free deterministic tailoring: church-only steps are
 * dropped for a non-church ceremony. Omitting it (or passing null) keeps every
 * item — so existing callers and the no-arg unit test are unaffected.
 */
export function buildChecklistSeed(
  eventId: string,
  ceremonyType: string | null = null,
  secondaryCeremonyType: string | null = null,
): ChecklistSeedRow[] {
  return buildSeedRows(eventId, CHECKLIST_TEMPLATE, ceremonyType, secondaryCeremonyType);
}

/**
 * Generic seed-row builder for ANY checklist template (the wedding
 * `CHECKLIST_TEMPLATE` or a per-event-type template from
 * `lib/checklist-event-type-defs`). Extracted from `buildChecklistSeed` so
 * non-wedding events seed their own performable-task list through the exact
 * same shape + `sort_order` rule. Behaviour for the wedding template is
 * unchanged (same iteration, same `(idx + 1) * 10` sort_order).
 *
 * `ceremonyType` only affects items carrying an `appliesTo` predicate — the
 * per-type templates carry none, so passing null seeds every item.
 */
export function buildSeedRows(
  eventId: string,
  template: ReadonlyArray<ChecklistTemplateItem>,
  ceremonyType: string | null = null,
  secondaryCeremonyType: string | null = null,
): ChecklistSeedRow[] {
  const rows: ChecklistSeedRow[] = [];
  // 🕊 BOTH RITES OF A MIXED WEDDING (P6a): an item belongs when EITHER rite
  // uses it — a Catholic side keeps Pre-Cana, an INC side brings its lokal
  // steps. With no secondary this is exactly the one-rite check it always was.
  const applies = (t: ChecklistTemplateItem) =>
    !t.appliesTo ||
    t.appliesTo(ceremonyType) ||
    (secondaryCeremonyType != null && t.appliesTo(secondaryCeremonyType));
  template.forEach((t, idx) => {
    if (!applies(t)) return;
    rows.push({
      event_id: eventId,
      template_key: t.key,
      title: t.title,
      category: t.category,
      due_offset_days: t.dueOffsetDays,
      status: 'pending' as ChecklistStatus,
      sort_order: (idx + 1) * 10,
    });
  });
  return rows;
}

export type ChecklistPhaseGroup = {
  phase: ChecklistPhase | null;
  items: ChecklistItemView[];
};

/**
 * Group all rows under their countdown phase for the browsable checklist page,
 * in phase order. Within a phase: still-open items first (earliest planning
 * window first), then done items — per the "completion-sink" rule, done tasks
 * stay visible but settle to the bottom. Undated custom items collect in a
 * trailing null-phase group. Empty phases are dropped.
 *
 * Buckets on the EFFECTIVE offset, so a compressed plan is captioned by when
 * its tasks are actually due: a date happening tonight groups under "The day
 * itself", not under "This week" with every row already red. With no
 * `eventCreatedAt` (or a runway that already fits) the effective offset IS the
 * authored one and the grouping is unchanged.
 */
export function groupChecklistByPhase(
  rows: ReadonlyArray<ChecklistItemRow>,
  eventDate: string | null,
  now: Date = new Date(),
  eventType?: string | null,
  eventCreatedAt?: string | null,
  /** The celebration has already happened — see `checklistPhaseLabel`. */
  isOver = false,
): ChecklistPhaseGroup[] {
  const runway = checklistRunwayFor(rows, eventDate, eventCreatedAt);
  const views = rows.map((r) => toChecklistView(r, eventDate, now, runway));
  const phases = checklistPhasesFor(eventType);
  const order = new Map(phases.map((p, i) => [p.id, i]));

  const buckets = new Map<string, ChecklistItemView[]>();
  const undated: ChecklistItemView[] = [];
  for (const v of views) {
    const phase = phaseForOffset(v.effectiveOffsetDays, eventType);
    if (!phase) {
      undated.push(v);
      continue;
    }
    const list = buckets.get(phase.id);
    if (list) list.push(v);
    else buckets.set(phase.id, [v]);
  }

  const sortWithin = (a: ChecklistItemView, b: ChecklistItemView): number => {
    // Open before done (completion-sink).
    if (a.status !== b.status) return a.status === 'done' ? 1 : -1;
    // Earliest planning window first (larger days-before = earlier). Read from
    // the EFFECTIVE offset to match the bucketing; compression is monotonic, so
    // this only ever re-ties rows that now share a day — and the sort_order
    // tiebreak below keeps those in authored template order.
    const ao = a.effectiveOffsetDays ?? -Infinity;
    const bo = b.effectiveOffsetDays ?? -Infinity;
    if (ao !== bo) return bo - ao;
    return a.sort_order - b.sort_order;
  };

  // MUST iterate the SAME ladder the buckets were keyed with. Filtering the
  // long ladder while a short-runway type bucketed into s1/s2/s3 matches
  // nothing, and every item disappears from the page without an error.
  const groups: ChecklistPhaseGroup[] = phases
    .filter((p) => buckets.has(p.id))
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .map((phase) => {
      const { label, blurb } = checklistPhaseLabel(phase, eventType, isOver);
      return {
        phase: { ...phase, label, blurb },
        items: buckets.get(phase.id)!.sort(sortWithin),
      };
    });

  if (undated.length > 0) {
    groups.push({ phase: null, items: undated.sort(sortWithin) });
  }
  return groups;
}

/**
 * Three-tier budget priority — applies to every event type.
 *
 * Tier 1 — Reception venue.
 *   The date anchor and capacity ceiling. Everything else is scheduled around
 *   what the reception hall has available. Shortlisted and deposited first.
 *
 * Tier 2 — The 4 Big.
 *   Ceremony venue · Catering · Coordinator · Photo & Video.
 *   Together these account for 60–75 % of most PH wedding budgets. Booked
 *   immediately after the date is locked.
 *
 * Tier 3 — The rest of the event-type taxonomy.
 *   NOT a hardcoded list. Computed at runtime from the event's taxonomy
 *   categories (the couple's `interested_categories` picks filtered through
 *   the active event type's plan-group tree), minus whatever's already in
 *   Tier 1 + Tier 2. Different event types (debut, birthday, corporate, etc.)
 *   have different taxonomies → Tier 3 changes accordingly.
 *   Use `checklistTier3PlanGroups()` to derive it.
 *
 * Paperwork costs are computed separately — see BUDGET_PAPERWORK_TASK_KEYS.
 */
export const CHECKLIST_BUDGET_TIERS = {
  /** plan-group IDs for Tier 1. Lock this before any other vendor. */
  tier1: ['reception_venue'] as const,
  /** plan-group IDs for Tier 2 — the 4 Big. */
  tier2: ['ceremony_venue', 'catering', 'coordinator', 'photo_video'] as const,
} as const;

/** All plan-group IDs explicitly assigned to Tier 1 or Tier 2. */
const TIER_1_2_IDS = new Set<string>([
  ...CHECKLIST_BUDGET_TIERS.tier1,
  ...CHECKLIST_BUDGET_TIERS.tier2,
]);

/**
 * Derive Tier 3 plan-group IDs for a specific event — the portion of the
 * event's taxonomy not already covered by Tier 1 or Tier 2.
 *
 * `interestedPlanGroups` is the couple's onboarding picks mapped to plan-group
 * IDs (via `PICK_TO_GROUP` from `lib/onboarding-availability.ts`). Pass the
 * full event-type plan-group list when no picks exist (pre-onboarding events).
 */
export function checklistTier3PlanGroups(interestedPlanGroups: string[]): string[] {
  return interestedPlanGroups.filter((id) => !TIER_1_2_IDS.has(id));
}

/**
 * Template-task keys whose completion involves real out-of-pocket costs —
 * factored into the budget health-check as a "paperwork line."
 * Amounts vary by LGU and parish; the budget page estimates from
 * `ceremony_type` + `region`. Catholic-only tasks are already gated by
 * `appliesTo: isChurchCeremony` in the template.
 */
export const BUDGET_PAPERWORK_TASK_KEYS = [
  'marriage_license', // civil registrar fee — applies all ceremony types
  'psa_cenomar',      // PSA document fees — applies all
  'church_fee',       // church package — catholic only
  'pre_cana',         // Pre-Cana seminar — catholic only
] as const;

/**
 * ✅ EVERY TASK OPENS ITS PLACE, OR SAYS WHAT TO DO (owner 9 Dec 2026: *"The checklist tasks to do must jump to their
 * task inside the events dashboard or have a note on what to do for that task."*).
 *
 * Each seeded task key has ONE of two answers, never neither:
 *   · a DOOR (`CHECKLIST_TASK_DOORS`) — the exact page, tab or section where the task gets done (a supplier category
 *     open on Find, a document on Paperwork, the Event Day timeline, a guest filter, an Event details field); or
 *   · a NOTE (`CHECKLIST_TASK_NOTES`) — one plain line drawn under the task, for work done outside the app (a fitting,
 *     the parish office, packing).
 * A host-added task (no key) has neither: it is the host's own words.
 * 🔒 lib/every-checklist-task-opens-or-says.test.ts — fails a key with neither, a door to no page, or a dead category.
 */
type TaskDoor = (eventId: string) => string;

/** Find with one supplier category open (`?tab=shortlist&open=<tile>`, `routes.dashboard.vendors.findCategory`). */
const find = (tile: string): TaskDoor => (e) => routes.dashboard.vendors.findCategory(e, tile);
/** My list — the suppliers this event is booking, where each one's chat and page open (`?tab=budget`). */
const myList: TaskDoor = (e) => routes.dashboard.vendors.myList(e);
/** The Budget page, opened at its supplier money list when a task is about paying. */
const budget: TaskDoor = (e) => budgetPageHref(e);
const budgetPayments: TaskDoor = (e) => `${budgetPageHref(e)}#budget-payments`;
/** The Event Day timeline — never bare `/schedule`, which opens on this very checklist. */
const eventDay: TaskDoor = (e) => schedulePageHref(e, { view: 'event-day' });
const guests: TaskDoor = (e) => guestsViewHref(e, 'list');
/** One document's card on the Paperwork page (`paperworkDocAnchor`). */
const paperDoc = (doc: PaperworkDocumentType): TaskDoor => (e) => `${routes.dashboard.paperwork(e)}#${paperworkDocAnchor(doc)}`;
const moodBoard: TaskDoor = (e) => routes.dashboard.addOns.moodBoard.index(e);
const sponsorsTier = (tier: string): TaskDoor => (e) => `${routes.dashboard.sponsors(e)}#tier-${tier}`;

export const CHECKLIST_TASK_DOORS: Readonly<Record<string, TaskDoor>> = {
  // ── Wedding (`CHECKLIST_TEMPLATE`) ──
  decide_type: (e) => eventSettingsHref(e, 'event'),
  who_pays: budget,
  shortlist_dates: (e) => routes.dashboard.dateSelection(e),
  draft_guest_list: guests,
  pick_party: (e) => guestsViewHref(e, 'march'),
  guest_estimate: (e) => eventSettingsHref(e, 'event'),
  set_budget: budget,
  shortlist_reception_venue: find('reception'),
  shortlist_venues: find('ceremony_venue'),
  ask_parish: (e) => routes.dashboard.paperwork(e),
  find_date: (e) => routes.dashboard.findDate(e),
  set_date: (e) => routes.dashboard.dateSelection(e),
  lock_theme: moodBoard,
  book_reception_venue: find('reception'),
  book_venue: find('ceremony_venue'),
  book_host: find('host_mc'),
  book_ceremony_music: find('choir'),
  book_reception_music: find('live_band'),
  book_florist: find('florist'),
  hotel_block: find('accommodation'),
  honeymoon_plan: find('travel_honeymoon'),
  invite_sponsors: sponsorsTier('principal'),
  inc_invite_sponsor_pair: sponsorsTier('principal'),
  book_caterer: find('catering'),
  collect_contacts: guests,
  book_photo: find('photo_video'),
  save_the_dates: (e) => routes.dashboard.addOns.saveTheDate(e),
  order_cake: find('cake'),
  book_photobooth: find('photo_booth'),
  book_hmua: find('hmua'),
  book_lights_sound: find('lights_sound'),
  book_coordinator: find('coordinator'),
  book_bridal_car: find('bridal_car'),
  book_groom_attire: find('grooms_attire'),
  choose_secondary_sponsors: sponsorsTier('cord'),
  attire: find('brides_attire'),
  psa_cenomar: paperDoc('psa_birth_cert_partner_1'),
  order_invitations: (e) => routes.dashboard.invitation.index(e),
  mood_board: moodBoard,
  prenup_shoot: find('photo_video'),
  pre_cana: paperDoc('pre_cana_certificate'),
  inc_premarital_guidance: paperDoc('inc_counseling_complete'),
  choose_favours: find('souvenir_giveaways'),
  reception_flow: eventDay,
  pick_songs: (e) => routes.dashboard.addOns.playlist(e),
  canonical_interview: paperDoc('canonical_interview_complete'),
  marriage_license: paperDoc('marriage_license'),
  invitations: (e) => routes.dashboard.invitation.index(e),
  submit_church_reqs: paperDoc('baptismal_cert_partner_1'),
  monogram: (e) => routes.dashboard.monogram(e),
  confirm_banns: paperDoc('banns_posted'),
  guest_list: guests,
  sponsors: sponsorsTier('principal'),
  menu_tasting: myList,
  party_gifts: budget,
  schedule: eventDay,
  rings: find('jewelleries_accessories'),
  final_vendor_meetings: myList,
  shot_list: myList,
  seating: (e) => guestsViewHref(e, 'seats'),
  rsvp_followup: (e) => `${guestsViewHref(e, 'list')}?gshow=none`,
  reconfirm_vendors: myList,
  distribute_calltimes: eventDay,
  master_timeline: eventDay,
  cash_envelopes: budgetPayments,
  final_headcount: guests,
  final_payments: budgetPayments,
  confirm_vendors: myList,
  emcee_script: eventDay,
  rehearsal: eventDay,
  settle_after: budgetPayments,
  thank_you_notes: (e) => `${routes.dashboard.memories(e)}/thank-you`,
  rate_vendors: myList,

  // ── Debut ──
  debut_theme: moodBoard,
  debut_budget: budget,
  debut_guest_list: guests,
  debut_venue: find('reception'),
  debut_catering: find('catering'),
  debut_photo: find('photo_video'),
  debut_hmua: find('hmua'),
  debut_gown: find('womens_attire'),
  debut_host: find('host_mc'),
  debut_lights_sounds: find('lights_sound'),
  debut_cotillion: find('choreographer'),
  debut_program: eventDay,
  debut_final_headcount: guests,
  // ── Birthday ──
  bday_theme: moodBoard,
  bday_budget: budget,
  bday_guest_list: guests,
  bday_venue: find('reception'),
  bday_catering: find('catering'),
  bday_cake: find('cake'),
  bday_entertainment: find('performers'),
  bday_photo: find('photo_video'),
  bday_favors: find('souvenir_giveaways'),
  bday_final_headcount: guests,
  // ── Christening ──
  christ_budget: budget,
  christ_guest_list: guests,
  christ_reception: find('reception'),
  christ_photo: find('photo_video'),
  christ_cake: find('cake'),
  christ_final_headcount: guests,
  // ── Corporate ──
  corp_budget: budget,
  corp_headcount: guests,
  corp_venue: find('reception'),
  corp_catering: find('catering'),
  corp_av: find('speaker_talent'),
  corp_host: find('host_mc'),
  corp_photo: find('photo_video'),
  corp_program: eventDay,
  corp_giveaways: find('souvenir_giveaways'),
  // ── Tournament ──
  tourn_budget: budget,
  tourn_venue: (e) => routes.dashboard.vendors.index(e),
  tourn_officials: find('referee_official'),
  tourn_medic: find('event_medic'),
  tourn_awards: find('trophies_awards'),
  tourn_catering: find('catering'),
  tourn_fixtures: eventDay,
  // ── Gender reveal ──
  gr_budget: budget,
  gr_guest_list: guests,
  gr_venue: find('reception'),
  gr_catering: find('catering'),
  gr_photo: find('photo_video'),
  gr_final_headcount: guests,
  // ── Travel ──
  travel_budget: budget,
  travel_transport: find('guest_shuttle'),
  travel_accommodation: find('accommodation'),
  travel_itinerary: eventDay,
  travel_activities: find('tour_activity'),
  // ── Celebration (and every typeless event) ──
  celeb_purpose: moodBoard,
  celeb_budget: budget,
  celeb_guest_list: guests,
  celeb_venue: find('reception'),
  celeb_catering: find('catering'),
  celeb_photo: find('photo_video'),
  celeb_host: find('host_mc'),
  celeb_program: eventDay,
  celeb_final_headcount: guests,
  // ── Date · Hangout ──
  date_book: find('restaurant_reservation'),
  hang_who: guests,
  hang_split: budget,
  // ── Wake ──
  fun_funeral_home: find('funeral_home'),
  fun_schedule: eventDay,
  fun_notify: guests,
  fun_food: find('catering'),
  fun_flowers: find('florist'),
  fun_transport: find('guest_shuttle'),
  // ── Suggested from what the host told us (lib/onboarding/specialty-recommendations.ts) ──
  debut_cotillion_rehearsals: find('choreographer'),
  debut_brief_stylist_peg: myList,
  birthday_milestone_program: eventDay,
  reveal_book_supplier: (e) => routes.dashboard.vendors.index(e),
  reunion_lock_date: (e) => eventSettingsHref(e, 'date'),
};

/**
 * The tasks done outside the app: one line on how, drawn under the task in place of its area. Plain words, no
 * promise, no price — short enough to read on a phone at a glance.
 */
export const CHECKLIST_TASK_NOTES: Readonly<Record<string, string>> = {
  // ── Wedding ──
  inc_lokal_coordinate: 'Visit your lokal’s office. They set the chapel date and give you their list.',
  choose_witnesses: 'Pick two adults you trust. Each brings a valid ID on the day.',
  first_fitting: 'Set the date with your designer. Bring your shoes and the undergarments you’ll wear.',
  work_leave: 'File your leave early. Cover the week before and the week after.',
  church_fee: 'Pay at the parish office and keep the official receipt.',
  inc_confirm_minister: 'Ask your lokal’s office to confirm the minister and the chapel time in writing.',
  second_fitting: 'Bring your shoes again. Ask for the changes in writing.',
  final_fittings: 'Try everything on with shoes and accessories. Take it home after this one.',
  hmua_trial: 'Set it with your hair and makeup artist. Bring photos of looks you like.',
  write_vows: 'Write a first draft now. Read it out loud once before the day.',
  confirm_honeymoon: 'Check every booking, ticket and visa. Passports must be valid six months past your trip.',
  break_in_shoes: 'Wear them around the house for an hour a day this week.',
  confirm_officiant: 'Ask the parish office for the fee and donation. Bring it in a marked envelope.',
  handoff_docs: 'Put the rings, licence and IDs in one pouch. Give it to your coordinator.',
  pack_overnight: 'Pack one bag for the night and one for the trip. Keep the passports in hand.',
  pack_emergency: 'Safety pins, sewing kit, meds, tissues, snacks, phone charger, a spare shirt.',
  beauty_prep: 'Book nails and grooming two days out, so nothing is fresh on the day.',
  lay_out_everything: 'Attire, shoes, rings, vows, IDs and licence in one place, ready to carry.',
  confirm_prep_meals: 'Ask someone to bring food and water to the prep room.',
  early_night: 'No more errands tonight. Hand any loose ends to your coordinator.',
  eat_breakfast: 'Eat before your makeup starts. It is a long day.',
  hand_to_coordinator: 'Give them your phone list. Let them answer every question today.',
  sign_contract: 'Check every signature before the officiant leaves.',
  enjoy_day: 'Leave your phone with someone you trust.',
  claim_marriage_cert: 'Request it from PSA online or at a PSA outlet, about three weeks after.',
  name_change: 'Start with your PSA marriage certificate, then IDs, bank, SSS, PhilHealth, Pag-IBIG, passport.',
  // ── Debut ──
  debut_court: 'Write your 18 of each, then tell every person their part early.',
  // ── Christening ──
  christ_parish: 'Visit the parish office to book the date and ask for its list.',
  christ_godparents: 'Ask each godparent early. Check what the parish needs from them.',
  christ_application: 'Bring the baby’s birth certificate and the godparents’ details to the parish.',
  christ_seminar: 'Ask the parish for the seminar schedule. Parents and godparents usually attend.',
  christ_outfit: 'Most parishes give the candle and shell. Ask before you buy.',
  // ── Corporate ──
  corp_objective: 'Write one line on what the event must achieve and who it is for.',
  corp_tech_run: 'Run every slide, mic and video once with the AV team, a day before.',
  // ── Tournament ──
  tourn_format: 'Pick knockout or round robin, then set the number of teams.',
  tourn_registration: 'Share a sign-up form with a deadline and the entry rules.',
  tourn_close_reg: 'Close the form on the deadline and confirm each team’s roster.',
  // ── Gender reveal ──
  gr_mechanic: 'Pick one that suits the place: smoke and confetti need open air.',
  gr_keeper: 'Give the sealed result to one person who will not tell.',
  gr_reveal_order: 'Order it from a party shop, plus a backup in case it fails.',
  // ── Travel ──
  travel_destination: 'Pick the place first, then the dates that fit everyone.',
  travel_docs: 'Check every passport and visa. Passports must be valid six months past the trip.',
  travel_insurance: 'Buy a plan that covers every traveller for every day of the trip.',
  travel_pack: 'Pack light, then check each booking and ticket once more.',
  // ── Date · Hangout ──
  date_where: 'Pick somewhere you both like and check it is open.',
  date_when: 'Agree on a time and send it to each other.',
  date_extras: 'Anything to order ahead, like flowers or a cake? Do it now.',
  hang_where: 'Pick a place that is easy for everyone to reach.',
  hang_when: 'Agree on a time and send it to the group.',
  // ── Wake ──
  fun_documents: 'Get the death certificate first. The funeral home can help with the permits.',
  fun_resting_place: 'Call the cemetery or columbarium to confirm the slot and the time.',
  fun_service: 'Ask the parish or your minister for the time of the service or mass.',
  fun_memorial_cards: 'Choose one photo and a short prayer or verse for the cards.',
  // ── Suggested from what the host told us ──
  debut_collect_candle_messages: 'Ask each Candle for a short message a week before, to read on the night.',
  debut_confirm_treasures: 'Check each Treasure’s gift and the order they are given in.',
  christening_collect_sponsor_certs: 'Ask each godparent for a confirmation certificate from their parish.',
  christening_seminar: 'Ask the parish for the seminar date. Bring the godparents with you.',
  anniversary_gather_photos: 'Ask family for old photos now and keep them in one folder.',
  anniversary_renewal: 'Ask your parish or minister for a date and what they need from you.',
  birthday_palabunutan: 'Buy and wrap the prizes, then number each one.',
  reveal_confirm_secret_keeper: 'Check they have the sealed result and will not tell anyone.',
  reveal_team_game: 'Hand out pink and blue as guests arrive, and keep a tally.',
  reunion_shirts: 'Ask every guest for a shirt size, then order from a printer.',
  graduation_thanksgiving_mass: 'Ask your parish for a Mass date and the intention form.',
  corporate_blessing: 'Ask a priest or minister early and agree on the time.',
};

/**
 * Deep-link a template task to the exact place where it gets done (`CHECKLIST_TASK_DOORS`). Returns null for a task
 * done outside the app (it has a note instead, `checklistItemNote`) and for a host-added task (no key). Shared by the
 * Planning Stage To do rows and its desktop step pane so the routing lives in one place.
 */
export function checklistItemHref(
  eventId: string,
  key: string | null,
  /** Unused since 9 Dec 2026: every per-type key is mapped by name. Kept so callers read the same. */
  _category?: ChecklistCategory,
): string | null {
  if (!key) return null;
  const door = CHECKLIST_TASK_DOORS[key];
  return door ? door(eventId) : null;
}

/** The one line on what to do for a task done outside the app — null when the task has a door (or no key). */
export function checklistItemNote(key: string | null): string | null {
  if (!key || CHECKLIST_TASK_DOORS[key]) return null;
  return CHECKLIST_TASK_NOTES[key] ?? null;
}

/** Event-type-aware display strings for the checklist chrome. */
export type ChecklistChrome = {
  eventNoun: string;
  pageTitle: string;
  heading: string;
  eyebrow: string;
  intro: string;
  dateHint: string;
  /** Label for the day-of phase (p9), which is otherwise wedding-worded. */
  dayOfLabel: string;
  /** Whether to show the wedding-flavored phase blurbs (only for weddings). */
  showPhaseBlurbs: boolean;
};

/** Display noun + Title-case name per event type. */
const CHECKLIST_EVENT_LABELS: Record<string, { noun: string; title: string }> = {
  wedding: { noun: 'wedding', title: 'Wedding' },
  debut: { noun: 'debut', title: 'Debut' },
  birthday: { noun: 'birthday', title: 'Birthday' },
  christening: { noun: 'christening', title: 'Christening' },
  corporate: { noun: 'event', title: 'Corporate Event' },
  tournament: { noun: 'tournament', title: 'Tournament' },
  gender_reveal: { noun: 'gender reveal', title: 'Gender Reveal' },
  travel: { noun: 'trip', title: 'Trip' },
  celebration: { noun: 'celebration', title: 'Celebration' },
  // The five `event_type_vocab` types that 20270726622326 ("enable them all",
  // owner 2026-07-11) turned on AFTER this map was written. Each seeds the real
  // GENERIC_EVENT_CHECKLIST_DEF template, so without an entry here they fell
  // through the `!CHECKLIST_EVENT_LABELS[eventType]` guard below and rendered a
  // fully-populated checklist under WEDDING chrome — "Wedding checklist", "Your
  // wedding", an 18-months-out intro. The map must stay in step with the vocab;
  // `checklist-event-labels.test.ts` is the guardrail against it drifting again.
  anniversary: { noun: 'anniversary', title: 'Anniversary' },
  graduation: { noun: 'graduation', title: 'Graduation' },
  reunion: { noun: 'reunion', title: 'Reunion' },
  gala_night: { noun: 'gala night', title: 'Gala Night' },
  // `simple_event` is "Simple Event" in the vocab, but `title` is display COPY
  // here, not the vocab label (cf. corporate → 'Corporate Event'). Plain "Event"
  // keeps `dayOfLabel` reading as "Event day & after".
  simple_event: { noun: 'event', title: 'Event' },
  // The two casual-outing types (owner 2026-07-22). Without these they fell
  // through to WEDDING chrome — a "Date"/"Hangout" event showing "Wedding
  // checklist / Your wedding". Kept in step with the vocab (checklist-event-
  // labels.test.ts guards this via ANCHOR_BY_TYPE, which now includes them).
  date: { noun: 'date', title: 'Date' },
  hangout: { noun: 'hangout', title: 'Hangout' },
  // The solemn type (owner 2026-08-17, "yes to all four"). `noun` fills "Your
  // ___" and "your ___ date" — 'service' is the one word that reads with
  // dignity in both slots ("Your service", "your service date"); the type's own
  // name in the possessive eyebrow — "your wake date" — reads like a sentence
  // about the reader rather than about the day.
  wake: { noun: 'service', title: 'Wake' },
  // The three public, organizer-run kinds (owner 2026-09-29, DECISION_LOG
  // "DISCOVER — UNPARKED"). Without these they would render WEDDING chrome.
  concert: { noun: 'concert', title: 'Concert' },
  open_house: { noun: 'open house', title: 'Open House' },
  grand_opening: { noun: 'grand opening', title: 'Grand Opening' },
};

/**
 * "your ___" — the phrase naming the event's anchor date.
 *
 * Normally `<noun> date` ("your debut date"). A noun that ALREADY ends in
 * "date" doubles the word: the `date` event type shipped the literal "your
 * date date" into the live intro and date hint. Derived from the noun rather
 * than a hand-kept exception list, so a future date-ish noun (e.g. a
 * "save the date" type) can't reintroduce the collision silently.
 */
function eventDatePhrase(noun: string): string {
  return /(^|\s)date$/.test(noun) ? noun : `${noun} date`;
}

/**
 * Resolve the checklist chrome for an event type. Wedding (and null/unknown)
 * returns the EXACT original wedding copy — the live wedding checklist is
 * unchanged. Non-wedding types get event-aware title/heading/copy and
 * suppressed wedding-specific phase blurbs.
 */
export function checklistChrome(eventType: string | null | undefined): ChecklistChrome {
  if (eventType == null || eventType === 'wedding' || !CHECKLIST_EVENT_LABELS[eventType]) {
    return {
      eventNoun: 'wedding',
      pageTitle: 'Wedding checklist · Setnayan',
      heading: 'Wedding checklist',
      eyebrow: 'Your wedding',
      intro:
        'Your full plan, from 18 months out to the day itself. Every due date is worked out from your wedding date — change the date and the whole countdown shifts with it. Tick things off at your own pace; this is a guide, not a gate.',
      dateHint: 'Add your wedding date to see a due date on every task',
      dayOfLabel: 'Wedding day & after',
      showPhaseBlurbs: true,
    };
  }
  const { noun, title } = CHECKLIST_EVENT_LABELS[eventType]!;
  const datePhrase = eventDatePhrase(noun);
  return {
    eventNoun: noun,
    pageTitle: `${title} checklist · Setnayan`,
    heading: `${title} checklist`,
    eyebrow: `Your ${noun}`,
    intro: `Your full plan, laid out by when things are due. Every due date is worked out from your ${datePhrase} — change the date and the whole countdown shifts with it. Tick things off at your own pace; this is a guide, not a gate.`,
    dateHint: `Add your ${datePhrase} to see a due date on every task`,
    dayOfLabel: `${title} day & after`,
    showPhaseBlurbs: false,
  };
}

