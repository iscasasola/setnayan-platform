import type { SupabaseClient } from '@supabase/supabase-js';
import { withoutSkipped } from './change-the-schedule';
import { withTheRunningPart } from './guests-running-part';
import {
  ceremonyMatches,
  isChineseWedding,
  isChineseOverlay,
  type CeremonyOverlayInput,
} from '@/lib/chinese-wedding';
import { isTimeTba } from '@/lib/schedule-chapters';

export type ScheduleBlockType =
  | 'pre_ceremony'
  | 'ceremony'
  | 'cocktails'
  | 'reception'
  | 'dinner'
  | 'program'
  | 'dancing'
  | 'send_off'
  | 'after_party'
  | 'custom'
  // Travel itinerary classes (migration 20270825683668 · ai-travel-scheduling):
  // 'lodging' = a hotel NIGHT-BLOCK (check-in → check-out spanning days),
  // 'tour' = a tour/activity TIME-BLOCK. Deliberately NOT in
  // SCHEDULE_BLOCK_TYPES below — only the travel add-form offers them (see
  // TRAVEL_SCHEDULE_BLOCK_TYPES in lib/schedule-travel.ts) and the server
  // action rejects them on non-travel events, so every other event type's
  // schedule surface stays byte-identical.
  | 'lodging'
  | 'tour';

export const SCHEDULE_BLOCK_TYPES: ReadonlyArray<ScheduleBlockType> = [
  'pre_ceremony',
  'ceremony',
  'cocktails',
  'reception',
  'dinner',
  'program',
  'dancing',
  'send_off',
  'after_party',
  'custom',
];

export const SCHEDULE_BLOCK_LABEL: Record<ScheduleBlockType, string> = {
  pre_ceremony: 'Pre-ceremony',
  ceremony: 'Ceremony',
  cocktails: 'Cocktails',
  reception: 'Reception',
  dinner: 'Dinner',
  program: 'Program',
  dancing: 'Dancing',
  send_off: 'Send-off',
  after_party: 'After-party',
  custom: 'Custom',
  lodging: 'Hotel stay',
  tour: 'Tour / activity',
};

/**
 * The block-type label a PERSON sees, for this event's type (AREA-COUPLE,
 * 2026-09-19). Every non-wedding run-of-show seed (`lib/schedule-run-of-show.ts`)
 * files "Guest arrival" under `pre_ceremony`, so a Movie Night's public
 * programme read "PRE-CEREMONY · Guest arrival" — measured live on
 * setnayan.com/movie-night. There is no ceremony at a birthday. For a
 * non-wedding the type reads "Arrival"; a wedding (and a null/legacy type,
 * which `eventNoun` treats as a wedding) is byte-identical to
 * `SCHEDULE_BLOCK_LABEL`. The stored `block_type` is untouched.
 */
export function scheduleBlockLabelFor(
  type: ScheduleBlockType,
  eventType: string | null | undefined,
): string {
  const isWedding = !eventType || eventType === 'wedding';
  if (!isWedding && type === 'pre_ceremony') return 'Arrival';
  return SCHEDULE_BLOCK_LABEL[type];
}

export type ScheduleBlockRow = {
  block_id: string;
  public_id: string;
  event_id: string;
  label: string;
  block_type: ScheduleBlockType;
  start_at: string;
  end_at: string | null;
  location: string | null;
  /** 🔒 It has a place this viewer may not read yet (`withheldPlaces`, lib/venue-disclosure.ts). */
  place_withheld?: boolean;
  notes: string | null;
  is_public: boolean;
  sort_order: number;
  /** Self-FK · NULL = top-level wedding-day block; non-NULL = part within
   *  a parent (e.g., "Procession" inside "Ceremony"). Added via migration
   *  20260619000000 per 2026-05-24 owner directive on Card 15 restructure.
   *  Depth is one-level only — no grandchildren. */
  parent_block_id: string | null;
  created_at: string;
  /** Day-of run-of-show (migration 20270321980372). run_state is advanced by
   *  advance_schedule_block; actual_start_at is when the block actually went
   *  live (drives the "running ±N min" header). Additive — defaults to
   *  'upcoming' / null on rows created before the run-of-show feature.
   *  `skipped` (20271308380805): Change the schedule › Skip — it did not happen, and guests never see it. */
  run_state: 'upcoming' | 'live' | 'done' | 'skipped';
  actual_start_at: string | null;
  actual_end_at: string | null;
  /** 👥 Who this moment is for (Studio › Schedule › For ▾, migration
   *  20271265788160). NULL = Everyone; see `lib/schedule-audience.ts`. */
  audience?: string | null;
  /** ⏰ A chapter whose time is not known yet (migration 20271300482585): `start_at` holds only its DAY at 00:00. Ask
   *  `isTimeTba` (lib/schedule-chapters.ts) before drawing, ranking or picking "now" by `start_at`. */
  time_tba?: boolean | null;
};

/*
  ⚠ PRIVATE ON PURPOSE — DO NOT EXPORT THIS, AND DO NOT RENAME IT `*_SELECT`.

  `scripts/lint-dup-rule.ts` treats every EXPORTED `*_SELECT` / `*_COLUMNS`
  constant as the CANONICAL column list for its table, and then reports any
  hand-typed narrower select on that table as dropping a column. Exporting this
  one produced **108 findings in a single CI run**, none of them defects: those
  call sites fetch fewer columns deliberately. A guard that cries wolf 108 times
  teaches its reader to skim past the one time it is right.

  A caller that needs these columns calls a function in this module instead —
  see `insertScheduleBlocks` — so there is still exactly one copy of the list.
*/
const SELECT =
  'block_id,public_id,event_id,label,block_type,start_at,end_at,location,notes,is_public,sort_order,parent_block_id,created_at,run_state,actual_start_at,actual_end_at,time_tba,audience';

/**
 * The SAME ordering `fetchScheduleBlocks` asks PostgREST for — `start_at`
 * ascending, then `sort_order` ascending — expressed as a comparator so a
 * caller holding rows it just WROTE can present them without re-reading them.
 *
 * 🔑 WHY THAT MATTERS HERE. The first open of a non-wedding schedule seeds its
 * run-of-show mid-render and then wanted the rows back. Reading them a second
 * time cannot work: Next memoises identical GETs within one render (see
 * `dedupe-fetch`), so the second read is served the FIRST one's answer — the
 * empty list from before the seed. The page rendered "0 blocks" and a plain
 * reload showed five. The cure is not to ask twice.
 *
 * ⚠ IF YOU CHANGE THE `.order()` CALLS BELOW, CHANGE THIS TOO. `sortScheduleBlocks`
 * exists to agree with them; a pinned test asserts both name the same columns.
 * PostgREST puts NULLs LAST on an ascending order, so this does the same.
 */
export function sortScheduleBlocks<T extends { start_at: string | null; sort_order: number }>(
  rows: ReadonlyArray<T>,
): T[] {
  return [...rows].sort((a, b) => {
    if (a.start_at !== b.start_at) {
      if (a.start_at == null) return 1;
      if (b.start_at == null) return -1;
      return a.start_at < b.start_at ? -1 : 1;
    }
    return a.sort_order - b.sort_order;
  });
}

export async function fetchScheduleBlocks(
  supabase: SupabaseClient,
  eventId: string,
): Promise<ScheduleBlockRow[]> {
  const { data, error } = await supabase
    .from('event_schedule_blocks')
    .select(SELECT)
    .eq('event_id', eventId)
    .order('start_at', { ascending: true })
    .order('sort_order', { ascending: true });
  if (error) throw new Error(`fetchScheduleBlocks failed: ${error.message}`);
  return (data ?? []) as ScheduleBlockRow[];
}

