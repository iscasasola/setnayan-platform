/**
 * Named saved builds — the PURE helpers for the free-form Save-As → Compare flow
 * (Build_3State_Solver_2026-06-16.md). The fixed A/B/C 3-slot cap is replaced by
 * N free-form NAMED builds: a build is identified by its `build_id` + a free-form
 * `title`, with `label` no longer required (migration 20261231010000 relaxes it).
 *
 * These functions hold no DB / React — they're the unit-tested core
 * (`named-builds.test.ts`) for title normalization, the display name a column
 * shows, sort order, and the create-new-vs-overwrite decision the Save-As
 * control makes.
 */

import { buildKeyOf } from './suppliers-build';

/** Max stored title length — trims runaway input; matches a comfy column header. */
export const MAX_BUILD_TITLE_LEN = 60;

/**
 * A saved-build row as the Compare surface needs it (label is now nullable; a
 * named build has `label === null` and is identified by build_id + title).
 */
export type NamedBuildRow = {
  build_id: string;
  label: string | null;
  title: string | null;
  created_at?: string | null;
};

/**
 * Normalize a couple-typed build name into a stored `title`:
 *   • trims + collapses internal whitespace,
 *   • caps length at MAX_BUILD_TITLE_LEN (grapheme-naive char slice — fine for a
 *     short label; never throws),
 *   • returns `null` for an empty/whitespace-only name so the caller can fall
 *     back to an auto title ("Build N") rather than store a blank.
 * Pure + total: any input (including non-strings, defensively) yields a string
 * or null, never throws.
 */
export function normalizeBuildTitle(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (collapsed.length === 0) return null;
  return collapsed.slice(0, MAX_BUILD_TITLE_LEN);
}

/**
 * The auto title for a build that has no stored title. Legacy A/B/C rows show
 * "Set A/B/C"; a NAMED row with no title shows "Set {letter}" from its
 * position (owner-approved drawing, 3 Dec 2026: builds are now "sets").
 */
export function autoBuildTitle(row: NamedBuildRow, indexZeroBased: number): string {
  if (row.label) return `Set ${row.label}`;
  return `Set ${setLetterOf(indexZeroBased)}`;
}

