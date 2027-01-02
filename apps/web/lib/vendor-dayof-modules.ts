/**
 * Vendor "On the Day" — the MODULE REGISTRY.
 *
 * This replaces the hardcoded 4-persona quad that used to live in
 * `vendor-dashboard/on-the-day/page.tsx` (`CATEGORY_PILLS` = photo / coordinator
 * / caterer / band). That quad was invented taxonomy: it recognised only ~6 of
 * the ~57 canonical `WeddingTile` keys a vendor actually stores in `services[]`,
 * collapsing everything else (florist, photo booth, HMUA, mobile bar, host/MC,
 * fireworks, LED wall, souvenirs, …) into a dead `'general'` fallback.
 *
 * The launcher model (council verdict 2026-07-16) is:
 *   pick a booked event → activate/deactivate MODULES → set access → launch.
 *
 * Controllers now derive from the REAL taxonomy. Every vendor tile maps to one
 * of a small set of **controller families** (keyed to the 10 marketplace
 * folders, `TILE_PARENT` in lib/taxonomy.ts) — Capture, Serve, Coordinate,
 * Perform, Setup — so we get ~5 families instead of 57 bespoke consoles, and a
 * new tile that admin adds to the DB taxonomy lands in the right family for free
 * (it inherits its folder's family).
 *
 * A MODULE is one day-of tool (run-of-show, QR scanner, review feed, the free
 * vendor Papic capture, the per-guest delivery tracker, …). Each module declares
 * which families it defaults ON for and whether it needs a per-event access
 * grant. The vendor can override the on/off set per booking; overrides persist
 * to the sparse `vendor_dayof_configs` table (absent row = code defaults, so a
 * vendor who never configures anything gets sensible defaults with zero writes).
 *
 * This module is PURE (no I/O): given a vendor's `services[]` + the booked
 * event's tiles it computes families and default-on modules. Persistence and
 * live data live in the page / server actions.
 */

import type { WeddingTile, WeddingFolder } from '@/lib/taxonomy';
import { TILE_PARENT } from '@/lib/taxonomy';
import { tilesOfServiceNames } from '@/lib/vendor-category-taxonomy';
import type { HubToolKey } from '@/lib/hub-tools';

/**
 * Controller families — the day-of "job shape" a vendor is doing on the floor.
 * Keyed off the 10 marketplace folders so the mapping survives taxonomy edits.
 *
 *   capture     — you point a lens at the day (Documentary: photo/video,
 *                 editorial, livestream).
 *   coordinate  — you run the floor (Planning: coordinator / planner).
 *   perform     — you're the show (Program: band, DJ, choir, host/MC, dancers).
 *   serve       — you hand a product to guests (Feast, Booths, Prints:
 *                 catering, cake, food carts, souvenirs, photo booth, …).
 *   setup       — you build/dress the room or move people (Venue, Design, Look,
 *                 Transport: florist, stylist, HMUA, lights, bridal car, …).
 */
export type DayOfFamily = 'capture' | 'coordinate' | 'perform' | 'serve' | 'setup';

export const DAY_OF_FAMILY_ORDER: readonly DayOfFamily[] = [
  'coordinate',
  'capture',
  'serve',
  'perform',
  'setup',
];

/** Which family each marketplace folder belongs to. */
const FOLDER_FAMILY: Record<WeddingFolder, DayOfFamily> = {
  // A funeral home, a crematorium and a memorial park all COORDINATE the day —
  // they run the sequence the family follows, they do not set up a room.
  farewell: 'coordinate',
  venue: 'setup',
  planning: 'coordinate',
  feast: 'serve',
  design: 'setup',
  program: 'perform',
  documentary: 'capture',
  look: 'setup',
  booths: 'serve',
  prints: 'serve',
  gifts_giveaways: 'serve',
  transport: 'setup',
  // Non-wedding event-type families (gap leaves, 2026-07-20): tours/dining
  // hand an experience to guests (serve); referees/medics run the floor
  // (coordinate); insurance is planning-side paperwork (coordinate); reveal
  // rigs are dressed into the room (setup).
  experience: 'serve',
  dining: 'serve',
  logistics_safety: 'coordinate',
  insurance: 'coordinate',
  specialty: 'setup',
};