/**
 * Insert blocks and hand back the rows as written — `INSERT … RETURNING`.
 *
 * 🔑 IT LIVES HERE BECAUSE THE COLUMN LIST DOES. The first-open run-of-show seed
 * needs its new rows in the shape `fetchScheduleBlocks` returns, and the only
 * two ways to get that are to re-read them or to name the columns twice. The
 * re-read is the bug this replaces: Next memoises identical GETs within one
 * render, so a read issued after an insert in the same render is served the
 * answer from before it. Naming the columns twice is what `lint-dup-rule`
 * exists to stop. Asking this module — which already owns the list and the
 * ordering — is neither.
 *
 * Ordered by `sortScheduleBlocks`, so what a caller renders is what a
 * subsequent `fetchScheduleBlocks` would return.
 */
export async function insertScheduleBlocks(
  supabase: SupabaseClient,
  rows: ReadonlyArray<Record<string, unknown>>,
): Promise<{ blocks: ScheduleBlockRow[]; error: { message: string } | null }> {
  const { data, error } = await supabase
    .from('event_schedule_blocks')
    .insert(rows as never)
    .select(SELECT);
  if (error) return { blocks: [], error };
  return { blocks: sortScheduleBlocks((data ?? []) as ScheduleBlockRow[]), error: null };
}

/**
 * 🔒 WHAT A GUEST MAY SEE OF THE SCHEDULE — THE ONE RULE, IN ONE PLACE.
 *
 * Three conditions, and a moment must pass all of them to be named to a guest:
 *
 *   1. `is_public = true`            — the couple did not hide it (the eye on the rail);
 *   2. `audience IS NULL`            — it is for Everyone. A moment "Only for · Entourage /
 *                                      Sponsors / Family / Suppliers" (Studio › Schedule › For ▾)
 *                                      is that role's Arrive by, never the whole room's. NULL is
 *                                      Everyone (`lib/schedule-audience.ts`);
 *   3. `visibility <> 'coordinator_only'` — it is not a coordinator's unreleased prep block.
 *
 * 🔑 WHY A HELPER AND NOT THREE LINES AT EACH READ. Every guest page reads the
 * schedule on the SERVICE-ROLE client, which passes straight through RLS — so
 * these filters are not a courtesy on top of a database fence, they ARE the
 * fence. The guests' schedule had all three; the guests' Story page was written
 * with only the first, and a moment the couple made "Only for · Entourage" was
 * named on a public page with its time, its place and its supplier (2026-10-08).
 * The comment above that query already said what it meant to do. A rule copied
 * by hand is a rule that is one condition short somewhere.
 *
 * EVERY guest-facing read of `event_schedule_blocks` goes through here —
 * `lib/the-guests-schedule-has-one-fence.test.ts` holds the list of them and
 * fails when one stops.
 *
 * `excludeStaged` — condition 3. ON unless a caller says otherwise. The only
 * caller that passes it is `fetchPublicScheduleBlocks`, which has always taken
 * it from ITS callers (the `coordinator_prep_release` control) and keeps doing
 * exactly that. Do not pass `false` from a new read.
 *
 * Structural on purpose, so the real PostgREST builder and a test's recording
 * stub both fit and this client-imported module stays free of the server
 * client's types. `Q` is asked only to HAVE the three filters: asking the
 * compiler to prove what each one returns walks the builder's whole parsed
 * select type and dies of it (TS2589, measured on the canonical SELECT below).
 * Every one of the three hands the same builder back, which is what the chain
 * type inside says.
 */
type GuestScheduleFilters = {
  eq(column: 'is_public', value: true): GuestScheduleFilters;
  is(column: 'audience', value: null): GuestScheduleFilters;
  neq(column: 'visibility', value: 'coordinator_only'): GuestScheduleFilters;
};

export function onlyWhatGuestsMaySee<Q extends { eq: unknown; is: unknown; neq: unknown }>(
  query: Q,
  opts: { excludeStaged?: boolean } = {},
): Q {
  const fenced = (query as unknown as GuestScheduleFilters).eq('is_public', true).is('audience', null);
  if (opts.excludeStaged === false) return fenced as unknown as Q;
  return fenced.neq('visibility', 'coordinator_only') as unknown as Q;
}

/**
 * ⏰ ONLY ROWS WITH A REAL CLOCK — for a reader that draws a time, ranks by it, picks "now" or derives a call time from
 * `start_at`, and does not list a Time-TBA chapter itself (migration 20271300482585, plan §3 "Chapter time TBA = no
 * call time"). A TBA chapter's `start_at` is its DAY at 00:00, a placeholder: unfenced, it reads as a 12:00 AM chapter,
 * a 12:00 AM call time, or "started at midnight". Readers that CAN say "Time TBA" read `time_tba` and ask `isTimeTba`
 * instead (the supplier .ics, Home's now/next). Held by `a-tba-chapter-is-never-midnight.test.ts`, which fails any
 * schedule read of `start_at` that neither fences nor reads the flag.
 */
export function onlyTimedBlocks<Q extends { eq: unknown }>(query: Q): Q {
  return (query as unknown as { eq(column: 'time_tba', value: false): Q }).eq('time_tba', false);
}

/**
 * 🔒 WHAT A BOOKED SHOP MAY SEE OF THE SCHEDULE — for a read made on the SERVICE-ROLE client on a shop's behalf (its
 * crew's phone, `app/join/crew/[token]/page.tsx`), which passes straight through RLS, so this filter IS the fence.
 *
 * It mirrors `event_schedule_blocks_booked_vendor_read` (20270901120000) EXACTLY, and nothing more:
 *   `event_id IN (current_vendor_booked_event_ids()) AND visibility <> 'coordinator_only'`.
 * The booked part is the caller's already-proven pass (scoped to its ONE event); this adds the second condition — a
 * coordinator's unreleased prep block is never the shop's to read, so never its crew's. That policy has no branch for
 * a coordinator SHOP (the coordinator reads staged rows through their own moderator seat, a person, not a shop), so
 * neither does this. No public/audience filter: the shop reads the full timeline (locked D2).
 *
 * Pinned to the policy, row for row, by `tests/db/crew-pass-sees-only-its-event.db.test.ts` (the run of show test).
 */
export function onlyWhatABookedShopMaySee<Q extends { neq: unknown }>(query: Q): Q {
  return (query as unknown as { neq(column: 'visibility', value: 'coordinator_only'): Q }).neq('visibility', 'coordinator_only');
}

/**
 * 🔒 THE SAME FENCE, ASKED OF ONE ROW ALREADY IN HAND — a realtime change's payload (2026-10-18, live-day polling).
 *
 * The guests' live header (`run-of-show-header.tsx`, `forGuests`) used to answer every change on
 * `event_schedule_blocks` by re-reading the timeline — so one advance by the coordinator made EVERY guest's phone read
 * the database at the same instant. It now applies the change it was sent (`lib/run-of-show-live.ts`), and a row is
 * shown to guests only if it passes the three conditions `onlyWhatGuestsMaySee` asks of a query, here asked of the row:
 *
 *   'yes'     — all three columns are present and pass;
 *   'no'      — present, and one of them fails (the line leaves the guests' list);
 *   'unknown' — a fence column is MISSING from the row (a payload that did not carry it). Never read as "yes": the
 *               caller re-reads through `onlyWhatGuestsMaySee` instead.
 */
export function rowGuestsMaySee(row: Record<string, unknown>): 'yes' | 'no' | 'unknown' {
  if (typeof row.is_public !== 'boolean' || !('audience' in row) || !('visibility' in row)) return 'unknown';
  return row.is_public === true && row.audience === null && row.visibility !== 'coordinator_only' ? 'yes' : 'no';
}