/** A · B … Z, then AA · AB … — the drawing names sets by letter (S11 "Set A", "Set B"). Total for any index ≥ 0. */
export function setLetterOf(indexZeroBased: number): string {
  let n = Math.max(0, Math.floor(indexZeroBased));
  let out = '';
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

/**
 * The display title a Compare column shows: the stored title if present, else
 * the auto title. Pure; `indexZeroBased` is the row's position in the sorted
 * list (used only for the untitled fallback).
 */
export function displayBuildTitle(row: NamedBuildRow, indexZeroBased: number): string {
  const t = normalizeBuildTitle(row.title);
  return t ?? autoBuildTitle(row, indexZeroBased);
}

/**
 * Stable Compare-column order for saved builds:
 *   • Legacy A/B/C rows first, alphabetically by label (A, then B, then C) — so
 *     a mixed event (old A/B/C + new named) keeps the historical slots leading.
 *   • Then named rows (label === null) oldest-first by `created_at`, build_id as
 *     a deterministic tie-break (covers missing/equal timestamps).
 * Does NOT mutate the input. Total + deterministic for stable tests.
 */
export function sortSavedBuilds<T extends NamedBuildRow>(rows: ReadonlyArray<T>): T[] {
  return [...rows].sort((a, b) => {
    const aLabel = a.label ?? null;
    const bLabel = b.label ?? null;
    // Labeled rows lead unlabeled.
    if (aLabel && !bLabel) return -1;
    if (!aLabel && bLabel) return 1;
    if (aLabel && bLabel) {
      if (aLabel !== bLabel) return aLabel < bLabel ? -1 : 1;
      return a.build_id < b.build_id ? -1 : a.build_id > b.build_id ? 1 : 0;
    }
    // Both named: oldest-first by created_at, build_id tie-break.
    const at = a.created_at ?? '';
    const bt = b.created_at ?? '';
    if (at !== bt) return at < bt ? -1 : 1;
    return a.build_id < b.build_id ? -1 : a.build_id > b.build_id ? 1 : 0;
  });
}

/**
 * Decide what a Save-As submission should do, given the typed name + the chosen
 * overwrite target (a `build_id` or null) + the existing rows. Pure — the action
 * layer turns this into the actual insert/update + RLS-guarded write.
 *
 *   • overwriteBuildId set & found → `{ mode: 'overwrite', buildId, title }`.
 *   • overwriteBuildId set but not found (stale UI) → fail-soft to create-new so
 *     a save is never silently dropped.
 *   • NO target, but the typed name already belongs to a named build → overwrite
 *     THAT build (owner ruling 2026-09-06: *"it should not be allowed. it should
 *     overwrite the plan"*). Before this, `existing` was fetched and passed in but
 *     only ever read to resolve an explicit id — the name was never compared
 *     against it, so saving "Plan B" twice silently produced two rows both
 *     titled "Plan B". Compare then rendered two indistinguishable columns and
 *     Load picked by build_id, i.e. by a value the couple cannot see.
 *   • otherwise → `{ mode: 'create', title }` (a brand-new named build).
 *
 * Matching rules, each one load-bearing:
 *   • Case- and whitespace-insensitive, because both sides run through
 *     `normalizeBuildTitle` first: "garden classic" re-saves over "Garden
 *     Classic". A couple retyping a name means the same plan; making them match
 *     capitalization to overwrite is the bug wearing a different hat.
 *   • A BLANK name never matches. It normalizes to null, meaning "auto-title
 *     me" — two untitled builds are legitimately different ("Build 1", "Build
 *     2"), so a null title always creates.
 *   • Legacy A/B/C rows (`label !== null`) are never matched. They are fixed
 *     slots, not named builds; typing "Plan A" must not silently overwrite the
 *     historical A column.
 *   • If the event already holds duplicates from before this fix, the match is
 *     deterministic — `sortSavedBuilds` order, first row — so the same name
 *     always resolves to the same build instead of drifting with row order.
 *
 * `title` is the normalized name (may be null → caller uses the auto title).
 */
export type SaveAsPlan =
  | { mode: 'create'; title: string | null }
  | { mode: 'overwrite'; buildId: string; title: string | null }
  // TWIN DETECTION (owner 2026-10-07: *"check if the services they pick already
  // is exactly from a similar build"*). Nothing is written for either:
  //   twin       these exact suppliers are already saved as ANOTHER build;
  //   unchanged  the build being overwritten already holds exactly these
  //              suppliers under exactly this name.
  | { mode: 'twin'; buildId: string; twinTitle: string }
  | { mode: 'unchanged'; buildId: string; twinTitle: string };

/** The slice of a saved pick the twin compare reads (`lib/suppliers-build.ts`). */
type TwinPick = { groupId?: string | null; vendorId?: string | null; vendorName?: string | null };

export function planSaveAs(args: {
  rawName: unknown;
  overwriteBuildId: string | null;
  existing: ReadonlyArray<NamedBuildRow & { picks?: ReadonlyArray<TwinPick> | null }>;
  /**
   * The suppliers being saved. Given → a save that would make a TWIN of a
   * saved build is refused (see `SaveAsPlan`). Absent → the name-only rules
   * below, exactly as before (every older caller).
   */
  picks?: ReadonlyArray<TwinPick> | null;
}): SaveAsPlan {
  const title = normalizeBuildTitle(args.rawName);
  const target = args.overwriteBuildId
    ? args.existing.find((r) => r.build_id === args.overwriteBuildId)
    : undefined;

  // The SAME pure compare the Build body draws "same as …" with — one rule for
  // what the screen says and what the save does. An empty build is nobody's twin.
  const key = args.picks ? buildKeyOf(args.picks) : '';
  if (key !== '') {
    const ordered = sortSavedBuilds(args.existing);
    const titleOf = (row: NamedBuildRow) => displayBuildTitle(row, ordered.indexOf(row as (typeof ordered)[number]));
    const twin = ordered.find((r) => buildKeyOf(r.picks) === key);
    if (twin && twin.build_id !== target?.build_id) {
      return { mode: 'twin', buildId: twin.build_id, twinTitle: titleOf(twin) };
    }
    // The build being overwritten already holds these suppliers: only a NEW
    // name is a change (the shipped rename-by-overwrite stays possible).
    if (twin && target && normalizeBuildTitle(target.title) === title) {
      return { mode: 'unchanged', buildId: target.build_id, twinTitle: titleOf(target) };
    }
  }

  if (target) return { mode: 'overwrite', buildId: target.build_id, title };

  // No explicit target: a name that already exists overwrites its own build.
  // Sorted first so a pre-existing duplicate resolves the same way every time.
  if (title !== null) {
    const key = title.toLocaleLowerCase();
    const byName = sortSavedBuilds(args.existing).find(
      (r) => r.label === null && normalizeBuildTitle(r.title)?.toLocaleLowerCase() === key,
    );
    if (byName) return { mode: 'overwrite', buildId: byName.build_id, title };
  }

  return { mode: 'create', title };
}
