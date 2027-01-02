/**
 * Checklist auto-completion — derive "done" from real state (owner 2026-06-16).
 *
 * The couple checklist (lib/checklist.ts) shouldn't make a couple tick "Book your
 * caterer" by hand once they've actually booked one. This module is the PURE,
 * deterministic mapping from structural facts the app already holds → the set of
 * template tasks those facts satisfy. The server reconcile (checklist-actions.ts)
 * fetches the signals and flips matching PENDING rows to done.
 *
 * Mirrors the Wedding Roadmap's hybrid auto/manual model (lib/wedding-roadmap.ts):
 * NO AI, NO inference — a vendor counts as booked only at a confirmed status, a
 * count is > 0, a document is received. Auto-complete only ever moves a task
 * pending → done; it never un-checks, and a couple can still tick anything by
 * hand. Tasks with no reliable signal (invitations, vows, …) stay manual.
 *
 * The category → task map reuses PLAN_GROUPS (lib/wedding-plan-groups.ts) — the
 * same bucketing the home roadmap uses — so the checklist can never drift from
 * the plan grid on what "booked your caterer" means.
 */

import { isBookedStatus } from '@/lib/booked-status';
import { PLAN_GROUPS } from '@/lib/wedding-plan-groups';

/**
 * Each `book_*` checklist task → the PLAN_GROUP whose categories, once a vendor
 * in them is confirmed, satisfy it. Venue maps to BOTH venue groups (the task is
 * "ceremony & reception venue"). Music maps to the reception band/DJ group only —
 * ceremony musicians are a separate, harder-to-detect booking, left manual.
 */
const BOOK_TASK_TO_PLAN_GROUPS: Record<string, readonly string[]> = {
  book_venue: ['reception_venue', 'ceremony_venue'],
  shortlist_venues: ['reception_venue', 'ceremony_venue'],
  book_caterer: ['catering'],
  book_photo: ['photography'],
  book_hmua: ['hair_makeup'],
  book_coordinator: ['coordinator'],
  book_florist: ['florals_decor'],
  book_host: ['host_mc'],
  book_lights_sound: ['lights_sound'],
  book_photobooth: ['photobooth'],
  // 'transportation' is the only enum value covering bridal car / shuttle / misc
  // transport — they're indistinguishable at event_vendors.category. The task is
  // titled "Book your bridal car / transportation", so any confirmed transport
  // vendor satisfying it is working-as-titled (accepted overlap, not a bug).
  book_bridal_car: ['bridal_car'],
  book_reception_music: ['music_entertainment'],
  order_cake: ['cake'],
  /* 🎂 THE OTHER EVENTS' OWN TASKS (`lib/checklist-event-type-defs.ts`): the same booking, under that type's key. Only a
     wedding's keys stood here, so a debut with its caterer booked kept "Book your caterer" open and its plan at 0%.
     A task asking for TWO things ("venue & caterer", "gown & escort attire") stays with the host's own tick. */
  debut_venue: ['reception_venue'],
  debut_catering: ['catering'],
  debut_photo: ['photography'],
  debut_hmua: ['hair_makeup'],
  debut_host: ['host_mc'],
  debut_lights_sounds: ['lights_sound'],
  bday_venue: ['reception_venue'],
  bday_catering: ['catering'],
  bday_cake: ['cake'],
  bday_entertainment: ['host_mc', 'music_entertainment'],
  bday_photo: ['photography'],
  christ_photo: ['photography'],
  christ_cake: ['cake'],
  corp_venue: ['reception_venue'],
  corp_catering: ['catering'],
  corp_host: ['host_mc'],
  corp_photo: ['photography'],
  tourn_venue: ['reception_venue'],
  tourn_catering: ['catering'],
  gr_venue: ['reception_venue'],
  gr_catering: ['catering'],
  gr_photo: ['photography'],
  travel_accommodation: ['accommodation'],
  celeb_venue: ['reception_venue'],
  celeb_catering: ['catering'],
  celeb_photo: ['photography'],
  celeb_host: ['host_mc'],
  fun_funeral_home: ['farewell_home'],
  fun_food: ['catering'],
  fun_flowers: ['florals_decor'],
};