export async function fetchPublicScheduleBlocks(
  supabase: SupabaseClient,
  eventId: string,
  excludeStaged = false,
): Promise<ScheduleBlockRow[]> {
  // 🔒 The rule is `onlyWhatGuestsMaySee`, above — public, for Everyone, and
  // (when asked) not a coordinator's unreleased prep.
  //
  // Guest day-of site runs on the SERVICE-ROLE admin client, which BYPASSES
  // RLS — so a coordinator's unreleased prep block must be excluded here in app
  // code (the RLS public_read tightening does not protect the admin path). The
  // caller passes `excludeStaged` (the coordinator_prep_release control): this
  // module is client-imported, so it must NOT read the server-only control
  // itself. With excludeStaged=false we never reference the column.
  const { data, error } = await onlyWhatGuestsMaySee(
    supabase.from('event_schedule_blocks').select(SELECT).eq('event_id', eventId),
    { excludeStaged },
  )
    .order('start_at', { ascending: true })
    .order('sort_order', { ascending: true });
  if (error) throw new Error(`fetchPublicScheduleBlocks failed: ${error.message}`);
  // ⏭ A SKIPPED PART IS NOT ON THE GUESTS' DAY (Change the schedule › Skip, 20271308380805): it will not happen, so the
  // Event Hub's Details, the pass card's Arrive and Find my seat never name it. Dropped after the read, not in the
  // fence: the fence's request is pinned condition for condition (the-guests-schedule-has-one-fence.test.ts B4).
  // 🕰 …and a chapter with a running part inside it is handed out as running (`withTheRunningPart`, the one rule).
  return withTheRunningPart(supabase, eventId, withoutSkipped((data ?? []) as ScheduleBlockRow[]));
}

/**
 * Coordinator P1: per-block prep-then-release visibility, for the coordinator's
 * schedule editor (badge staged blocks + offer "Release to couple"). Best-effort
 * — returns an empty map when the column predates its migration (42703), so
 * callers never break pre-migration (mirrors the P2 fetchBlockRosMeta pattern).
 * The CALLER gates this on the coordinator_prep_release control (this module is
 * client-imported and can't read the server-only control).
 */
export async function fetchScheduleVisibility(
  supabase: SupabaseClient,
  eventId: string,
): Promise<Map<string, { visibility: string; released_at: string | null }>> {
  const map = new Map<string, { visibility: string; released_at: string | null }>();
  const { data, error } = await supabase
    .from('event_schedule_blocks')
    .select('block_id, visibility, released_at')
    .eq('event_id', eventId);
  if (error) console.error('[supabase-error] lib/schedule.ts · from:event_schedule_blocks.select', error);
  if (error) return map; // pre-migration / no access → treat as all couple_visible
  for (const row of (data ?? []) as {
    block_id: string;
    visibility: string;
    released_at: string | null;
  }[]) {
    map.set(row.block_id, { visibility: row.visibility, released_at: row.released_at });
  }
  return map;
}

/**
 * Group blocks into the two-level hierarchy for Card 15 + /schedule page
 * rendering. Top-level blocks (parent_block_id IS NULL) are returned in
 * order; children of each top-level are returned in order under their
 * parent's `block_id` key.
 *
 * Stable + pure · safe to call repeatedly during a render pass. Orphan
 * children (a child whose parent_block_id doesn't match any returned
 * top-level row · e.g., parent was deleted but cascade hasn't fired) are
 * silently dropped — the FK constraint with ON DELETE CASCADE makes
 * orphans impossible in practice, but the safety check costs nothing.
 */
export function groupScheduleBlocksByParent(
  rows: ReadonlyArray<ScheduleBlockRow>,
): {
  topLevel: ScheduleBlockRow[];
  childrenByParent: Record<string, ScheduleBlockRow[]>;
} {
  const topLevel: ScheduleBlockRow[] = [];
  const childrenByParent: Record<string, ScheduleBlockRow[]> = {};

  for (const row of rows) {
    if (row.parent_block_id === null) {
      topLevel.push(row);
    } else {
      const bucket = childrenByParent[row.parent_block_id] ?? [];
      bucket.push(row);
      childrenByParent[row.parent_block_id] = bucket;
    }
  }

  topLevel.sort((a, b) => a.sort_order - b.sort_order);
  for (const parentId of Object.keys(childrenByParent)) {
    childrenByParent[parentId]!.sort((a, b) => a.sort_order - b.sort_order);
  }

  return { topLevel, childrenByParent };
}

// ───────────────────  default schedule seed (Card 15)  ───────────────────
//
// 2026-05-24 owner directive: Card 15 opens with 4 top-level blocks
// pre-seeded (Ceremony · Cocktail Hour · Reception · After Party) with
// ceremony-type-aware sub-blocks under Ceremony AND universal Filipino
// reception parts under Reception. Seed fires server-side the FIRST time
// the host opens Card 15 if event_schedule_blocks is empty for the event.
// Idempotent · running again is a no-op because the second call sees rows
// already exist and skips the seed.

/** Ceremony type variants for the per-type seed dispatcher. Mirrors the
 *  `events.ceremony_type` CHECK constraint values from iteration 0043. */
export type SeedCeremonyType =
  | 'catholic'
  | 'civil'
  | 'inc'
  | 'christian'
  | 'muslim'
  | 'cultural'
  | 'aglipayan'
  | 'lds'
  | 'sda'
  | 'jw'
  | 'hindu'
  | 'sikh'
  | 'buddhist'
  | 'orthodox'
  | 'chinese'
  | 'jewish'
  | 'born_again'
  | 'mixed';

/** Default sub-blocks under the Ceremony parent · ceremony-type-aware so
 *  Catholic couples see liturgy parts, Civil see judge/registrar flow,
 *  Muslim see nikah parts, etc. Host can rearrange + add + delete any
 *  part after the seed. */
const CEREMONY_PARTS: Record<SeedCeremonyType, string[]> = {
  catholic: [
    'Procession',
    'Opening prayer',
    'Liturgy of the Word',
    'Homily',
    'Vows + ring exchange',
    'Veil ceremony',
    'Cord ceremony',
    'Arrhae (coin ceremony)',
    'Candle lighting',
    'Communion',
    'Signing of marriage contract',
    'Recessional',
  ],
  civil: [
    'Procession',
    'Welcome by judge or registrar',
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Closing remarks',
    'Recessional',
  ],
  inc: [
    'Opening hymn',
    "Minister's message",
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Closing prayer',
    'Recessional',
  ],
  christian: [
    'Opening worship',
    "Pastor's message",
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Closing prayer',
    'Recessional',
  ],
  muslim: [
    "Imam's opening",
    'Mahr (dowry)',
    'Nikah (wedding contract)',
    'Signing of marriage contract',
    "Closing du'a",
  ],
  cultural: [
    'Procession',
    'Tribal / cultural opening',
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Closing',
    'Recessional',
  ],
  aglipayan: [
    'Procession',
    'Opening prayer',
    'Liturgy of the Word',
    'Homily',
    'Vows + ring exchange',
    'Veil ceremony',
    'Cord ceremony',
    'Arrhae (coin ceremony)',
    'Signing of marriage contract',
    'Recessional',
  ],
  lds: [
    'Prelude + welcome',
    "Officiant's message",
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Closing prayer',
    'Recessional',
  ],
  sda: [
    'Opening hymn',
    "Pastor's message",
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Closing prayer',
    'Recessional',
  ],
  jw: [
    'Opening song + prayer',
    'Marriage talk',
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Closing prayer',
  ],
  hindu: [
    "Baraat (groom's procession)",
    'Ganesh puja',
    'Kanyadaan',
    'Mangal pheras (circling the fire)',
    'Saptapadi (seven steps)',
    'Sindoor + mangalsutra',
    'Ashirvad (blessings)',
    'Signing of marriage contract',
  ],
  sikh: [
    'Procession to the gurdwara',
    'Ardas (opening prayer)',
    'Palla ceremony',
    'Anand Karaj (four laavan)',
    'Karah prasad',
    'Signing of marriage contract',
  ],
  buddhist: [
    'Procession',
    'Offering to the monks',
    'Chanting + blessing',
    'Vows + ring exchange',
    'Water blessing',
    'Signing of marriage contract',
  ],
  orthodox: [
    'Betrothal (ring exchange)',
    'Candle lighting',
    'Crowning ceremony',
    'Common cup',
    'Dance of Isaiah',
    'Signing of marriage contract',
    'Recessional',
  ],
  // Chinese (Tsinoy) wedding-day spine when Chinese is the PRIMARY rite (e.g. a
  // Taoist/Buddhist temple ceremony). The 敬茶 Tea ceremony — the couple kneeling
  // to serve tea to elders, who return red envelopes / gold — is the defining
  // beat and sits at the heart of the spine. See the shared overlay predicate in
  // lib/chinese-wedding.ts and
  // 02_Specifications/Chinese_Wedding_Traditions_Reference_2026-06-28.md. For the
  // far-more-common church-primary + Chinese-secondary case, the tea beat is
  // INJECTED into the primary ceremony's parts via the overlay path in
  // buildScheduleSeed (see TEA_CEREMONY_PART) rather than replacing the primary
  // spine.
  chinese: [
    "Groom's door games (闯门 chuangmen)",
    'Bridal fetching + veiling',
    'Tea ceremony (敬茶)',
    'Hair-combing rites (上头)',
    'Ang pao + gold-giving by elders',
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Recessional',
  ],
  // Born Again — the same evangelical shape faith-registry.ts already describes:
  // `christian` is defined there as "Evangelical, Protestant & born-again
  // churches", so this is that spine with the praise-and-worship opening that
  // Filipino born-again services actually lead with. Not invented — matched to
  // the vocabulary the product already uses for these congregations.
  born_again: [
    'Praise + worship',
    'Opening prayer',
    "Pastor's message",
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Closing prayer',
    'Recessional',
  ],
  // Jewish — the beats common to every denomination (Orthodox through Reform).
  // Deliberately the shared spine and nothing more: the couple's own rabbi
  // decides what else belongs, and a confidently-wrong detail is worse than an
  // honest outline.
  jewish: [
    'Ketubah signing',
    'Processional',
    'Chuppah',
    'Vows + ring exchange',
    'Sheva Brachot (seven blessings)',
    'Breaking of the glass',
    'Signing of marriage contract',
    'Recessional',
  ],
  mixed: [
    'Procession',
    'Opening prayer',
    'Vows + ring exchange',
    'Signing of marriage contract',
    'Closing',
    'Recessional',
  ],
};

