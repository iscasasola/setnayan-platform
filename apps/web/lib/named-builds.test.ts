/**
 * Unit suite for the named-saved-builds PURE helpers (`named-builds.ts`),
 * backing the free-form Save-As → Compare flow (BUILD_3STATE_ENABLED).
 * Load-bearing invariants:
 *   • normalizeBuildTitle trims/collapses, caps length, and maps blank → null
 *     (so a blank save falls back to an auto title, never stores "").
 *   • displayBuildTitle: legacy A/B/C rows show "Plan X"; untitled named rows
 *     show "Build {n}" (never a blank header).
 *   • sortSavedBuilds: A/B/C lead (alpha), then named oldest-first — deterministic.
 *   • planSaveAs: a valid overwrite target → overwrite; a stale target → fail-soft
 *     to create (a save is never silently dropped).
 *
 * Run via the repo's `test:unit` script (`tsx --test`).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeBuildTitle,
  autoBuildTitle,
  displayBuildTitle,
  sortSavedBuilds,
  planSaveAs,
  MAX_BUILD_TITLE_LEN,
  type NamedBuildRow,
} from './named-builds';

// ── normalizeBuildTitle ──────────────────────────────────────────────────────

test('normalizeBuildTitle trims, collapses whitespace, keeps content', () => {
  assert.equal(normalizeBuildTitle('  Beach   Plan  '), 'Beach Plan');
  assert.equal(normalizeBuildTitle('Tight Budget'), 'Tight Budget');
});

test('normalizeBuildTitle maps blank/whitespace-only/non-string to null', () => {
  assert.equal(normalizeBuildTitle(''), null);
  assert.equal(normalizeBuildTitle('   '), null);
  assert.equal(normalizeBuildTitle('\n\t  \n'), null);
  assert.equal(normalizeBuildTitle(undefined), null);
  assert.equal(normalizeBuildTitle(null), null);
  assert.equal(normalizeBuildTitle(42), null);
});

test('normalizeBuildTitle caps length at MAX_BUILD_TITLE_LEN', () => {
  const long = 'x'.repeat(MAX_BUILD_TITLE_LEN + 25);
  const out = normalizeBuildTitle(long);
  assert.equal(out?.length, MAX_BUILD_TITLE_LEN);
});

// ── displayBuildTitle / autoBuildTitle ───────────────────────────────────────

test('legacy A/B/C row shows "Set X" when untitled', () => {
  const row: NamedBuildRow = { build_id: 'b1', label: 'B', title: null };
  assert.equal(autoBuildTitle(row, 0), 'Set B');
  assert.equal(displayBuildTitle(row, 0), 'Set B');
});

test('named (null-label) untitled row shows "Build {n}"', () => {
  const row: NamedBuildRow = { build_id: 'b1', label: null, title: null };
  assert.equal(autoBuildTitle(row, 0), 'Set A');
  assert.equal(autoBuildTitle(row, 2), 'Set C');
  assert.equal(displayBuildTitle(row, 2), 'Set C');
});

test('a stored title always wins over the auto fallback', () => {
  const row: NamedBuildRow = { build_id: 'b1', label: null, title: '  Garden  Wedding ' };
  assert.equal(displayBuildTitle(row, 5), 'Garden Wedding');
});

// ── sortSavedBuilds ──────────────────────────────────────────────────────────

test('A/B/C rows lead (alpha), then named oldest-first', () => {
  const rows: NamedBuildRow[] = [
    { build_id: 'n2', label: null, title: 'Second', created_at: '2026-06-15T10:00:00Z' },
    { build_id: 'c', label: 'C', title: null },
    { build_id: 'n1', label: null, title: 'First', created_at: '2026-06-14T10:00:00Z' },
    { build_id: 'a', label: 'A', title: null },
  ];
  const sorted = sortSavedBuilds(rows).map((r) => r.build_id);
  assert.deepEqual(sorted, ['a', 'c', 'n1', 'n2']);
});

test('sortSavedBuilds does not mutate its input', () => {
  const rows: NamedBuildRow[] = [
    { build_id: 'c', label: 'C', title: null },
    { build_id: 'a', label: 'A', title: null },
  ];
  const before = rows.map((r) => r.build_id);
  sortSavedBuilds(rows);
  assert.deepEqual(
    rows.map((r) => r.build_id),
    before,
  );
});

test('named rows with equal/missing created_at fall back to build_id tie-break', () => {
  const rows: NamedBuildRow[] = [
    { build_id: 'zzz', label: null, title: null },
    { build_id: 'aaa', label: null, title: null },
  ];
  const sorted = sortSavedBuilds(rows).map((r) => r.build_id);
  assert.deepEqual(sorted, ['aaa', 'zzz']);
});

// ── planSaveAs ───────────────────────────────────────────────────────────────

const EXISTING: NamedBuildRow[] = [
  { build_id: 'b-keep', label: null, title: 'Keeper' },
  { build_id: 'b-a', label: 'A', title: null },
];

test('planSaveAs with a matching overwrite target → overwrite', () => {
  const plan = planSaveAs({
    rawName: '  New Name ',
    overwriteBuildId: 'b-keep',
    existing: EXISTING,
  });
  assert.deepEqual(plan, { mode: 'overwrite', buildId: 'b-keep', title: 'New Name' });
});

// ── planSaveAs · a name that already exists overwrites its own build ─────────
// Owner ruling 2026-09-06: "it should not be allowed. it should overwrite the
// plan." Before the fix `existing` was passed in but never compared by NAME, so
// two saves of "Plan B" produced two rows both titled "Plan B".

test('planSaveAs with a DUPLICATE name and no target → overwrite that build', () => {
  const rows = [
    { build_id: 'b1', label: null, title: 'Garden Classic', created_at: '2026-01-01' },
    { build_id: 'b2', label: null, title: 'Big Feast', created_at: '2026-01-02' },
  ];
  const plan = planSaveAs({ rawName: 'Big Feast', overwriteBuildId: null, existing: rows });
  assert.equal(plan.mode, 'overwrite');
  assert.equal(plan.mode === 'overwrite' && plan.buildId, 'b2');
});

test('planSaveAs duplicate match ignores case and surrounding whitespace', () => {
  const rows = [{ build_id: 'b1', label: null, title: 'Garden Classic', created_at: '2026-01-01' }];
  const plan = planSaveAs({ rawName: '  garden   classic ', overwriteBuildId: null, existing: rows });
  assert.equal(plan.mode, 'overwrite');
  assert.equal(plan.mode === 'overwrite' && plan.buildId, 'b1');
});

test('planSaveAs never matches a legacy A/B/C slot by name', () => {
  // A labelled row is a fixed slot, not a named build. Typing "Plan A" must
  // create, never silently overwrite the historical A column.
  const rows = [{ build_id: 'legacy', label: 'A', title: 'Plan A', created_at: '2026-01-01' }];
  const plan = planSaveAs({ rawName: 'Plan A', overwriteBuildId: null, existing: rows });
  assert.equal(plan.mode, 'create');
});

test('planSaveAs blank name never matches an untitled build (two untitled builds are distinct)', () => {
  const rows = [{ build_id: 'b1', label: null, title: null, created_at: '2026-01-01' }];
  const plan = planSaveAs({ rawName: '   ', overwriteBuildId: null, existing: rows });
  assert.equal(plan.mode, 'create');
  assert.equal(plan.title, null);
});

test('planSaveAs resolves pre-existing duplicates deterministically (sorted first)', () => {
  // Rows that already share a title from before the fix. Whichever order the
  // DB hands them back, the same name must always resolve to the same build.
  const rows = [
    { build_id: 'newer', label: null, title: 'Plan B', created_at: '2026-02-02' },
    { build_id: 'older', label: null, title: 'Plan B', created_at: '2026-01-01' },
  ];
  const a = planSaveAs({ rawName: 'Plan B', overwriteBuildId: null, existing: rows });
  const b = planSaveAs({ rawName: 'Plan B', overwriteBuildId: null, existing: [...rows].reverse() });
  assert.equal(a.mode === 'overwrite' && a.buildId, 'older');
  assert.equal(b.mode === 'overwrite' && b.buildId, 'older');
});

test('planSaveAs an explicit overwrite target still wins over a name match', () => {
  const rows = [
    { build_id: 'b1', label: null, title: 'Garden Classic', created_at: '2026-01-01' },
    { build_id: 'b2', label: null, title: 'Big Feast', created_at: '2026-01-02' },
  ];
  const plan = planSaveAs({ rawName: 'Big Feast', overwriteBuildId: 'b1', existing: rows });
  assert.equal(plan.mode === 'overwrite' && plan.buildId, 'b1');
});

test('planSaveAs with no target → create-new', () => {
  const plan = planSaveAs({ rawName: 'Fresh Build', overwriteBuildId: null, existing: EXISTING });
  assert.deepEqual(plan, { mode: 'create', title: 'Fresh Build' });
});

test('planSaveAs with a STALE overwrite target fails soft to create (never drops the save)', () => {
  const plan = planSaveAs({
    rawName: 'Recovered',
    overwriteBuildId: 'b-gone',
    existing: EXISTING,
  });
  assert.deepEqual(plan, { mode: 'create', title: 'Recovered' });
});

test('planSaveAs blank name → create with null title (caller uses auto title)', () => {
  const plan = planSaveAs({ rawName: '   ', overwriteBuildId: null, existing: EXISTING });
  assert.deepEqual(plan, { mode: 'create', title: null });
});

// ── §7a · a BLANK plan name must never block a save ─────────────────────────
// Owner ruling, Integration_Contract_Booking_x_Explore_2026-07-27.md §7a:
// "saving builds blank will make us autocreate a name for the build". These
// pin the end-to-end blank path the Plans panel relies on — the UI shows
// `autoBuildTitle` as the placeholder and confirms it after the save, so the
// namer here IS the name the couple was promised.

test('§7a blank name round-trip: save → null title → auto name, for BOTH create and overwrite', () => {
  const created = planSaveAs({ rawName: '', overwriteBuildId: null, existing: EXISTING });
  assert.deepEqual(created, { mode: 'create', title: null });
  // The row that lands has title null → the surface names it "Set {letter}".
  assert.equal(displayBuildTitle({ build_id: 'new', label: null, title: null }, 3), 'Set D');

  const overwritten = planSaveAs({
    rawName: '   \n\t ',
    overwriteBuildId: EXISTING[0]!.build_id,
    existing: EXISTING,
  });
  assert.equal(overwritten.mode, 'overwrite');
  assert.equal(overwritten.title, null);
});

test('§7a the auto namer is TOTAL — every position yields a non-blank name', () => {
  for (let i = 0; i < 25; i++) {
    const auto = autoBuildTitle({ build_id: `b${i}`, label: null, title: null }, i);
    assert.ok(auto.trim().length > 0, `position ${i} produced a blank name`);
    // The placeholder the UI shows and the name the save lands on must agree.
    assert.equal(displayBuildTitle({ build_id: `b${i}`, label: null, title: null }, i), auto);
  }
});

test('§7a plan names get NO content gate — only trim + cap (dates, @handles, digits all survive)', () => {
  // A 27-agent adversarial review showed the #3606 chat contact-detector
  // misfires on honest plan names; plan names are couple-private text, so
  // normalizeBuildTitle is the WHOLE of the validation.
  assert.equal(normalizeBuildTitle('Valid 2026-09-17 - 2026-12-31'), 'Valid 2026-09-17 - 2026-12-31');
  assert.equal(normalizeBuildTitle('Coverage @Tagaytay'), 'Coverage @Tagaytay');
  assert.equal(normalizeBuildTitle('Plan 09171234567'), 'Plan 09171234567');
  // …and the cap is still the only thing that ever shortens a name.
  const long = 'x'.repeat(MAX_BUILD_TITLE_LEN + 40);
  assert.equal(normalizeBuildTitle(long)?.length, MAX_BUILD_TITLE_LEN);
});

test('setLetterOf runs A…Z then AA, AB — never blank, never repeats', async () => {
  const { setLetterOf } = await import('./named-builds');
  assert.equal(setLetterOf(0), 'A');
  assert.equal(setLetterOf(25), 'Z');
  assert.equal(setLetterOf(26), 'AA');
  assert.equal(setLetterOf(27), 'AB');
  const seen = new Set(Array.from({ length: 800 }, (_, i) => setLetterOf(i)));
  assert.equal(seen.size, 800);
});