/**
 * Per-task category overrides — used when the satisfying categories are NARROWER
 * than the plan group's full set. Reception music = band/DJ only: string_quartet
 * and choir are ceremony musicians (book_ceremony_music, left manual), so a
 * ceremony-only quartet must NOT auto-complete the reception-music task.
 */
const BOOK_TASK_CATEGORY_OVERRIDE: Record<string, readonly string[]> = {
  book_reception_music: ['band_dj'],
  // "Book entertainment (host, clown, magician, or band/DJ)" — a church choir or a quartet is none of them.
  bday_entertainment: ['host_emcee', 'band_dj', 'kids_entertainer'],
};

/** vendor_category values that count as "booked" for each book_* task. */
const BOOK_TASK_CATEGORIES: Record<string, ReadonlySet<string>> = Object.fromEntries(
  Object.entries(BOOK_TASK_TO_PLAN_GROUPS).map(([taskKey, groupIds]) => {
    const override = BOOK_TASK_CATEGORY_OVERRIDE[taskKey];
    if (override) return [taskKey, new Set<string>(override)];
    const cats = new Set<string>();
    for (const gid of groupIds) {
      const group = PLAN_GROUPS.find((g) => g.id === gid);
      for (const c of group?.categories ?? []) cats.add(c);
    }
    return [taskKey, cats];
  }),
);

/**
 * The other events' own tasks that say the same as a wedding's milestone: done when that one is. "Confirm your final
 * headcount" is the hosts pressing Lock guest list (the wedding's "guest_list").
 */
const SAME_MILESTONE: Record<string, readonly string[]> = {
  set_budget: ['debut_budget', 'bday_budget', 'christ_budget', 'corp_budget', 'tourn_budget', 'gr_budget', 'travel_budget', 'celeb_budget'],
  draft_guest_list: ['debut_guest_list', 'bday_guest_list', 'christ_guest_list', 'gr_guest_list', 'celeb_guest_list'],
  guest_list: ['debut_final_headcount', 'bday_final_headcount', 'christ_final_headcount', 'corp_headcount', 'gr_final_headcount', 'celeb_final_headcount'],
  lock_theme: ['debut_theme', 'bday_theme'],
};

/**
 * Structural completion signals the reconcile derives from the event's data.
 * Every field is a plain fact (a count, a non-null timestamp, a confirmed
 * status) — never inference.
 */
export type ChecklistSignals = {
  /** event_vendors categories at a confirmed status (contracted / deposit_paid / delivered / complete). */
  confirmedCategories: ReadonlySet<string>;
  /** events.estimated_budget_centavos > 0 */
  budgetSet: boolean;
  /** events.estimated_pax > 0 OR ≥1 guest who is not a host. */
  guestEstimateSet: boolean;
  /** ≥1 guest on the list who is not one of the hosts (their own names are written at sign-up, by nobody's hand). */
  hasGuests: boolean;
  /** The hosts pressed Finalize on the guest list (events.guest_count_locked_at). */
  guestListFinal: boolean;
  /** ≥1 seating table created. */
  seatingStarted: boolean;
  /** ≥1 schedule block added after the chapters every new event starts with. */
  scheduleStarted: boolean;
  /** The hosts' own colours or theme name are saved on the event (`boardIsTheCouples`): colours a theme filled in, or only shown, are not theirs. */
  ownLookSaved: boolean;
  /** The hosts wrote a place, "At home" included. */
  placeWritten: boolean;
  /** A custom monogram (drawn or uploaded) exists. */
  monogramSet: boolean;
  /** event_paperwork marriage-license row at status 'received'. */
  marriageLicenseReceived: boolean;
  /** event_paperwork PSA/CENOMAR row at status 'received'. */
  psaReceived: boolean;
  /** events.date_status = 'locked' — the couple has committed to a specific date. */
  dateStatusLocked: boolean;
  /** The couple named when: a day, a month, days to choose from, or a stretch of days. */
  datesNamed: boolean;
};