/**
 * What a ceremony we do NOT recognise gets.
 *
 * 🔴 This used to be `CEREMONY_PARTS.catholic`, reached by a DOUBLE fallback on
 * line ~580 — `CEREMONY_PARTS[ceremonyType ?? 'catholic'] ?? CEREMONY_PARTS.catholic`.
 * So a Born Again or Jewish couple pressed "set up my schedule" and their
 * ceremony filled with a Catholic Mass: Communion, the veil, the cord, the
 * coins. They had to delete another faith's rites from their own wedding, by
 * hand, one at a time.
 *
 * A neutral spine is the honest answer to "we don't know this rite yet". It is
 * also the safe default for the NEXT type added to the events.ceremony_type
 * CHECK constraint before this file catches up — which is exactly how jewish
 * and born_again became Catholic in the first place.
 */
const NEUTRAL_CEREMONY_PARTS: string[] = [
  'Procession',
  'Opening',
  'Vows + ring exchange',
  'Signing of marriage contract',
  'Closing',
  'Recessional',
];

/** The single 敬茶 Tea-ceremony beat injected into a NON-Chinese primary
 *  ceremony's parts when Chinese is the *secondary* (overlay) rite — the common
 *  Tsinoy "church wedding + tea ceremony" case. We ADD this one beat rather than
 *  swapping in the whole `chinese` spine so the couple keeps their Catholic /
 *  civil / etc. liturgy AND gets the tea ceremony surfaced. Label matches the
 *  primary spine's own Tea-ceremony beat so both paths read identically. */
const TEA_CEREMONY_PART = 'Tea ceremony (敬茶)' as const;

/** Default sub-blocks under the Reception parent · universal Filipino
 *  reception spine. Catholic, civil, Christian, Muslim, etc. run the same
 *  reception program (grand entrance → first dance → dinner → toasts →
 *  cake → money dance → open floor → closing). Per-faith adaptations
 *  (e.g., no money dance at conservative Muslim) happen via host editing
 *  after the seed — EXCEPT INC, which seeds its own spine below. */
const RECEPTION_PARTS: ReadonlyArray<string> = [
  'Grand entrance',
  'Opening prayer',
  'Welcome remarks',
  'First dance',
  'Dinner / catering service',
  'Toasts',
  'Cake cutting',
  'Father-daughter dance',
  'Mother-son dance',
  'Money dance',
  'Garter + bouquet toss',
  'Anniversary dance',
  'Open floor / DJ set',
  'Closing remarks',
];

/**
 * 🕊 THE RITES WHOSE WEDDING DAY HAS NO COCKTAIL HOUR, NO DANCING AND NO MONEY
 * DANCE (P6a, audit 2026-09-30 §3 footnote 20). INC receptions are alcohol- and
 * dance-free (kapayakan); a Nikah walimah is alcohol-free and usually
 * gender-separated, without a dance set; LDS and SDA receptions are alcohol-
 * free and modest. Every one of them used to be handed "Cocktail hour" and
 * "Dancing & open floor" by the same templates as a Catholic party.
 *
 * Read on BOTH rite columns (`ceremonyMatches`): a mixed wedding with an INC
 * side is a dance-free day too — the secondary rite is never dropped.
 */
export const DANCE_FREE_RITES: readonly SeedCeremonyType[] = ['inc', 'muslim', 'lds', 'sda'];

/** Does either of this wedding's rites keep its day free of drinks and dancing? */
export function riteIsDanceFree(event: CeremonyOverlayInput | null | undefined): boolean {
  return DANCE_FREE_RITES.some((r) => ceremonyMatches(event, r));
}

/** The block types a dance-free day never seeds (`riteIsDanceFree`). */
export const DANCE_BLOCK_TYPES: ReadonlySet<ScheduleBlockType> = new Set<ScheduleBlockType>([
  'cocktails',
  'dancing',
  'after_party',
]);

/** INC (Iglesia ni Cristo) reception spine · honors the Church's
 *  kapayakan (simplicity): a prayer-led, wholesome program WITHOUT the
 *  dance set (first dance / father-daughter / mother-son / money /
 *  anniversary / open-floor DJ) that the universal spine assumes. INC
 *  receptions are traditionally alcohol-free and dance-free — this seed
 *  starts the couple from that posture rather than the party spine. The
 *  host can still add any block back via the editor; some families decide
 *  differently. See 02_Specifications/INC_Wedding_Practices_Reference_2026-06-28.md § 4. */
const INC_RECEPTION_PARTS: ReadonlyArray<string> = [
  'Grand entrance',
  'Opening prayer',
  'Welcome remarks',
  'Dinner / catering service',
  'Program + special numbers',
  'Toasts / well-wishes',
  'Cake cutting',
  'Closing remarks',
];

/** Build the seed payload for a NEW event. Anchors top-level blocks to a
 *  reasonable PH wedding-day timing (2pm ceremony · 4pm cocktails · 5pm
 *  reception · 10pm after-party) and evenly splits sub-block windows
 *  within each parent. All times are returned as ISO strings anchored to
 *  the event_date passed in; if no event_date is set yet, the seed
 *  defaults to placeholder times the host will edit when they pick a date.
 *
 *  Returns the rows to INSERT in two passes:
 *    1. topLevelRows  — 4 inserts, get back block_ids
 *    2. childRows(parentIds) — sub-blocks for Ceremony + Reception keyed
 *       to the parent block_ids from pass 1
 *
 *  The two-pass shape avoids the chicken-and-egg of inserting children
 *  before their parent's UUID is known. Server action wires both passes
 *  in a single transaction.
 */
export type ScheduleSeedTopLevel = {
  key: 'ceremony' | 'cocktails' | 'reception' | 'after_party';
  label: string;
  block_type: ScheduleBlockType;
  start_at: string;
  end_at: string;
  sort_order: number;
  is_public: boolean;
};

export type ScheduleSeedChild = {
  parent_key: 'ceremony' | 'reception';
  label: string;
  block_type: ScheduleBlockType;
  start_at: string;
  end_at: string;
  sort_order: number;
  is_public: boolean;
};

