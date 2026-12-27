/**
 * TWO MOUNTS, AND THE BAR STILL HOLDS FIVE.
 *
 * `site-body.tsx` renders two separate subtrees — the anonymous one and the
 * guest one — and only one of them runs for any given viewer. A section mounted
 * in one is INVISIBLE to half the people it was built for, and nothing about
 * the page looks wrong while that is true: the other tree renders perfectly.
 * That is the shape of defect this repo keeps catching, so it gets a check
 * rather than a comment asking the next session to remember.
 *
 * The second assertion guards the OWNER'S RULING of 2026-09-14. Asked whether
 * the entourage should take a sixth slot in the bottom bar, he kept the locked
 * five and put it under Details instead. `site-nav.ts` must therefore never
 * learn the word — a slot added there is the ruling being reversed by accident.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('the entourage is mounted in BOTH of site-body’s trees', () => {
  const src = stripComments(read('app/[slug]/_components/site-body.tsx'));
  /* At a TAG BOUNDARY, never as a bare substring: `<EntourageSection` also
     matches `<EntourageSectionHeader`, and a rename to a wrapper would pass a
     substring count while rendering nothing. */
  /* 🔁 RE-AIMED 2026-12-26 (the host's day Details tab, `the-host-sees-every-tab-a-guest-sees.test.ts`): 2 → 3. The
     host/stranger tree has two places now, either/or: on The Day the host's walk is on their Welcome (as a guest's is),
     else under Details as before (`hostMarchOnWelcome`). One is drawn per page; both trees still mount it. */
  const mounts = src.match(/<EntourageSection[\s/>]/g) ?? [];
  assert.equal(mounts.length, 3, `expected 3 mounts, found ${mounts.length}`);
  /* The anchor is what makes it linkable from the dashboard and from the
     couple's own copy. Every mount carries it. */
  const anchors = src.match(/id="site-entourage"/g) ?? [];
  assert.equal(anchors.length, 3, `expected 3 anchors, found ${anchors.length}`);
  /* Either/or on the host/stranger tree, never both on one page. */
  assert.match(src, /\{hostMarchOnWelcome \? null : group\(at\('f:entourage', scenesTab\)/);
});

test('the bottom bar did not quietly grow a sixth slot', () => {
  const nav = stripComments(read('app/[slug]/_lib/site-nav.ts'));
  assert.ok(
    !/entourage/i.test(nav),
    'site-nav.ts mentions the entourage — the five-slot ruling is being reversed',
  );
});

test('the section draws nothing when nobody holds a role', () => {
  const src = stripComments(read('app/[slug]/_components/entourage-section.tsx'));
  assert.ok(
    /groups\.length === 0\)\s*return null/.test(src),
    'entourage-section must return null on an empty list — no heading over nothing',
  );
});

/*
  🔑 A COLUMN THE QUERY NEVER NAMES CANNOT BE PRINTED.

  `personName` can compose a perfect "Atty. Arnaldo M. Espinas" and its unit
  test can pass forever while the invitation still reads "Arnaldo Espinas" —
  because the SELECT asked for two of the five parts. That is the whole shape of
  this defect: the pure half is right, the read is short, and nothing is red.
  So the read is pinned here, beside the render, not left to the resolver's own
  test.
*/
test('🔑 every column the entourage renders from is named in ONE place, and both reads use it', () => {
  /*
    A COLUMN THE QUERY NEVER NAMES CANNOT BE PRINTED — and there are now TWO
    queries. `/[slug]` renders the section and `/[slug]/everyone` renders the
    full page, and `_lib/loaders.ts` forbids cross-route imports of its cached
    loaders, so each route runs its own. The column list is the one thing that
    must be identical between them: named in one and not the other renders a
    DIFFERENT entourage on two pages of the same invitation, with nothing red.

    So the check moved with the list. It asserts the CONSTANT holds every
    column, and that neither read has quietly gone back to a literal.
  */
  const lib = stripComments(read('lib/entourage.ts'));
  const m = lib.match(/ENTOURAGE_COLUMNS\s*=\s*\n?\s*'([^']+)'/);
  assert.ok(m, 'ENTOURAGE_COLUMNS is gone — this guard is pointing at nothing');
  const columns = m![1]!;
  for (const column of [
    'guest_id',
    'march:march_walks(walk_no, place_in_walk)',
    'display_name',
    'name_prefix',
    'first_name',
    'middle_name',
    'last_name',
    'name_suffix',
    'role',
    'extra_roles',
  ]) {
    assert.ok(
      columns.includes(column),
      `ENTOURAGE_COLUMNS no longer asks for ${column} — that part of the entourage stops printing on BOTH pages, silently`,
    );
  }

  /*
    🪤 COUNTED, NOT `includes`. `everyone/page.tsx` runs TWO reads — the cast and
    the gated guest list — and a substring check is satisfied by either one. I
    sabotaged exactly that (one read swapped back to its own literal, the other
    left alone) and this guard PASSED. A file-level match cannot say WHICH read
    drifted; the count can.
  */
  for (const [file, expected] of [
    ['app/[slug]/_lib/loaders.ts', 1],
    ['app/[slug]/everyone/page.tsx', 2],
  ] as const) {
    const src = stripComments(read(file));
    // A read that also asks for who is a real couple (owner 2026-09-30,
    // `ENTOURAGE_COUPLE_FIELDS`) still reads the ONE list — and both routes'
    // entourage reads must ask for it, or one page shortens a pair the other does not.
    // 👪 + 2026-10-17: and for what tells a mother from a father (`ENTOURAGE_PARENT_FIELDS`) — or one page says
    // "Mother of the Groom" where the other says "Parent of the Groom".
    // 🔁 AND 2026-10-11 (N19): the gated guest-list read on /everyone also asks for each guest's own answer
    // (`rsvp_status` — "Also coming" is the guests who said yes). It still reads the ONE list, plus one column
    // only it uses, asked for by that read itself — the pattern `ENTOURAGE_COLUMNS`' own note prescribes.
    // (A4-30, 25 Nov: + who COUNTS toward the event — entry_source, passed_away, represented_by_guest_id.)
    const uses = (src.match(/\.select\((?:ENTOURAGE_COLUMNS|`\$\{ENTOURAGE_COLUMNS\}, \$\{ENTOURAGE_COUPLE_FIELDS\}, \$\{ENTOURAGE_PARENT_FIELDS\}`|`\$\{ENTOURAGE_COLUMNS\}, rsvp_status, entry_source, passed_away, represented_by_guest_id`)(?:, \{ count: 'exact' \})?\)/g) ?? []).length;
    assert.equal(
      (src.match(/\.select\(`\$\{ENTOURAGE_COLUMNS\}, \$\{ENTOURAGE_COUPLE_FIELDS\}, \$\{ENTOURAGE_PARENT_FIELDS\}`(?:, \{ count: 'exact' \})?\)/g) ?? []).length,
      1,
      `${file}'s entourage read no longer asks who is a couple`,
    );
    assert.equal(
      uses,
      expected,
      `${file} has ${uses} read(s) using ENTOURAGE_COLUMNS, expected ${expected} — one grew its own column literal and the two pages can now drift`,
    );
    assert.ok(
      /\.is\(\s*['"]deleted_at['"]\s*,\s*null\s*\)/.test(src),
      `${file} no longer excludes removed guests`,
    );
  }
});