/** "Choose your venue (or confirm at home)": a written place answers it. "Book your venue" still asks for a booking. */
const OR_CONFIRM_AT_HOME = ['bday_venue', 'gr_venue'] as const;

/**
 * What the event's booked suppliers do. `rows` come with `status` already read through `withEmbeddedPayments`, so one added
 * by hand and paid is booked too. A kind without a coarse category of its own is stored as `misc` with its kind beside it
 * (a clown: `kids_entertainer`): then the kind is what counts.
 */
export function bookedCategoriesOf(rows: readonly { category: string; category_key?: string | null; status: string | null }[]): Set<string> {
  return new Set(rows.filter((r) => isBookedStatus(r.status)).map((r) => (r.category === 'misc' && r.category_key ? r.category_key : r.category)));
}

/** Minutes after the first block of the day in which the blocks every new event starts with are written. */
const STARTING_BLOCKS_MINUTES = 10;

/** Did somebody add to the day, or is it still only what every new event starts with? */
export function scheduleHasOwnBlocks(createdAt: readonly string[]): boolean {
  const at = createdAt.map((t) => Date.parse(t)).filter(Number.isFinite);
  return at.length > 0 && Math.max(...at) - Math.min(...at) > STARTING_BLOCKS_MINUTES * 60_000;
}

/**
 * The set of template_keys the given signals satisfy. Pure + deterministic:
 * same signals → same set. Only keys with a RELIABLE structural signal appear;
 * everything else stays manual.
 */
export function computeSatisfiedChecklistKeys(signals: ChecklistSignals): Set<string> {
  const done = new Set<string>();

  // Booked-vendor tasks: any confirmed vendor in the task's category set.
  for (const [taskKey, cats] of Object.entries(BOOK_TASK_CATEGORIES)) {
    for (const c of signals.confirmedCategories) {
      if (cats.has(c)) {
        done.add(taskKey);
        break;
      }
    }
  }

  // First-party milestones (one structural fact each).
  if (signals.budgetSet) done.add('set_budget');
  if (signals.guestEstimateSet) done.add('guest_estimate');
  if (signals.hasGuests) done.add('draft_guest_list');
  if (signals.guestListFinal) done.add('guest_list');
  if (signals.seatingStarted) done.add('seating');
  if (signals.scheduleStarted) done.add('schedule');
  // "Finalize your mood board" is the hosts' own word: having colours doesn't say they are final.
  if (signals.ownLookSaved) done.add('lock_theme');
  if (signals.placeWritten) for (const key of OR_CONFIRM_AT_HOME) done.add(key);
  if (signals.monogramSet) done.add('monogram');
  if (signals.marriageLicenseReceived) done.add('marriage_license');
  if (signals.psaReceived) done.add('psa_cenomar');
  if (signals.datesNamed) done.add('shortlist_dates');
  if (signals.dateStatusLocked) done.add('set_date');
  for (const [milestone, same] of Object.entries(SAME_MILESTONE)) {
    if (done.has(milestone)) for (const key of same) done.add(key);
  }

  return done;
}

/** Every template_key auto-completion can ever flip — for tests + sanity bounds. */
export const AUTO_COMPLETABLE_KEYS: ReadonlySet<string> = new Set<string>([
  ...Object.keys(BOOK_TASK_CATEGORIES),
  'set_budget',
  'guest_estimate',
  'draft_guest_list',
  'guest_list',
  'seating',
  'schedule',
  'lock_theme',
  'monogram',
  'marriage_license',
  'psa_cenomar',
  'shortlist_dates',
  'set_date',
  ...Object.values(SAME_MILESTONE).flat(),
]);