/** Anchor date = events.event_date if set, else 6 months from today as a
 *  reasonable PH-wedding planning runway. The host re-edits these times
 *  as soon as they set their actual date. */
/**
 * Anchor a wall-clock time to the event's date, as a stored schedule time.
 *
 * ── BUILT FROM COMPONENTS, DELIBERATELY ─────────────────────────────────────
 * A stored schedule time is the VENUE'S WALL CLOCK written into a UTC column,
 * so the digits must survive whatever timezone this code happens to run in.
 * The old form — `new Date('2026-11-14')` then `.setHours(6, 30)` then
 * `.toISOString()` — mixes a UTC parse with LOCAL setters. Under UTC it happens
 * to give the right answer, which is why it looked fine for months; run it in
 * New York and every seeded block lands at 11:30Z **on the previous day**.
 *
 * Output is byte-identical under UTC, so nothing about a seeded event changes.
 * What changes is that it is now the same everywhere.
 */
export function anchorIso(eventDate: string | null, hour: number, minute = 0): string {
  const m = eventDate ? /^(\d{4})-(\d{2})-(\d{2})/.exec(eventDate) : null;
  if (m) {
    const [, y, mo, d] = m;
    return `${y}-${mo}-${d}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`;
  }
  // No date yet — a placeholder the host re-times. Take the runtime's calendar
  // day (the only date available) and stamp the wall clock onto it by hand.
  const fallback = new Date();
  fallback.setMonth(fallback.getMonth() + 6);
  const y = fallback.getFullYear();
  const mo = String(fallback.getMonth() + 1).padStart(2, '0');
  const d = String(fallback.getDate()).padStart(2, '0');
  return `${y}-${mo}-${d}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`;
}

/** Build the seed payload · returns top-level rows + a builder fn for
 *  child rows once parent block_ids are known.
 *
 *  `overlay` carries the event's two ceremony columns so the seed can be
 *  OVERLAY-AWARE: the common Tsinoy case is a church/civil *primary* rite plus
 *  `secondary_ceremony_type='chinese'`, which `ceremonyType` (the primary
 *  column alone) can't see. When `isChineseWedding(overlay)` is true the tea
 *  ceremony is guaranteed into the ceremony parts — by running the dedicated
 *  `chinese` spine if Chinese is the primary rite, or by INJECTING a single
 *  Tea-ceremony beat into the primary spine when Chinese is the secondary
 *  overlay (Catholic spine kept intact, tea beat added). Omitting `overlay`
 *  (or passing null) reproduces the pre-overlay behaviour byte-for-byte, so
 *  every non-Chinese seed is unchanged. */
export function buildScheduleSeed(
  ceremonyType: SeedCeremonyType | null,
  eventDate: string | null,
  overlay?: CeremonyOverlayInput | null,
): {
  topLevel: ScheduleSeedTopLevel[];
  buildChildren: (parentIds: {
    ceremony: string;
    reception: string;
  }) => ScheduleSeedChild[];
} {
  const ceremonyStart = anchorIso(eventDate, 14, 0); // 14:00
  const ceremonyEnd = anchorIso(eventDate, 15, 30); // 15:30
  const cocktailsStart = anchorIso(eventDate, 16, 0); // 16:00
  const cocktailsEnd = anchorIso(eventDate, 17, 0); // 17:00
  const receptionStart = anchorIso(eventDate, 17, 0); // 17:00
  const receptionEnd = anchorIso(eventDate, 22, 0); // 22:00
  const afterPartyStart = anchorIso(eventDate, 22, 0); // 22:00
  // Same-day 23:59 cap · host edits to push past midnight if their venue
  // permits. Crossing into next day requires its own date input which
  // the V1 editor handles via the datetime-local field directly.
  const afterPartyEnd = anchorIso(eventDate, 23, 59);

  const danceFree = riteIsDanceFree(overlay ?? { ceremony_type: ceremonyType });
  const spine: ScheduleSeedTopLevel[] = [
    {
      key: 'ceremony',
      label: 'Ceremony',
      block_type: 'ceremony',
      start_at: ceremonyStart,
      end_at: ceremonyEnd,
      sort_order: 100,
      is_public: true,
    },
    {
      key: 'cocktails',
      label: 'Cocktail Hour',
      block_type: 'cocktails',
      start_at: cocktailsStart,
      end_at: cocktailsEnd,
      sort_order: 200,
      is_public: true,
    },
    {
      key: 'reception',
      label: 'Reception',
      block_type: 'reception',
      start_at: receptionStart,
      end_at: receptionEnd,
      sort_order: 300,
      is_public: true,
    },
    {
      key: 'after_party',
      label: 'After Party',
      block_type: 'after_party',
      start_at: afterPartyStart,
      end_at: afterPartyEnd,
      sort_order: 400,
      is_public: true,
    },
  ];
  // A dance-free day has no Cocktail Hour and no After Party at all.
  const topLevel = danceFree ? spine.filter((b) => !DANCE_BLOCK_TYPES.has(b.block_type)) : spine;

  // Base spine = the primary ceremony's parts (catholic default). When Chinese
  // is the PRIMARY rite, `ceremonyType` is already 'chinese' and that spine
  // carries the tea beat, so no injection is needed.
  const baseCeremonyParts =
    // ⚠ NOT `?? CEREMONY_PARTS.catholic` — see NEUTRAL_CEREMONY_PARTS. An
    // unrecognised rite gets a neutral spine, never another faith's liturgy.
    (ceremonyType ? CEREMONY_PARTS[ceremonyType] : undefined) ??
    NEUTRAL_CEREMONY_PARTS;

  // Overlay path: Chinese is the SECONDARY rite on a non-Chinese primary (the
  // common Tsinoy "church + tea ceremony" case). `isChineseWedding` reads BOTH
  // columns, so it fires here where `ceremonyType` (primary only) never would.
  // We keep the primary spine intact and ADD a single Tea-ceremony beat (right
  // after the vows/ring exchange when present, else appended) — never replacing
  // the Catholic/civil/etc. liturgy. `isChineseOverlay` excludes the
  // Chinese-primary case so the tea beat is never double-added to its own spine.
  let ceremonyParts: ReadonlyArray<string> = baseCeremonyParts;
  if (isChineseWedding(overlay) && isChineseOverlay(overlay)) {
    if (!baseCeremonyParts.includes(TEA_CEREMONY_PART)) {
      const vowsIdx = baseCeremonyParts.findIndex((p) =>
        p.startsWith('Vows + ring exchange'),
      );
      const injectAt = vowsIdx >= 0 ? vowsIdx + 1 : baseCeremonyParts.length;
      ceremonyParts = [
        ...baseCeremonyParts.slice(0, injectAt),
        TEA_CEREMONY_PART,
        ...baseCeremonyParts.slice(injectAt),
      ];
    }
  }

  const buildChildren = (_parentIds: {
    ceremony: string;
    reception: string;
  }): ScheduleSeedChild[] => {
    const ceremonyDurationMs = 1.5 * 60 * 60 * 1000; // 90 min
    const ceremonyStepMs = ceremonyDurationMs / ceremonyParts.length;
    const ceremonyChildren: ScheduleSeedChild[] = ceremonyParts.map(
      (label, idx) => {
        const startMs = new Date(ceremonyStart).getTime() + idx * ceremonyStepMs;
        const endMs = startMs + ceremonyStepMs;
        return {
          parent_key: 'ceremony',
          label,
          block_type: 'ceremony',
          start_at: new Date(startMs).toISOString(),
          end_at: new Date(endMs).toISOString(),
          sort_order: (idx + 1) * 10,
          // Sub-blocks default to private (sensitive ritual / family-only
          // details don't leak to the public guest landing page). Host
          // can flip per-part via the editor.
          is_public: false,
        };
      },
    );

    // The quiet, prayer-led spine for EVERY dance-free rite (either column),
    // not INC alone — a Muslim, LDS or SDA couple never gets the Money dance.
    const receptionParts = danceFree ? INC_RECEPTION_PARTS : RECEPTION_PARTS;
    const receptionDurationMs = 5 * 60 * 60 * 1000; // 5 hours
    const receptionStepMs = receptionDurationMs / receptionParts.length;
    const receptionChildren: ScheduleSeedChild[] = receptionParts.map(
      (label, idx) => {
        const startMs = new Date(receptionStart).getTime() + idx * receptionStepMs;
        const endMs = startMs + receptionStepMs;
        return {
          parent_key: 'reception',
          label,
          block_type: 'reception',
          start_at: new Date(startMs).toISOString(),
          end_at: new Date(endMs).toISOString(),
          sort_order: (idx + 1) * 10,
          // Same privacy default as ceremony parts · host edits per-part.
          is_public: false,
        };
      },
    );

    return [...ceremonyChildren, ...receptionChildren];
  };

  return { topLevel, buildChildren };
}

