/**
 * year-view-has-a-door.test.ts — the year's contents must stay reachable, and
 * the account's own birthday must stay WIRED IN.
 *
 * 🔁 REAIMED 2026-08-21. The owner retired /dashboard/year as a page (*"we
 * already have the your year inside my events"*) — it now REDIRECTS to the
 * board's "Worth planning" shelf, which is the only surface left. So the
 * door-counting assertions are gone: counting links to a redirect would guard
 * a hop, not a destination.
 * 🔑 WHAT THE FILE IS FOR SURVIVES INTACT, and it is the more valuable half —
 * the birthday must still be READ, the day must still be merged so it cannot
 * print twice, and the empty state must still refuse to state a fact it has not
 * established. Those now bind the SHELF. Deleting the file with the page would
 * have thrown that away.
 *
 * ─── THE REGRESSION THIS EXISTS TO CATCH ─────────────────────────────────────
 * Measured 2026-08-15: a repo-wide sweep for `dashboard/year` found ONE in-app
 * href, inside `<YearMomentsList>`, which renders only when the "This year" home
 * strip renders — and that strip returned `null` whenever its derived list was
 * empty. So the page was unreachable by clicking for a brand-new account, for
 * anyone whose events were all ones they were INVITED to (the strip reads
 * organiser rows only), and for anyone whose events were all archived. The page
 * renders content for those people — its own call takes the `includeHolidays`
 * default, so Christmas and Valentine's are on it.
 *
 * 🔑 A DOORWAY THAT ONLY OPENS WHEN THERE IS ALREADY SOMETHING BEHIND IT IS NOT
 * A DOORWAY — and the failure is silent: no error, no 404, just a page nobody
 * can get to.
 *
 * ─── 🚨 THE FIRST CUT OF THIS FILE WAS DECORATION, AND ITS OWN DOCBLOCK SAID
 *     OTHERWISE ─────────────────────────────────────────────────────────────
 * It claimed *"each one was mutation-checked by deleting the line it guards"*.
 * Only ONE spelling had been. Re-measured — `<EmptyYear` occurrences printed
 * before → after, so the sabotage was proven to land — **three other spellings
 * of the identical regression kept it 6/6 GREEN**:
 *
 *     if (!moments.length) return null;            1 → 0 renders · 6 pass 0 fail
 *     if (moments.length === 0) { return null; }   1 → 0 renders · 6 pass 0 fail
 *     if (moments.length < 1) return null;         1 → 0 renders · 6 pass 0 fail
 *
 * …because the old assertion pattern-matched one literal form, and because the
 * orphaned `EmptyYear` function kept holding the two `<Link>`s, so the href count
 * never moved. Nothing removes an unreferenced local component: `tsconfig` sets
 * no `noUnusedLocals` and eslint is `next/core-web-vitals` only.
 *
 * 🔑 **MATCH THE ACT, NOT ONE SPELLING OF IT.** The strip is now asserted to
 * RENDER `<EmptyYear …/>` and to contain no `return null` at all — a rule with no
 * variants to enumerate. And a second assertion pins the callers' WIRING, because
 * the first cut let `buildSelfMoments` be deleted from the strip with the whole
 * suite green: the one user-visible thing the feature adds had no coverage that
 * it was connected.
 *
 * ─── WHY THIS IS A SOURCE-TEXT GUARD ─────────────────────────────────────────
 * The doors live in an RSC (`command-data.ts`, which reaches the server Supabase
 * client) and in an async server component. Neither can be imported by a plain
 * `node:test` process, and a rendering harness for two `<Link>`s would be more
 * machinery than the thing it guards.
 *
 * ⚠ EVERY READ GOES THROUGH `stripComments` FIRST. These files describe the very
 * hrefs being counted in their own prose — this file included — and a raw-text
 * scan matches its own explanation. That has now happened four separate times in
 * this repo. Proven both ways: replacing the real `<Link>` with a JSX comment
 * mentioning the href left the unstripped version fully green.
 *
 * ─── THE INVARIANT ───────────────────────────────────────────────────────────
 * TWO INDEPENDENT DOORS in different files, at least one of which cannot depend
 * on the person already having moments — plus the own-birthday read staying
 * connected at both call sites.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { routes } from './routes';

const routesProfile = () => routes.dashboard.profile.index();

const WEB = join(import.meta.dirname, '..');

const PALETTE = join(WEB, 'app/_components/frontdoor/command-data.ts');
/**
 * 🔁 REAIMED AGAIN 2026-12-02 (simpler My Home, drawing frame 3): the strip and its list are retired; Worth planning is
 * a part of the Yours list's Show & sort sheet, and Home turns a failed read into 'unread' for it. The three strip
 * checks below now bind that sheet and Home — same duties: a door that fills an empty part, never a part that
 * vanishes, and never "nothing" off a failed read.
 */