/** Human copy per family (brand voice, no jargon). */
export const DAY_OF_FAMILY_META: Record<
  DayOfFamily,
  { label: string; blurb: string }
> = {
  coordinate: {
    label: 'Run the floor',
    blurb:
      'Follow the live run-of-show, keep the suppliers moving, and keep a clean record of anything that comes up.',
  },
  capture: {
    label: 'Capture the day',
    blurb:
      'Your shot list against the hosts’ live timeline, and a quick way to hand albums over as you go.',
  },
  serve: {
    label: 'Serve the guests',
    blurb:
      'Live headcount and a per-guest checklist so you know who’s had theirs and who’s still waiting.',
  },
  perform: {
    label: 'Run your set',
    blurb: 'Your set against the hosts’ run-of-show, so you go on knowing the room.',
  },
  setup: {
    label: 'Set the room',
    blurb: 'Your booking brief and the day’s timeline, with a clean handover when your part is done.',
  },
};

/**
 * The family a vendor is operating in for a given event. Deterministic priority
 * when a vendor carries tiles across several folders (a planner who also shoots
 * lands on Coordinate — the superset floor view — not the shot list):
 *   coordinate > capture > serve > perform > setup
 *
 * `eventTiles`, when provided, narrows the vendor's tiles to the ones actually
 * booked on THIS event (so a multi-category vendor booked only as florist gets
 * the setup family, not their photo family). When null, all of the vendor's
 * tiles are considered.
 */
export function resolveDayOfFamily(
  services: readonly string[] | null | undefined,
  eventTiles?: readonly string[] | null,
): DayOfFamily {
  const families = familiesForServices(services, eventTiles);
  for (const fam of DAY_OF_FAMILY_ORDER) {
    if (families.has(fam)) return fam;
  }
  return 'setup';
}

/** The full set of families a vendor's (event-scoped) tiles touch. */
export function familiesForServices(
  services: readonly string[] | null | undefined,
  eventTiles?: readonly string[] | null,
): Set<DayOfFamily> {
  const out = new Set<DayOfFamily>();
  // Empty ≠ "narrow to nothing" — see the same guard in
  // vendor-specialization-gate.ts. An empty array would hide every module.
  const eventSet = eventTiles && eventTiles.length > 0 ? new Set(tilesOfServiceNames(eventTiles)) : null;
  for (const s of tilesOfServiceNames(services)) {
    if (eventSet && !eventSet.has(s)) continue;
    const folder = TILE_PARENT[s as WeddingTile];
    if (folder) out.add(FOLDER_FAMILY[folder]);
  }
  return out;
}

/** The marketplace folders a vendor's (event-scoped) tiles sit in — the same narrowing as `familiesForServices`. */
export function foldersForServices(
  services: readonly string[] | null | undefined,
  eventTiles?: readonly string[] | null,
): Set<WeddingFolder> {
  const out = new Set<WeddingFolder>();
  const eventSet = eventTiles && eventTiles.length > 0 ? new Set(tilesOfServiceNames(eventTiles)) : null;
  for (const s of tilesOfServiceNames(services)) {
    if (eventSet && !eventSet.has(s)) continue;
    const folder = TILE_PARENT[s as WeddingTile];
    if (folder) out.add(folder);
  }
  return out;
}

// ─── Modules ────────────────────────────────────────────────────────────────

/**
 * Every day-of module the launcher can switch on. `defaultOnFor` lists the
 * families it lights up for out of the box; `alwaysAvailable` modules can be
 * toggled on by any vendor regardless of family. `requiresGrant` marks modules
 * whose launched surface can be handed to day-of crew (drives whether the
 * access step — step 3 — surfaces at all).
 */