// ───────────────────  the four default chapters (owner 2026-11-03)  ───────────────────
//
// 📖 EVERY NEW EVENT STARTS WITH FOUR CHAPTERS (DECISION_LOG 3 Nov "EVERY EVENT IS BUILT FROM PREBUILT PARTS" + "ALL
// FOUR PREBUILT PARTS ARE DEFAULT PUBLIC CHAPTERS"; approved prototype "Event chapters — 4 Nov 2026", frame 1):
// Prep · Ceremony · Cocktail + Reception · After Party, each PUBLIC, After Party on. The host fills them.
//
// 🔑 EXTENDED FROM `buildScheduleSeed`, NEVER RE-WRITTEN: the Ceremony chapter and its rite-aware parts, the reception
// parts and the dance-free rule are that seed's own output. Only the shape changes — Prep is added before, the cocktail
// hour becomes the first moment of "Cocktail + Reception", and After Party runs "onward" (no end).
// 🕊 A dance-free rite (`riteIsDanceFree`) keeps the shipped rule: no cocktail hour and no After Party, so its third
// chapter is plain "Reception" and there are three chapters, not four (open owner call, flagged on the PR).

export type DefaultChapterKey = 'prep' | 'ceremony' | 'cocktail_reception' | 'after_party';

export type DefaultChapter = {
  key: DefaultChapterKey;
  label: string;
  block_type: ScheduleBlockType;
  start_at: string;
  /** null = "onward" (After Party). */
  end_at: string | null;
  sort_order: number;
  is_public: true;
};

export type DefaultChapterMoment = Omit<ScheduleSeedChild, 'parent_key'> & { parent_key: DefaultChapterKey };

/** The words the four default chapters are called — one list, read by the seed and its guards. */
export const DEFAULT_CHAPTER_LABELS: Readonly<Record<DefaultChapterKey, string>> = {
  prep: 'Prep',
  ceremony: 'Ceremony',
  cocktail_reception: 'Cocktail + Reception',
  after_party: 'After Party',
};

/** ➕ "What" on Add a chapter offers these first (the usual chapters) — the same four names, never a second list. */
export const USUAL_CHAPTER_NAMES: readonly string[] = Object.values(DEFAULT_CHAPTER_LABELS);

/** The approved prototype's hours (frame 1): Prep 7–12 · Ceremony 1:30–3:30 · Cocktail + Reception 5–10 · After Party
 *  10:30 onward. The host re-times every one; these only place them on the day. */
const DEFAULT_CHAPTER_HOURS = {
  prep: [7, 0, 12, 0],
  ceremony: [13, 30, 15, 30],
  cocktail_reception: [17, 0, 22, 0],
  cocktail_hour_end: [18, 0],
  after_party: [22, 30],
} as const;

/** `labels` spread evenly across [startIso, endIso) — the shipped seed's own way of laying out its parts. */
function spreadParts(
  labels: readonly { label: string; block_type: ScheduleBlockType }[],
  startIso: string,
  endIso: string,
  parent_key: DefaultChapterKey,
  firstOrder = 10,
): DefaultChapterMoment[] {
  const from = new Date(startIso).getTime();
  const step = labels.length > 0 ? (new Date(endIso).getTime() - from) / labels.length : 0;
  return labels.map((p, i) => ({
    parent_key,
    label: p.label,
    block_type: p.block_type,
    start_at: new Date(from + i * step).toISOString(),
    end_at: new Date(from + (i + 1) * step).toISOString(),
    sort_order: firstOrder + i * 10,
    is_public: false,
  }));
}

/**
 * The four default chapters on `eventDate` (or, with no date yet, the seed's placeholder day — `anchorIso`; the
 * database moves them onto the real day the moment an exact date is set, migration 20271306532960).
 */
export function buildDefaultChapters(
  ceremonyType: SeedCeremonyType | null,
  eventDate: string | null,
  overlay?: CeremonyOverlayInput | null,
): { chapters: DefaultChapter[]; moments: DefaultChapterMoment[] } {
  const seed = buildScheduleSeed(ceremonyType, eventDate, overlay);
  const danceFree = riteIsDanceFree(overlay ?? { ceremony_type: ceremonyType });
  const cocktails = seed.topLevel.some((b) => b.key === 'cocktails');
  const afterParty = seed.topLevel.some((b) => b.key === 'after_party') && !danceFree;
  const H = DEFAULT_CHAPTER_HOURS;
  const at = (h: number, m: number) => anchorIso(eventDate, h, m);

  const chapters: DefaultChapter[] = [
    { key: 'prep', label: DEFAULT_CHAPTER_LABELS.prep, block_type: 'pre_ceremony', start_at: at(H.prep[0], H.prep[1]), end_at: at(H.prep[2], H.prep[3]), sort_order: 50, is_public: true },
    { key: 'ceremony', label: DEFAULT_CHAPTER_LABELS.ceremony, block_type: 'ceremony', start_at: at(H.ceremony[0], H.ceremony[1]), end_at: at(H.ceremony[2], H.ceremony[3]), sort_order: 100, is_public: true },
    {
      key: 'cocktail_reception',
      label: cocktails ? DEFAULT_CHAPTER_LABELS.cocktail_reception : 'Reception',
      block_type: 'reception',
      start_at: at(H.cocktail_reception[0], H.cocktail_reception[1]),
      end_at: at(H.cocktail_reception[2], H.cocktail_reception[3]),
      sort_order: 300,
      is_public: true,
    },
  ];
  if (afterParty) {
    chapters.push({ key: 'after_party', label: DEFAULT_CHAPTER_LABELS.after_party, block_type: 'after_party', start_at: at(H.after_party[0], H.after_party[1]), end_at: null, sort_order: 400, is_public: true });
  }

  // The parts are the shipped seed's (rite-aware, dance-free aware) — only laid out again on these hours.
  const parts = seed.buildChildren({ ceremony: '', reception: '' });
  const ceremonyParts = parts.filter((p) => p.parent_key === 'ceremony');
  const receptionParts = parts.filter((p) => p.parent_key === 'reception');
  const [cer, rec] = [chapters[1]!, chapters[2]!];
  const receptionFrom = cocktails ? at(H.cocktail_hour_end[0], H.cocktail_hour_end[1]) : rec.start_at;
  const moments: DefaultChapterMoment[] = [
    ...spreadParts(ceremonyParts, cer.start_at, cer.end_at!, 'ceremony'),
    // The cocktail hour is the first moment of its chapter — private, like every seeded part.
    ...(cocktails ? spreadParts([{ label: 'Cocktail hour', block_type: 'cocktails' }], rec.start_at, receptionFrom, 'cocktail_reception', 5) : []),
    ...spreadParts(receptionParts, receptionFrom, rec.end_at!, 'cocktail_reception'),
  ];
  return { chapters, moments };
}

/** The tip a new event's Schedule opens with (prototype frame 1) — while its chapters are still the defaults, unfilled. */
export const DEFAULT_CHAPTERS_TELL = "Your event starts with four chapters. Fill each one, or swipe one left if you don't have it.";
export const DEFAULT_CHAPTERS_TIP =
  'Every event starts from prebuilt chapters. Guests see only the chapters they are part of. A chapter you delete leaves the invitation and every booked supplier’s parts; Undo brings it back.';

