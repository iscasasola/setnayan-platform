/**
 * apps/web/lib/stage-scenes.ts
 *
 * 🗂 EACH STAGE DOES ONE JOB — which scenes a stage draws, and in what order.
 *
 * DECISION_LOG 2026-09-27, "EACH STAGE DOES ONE JOB". The controller measured
 * the live Maker: Save the Date, Invitation and On the Day drew the SAME scenes
 * in the SAME order (Countdown → Dress code → Two ways → Photo moments →
 * Entourage), the stage-specific ones (message, Love Story, when & where,
 * schedule, venue) sat in "Not shown", On the Day had a countdown and no
 * schedule, and Post Event had a dress code. Owner, verbatim: *"save the date
 * can have a gallery of the photos, or save the date video. Invitation is home,
 * details, story, RSVP then Me replaces it once answered? On the day. seams to
 * be missing a lot of details and menus on the guest bar."*
 *
 * | Stage         | Its job         | The scenes it draws (after the names & date)          |
 * |---------------|-----------------|-------------------------------------------------------|
 * | Save the Date | hold the date   | a gallery of their photos (when there is no film) ·   |
 * |               |                 | countdown · Love Story teaser (only if written)       |
 * | Invitation    | get the reply   | countdown · message · Love Story · when & where       |
 * |               |                 | (details · schedule · venue) · dress code ·           |
 * |               |                 | what to bring                                         |
 * | On the Day    | be here now     | full schedule · venue map · camera tips (Papic)       |
 * | Post Event    | keep the story  | unchanged, minus the dress code and the countdown     |
 *
 * The film on the Save the Date carries its own gallery and "Add to calendar"
 * (`SaveTheDateView`), so the photo gallery SCENE draws there only when no
 * film does (`resolveSiteBodyPlan`). The always-on parts (names & date, the
 * personal greeting, the pass, the RSVP) and the fixed sections (the entourage,
 * the story) are placed by the page itself; see `STAGE_FIXED`.
 *
 * 🔑 THE ONE SOURCE. `WIDGET_PHASES` (which stage a scene belongs to) is
 * DERIVED from this table in `lib/invitation-widgets.ts`, and the page plan
 * orders every stage by it — on both paths, open browsing included. The page,
 * its Event Bar and the Maker's navigator all read the same answer, so a stage
 * cannot draw one list while the Maker lists another.
 *
 * 🧾 "TWO WAYS TO CELEBRATE" (`tier_comparison`) IS ON NO STAGE — the owner's
 * ruling, Post Event included.
 *
 * The couple's own scenes (`custom_1`…`custom_6`) are not in the table: they
 * stay on every stage, after the stage's own scenes, in the couple's order.
 *
 * ↕ THE TABLE IS THE DEFAULT, NOT A LOCK (owner 2026-09-27, "EVERY SCENE DRAGS
 * WITHIN ITS STAGE (ORDER SAVED PER STAGE)"). Every scene — built-in included —
 * drags within its stage, and the couple's order is kept PER STAGE on each
 * section's own row: `config_json.stage_order[stage]`, beside its canvas, in the
 * draft first and live at Apply (`lib/hub-draft.ts`). A stage nobody has dragged
 * reads this table's order; a scene with no saved place (one added later) goes
 * after the placed ones.
 *
 * 👁 SHOWN OR HIDDEN, PER STAGE (owner 2026-10-10, DECISION_LOG "WHAT GUESTS SEE":
 * *"give them freedom to pick what they want to add. but have our recommendation
 * as the checked one"*). Beside its place, a section's row may carry
 * `config_json.stage_show[stage]`: `false` = the couple hid it on that stage,
 * `true` = the couple shows it on that stage — over the event-wide eye, and on a
 * stage this table would leave it out of. No entry for a stage = this table and
 * the event-wide eye decide, exactly as before. The table is now OUR PICK, not a
 * limit. Stored and read here; WHAT it decides is one function,
 * `sceneOnStage` in `lib/what-guests-see.ts`.
 *
 * 🎞 SAVE THE DATE: FILM OR PHOTOS (same ruling). The couple picks which one
 * leads: `config_json.std_lead` on the gallery's own row (`our_photos`),
 * 'film' | 'photos'. Unset → the film where this kind of event has one,
 * otherwise the photos (`stdShows`).
 *
 * Pure. No I/O.
 */