export type DayOfModuleId =
  | 'run_of_show'
  | 'pax_headcount'
  | 'delivery_handover'
  | 'review_qr'
  | 'live_reviews'
  | 'qr_scanner'
  | 'shot_list'
  | 'setlist'
  | 'issues_log'
  | 'production_sheet'
  | 'vendor_papic'
  // ── Hub tools, second five (DECISION_LOG 2026-11-23 "THE TEN MOST-SHARED UNBUILT HUB TOOLS"; free). Each is drawn
  // INLINE on the live console by its template (`dayOfModuleHref` → null) from `hubTool` below.
  | 'tech_rider'
  | 'personalisation_list'
  | 'dietary_and_allergies'
  | 'quantity_vs_guests'
  | 'set_list'
  // ── Hub tools, first five (#8212, same ruling) — drawn inline by `HubToolPanels` like the five above.
  | 'queue_counter'
  | 'entourage'
  | 'paperwork_checklist'
  | 'load_in_and_venue_access'
  | 'delivery_and_drop_off'
  // ── Hub tools, the free rest · part 1 (DECISION_LOG "Seven open calls settled" item 3, 24 Nov) — same row store,
  // drawn inline by `HubToolPanels`; ON for nobody by family (the category switches suggest them).
  | 'ceremony_details'
  | 'proofs_and_approval'
  | 'safety_permit_and_cue'
  | 'fittings_and_measurements'
  | 'looks_per_person'
  | 'crew_roster'
  | 'room_list'
  | 'chair_schedule'
  | 'reservation_slots'
  | 'brackets_and_scoring'
  // ── Hub tools, the free rest · part 2 (same ruling): the seven live timelines and the Wellness plan — same row
  // store, drawn inline by `HubToolPanels`; ON for nobody by family.
  | 'pick_up_times_and_routes'
  | 'itinerary'
  | 'serving_times'
  | 'remembrance_schedule'
  | 'march_cue_sheet'
  | 'rehearsal_and_cues'
  | 'reveal_cue'
  | 'wellness_plan';
// 🗑 `guest_delivery` ("Who’s received theirs") was REMOVED 2026-10-04 (owner,
// 2026-10-03 S1): it shipped always padlocked — `dayOfModuleHref` was null and
// no screen ever existed behind it — so every caterer saw a locked promise. The
// supplier scan build (S2, DECISION_LOG 2026-10-03 "SUPPLIER SCAN = ALL FIVE
// MODES") REPLACES it on the console. A saved `enabled_modules` list that still
// names it is harmless: `saveDayOfOverride` and `resolveModules` only ever read
// ids in DAY_OF_MODULES.

export type DayOfModule = {
  id: DayOfModuleId;
  label: string;
  blurb: string;
  /** Families this module is ON for by default. */
  defaultOnFor: readonly DayOfFamily[];
  /** Any vendor may switch it on even outside its default families. */
  alwaysAvailable: boolean;
  /** Its launched surface can be delegated to crew → step 3 shows when on. */
  requiresGrant: boolean;
  /**
   * Gated behind the DPO/NPC consent-chain ruling (guest-PI capture). Rendered
   * with the consent gate + always-on NSFW filter; never silently on.
   */
  counselGated?: boolean;
  /**
   * ON BY DEFAULT for a vendor booked under one of these marketplace FOLDERS — narrower than a family where a family
   * would switch a tool on for trades it is not for (Dietary & allergies: the food folder, not every `serve` shop).
   */
  defaultOnForFolders?: readonly WeddingFolder[];
  /**
   * 🎤 A shop booked to host and for nothing else that performs keeps this tool to switch on, but doesn't start with it
   * (the songs). A shop booked as host AND band starts with it.
   */
  startsOffForAHost?: boolean;
  /** …and starts with this one, whatever else it was booked for. */
  startsOnForAHost?: boolean;
  /**
   * The hub tool record this module draws (`lib/hub-tools.ts` HUB_TOOL_LIBRARY key) — inline, by its template, its rows
   * in the ONE home `vendor_hub_tool_entries` (controller, DECISION_LOG 23 Nov 2026). Any shop may switch it on
   * (`alwaysAvailable`); it also starts ON when Admin › Categories › Hub tools suggests it for a booked category
   * (`resolveModules`' `hub` input) — a suggestion, never a gate — and leaves every Hub when admin turns it off.
   */
  hubTool?: HubToolKey;
};