/** True while every chapter still carries a default name and none has a venue yet — the host has not filled them. */
export function defaultChaptersUnfilled(chapters: readonly { label: string; location: string | null }[]): boolean {
  const names = new Set<string>([...Object.values(DEFAULT_CHAPTER_LABELS), 'Reception']);
  return chapters.length > 0 && chapters.every((c) => names.has(c.label) && !c.location);
}

// ── Overview schedule preview selection ──────────────────────────────────────
// Pure block-selection for the Overview's Schedule section (owner directive
// 2026-07-09: "add schedule there"). Lives here — not in the component — so the
// `tsx --test "lib/**/*.test.ts"` runner covers it. See schedule.test.ts.

const SCHEDULE_PREVIEW_LIMIT = 4;

export type SchedulePreviewSelection = {
  /** Up to SCHEDULE_PREVIEW_LIMIT top-level blocks to render. */
  display: ScheduleBlockRow[];
  /** Top-level blocks not shown in `display` (drives the "N more" footer). */
  moreCount: number;
  /** True when the event has no top-level schedule blocks at all. */
  isEmpty: boolean;
  /** Every part has run on the event day: the chapters are the record of the day, none of them is "next". */
  allDone: boolean;
};

/**
 * Top-level blocks only (nested children would clutter a short preview);
 * prefer blocks still ahead of `now`, but fall back to the earliest blocks when
 * the whole program is already past so the card never reads empty while data
 * exists. Preserves the caller's ordering (fetchScheduleBlocks orders by
 * start_at then sort_order).
 *
 * ▶ `stillToRun` (`chaptersStillToRun`, lib/run-of-show.ts) — on the event day, once a part was started: the chapters
 * that run or are still to come, whatever the clock says. Null or absent = the clock decides.
 */
export function selectSchedulePreviewBlocks(
  blocks: ScheduleBlockRow[],
  now: Date,
  stillToRun: ReadonlySet<string> | null = null,
): SchedulePreviewSelection {
  const topLevel = blocks.filter((b) => b.parent_block_id === null);
  // ⏰ A Time-TBA chapter is NEVER RANKED BY TIME: its stored 00:00 is a placeholder for its day, so comparing it with
  // "now" would drop it on the day itself and sort it first before. It is listed after the timed chapters, as "Time TBA".
  const timed = topLevel.filter((b) => !isTimeTba(b));
  const tba = topLevel.filter((b) => isTimeTba(b));
  // The VENUE's clock. `start_at` is the venue's wall clock stored in a UTC
  // column, so `now.getTime()` — a real instant — is not comparable with it and
  // was out by the venue's UTC offset. On a Manila wedding day that is eight
  // hours: the preview kept offering moments that had already happened.
  const nowMs = venueNowMs(DEFAULT_EVENT_TZ, now);
  const upcoming = timed.filter(
    (b) => (stillToRun ? stillToRun.has(b.block_id) : new Date(b.start_at).getTime() >= nowMs),
  );
  const source = [...(upcoming.length > 0 ? upcoming : timed), ...tba];
  const display = source.slice(0, SCHEDULE_PREVIEW_LIMIT);
  return {
    display,
    moreCount: Math.max(0, topLevel.length - display.length),
    isEmpty: topLevel.length === 0,
    allDone: stillToRun !== null && timed.length > 0 && upcoming.length === 0,
  };
}

/**
 * A schedule time rendered EXACTLY AS THE COUPLE WROTE IT — "Sat, Dec 12, 2:00 PM".
 *
 * ── WHY `timeZone: 'UTC'` IS THE CORRECT OPTION HERE, NOT A BUG ─────────────
 * `start_at` holds the venue's WALL CLOCK inside a UTC column, so its digits
 * ARE the answer. Forcing UTC is what makes them come back out unchanged.
 *
 * This used to omit the option, which meant "the reader's timezone". Everyone
 * standing at the wedding — the couple, the coordinator, every guest with a
 * Manila phone — was shown 10:00 PM for a 2 PM ceremony. It read correctly only
 * to a reader sitting in UTC, which is nobody, except CI. That is why 27 call
 * sites carried this for months without a complaint reaching a test.
 *
 * If you want "what time is that for ME", that is a different question with a
 * different answer: `formatViewerTime`, which lifts the wall clock through the
 * event's timezone first and labels itself "your time".
 */
export function formatBlockTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${wallDayWords(d)}, ${wallClockWords(d)}`;
}

/*
 * 🌐 NO LOCALE EITHER (live fault, 22–23 Nov: React #418 — a hydration TEXT mismatch — on the public Event Hub
 * `/[slug]`). `toLocaleString(undefined, …)` pinned the zone but not the LANGUAGE: `undefined` is the machine's own.
 * The server wrote "2:00 PM"; a guest's phone set to English (UK) — or any language with a 24-hour clock — wrote
 * "14:00" for the same block while the schedule widget hydrated, and React threw. The words are spelled here, from the
 * UTC components, the way the hero's own time already is (`hubTimeDefaultWords`, lib/hub-date-formats.ts): the same
 * bytes on the server, on every phone and in CI. Guard: `lib/a-schedule-time-reads-the-same-everywhere.test.ts`.
 */
const WALL_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WALL_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "2:00 PM" — the stored wall clock, read with UTC getters. */
function wallClockWords(d: Date): string {
  const h = d.getUTCHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Sat, Dec 12" — the stored wall-clock day, read with UTC getters. */
function wallDayWords(d: Date): string {
  return `${WALL_DAYS[d.getUTCDay()]}, ${WALL_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** The same wall-clock rule as `formatBlockTime`, for a start–end pair.
 *  The same-day test reads UTC components too: local getters would roll a late
 *  reception into "tomorrow" for a reader east of the venue. */
export function formatBlockTimeRange(startIso: string, endIso: string | null): string {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return '';
  const startStr = wallClockWords(start);
  if (!endIso) return startStr;
  const end = new Date(endIso);
  if (Number.isNaN(end.getTime())) return startStr;
  const sameDay =
    start.getUTCFullYear() === end.getUTCFullYear() &&
    start.getUTCMonth() === end.getUTCMonth() &&
    start.getUTCDate() === end.getUTCDate();
  return sameDay ? `${startStr} – ${wallClockWords(end)}` : `${startStr} → ${wallDayWords(end)}, ${wallClockWords(end)}`;
}

// ── Viewer-local time (mirror of ~/Setnayan-Native/src/lib/timezone.ts) ────────
// Schedule times are stored as the naive event-local wall-clock at UTC
// (`…T14:00:00Z` = 2 PM at the venue). To show a viewer their OWN local time we
// reinterpret that wall-clock through the EVENT's timezone → true instant, then
// render it in the viewer's (browser) timezone. Client-safe: Intl only, no dep.
// The event timezone string comes from the venue coords (see
// lib/event-timezone.server.ts) — derived server-side, passed down as a prop.

/** Fallback when an event has no venue coordinates — most weddings are in PH. */
export const DEFAULT_EVENT_TZ = 'Asia/Manila';

function partsAsUTC(instantMs: number, tz: string): number {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(new Date(instantMs))) p[part.type] = part.value;
  let h = parseInt(p.hour!, 10);
  if (h === 24) h = 0;
  return Date.UTC(+p.year!, +p.month! - 1, +p.day!, h, +p.minute!, +p.second!);
}

/** Wall-clock (y, monthIndex, d, h, mi) in IANA `tz` → its true UTC instant (ms),
 *  or null if Intl/tz math is unavailable. */
export function wallClockToInstant(
  y: number,
  monthIndex: number,
  d: number,
  h: number,
  mi: number,
  tz: string,
): number | null {
  try {
    const asUTC = Date.UTC(y, monthIndex, d, h, mi);
    return asUTC + (asUTC - partsAsUTC(asUTC, tz));
  } catch {
    return null;
  }
}

