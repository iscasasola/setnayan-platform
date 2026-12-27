/**
 * HOST MEANS HOST — and a seat-holder still gets in.
 *
 * ── WHY THIS GUARD WAS REWRITTEN ────────────────────────────────────────────
 * Rev 1 pinned a HAND-TYPED list of three paths. A THIRD copy of the defect was
 * live in `app/[slug]/hub/page.tsx` the entire time it was green: the same
 * `event_members … .select('member_type')` read, coerced straight to a boolean,
 * so a guest who had merely scanned the event QR read as a HOST and could use
 * `?phase=` to switch on day-of surfaces the couple had not launched. It was not
 * on the list, so nothing could fire. A fourth copy sat in the save-the-date
 * view beacon, silently deleting a guest's view from the couple's own count.
 *
 * 🔑 A HAND-ENUMERATED LIST IS A LIST OF THE DOORS SOMEBODY THOUGHT OF. The
 * sweep below therefore DERIVES its file set from the tree and fails on ANY
 * occurrence of the shape, including one written tomorrow in a file that does
 * not exist yet. `lib/slug-access.ts` used to claim rev 1 "pins BOTH by source
 * so a third copy cannot quietly hold a laxer rule"; it could not, and that
 * sentence is corrected there.
 *
 * ── WHAT IT PINS ────────────────────────────────────────────────────────────
 * 1 · NO UNCONSTRAINED `member_type` READ ANYWHERE (the derived sweep).
 *   `event_members` IS NOT A HOST TABLE — `'guest'` is one of its member types,
 *   written by the event-QR scan-to-join, the cookie link and the cross-device
 *   magic link. Asking for `member_type` and never comparing it is the defect,
 *   whatever the file. An existence check ("are they on this event at all") is
 *   legitimate and simply must not request the column it has no opinion about.
 *
 * 2 · THE TWO SHARED DEFINITIONS FILTER ON THE ONE SHARED CONSTANT.
 *   `loadHostMembership` (app/[slug]/_lib/loaders.ts) and `isSignedInEventHost`
 *   (lib/slug-access.ts) are what every surface is expected to reach for, so
 *   they are asserted positively too — a sweep can only prove the ABSENCE of the
 *   bad shape, never the PRESENCE of the good one.
 *
 * 3 · THE SHARED GATE HAS A SEAT-HOLDER ARM.
 *   The over-wide host check was masking a missing arm: `app/[slug]/page.tsx`
 *   admits a seat-holder on `private`, the shared gate did not. Narrowing host
 *   without adding it would bounce every invited guest whose 60-day cookie has
 *   expired — the ordinary case, since save-the-dates go out 6–12 months ahead.
 *
 * ── MUTATIONS, EACH MEASURED BY OCCURRENCE COUNT ────────────────────────────
 * · gut the member-type filter in EITHER twin → `.in('member_type'` in that file
 *   1 → 0 · RED (rules 1 and 2 both).
 * · re-inline the pre-fix host read in app/[slug]/hub/page.tsx → sweep offenders
 *   0 → 1 · RED.
 * · gut the filter in app/api/std/view/route.ts → offenders 0 → 1 · RED.
 *   ⚠ THIS ONE WAS GREEN ON THE FIRST RUN, at a landed count of 1 → 0, because
 *   the sweep was reading that file's own comment ABOUT member_type as the
 *   comparison. Comments are stripped now. Found by counting, never by review —
 *   which is the fifth time in this repo.
 * · delete the seat-holder arm from the shared gate → `findGuestSeatForUser`
 *   in slug-access.ts 1 → 0 · RED.
 * · delete it from the page instead → in page.tsx 2 → 0 · RED.
 * An unmeasured mutation proves nothing; guards have shipped in this repo five
 * separate times protecting nothing, and every one was found by counting.
 *
 * ⚠ AND THE SWEEP IS FLOORED. An empty sweep is the failure mode a derived guard
 * invites: rename a directory or tighten a regex and "0 offenders" reads exactly
 * like a clean tree. The floors fail this test when the scan stops SEEING
 * things, so it cannot go quiet without saying so.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HOST_MEMBER_TYPES, isHostMemberType } from '@/app/[slug]/_lib/host-scope';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

const SHARED_GATE = 'lib/slug-access.ts';
const ONE_ANSWER = 'lib/events.ts';
const CACHED_TWIN = join('app', '[slug]', '_lib', 'loaders.ts');
const PAGE = join('app', '[slug]', 'page.tsx');

/** Occurrences of a plain substring — the count is what makes a mutation real. */
function count(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

// ── THE DERIVED SWEEP ───────────────────────────────────────────────────────

/** Every shipped source file under the app + lib trees. Tests are excluded — a
 *  test may legitimately spell the bad shape out in order to describe it. */
function sourceFiles(): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      if (entry === 'node_modules' || entry === '.next') continue;
      const p = join(dir, entry);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)) out.push(p);
    }
  };
  for (const root of ['app', 'lib']) walk(join(WEB, root));
  return out;
}