export const DAY_OF_MODULES: readonly DayOfModule[] = [
  {
    id: 'run_of_show',
    label: 'Run of show & countdown',
    blurb: 'The hosts’ live timeline, with the next moment counting down.',
    defaultOnFor: ['coordinate', 'capture', 'serve', 'perform', 'setup'],
    alwaysAvailable: true,
    requiresGrant: false,
  },
  {
    id: 'pax_headcount',
    label: 'Headcount',
    blurb: 'Attending of invited, live from the hosts’ guest list.',
    defaultOnFor: ['coordinate', 'serve', 'capture'],
    alwaysAvailable: true,
    requiresGrant: false,
  },
  {
    id: 'delivery_handover',
    label: 'Hand over to the hosts',
    blurb: 'Mark your deliverable done and let the hosts acknowledge it.',
    defaultOnFor: ['coordinate', 'capture', 'serve', 'perform', 'setup'],
    alwaysAvailable: true,
    requiresGrant: false,
  },
  {
    id: 'review_qr',
    label: 'Review QR',
    blurb: 'A code your guests scan to rate you at this event.',
    defaultOnFor: ['coordinate', 'capture', 'serve', 'perform', 'setup'],
    alwaysAvailable: true,
    requiresGrant: false,
  },
  {
    id: 'live_reviews',
    label: 'Live reviews',
    blurb: 'Your reviews as they land — private to you, read-only, after completion.',
    defaultOnFor: ['coordinate', 'capture', 'serve', 'perform', 'setup'],
    alwaysAvailable: true,
    requiresGrant: false,
  },
  {
    id: 'qr_scanner',
    label: 'Find a guest’s seat',
    // ⚠ THIS PILL USED TO LEAD NOWHERE. It was labelled "QR scanner" and
    // promised "scan a guest's QR to look them up or mark a hand-off", was ON
    // by default for coordinators AND caterers, and its link went to the
    // generic client page — which has no scanner on it. Two halves were untrue:
    //   · the hand-off scan does not exist for anyone; and
    //   · the seat scanner that DOES exist (SeatScanner, inside FloorCommand)
    //     is a coordinator-only panel, so a caterer switching this on reached
    //     nothing at all.
    // The label and blurb now describe the one thing it really does, and it is
    // offered only to the family that can actually use it.
    blurb: 'Scan a guest’s QR on the floor to see which table they’re on.',
    defaultOnFor: ['coordinate'],
    alwaysAvailable: false,
    requiresGrant: true,
  },
  {
    id: 'shot_list',
    label: 'Shot list',
    blurb: 'Your must-get shots, checked off as you shoot.',
    defaultOnFor: ['capture'],
    alwaysAvailable: false,
    requiresGrant: true,
  },
  {
    // The door to the shop's song bank (/vendor-dashboard/repertoire). Was labelled "Setlist"; the working Set list is
    // its own module below (23 Nov), so this row now says where it goes — the same words as the Song bank tile
    // (`lib/specialized-tools.ts`).
    id: 'setlist',
    label: 'Song bank',
    blurb: 'The songs you play; clients request and preview.',
    defaultOnFor: ['perform'],
    startsOffForAHost: true,
    alwaysAvailable: false,
    requiresGrant: false,
  },
  {
    id: 'issues_log',
    label: 'Issues log',
    blurb: 'Log anything that comes up on the floor.',
    defaultOnFor: ['coordinate'],
    alwaysAvailable: true,
    requiresGrant: true,
  },
  {
    id: 'production_sheet',
    label: 'Production sheet',
    blurb: 'Per-part pax and your portion math.',
    defaultOnFor: ['serve'],
    alwaysAvailable: false,
    requiresGrant: false,
  },
  {
    id: 'vendor_papic',
    label: 'Papic capture',
    blurb:
      // ✏️ It read "It spends your Papic credits for this event." — untrue since 23 Nov 2026: the supplier's camera spends
      // nothing, and its limit is the plan's (lib/vendor-papic-tier.ts). The words follow the rule.
      'Shoot photos and clips of the event you’re working. It spends no Papic credits — your plan sets how many.',
    // ON FOR NOBODY BY DEFAULT — deliberately, and `alwaysAvailable` keeps it
    // one tap away for any vendor who wants it.
    //
    // This used to default ON for the `capture` family, which meant a
    // photographer's day-of console arrived with a capture tool already
    // switched on. The owner was unambiguous (2026-08-04): "papic is not used
    // by photographers… it is not a photographer's tool." A photographer
    // shooting a wedding is working their own camera; handing them a second
    // one, pre-enabled, on the day, is noise at the worst possible moment.
    //
    // It stays available because a vendor who DOES want it — a coordinator, a
    // host, a stylist catching moments between setups — should not have to ask.
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: true,
    counselGated: true,
  },
  // ── Hub tools, second five (DECISION_LOG 2026-11-23; drawing prototypes/hub_tools_working_2026-10-28/) ──────────
  {
    id: 'tech_rider',
    label: 'Tech rider',
    blurb: 'What you need at the venue — mics, power, sound check — ticked as it’s ready.',
    defaultOnFor: ['perform'],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'tech_rider',
  },
  {
    id: 'personalisation_list',
    label: 'Personalisation list',
    blurb: 'A row per person: the name to engrave or print, ticked when it’s done.',
    defaultOnFor: [],
    defaultOnForFolders: ['prints', 'gifts_giveaways'],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'personalisation_list',
  },
  {
    id: 'dietary_and_allergies',
    label: 'Dietary & allergies',
    blurb: 'Coming guests’ meal picks and dietary notes, from their RSVPs — for the caterer.',
    defaultOnFor: [],
    defaultOnForFolders: ['feast'],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'dietary_and_allergies',
  },
  {
    id: 'quantity_vs_guests',
    label: 'Quantity vs guests',
    blurb: 'Count what you made or served against the guests coming.',
    defaultOnFor: ['serve'],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'quantity_vs_guests',
  },
  {
    id: 'set_list',
    label: 'Set list',
    blurb: 'Your sets for the night, in order.',
    defaultOnFor: ['perform'],
    startsOffForAHost: true,
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'set_list',
  },
  // ── Hub tools, first five (#8212, DECISION_LOG 2026-11-23) ─────────────────────────────────────────────────────
  // ON for nobody by family: the category switches suggest them per booking, and every shop may switch any on.
  {
    id: 'queue_counter',
    label: 'Queue counter',
    blurb: 'Count each guest served, against the guests coming.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'queue_counter',
  },
  {
    id: 'entourage',
    label: 'Entourage',
    blurb: 'The hosts’ entourage, one row per person, with their role.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'entourage',
  },
  {
    id: 'paperwork_checklist',
    label: 'Paperwork checklist',
    blurb: 'The papers for this event, ticked when in hand.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'paperwork_checklist',
  },
  {
    id: 'load_in_and_venue_access',
    label: 'Load-in & venue access',
    blurb: 'Gate pass, parking, power and times, ticked as you sort them.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'load_in_and_venue_access',
  },
  {
    id: 'delivery_and_drop_off',
    label: 'Delivery & drop-off',
    blurb: 'What goes where and when, ticked when done.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'delivery_and_drop_off',
  },
  // ── Hub tools, the free rest · part 1 (24 Nov, DECISION_LOG "Seven open calls settled" item 3) ────────────────────
  {
    id: 'ceremony_details',
    label: 'Ceremony details',
    blurb: 'The ceremony’s time, sponsors, readings and banns, ticked as each is set.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'ceremony_details',
  },
  {
    id: 'proofs_and_approval',
    label: 'Proofs & approval',
    blurb: 'Each proof you send, ticked when the hosts approve it.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'proofs_and_approval',
  },
  {
    id: 'safety_permit_and_cue',
    label: 'Safety permit & cue',
    blurb: 'The permit papers, the safe zone and the go cue, ticked as each is cleared.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'safety_permit_and_cue',
  },
  {
    id: 'fittings_and_measurements',
    label: 'Fittings & measurements',
    blurb: 'A row per person with their sizes, ticked when their fitting is done.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'fittings_and_measurements',
  },
  {
    id: 'looks_per_person',
    label: 'Looks per person',
    blurb: 'A row per person with the look they chose, ticked when they’re done.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'looks_per_person',
  },
  {
    id: 'crew_roster',
    label: 'Crew roster',
    blurb: 'Who works the event and their call time or meal, ticked as they check in.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'crew_roster',
  },
  {
    id: 'room_list',
    label: 'Room list',
    blurb: 'Which guest is in which room, ticked when they’ve checked in.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'room_list',
  },
  {
    id: 'chair_schedule',
    label: 'Chair schedule',
    blurb: 'Who sits when, in order — moved up or down as the morning changes.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'chair_schedule',
  },
  {
    id: 'reservation_slots',
    label: 'Reservation slots',
    blurb: 'Your slots in order — the time and who — moved as plans change.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'reservation_slots',
  },
  {
    id: 'brackets_and_scoring',
    label: 'Brackets & scoring',
    blurb: 'Teams or players in order, each with their score.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'brackets_and_scoring',
  },
  {
    id: 'pick_up_times_and_routes',
    label: 'Pick-up times & routes',
    blurb: 'Each pick-up in time order — who, and from where to where — with the one under way marked now.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'pick_up_times_and_routes',
  },
  {
    id: 'itinerary',
    label: 'Itinerary',
    blurb: 'The stops in time order — flights, hotels, meeting points — with the current one marked now.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'itinerary',
  },
  {
    id: 'serving_times',
    label: 'Serving times',
    blurb: 'When each course or station goes out, in time order, ticked off with Next as it’s served.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'serving_times',
  },
  {
    id: 'remembrance_schedule',
    label: 'Remembrance schedule',
    blurb: 'Viewing hours, masses and the interment in time order, with the one under way marked now.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'remembrance_schedule',
  },
  {
    id: 'march_cue_sheet',
    label: 'March cue sheet',
    blurb: 'The song for each march group in walking order, moved on with Next as each group walks.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'march_cue_sheet',
  },
  {
    id: 'rehearsal_and_cues',
    label: 'Rehearsal & cues',
    blurb: 'Rehearsal times and each cue in order, moved on with Next as the run goes.',
    defaultOnFor: [],
    startsOnForAHost: true,
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'rehearsal_and_cues',
  },
  {
    id: 'reveal_cue',
    label: 'Reveal cue',
    blurb: 'The lead-up and the exact reveal moment, in time order, moved on with Next.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'reveal_cue',
  },
  {
    id: 'wellness_plan',
    label: 'Wellness plan',
    blurb: 'Sessions in the weeks before — the date and the activity — ticked as each is done.',
    defaultOnFor: [],
    alwaysAvailable: true,
    requiresGrant: false,
    hubTool: 'wellness_plan',
  },
];