import type { LifecyclePhase, WidgetType } from './invitation-widgets';

/** The `config_json` key holding a section's place on each stage. */
export const STAGE_ORDER_KEY = 'stage_order';
/** The `config_json` key (on the `our_photos` row) holding the Save the Date's pick. */
export const STD_LEAD_KEY = 'std_lead';
export type StdLead = 'film' | 'photos';

const STAGES: readonly LifecyclePhase[] = ['save_the_date', 'rsvp', 'event', 'editorial'];
const isPlain = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isPlace = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 10_000;

/**
 * A section's saved places, one per stage — only well-formed ones. `null` for a
 * stage is kept (it means "back to the stage's default", e.g. a Reset) so a
 * draft can carry it to Apply; `stagePlace` reads it as "no place".
 */
export function sanitizeStageOrder(raw: unknown): Partial<Record<LifecyclePhase, number | null>> | null {
  if (!isPlain(raw)) return null;
  const out: Partial<Record<LifecyclePhase, number | null>> = {};
  for (const st of STAGES) {
    if (!(st in raw)) continue;
    const v = raw[st];
    if (v === null) out[st] = null;
    else if (isPlace(v)) out[st] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Where this row sits on `stage`, as the couple dragged it — or null (the default). */
export function stagePlace(config: unknown, stage: LifecyclePhase): number | null {
  if (!isPlain(config)) return null;
  const v = sanitizeStageOrder(config[STAGE_ORDER_KEY])?.[stage];
  return typeof v === 'number' ? v : null;
}

/** `config_json` with these stage places merged in (null removes one); every sibling key kept. */
export function configWithStageOrder(
  config: unknown,
  places: Partial<Record<LifecyclePhase, number | null>>,
): Record<string, unknown> {
  const base = isPlain(config) ? { ...config } : {};
  const now = sanitizeStageOrder(base[STAGE_ORDER_KEY]) ?? {};
  const merged: Record<string, number> = {};
  for (const st of STAGES) {
    const v = st in places ? places[st] : now[st];
    if (typeof v === 'number') merged[st] = v;
  }
  if (Object.keys(merged).length > 0) base[STAGE_ORDER_KEY] = merged;
  else delete base[STAGE_ORDER_KEY];
  return base;
}

/** The `config_json` key holding the couple's per-stage shown / hidden choice. */
export const STAGE_SHOW_KEY = 'stage_show';

/**
 * A section's per-stage choices — only well-formed ones (`true` / `false`).
 * `null` for a stage is kept (it means "back to our pick for this stage") so a
 * draft can carry it to Apply; `stageShown` reads it as "no choice".
 */
export function sanitizeStageShow(raw: unknown): Partial<Record<LifecyclePhase, boolean | null>> | null {
  if (!isPlain(raw)) return null;
  const out: Partial<Record<LifecyclePhase, boolean | null>> = {};
  for (const st of STAGES) {
    if (!(st in raw)) continue;
    const v = raw[st];
    if (v === null || typeof v === 'boolean') out[st] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** The couple's choice for this row on `stage`: `true` shown, `false` hidden, `null` none (our pick decides). */
export function stageShown(config: unknown, stage: LifecyclePhase): boolean | null {
  if (!isPlain(config)) return null;
  const v = sanitizeStageShow(config[STAGE_SHOW_KEY])?.[stage];
  return typeof v === 'boolean' ? v : null;
}

/** `config_json` with these per-stage choices merged in (null removes one); every sibling key kept. */
export function configWithStageShow(
  config: unknown,
  shows: Partial<Record<LifecyclePhase, boolean | null>>,
): Record<string, unknown> {
  const base = isPlain(config) ? { ...config } : {};
  const now = sanitizeStageShow(base[STAGE_SHOW_KEY]) ?? {};
  const merged: Record<string, boolean> = {};
  for (const st of STAGES) {
    const v = st in shows ? shows[st] : now[st];
    if (typeof v === 'boolean') merged[st] = v;
  }
  if (Object.keys(merged).length > 0) base[STAGE_SHOW_KEY] = merged;
  else delete base[STAGE_SHOW_KEY];
  return base;
}

/**
 * 👁 THE PARTS THAT ARE NOT SCENES — shown or hidden PER STAGE too (owner 2026-10-10/11, "WHAT GUESTS SEE", pass 2:
 * *"this was already always supposed to be built"*). E-Gifts, the Entourage, the reply card, the guest's seat, their
 * Digital pass, Announcements, Live, the Camera and Photos of you have no `invitation_widgets` row of their own, so
 * their per-stage choices live together in ONE place: `config_json.part_show` on the HERO row — the row that already
 * carries what is true of the whole page (the Main background, the music button). Per part it is the very shape of
 * `stage_show`: `false` hidden on that stage · `true` shown there · no entry = our pick decides.
 * WHAT it decides: `partOnStage` in `lib/what-guests-see.ts`.
 */
export const PART_SHOW_KEY = 'part_show';
/* 🍽 `menu` — the couple's print menu read on the guest page on The Day (day template, owner 8 Dec 2026, PLAN §5.2). */
export const FIXED_PARTS = ['gifts', 'entourage', 'reply', 'seat', 'pass', 'announce', 'live', 'camera', 'photosofyou', 'menu'] as const;
export type FixedPart = (typeof FIXED_PARTS)[number];
export type PartShow = Partial<Record<FixedPart, Partial<Record<LifecyclePhase, boolean | null>>>>;

/** The parts' per-stage choices — only real parts, real stages and real choices (`null` kept: "back to our pick"). */
export function sanitizePartShow(raw: unknown): PartShow | null {
  if (!isPlain(raw)) return null;
  const out: PartShow = {};
  for (const part of FIXED_PARTS) {
    const shows = sanitizeStageShow(raw[part]);
    if (shows) out[part] = shows;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** The couple's choice for a part on `stage`, read off the hero row's `config_json`: `true` · `false` · `null` (none). */
export function partShown(config: unknown, part: FixedPart, stage: LifecyclePhase): boolean | null {
  if (!isPlain(config)) return null;
  const v = sanitizePartShow(config[PART_SHOW_KEY])?.[part]?.[stage];
  return typeof v === 'boolean' ? v : null;
}

/** `config_json` with these parts' choices merged in, part by part and stage by stage (null removes one); every sibling key kept. */
export function configWithPartShow(config: unknown, shows: PartShow): Record<string, unknown> {
  const base = isPlain(config) ? { ...config } : {};
  const now = isPlain(base[PART_SHOW_KEY]) ? base[PART_SHOW_KEY] : {};
  const merged: Record<string, Record<string, boolean>> = {};
  for (const part of FIXED_PARTS) {
    const one = configWithStageShow({ [STAGE_SHOW_KEY]: now[part] }, shows[part] ?? {})[STAGE_SHOW_KEY];
    if (isPlain(one)) merged[part] = one as Record<string, boolean>;
  }
  if (Object.keys(merged).length > 0) base[PART_SHOW_KEY] = merged;
  else delete base[PART_SHOW_KEY];
  return base;
}

export function sanitizeStdLead(raw: unknown): StdLead | null {
  return raw === 'film' || raw === 'photos' ? raw : null;
}

/** The couple's stored pick, read off the `our_photos` row. Null = never chosen. */
export function storedStdLead(rows: readonly { widget_type: string; config_json?: unknown }[]): StdLead | null {
  const row = rows.find((r) => r.widget_type === 'our_photos');
  return row && isPlain(row.config_json) ? sanitizeStdLead(row.config_json[STD_LEAD_KEY]) : null;
}

/**
 * What the Save the Date leads with. A type with no film (the film is
 * wedding-signature) always shows the photos; otherwise the couple's pick, and
 * the film when they have not picked.
 */
export function stdShows(stored: StdLead | null, mayShowFilm: boolean): StdLead {
  if (!mayShowFilm) return 'photos';
  return stored ?? 'film';
}

/** `config_json` with the pick set (null = back to the default); every sibling key kept. */
export function configWithStdLead(config: unknown, lead: StdLead | null): Record<string, unknown> {
  const base = isPlain(config) ? { ...config } : {};
  if (lead === null) delete base[STD_LEAD_KEY];
  else base[STD_LEAD_KEY] = lead;
  return base;
}

/** The hideable scenes each stage draws, IN ORDER. */
export const STAGE_SCENES: Readonly<Record<LifecyclePhase, readonly WidgetType[]>> = {
  save_the_date: ['our_photos', 'countdown', 'our_love_story'],
  rsvp: [
    'countdown',
    'special_message',
    'our_love_story',
    'event_details',
    'schedule',
    'venue_map',
    'dress_code',
    'what_to_bring',
  ],
  event: ['schedule', 'venue_map', 'photo_moments', 'your_photos'],
  // Post Event is the owner's "okay for now" — its scenes as they were, minus
  // the dress code, the countdown and "Two ways to celebrate".
  editorial: ['our_love_story', 'our_photos', 'special_message', 'your_photos'],
};

/**
 * ⏱ THE PARTS THE CLOCK OPENS AND CLOSES — the other half of the part-by-stage table (owner ruling, 10 Nov 2026:
 * "every part must follow ONE clock"). `STAGE_SCENES` above says which SCENES a stage draws; this says which LIVE
 * PARTS a stage opens. A part is open exactly while the date's stage (`eventClock(…).automatic`, lib/event-clock.ts)
 * is one of its stages — `clockPartOpen` reads it, and every reader of these parts asks there:
 *
 *   · The Day (06:00 on the day → 06:00 the morning after the last day, by default): the day's Hub (`/[slug]/hub`),
 *     the Live tab, the seat finder (the couple's early-seats switch, `event_floor_plan.published_at`, still opens
 *     it sooner), song requests, the live wall, check-in and the supplier's "today" desk.
 *   · Memories: The Day and Post Event — and sooner the moment Papic opens (ruling 6, the reader adds that).
 *   · The couple's ONE Post Event card — everyone's photos (`pool_gallery_open`) and the recap, both still the
 *     couple's tap (ruling 4); the clock only says when the card is due.
 */
export const CLOCK_PARTS = [
  'hub',
  'live_tab',
  'seats',
  'song_requests',
  'live_wall',
  'check_in',
  'supplier_today',
  'memories',
  'post_event_card',
] as const;
export type ClockPart = (typeof CLOCK_PARTS)[number];

const THE_DAY_PARTS: readonly ClockPart[] = [
  'hub',
  'live_tab',
  'seats',
  'song_requests',
  'live_wall',
  'check_in',
  'supplier_today',
  'memories',
];

export const STAGE_CLOCK_PARTS: Readonly<Record<LifecyclePhase, readonly ClockPart[]>> = {
  save_the_date: [],
  rsvp: [],
  event: THE_DAY_PARTS,
  editorial: ['memories', 'post_event_card'],
};

/** Every stage a live part is open on. */
export function stagesOfClockPart(part: ClockPart): LifecyclePhase[] {
  return (Object.keys(STAGE_CLOCK_PARTS) as LifecyclePhase[]).filter((s) => STAGE_CLOCK_PARTS[s].includes(part));
}

/** The fixed sections, by the stages that draw them. */
export const STAGE_FIXED: Readonly<Record<'entourage', readonly LifecyclePhase[]>> = {
  // The Save the Date only holds the date — no entourage there.
  entourage: ['rsvp', 'event', 'editorial'],
};

/** Every stage a hideable scene belongs to — what `WIDGET_PHASES` is derived from. */
export function stagesOfScene(type: WidgetType): LifecyclePhase[] {
  return (Object.keys(STAGE_SCENES) as LifecyclePhase[]).filter((s) => STAGE_SCENES[s].includes(type));
}

/** Is this type named by SOME stage's list? (The couple's own scenes and "Two ways to celebrate" are not.) */
function isSceneOfSomeStage(type: string): boolean {
  return (Object.values(STAGE_SCENES) as ReadonlyArray<readonly string[]>).some((list) => list.includes(type));
}

/**
 * A stage's scenes in the stage's order. The couple's order first: every scene
 * they placed on this stage, by its place. Then the stage's DEFAULT for the
 * rest — scenes the table names in the table's order, then anything else (the
 * couple's own scenes) by `display_order`. Nothing is dropped here —
 * membership is the phase fence's job.
 *
 * 👁 A scene the couple ADDED to this stage (`stage_show[stage] = true` on a
 * scene of another stage's list) goes LAST by default: after the stage's own
 * scenes and after the couple's own. Once dragged it sits at its place.
 */
export function inStageOrder<T extends { widget_type: string; display_order: number; config_json?: unknown }>(
  rows: readonly T[],
  stage: LifecyclePhase,
): T[] {
  const order = STAGE_SCENES[stage] as readonly string[];
  const rank = (t: string) => {
    const i = order.indexOf(t);
    if (i >= 0) return i;
    return order.length + (isSceneOfSomeStage(t) ? 1 : 0);
  };
  const byDefault = (a: T, b: T) => rank(a.widget_type) - rank(b.widget_type) || a.display_order - b.display_order;
  return [...rows].sort((a, b) => {
    const pa = stagePlace(a.config_json, stage);
    const pb = stagePlace(b.config_json, stage);
    if (pa !== null && pb !== null) return pa - pb || byDefault(a, b);
    if (pa !== null) return -1;
    if (pb !== null) return 1;
    return byDefault(a, b);
  });
}

/**
 * EVERY row that belongs to `stage` (hidden and guest-only ones included), in
 * the stage's order — the list a move swaps in, so a drag past a hidden or
 * guest-only scene is counted right. The navigator's scenes are a subsequence
 * of it by construction (same order; membership is `inStage`, the phase fence).
 *
 * 👁 A scene the couple added to this stage (`stage_show[stage] = true`) is on
 * the stage too, so it has a place to be dragged from and to.
 */
export function stageRowOrder<
  T extends { widget_type: string; display_order: number; is_always_on: boolean; config_json?: unknown },
>(rows: readonly T[], stage: LifecyclePhase, inStage: (type: string, stage: LifecyclePhase) => boolean): T[] {
  return inStageOrder(
    rows.filter(
      (r) =>
        !r.is_always_on &&
        (inStage(r.widget_type, stage) || (isSceneOfSomeStage(r.widget_type) && stageShown(r.config_json, stage) === true)),
    ),
    stage,
  );
}

/**
 * One move within a stage: `id` swaps with its neighbour in `ordered`, and
 * EVERY scene on the stage gets its place (0, 1, 2 …) — so the stage's whole
 * order is saved, not just the pair, and nothing ties with the default. Null
 * at an edge (nothing to swap with) or for a row not on the stage.
 */
export function stagePlacesAfterMove<T extends { widget_id: string }>(
  ordered: readonly T[],
  id: string,
  direction: 'up' | 'down',
): Array<{ row: T; place: number }> | null {
  const i = ordered.findIndex((r) => r.widget_id === id);
  const j = direction === 'up' ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ordered.length) return null;
  const next = [...ordered];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next.map((row, place) => ({ row, place }));
}

/** Does this stage draw the entourage? */
export function stageShowsEntourage(stage: LifecyclePhase): boolean {
  return STAGE_FIXED.entourage.includes(stage);
}

/**
 * 🎒 The scenes a stage draws AFTER the entourage, not among its sections.
 *
 * Owner 2026-10-07, DECISION_LOG "SIX BUILD QUESTIONS SETTLED" (1): *What to
 * bring sits AFTER Entourage* on Invitation › Details — Schedule · Venue ·
 * Dress code · Wedding March · What to bring (the "FULL PASS" row stands).
 * The Maker's page map (`MAKER_STAGE_PAGES`), the navigator/canvas list
 * (`makerStageLists`) and the guest page (`site-body.tsx`, both trees) all
 * read this ONE list, so the three cannot disagree about the order.
 */
export const STAGE_SCENES_AFTER_ENTOURAGE: Readonly<Partial<Record<LifecyclePhase, readonly WidgetType[]>>> = {
  rsvp: ['what_to_bring'],
};

/** Splits a stage's drawn scenes around the entourage, each half in its own order. */
export function splitAroundEntourage<T extends { widget_type: string }>(
  stage: LifecyclePhase,
  scenes: readonly T[],
): { before: T[]; after: T[] } {
  const late = stageShowsEntourage(stage) ? (STAGE_SCENES_AFTER_ENTOURAGE[stage] ?? []) : [];
  if (late.length === 0) return { before: [...scenes], after: [] };
  const isLate = (w: T) => (late as readonly string[]).includes(w.widget_type);
  return { before: scenes.filter((w) => !isLate(w)), after: scenes.filter(isLate) };
}

/** Is this scene one the stage draws after the entourage, whatever place the couple's order gives it? */
export function sceneFollowsEntourage(stage: string, type: string): boolean {
  const late = (STAGE_SCENES_AFTER_ENTOURAGE as Readonly<Record<string, readonly string[] | undefined>>)[stage];
  return late !== undefined && late.includes(type) && (STAGE_FIXED.entourage as readonly string[]).includes(stage);
}

/**
 * ↑ ↓ DOES MOVING A SCENE PAST THIS NEIGHBOUR CHANGE THE PAGE? Only when both are on the same side of the entourage.
 *
 * Owner, 2026-10-11, on his real event (Invitation › Details): he pressed Earlier on "What to bring" — "the do not
 * work … no it is not showing". The move WAS saved (`stage_order.rsvp`: venue_map 6 → 7, what_to_bring 7 → 6) and
 * the canvas was fetched again — and drew the same page, because the page draws What to bring AFTER the entourage
 * whatever its place says (`splitAroundEntourage`). The Maker offered a step the page cannot show.
 *
 * Every reader of "can this step be taken" asks here (`add-part-sheet.tsx` `moveTargets`), so a step is offered only
 * where the page will show it. Held by `lib/a-step-always-changes-the-page.test.ts`.
 */
export function stepChangesThePage(stage: string, moving: string, past: string): boolean {
  return sceneFollowsEntourage(stage, moving) === sceneFollowsEntourage(stage, past);
}

/**
 * Which way the entourage holds a scene on this page, given the other scenes the page draws: 'after' — it follows
 * the entourage and something else does not (it cannot go earlier than the entourage); 'before' — the reverse.
 * Null: nothing on this page is on the other side.
 */
export function heldByEntourage(stage: string, type: string, others: readonly string[]): 'after' | 'before' | null {
  const late = sceneFollowsEntourage(stage, type);
  if (!others.some((t) => sceneFollowsEntourage(stage, t) !== late)) return null;
  return late ? 'after' : 'before';
}