/**
 * The venue's CURRENT wall clock, expressed the same way schedule times are
 * stored — so it can be compared against them directly.
 *
 * ── WHY A SECOND KIND OF "NOW" IS NEEDED ────────────────────────────────────
 * `event_schedule_blocks.start_at` holds the venue's wall clock in a UTC
 * column: a 2 PM ceremony is `14:00Z`. Every day-of surface then asked
 * "which moment are we in?" by comparing those values against `Date.now()` —
 * a real instant. The two are not the same kind of number, and the gap between
 * them is the venue's UTC offset.
 *
 * On a Manila wedding day that is eight hours. At 2 PM, as the couple walked
 * down the aisle, their own dashboard read the schedule as if it were 6 AM and
 * cheerfully announced hair and make-up as the next thing happening.
 *
 * There are two honest ways to fix a comparison like that: lift every stored
 * time into a real instant, or bring `now` down into the stored space. This is
 * the second, and for the day-of surfaces it is the smaller and safer one —
 * every existing comparison, sort and countdown keeps working unchanged, with
 * one value swapped at the top.
 *
 * Falls back to the true instant if Intl cannot read the zone, which is the
 * pre-existing behaviour rather than a crash.
 */
export function venueNowMs(tz: string = DEFAULT_EVENT_TZ, now: Date = new Date()): number {
  try {
    return partsAsUTC(now.getTime(), tz);
  } catch {
    return now.getTime();
  }
}

/**
 * A `<input type="datetime-local">` value → the true instant it names AT THE
 * VENUE, as an ISO string. Returns null if it cannot be read.
 *
 * ── WHY THIS EXISTS ─────────────────────────────────────────────────────────
 * A bare `datetime-local` value carries NO offset: the browser hands over
 * "2026-12-18T14:00" and nothing else. `new Date(that)` reads it in the
 * RUNTIME's timezone — and server actions run in UTC. So a couple booking a
 * 2 PM site visit had 2 PM UTC written down, and every screen that formats it
 * for Manila showed the vendor **10 PM**. Nothing errored; the appointment
 * simply appeared at the wrong time to both parties.
 *
 * Two forms already dodged this by hand-appending `+08:00` to the value. That
 * works until someone adds a third form and forgets — which is exactly what
 * happened. Doing the conversion HERE, at the sink, means a plain
 * `datetime-local` input is safe by default.
 *
 * A value that already carries an offset or a `Z` is passed straight through:
 * it is already a real instant and must not be reinterpreted.
 */
export function datetimeLocalToIso(
  raw: string | null | undefined,
  tz: string = DEFAULT_EVENT_TZ,
): string | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim();
  if (v.length === 0) return null;

  const bare = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/.exec(v);
  if (bare) {
    const [, y, mo, d, h, mi] = bare;
    const ms = wallClockToInstant(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), tz);
    return ms === null ? null : new Date(ms).toISOString();
  }

  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** A stored block time rendered in the VIEWER's (browser) local time ("5:00 AM"),
 *  or null if it can't be converted (callers then fall back to event-local). */
export function formatViewerTime(iso: string | null, eventTz: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const instant = wallClockToInstant(
    d.getUTCFullYear(),
    d.getUTCMonth(),
    d.getUTCDate(),
    d.getUTCHours(),
    d.getUTCMinutes(),
    eventTz,
  );
  if (instant == null) return null;
  return new Date(instant).toLocaleString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/**
 * Does the VIEWER's clock read the same as the venue's right now? (guest text
 * audit 2026-09-30: "YOUR TIME" sat under every row of a Manila wedding read in
 * Manila — a label that tells a guest nothing but asks them to wonder.) Compared
 * by OFFSET, not by zone name: Asia/Singapore and Asia/Manila read one clock.
 * Unknown (no Intl) → true, so nothing extra is said.
 */
export function viewerSharesEventClock(eventTz: string, atMs: number = Date.now()): boolean {
  try {
    const viewerOffset = -new Date(atMs).getTimezoneOffset() * 60_000;
    const eventOffset = partsAsUTC(atMs, eventTz) - Math.floor(atMs / 1000) * 1000;
    return Math.abs(viewerOffset - eventOffset) < 60_000;
  } catch {
    return true;
  }
}

/**
 * Is `atMs` on the event's own calendar day, in the VENUE's clock? `firstStartIso`
 * is a stored block time (the venue's wall clock at UTC). "Up next" only means
 * something on the day — weeks before, the first moment is not "next".
 */
export function isOnEventDay(firstStartIso: string, eventTz: string, atMs: number = Date.now()): boolean {
  const d = new Date(firstStartIso);
  if (Number.isNaN(d.getTime())) return false;
  const eventDay = firstStartIso.slice(0, 10);
  try {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: eventTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(atMs));
    return today === eventDay;
  } catch {
    return false;
  }
}

/**
 * The small kicker above a moment's title — its type — or null when it would
 * say nothing: the raw "Custom" type, or a type that repeats the title
 * ("CEREMONY" over "Ceremony").
 */
export function scheduleKickerFor(
  type: ScheduleBlockType,
  title: string,
  eventType: string | null | undefined,
): string | null {
  if (type === 'custom') return null;
  const kicker = scheduleBlockLabelFor(type, eventType);
  if (kicker.trim().toLowerCase() === (title ?? '').trim().toLowerCase()) return null;
  return kicker;
}

/** "5:00 AM" or "5:00 AM – 6:30 AM" in the viewer's local time. */
export function formatViewerTimeRange(
  startIso: string,
  endIso: string | null,
  eventTz: string,
): string | null {
  const start = formatViewerTime(startIso, eventTz);
  if (!start) return null;
  if (!endIso) return start;
  const end = formatViewerTime(endIso, eventTz);
  return end ? `${start} – ${end}` : start;
}

/**
 * 🌏 THE GUEST ABROAD'S SECOND LINE (owner 2026-12-03: "name it to the time zone"). A guest in California read the
 * Event Hub's "Ceremony · 10:30 PM" as the venue's time — the list had quietly switched to their phone's clock, and
 * one grey line said so without naming either zone or the change of day. Now the VENUE's time stays the time (it is
 * when the event happens), and this is the small line under it: "10:30 PM your time · the day before".
 * Null when the time cannot be lifted (the venue's time then stands alone, as before).
 */
export function viewerTimeLine(startIso: string, endIso: string | null, eventTz: string): string | null {
  const range = formatViewerTimeRange(startIso, endIso, eventTz);
  if (!range) return null;
  const shift = viewerDayShift(startIso, eventTz);
  const day = shift === -1 ? ' · the day before' : shift === 1 ? ' · the next day' : shift !== 0 && shift != null ? ` · ${viewerDayName(startIso, eventTz)}` : '';
  return `${range} your time${day}`;
}

/** The venue's calendar day of a stored time, against the viewer's calendar day of the same moment: −1 · 0 · +1. */
export function viewerDayShift(iso: string, eventTz: string): number | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const instant = wallClockToInstant(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), eventTz);
  if (instant == null) return null;
  const v = new Date(instant);
  const venueDay = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const viewerDay = Date.UTC(v.getFullYear(), v.getMonth(), v.getDate());
  return Math.round((viewerDay - venueDay) / 86_400_000);
}

function viewerDayName(iso: string, eventTz: string): string {
  const d = new Date(iso);
  const instant = wallClockToInstant(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), eventTz);
  return instant == null ? '' : new Date(instant).toLocaleDateString(undefined, { weekday: 'short' });
}

/**
 * A zone's name as a person reads it — "Philippine Standard Time", "Pacific Time". `tz` null → the viewer's own
 * zone. Falls back to the zone's id ("Asia/Manila") when this browser cannot name it.
 */
export function zoneName(tz: string | null, atMs: number = Date.now()): string {
  try {
    const opts: Intl.DateTimeFormatOptions = { timeZoneName: 'longGeneric', ...(tz ? { timeZone: tz } : {}) };
    const name = new Intl.DateTimeFormat('en-US', opts).formatToParts(atMs).find((p) => p.type === 'timeZoneName')?.value;
    if (name) return name;
  } catch {
    /* an unknown zone falls through to its id */
  }
  return tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'your time zone';
}