const MODULE_BY_ID: Record<DayOfModuleId, DayOfModule> = Object.fromEntries(
  DAY_OF_MODULES.map((m) => [m.id, m]),
) as Record<DayOfModuleId, DayOfModule>;

export function getModule(id: DayOfModuleId): DayOfModule {
  return MODULE_BY_ID[id];
}

/**
 * The modules available to a vendor for an event, each flagged with whether it
 * is ON given (a) code defaults for the vendor's families and (b) the vendor's
 * saved override for this booking. A module is *available* if it defaults on for
 * one of the vendor's families OR is `alwaysAvailable`.
 *
 * `override` is the persisted `enabled_modules` list from `vendor_dayof_configs`
 * (null/undefined = no override row → pure code defaults). When an override
 * exists it is authoritative for the modules it names; unnamed available modules
 * fall back to their default state so a newly-added module isn't hidden by an
 * old saved config.
 */
export type ResolvedModule = DayOfModule & {
  available: boolean;
  defaultOn: boolean;
  enabled: boolean;
  /** For what the shop does on this event. False: offered to everybody, used by other services. */
  ownTrade: boolean;
};

/**
 * `hub` — Admin › Categories › Hub tools for this booking (`readHubToolSuggestions`): `suggested` hub tools start ON,
 * `inactive` ones (admin's Turn off) are not offered. Absent or null (not read) = suggest nothing, hide nothing.
 */