/** How far past a `.from('event_members')` we look for the comparison. Wide
 *  enough to cover a `Promise.all` pair plus the branch that consumes it. */
const WINDOW = 2500;

/**
 * Blank out comments, keeping every newline so reported line numbers stay true.
 *
 * 🪤 THIS WAS NOT AN AFTERTHOUGHT — THE SWEEP WAS DECORATION WITHOUT IT, and the
 * mutation run is what said so. Every file this guard polices now carries a
 * paragraph EXPLAINING the defect, and those paragraphs say "member_type" out
 * loud. So the scan read the prose about the bug as the comparison that fixes
 * it: gutting the real filter in `app/api/std/view/route.ts` left the count
 * 1 → 0 and the guard **stayed green**. A guard that its own explanatory comment
 * satisfies is worth nothing. Strip first, match second.
 */
function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, lead) => lead + ' '.repeat(m.length - lead.length));
}

/**
 * Reads that select `member_type` in order to REPORT it, and authorize nothing
 * — named one by one, file AND the exact select, never a whole file, so a new
 * gate-shaped read beside one of these is still caught.
 *
 * 🪤 WHY THIS LIST EXISTS (2026-09-11). The data export's `event_memberships`
 * read ships `member_type` to the data subject as THEIR OWN membership role. It
 * gates nothing. It used to pass this sweep by ACCIDENT: the next statement in
 * the window was a different read that did compare member_type ('couple').
 * Moving that read up (to resolve the couple's events once, for the payment
 * ledger) exposed the accident. The honest answer is to say what the read is,
 * here, where a reviewer sees it — not to re-arrange code until the window
 * happens to contain the word again.
 */
const REPORTS_MEMBER_TYPE_AS_DATA: ReadonlyArray<{ file: string; select: string; why: string }> = [
  {
    file: join('lib', 'personal-data-export.ts'),
    select: 'event_id, member_type, joined_via, joined_at',
    why:
      'RA 10173 data export: the subject’s OWN memberships, member_type included as data. ' +
      'Filtered by .eq(user_id, user.id); authorizes nothing.',
  },
  {
    file: join('lib', 'event-membership-once.ts'),
    select: 'member_type',
    why:
      'The render’s ONE read of "what is this person on this event?" (2026-10-20). It decides nothing ' +
      'itself: it hands the row to each asker, and EVERY caller of eventMemberTypeOnce is held below to ' +
      'compare member_type itself — so a caller that stops comparing is still caught.',
  },
];

type Sweep = {
  files: number;
  chains: number;
  selectingMemberType: number;
  offenders: string[];
};

/**
 * Find every `event_members` read that ASKS FOR `member_type` and never compares
 * it — neither in the query (`.in(` / `.eq(` / `.neq(` / `.not(`) nor in the code
 * that consumes the row.
 */