const SHEET = join(WEB, 'app/dashboard/(launcher)/_components/yours-show-sort.tsx');
const HOME = join(WEB, 'app/(hub)/dashboard/page.tsx');
/** 🔁 Unihome v5 (23 Nov 2026): the shelf's reads live in the ONE reader it shares with Home's "Worth planning" row. */
const READER = join(WEB, 'lib/worth-planning.server.ts');
const YEAR_PAGE = join(WEB, 'app/dashboard/(account)/year/page.tsx');

/** Source with comments blanked — never the raw text. */
function code(p: string): string {
  const src = stripComments(readFileSync(p, 'utf8'));
  // A stripper bug that blanked the file would make every "must not contain"
  // assertion below pass vacuously. Refuse to run on an empty read.
  assert.ok(src.trim().length > 200, `${p}: stripped source is implausibly short`);
  return src;
}

/** Count of rendered hrefs to a route — `href="/x"` or `href: '/x'`. */
function doorCount(src: string, route: string): number {
  const r = route.replace(/\//g, '\\/');
  return (src.match(new RegExp(`href\\s*[:=]\\s*['"\`]${r}['"\`]`, 'g')) ?? []).length;
}

function count(src: string, re: RegExp): number {
  return (src.match(re) ?? []).length;
}

test('the empty strip also offers the one thing that fills it', () => {
  const src = code(SHEET);
  const empty = src.slice(src.indexOf('data-yours-worth="none"'));
  assert.match(empty.slice(0, 800), /href=\{routes\.dashboard\.profile\.index\(\)\}/, 'the empty Worth planning part must link to the profile, where the birthday is typed');
  assert.equal(routesProfile(), '/dashboard/profile');
});

test('the strip never returns nothing — the empty case RENDERS the invitation', () => {
  const src = code(SHEET);
  // The part is drawn in all three states — unread, empty, rows — never skipped.
  assert.match(src, /<ShowSortTopic name="Worth planning" \/>\s*\{worth === 'unread' \? \(/, 'the Worth planning part can be skipped');
  assert.match(src, /\) : worth\.length === 0 \? \(\s*<div data-yours-worth="none">/, 'the empty case renders nothing');
});

test('the empty tile does not state a fact it has not established', () => {
  // A refused read must not reach the empty branch. Home turns a failed read with nothing to show into 'unread'.
  const home = code(HOME);
  assert.match(home, /worth === null \|\| \(worth\.readFailed && worth\.moments\.length === 0\)\s*\? 'unread'/, 'a failed read is reported as "nothing"');
  assert.ok(/\breadFailed\b/.test(code(READER)), 'the failed-read flag must still be derived from the query errors, not assumed false');
  assert.equal(count(code(SHEET), /Nothing comes back around/g), 0, 'that sentence claims more than the 366-day window can support');
});

test('both surfaces actually READ the account’s own birthday', () => {
  // 🚨 Without this the whole feature can be deleted with the suite green: the
  // derivation is unit-tested, but nothing asserted either caller CALLS it.
  // ⚠ ONE SURFACE NOW, NOT TWO. The Year page is a redirect since 2026-08-21,
  // so the shelf is the only place this can be wired — which makes the check
  // MORE important, not less: there is no second surface to notice the loss.
  for (const [name, p] of [['the "Worth planning" reader', READER]] as const) {
    const src = code(p);
    assert.ok(
      count(src, /\bbuildSelfMoments\s*\(/g) >= 1,
      `${name} must call buildSelfMoments — otherwise the own birthday never reaches a screen`,
    );
    assert.ok(
      /\bbirth_date\b/.test(src),
      `${name} must select birth_date — buildSelfMoments has nothing to derive from otherwise`,
    );
  }
});

test('one calendar day never prints twice', () => {
  // A birthday created through onboarding is `recurs: true` by default, so a
  // person with that event AND the date on their profile collided exactly.
  // Both surfaces must go through the shared merge, not concatenate by hand.
  for (const [name, p] of [['the "Worth planning" reader', READER]] as const) {
    assert.ok(
      count(code(p), /\bmergeSelfMoments\s*\(/g) >= 1,
      `${name} must merge via mergeSelfMoments — a raw spread prints the same date twice`,
    );
  }
});

test('the shelf checks its birthday read for an error', () => {
  // 🔁 WAS "the Year page checks…" — that page is a redirect since 2026-08-21,
  // so the duty moved with the read. Supabase RESOLVES with an error rather
  // than throwing, so an unchecked read tells somebody who typed their birthday
  // months ago to add it — forever, with no error anywhere.
  const src = code(READER);
  assert.ok(
    /selfErr/.test(src) && /logQueryError/.test(src),
    'the shelf must capture and log its birthday read error — an unchecked read ' +
      'is indistinguishable from an empty profile, and the empty state then ' +
      'states a fact it has not established.',
  );
});