export type HubToolInput = { suggested: ReadonlySet<string>; inactive: ReadonlySet<string> } | null | undefined;

/**
 * What the shop does on THIS event. A shop that keeps only the exact service (`magician`) and a booking filed under the
 * broad category (`kids_entertainer`) can name two tiles of one kind: then the kind they share decides.
 */
function booked<T>(
  read: (services: readonly string[] | null | undefined, eventTiles?: readonly string[] | null) => Set<T>,
  services: readonly string[] | null | undefined,
  eventTiles: readonly string[] | null | undefined,
): Set<T> {
  const same = read(services, eventTiles ?? null);
  if (same.size > 0 || !eventTiles?.length) return same;
  const theirs = read(eventTiles);
  return new Set([...read(services)].filter((x) => theirs.has(x)));
}

const HOST: WeddingTile = 'host_mc';

/** The tiles a shop performs with on this event: the host, a band, a choir… */
function performingTiles(services: readonly string[] | null | undefined, eventTiles?: readonly string[] | null): Set<string> {
  const only = eventTiles && eventTiles.length > 0 ? new Set(tilesOfServiceNames(eventTiles)) : null;
  return new Set(
    tilesOfServiceNames(services).filter((t) => {
      const folder = TILE_PARENT[t as WeddingTile];
      return folder && FOLDER_FAMILY[folder] === 'perform' && (!only || only.has(t));
    }),
  );
}