function sweepEventMemberReads(): Sweep {
  const files = sourceFiles();
  let chains = 0;
  let selectingMemberType = 0;
  const offenders: string[] = [];

  for (const file of files) {
    const src = stripComments(readFileSync(file, 'utf8'));
    let i = 0;
    while ((i = src.indexOf(".from('event_members')", i)) !== -1) {
      chains++;
      const win = src.slice(i, i + WINDOW);
      const selected = /\.select\(\s*['"`][^'"`]*member_type/.exec(win);
      if (selected) {
        selectingMemberType++;
        const selectText = /\.select\(\s*['"`]([^'"`]*)/.exec(win)?.[1] ?? '';
        const reportsAsData = REPORTS_MEMBER_TYPE_AS_DATA.some(
          (r) => relative(WEB, file) === r.file && selectText.startsWith(r.select),
        );
        if (reportsAsData) {
          i += 10;
          continue;
        }
        const constrainedInQuery = /\.(in|eq|neq|not)\(\s*['"`]member_type/.test(win);
        const consumed =
          /member_type/.test(win.slice(selected.index + selected[0].length)) ||
          /isHostMemberType|HOST_MEMBER_TYPES/.test(win);
        if (!constrainedInQuery && !consumed) {
          offenders.push(`${relative(WEB, file)}:${src.slice(0, i).split('\n').length}`);
        }
      }
      i += 10;
    }
  }
  return { files: files.length, chains, selectingMemberType, offenders };
}

test('every "reports member_type as data" entry still names a real read — a stale exemption is a hole', () => {
  for (const r of REPORTS_MEMBER_TYPE_AS_DATA) {
    const src = stripComments(read(r.file));
    assert.ok(
      src.includes(`.select('${r.select}`),
      `${r.file} no longer has the read "${r.select}" — delete the exemption rather than leave it pointing nowhere`,
    );
    assert.ok(r.why.length > 40, 'an exemption needs a real reason');
  }
});

test('NO event_members read asks for member_type and then never compares it', () => {
  const sweep = sweepEventMemberReads();

  // THE FLOOR FIRST. A sweep that has stopped seeing anything reports zero
  // offenders, which is indistinguishable from a clean tree. These numbers sit
  // deliberately far below the real counts when this was written (3,275 files ·
  // 235 reads · 97 selecting member_type) so ordinary churn never trips them and
  // a scan gone blind always does.
  assert.ok(
    sweep.files >= 500,
    `the sweep found only ${sweep.files} source files — it has gone blind, not clean`,
  );
  assert.ok(
    sweep.chains >= 50,
    `only ${sweep.chains} event_members reads found — either the query spelling ` +
      'changed or the walk no longer reaches the tree. An empty sweep is not a pass.',
  );
  assert.ok(
    sweep.selectingMemberType >= 20,
    `only ${sweep.selectingMemberType} reads select member_type — the .select() ` +
      'match no longer recognises the real spelling; this guard is now decoration',
  );

  assert.deepEqual(
    sweep.offenders,
    [],
    'These reads ask event_members for `member_type` and never compare it, so ANY ' +
      "member row — a QR-scan guest's included — answers the question. That is the " +
      'bug host-scope.ts was written to kill, and it shipped three times. Either ' +
      'filter on HOST_MEMBER_TYPES, or stop selecting a column you have no opinion ' +
      `about.\n${sweep.offenders.map((o) => `  · ${o}`).join('\n')}`,
  );
});

// ── THE POSITIVE PINS ───────────────────────────────────────────────────────

test('the shared host read FILTERS on member_type, not merely selects it', () => {
  const filter = ".in('member_type', [...HOST_MEMBER_TYPES])";
  assert.equal(
    count(read(ONE_ANSWER), filter),
    1,
    `${ONE_ANSWER} must filter event_members on ` +
      'HOST_MEMBER_TYPES. A read that selects member_type without comparing it ' +
      'treats a QR-scan guest as a host — the bug host-scope.ts was written to kill.',
  );
});

test('both shared gates ask the ONE answer, and it imports the ONE definition', () => {
  assert.match(read(ONE_ANSWER), /import\s*\{[^}]*HOST_MEMBER_TYPES/);
  for (const file of [SHARED_GATE, CACHED_TWIN]) {
    const src = stripComments(read(file));
    assert.match(src, /import\s*\{[^}]*standingOnEvent[^}]*\} from '@\/lib\/events'/, file);
    assert.match(src, /opensTheHostsPages\(createClient, eventId, await /, file);
  }
});

test("'guest' is not a host, and the host set is exactly couple + coordinator", () => {
  assert.equal(isHostMemberType('guest'), false);
  assert.equal(isHostMemberType(null), false);
  assert.equal(isHostMemberType('couple'), true);
  assert.deepEqual([...HOST_MEMBER_TYPES], ['couple', 'coordinator']);
});

test('the shared gate admits a SEAT-HOLDER, exactly as the page already does', () => {
  // The CALL, not the import or a comment naming it — a file-level count cannot
  // say whether the arm still runs.
  const gate = count(read(SHARED_GATE), 'findGuestSeatForUser(eventId');
  // The page asks the MEASURED form (2026-11-05) — same read, plus whether it happened.
  const page = count(read(PAGE), 'findGuestSeatForUserMeasured(event.event_id');
  assert.ok(
    gate >= 1,
    'lib/slug-access.ts must admit a signed-in seat-holder. Without this arm the ' +
      'host narrowing bounces every invited guest whose 60-day cookie has expired ' +
      'off all seven sub-routes — the case the page was rewritten to admit.',
  );
  assert.ok(
    page >= 1,
    'app/[slug]/page.tsx lost its seat-holder arm — the two gates have diverged again',
  );
});

test('the seat-holder arm is not fenced behind invited_accounts only', () => {
  const src = read(SHARED_GATE);
  const seatAt = src.indexOf('findGuestSeatForUser(eventId');
  const invitedAt = src.indexOf('requiresInvitedAccount(visibility)');
  assert.ok(seatAt > 0 && invitedAt > 0, 'both arms must exist in the shared gate');
  assert.ok(
    seatAt < invitedAt,
    'the seat-holder arm must run BEFORE (and outside) the invited_accounts ' +
      "branch — a 'private' event admits seat-holders too, which is what the page does",
  );
});

test('every caller of the one membership read compares member_type itself (it decides nothing on its own)', () => {
  const callers = sourceFiles().filter((f) => !f.endsWith('event-membership-once.ts') && readFileSync(f, 'utf8').includes('eventMemberTypeOnce('));
  assert.ok(callers.length >= 4, `only ${callers.length} callers of eventMemberTypeOnce were found — the sweep is blind`);
  for (const file of callers) {
    const src = stripComments(readFileSync(file, 'utf8'));
    let i = 0;
    while ((i = src.indexOf('eventMemberTypeOnce(', i)) !== -1) {
      if (!/import \{[^}]*$/.test(src.slice(Math.max(0, i - 80), i))) {
        const win = src.slice(i, i + WINDOW);
        assert.ok(
          /member_type\s*(===|!==)|isHostMemberType|HOST_MEMBER_TYPES|\.includes\(\s*\(\s*\w+ as \{ member_type/.test(win),
          `${relative(WEB, file)}:${src.slice(0, i).split('\n').length} reads the membership and never compares member_type`,
        );
      }
      i += 10;
    }
  }
});