/** What a shop's kinds on an event switch on before anybody chose: one rule for the Hub and for the Shop's own list. */
export function startingToolsFor(services: readonly string[] | null | undefined, eventTiles?: readonly string[] | null): (m: DayOfModule) => boolean {
  // Services that name no family (an officiant, a kind added later) start as `setup`, as `resolveDayOfFamily` says:
  // nobody's Hub starts with no tool at all.
  let families = booked(familiesForServices, services, eventTiles);
  if (families.size === 0) families = new Set<DayOfFamily>(['setup']);
  const folders = booked(foldersForServices, services, eventTiles);
  const performs = booked(performingTiles, services, eventTiles);
  const hosts = performs.has(HOST);
  const hostsOnly = hosts && performs.size === 1;
  return (m) =>
    (m.defaultOnFor.some((f) => families.has(f)) && !(hostsOnly && m.startsOffForAHost)) ||
    (m.defaultOnForFolders ?? []).some((f) => folders.has(f)) ||
    (hosts && m.startsOnForAHost === true);
}

export function resolveModules(
  services: readonly string[] | null | undefined,
  eventTiles: readonly string[] | null | undefined,
  override?: readonly string[] | null,
  hub?: HubToolInput,
): ResolvedModule[] {
  const families = booked(familiesForServices, services, eventTiles);
  const starts = startingToolsFor(services, eventTiles);
  const overrideSet = override ? new Set(override) : null;
  return DAY_OF_MODULES.filter((m) => !(m.hubTool && hub?.inactive.has(m.hubTool))).map((m) => {
    const defaultOn = starts(m) || Boolean(m.hubTool && hub?.suggested.has(m.hubTool));
    // Offered to its own family even where it doesn't start on (a host's Song bank).
    const ownTrade = defaultOn || m.defaultOnFor.some((f) => families.has(f));
    const available = ownTrade || m.alwaysAvailable;
    const enabled = overrideSet
      ? overrideSet.has(m.id)
      : defaultOn;
    return { ...m, available, defaultOn, enabled: available && enabled, ownTrade };
  }).filter((m) => m.available);
}

/** True when the access step (step 3) is worth showing: some enabled module is
 *  delegable to crew. */
export function anyGrantModuleEnabled(resolved: readonly ResolvedModule[]): boolean {
  return resolved.some((m) => m.enabled && m.requiresGrant);
}
