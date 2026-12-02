import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * one-word-two-numbers.test.ts
 *
 * 🚨 HOME AND THE EVENT PAGE REPORTED DIFFERENT "% planned" FIGURES for the
 * same wedding. Neither was broken. They are two different measures wearing one
 * word: the account home reports the event CHECKLIST's real done/total, the
 * event focal reports the LOCKED SHARE OF VENDOR CATEGORIES.
 *
 * The fix is the caption, not the arithmetic — and the honest caption already
 * shipped twice for this exact value, so no third phrase was invented.
 *
 * ⛔ NOT "compute it once and show it everywhere". That decides which measure is
 * the real answer to "how planned is this wedding", which is a product ruling.
 *
 * 🛡 Mutation-checked by occurrence count.
 */

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const code = (p: string) =>
  readFileSync(join(WEB, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const FOCAL = 'app/dashboard/[eventId]/_components/event-dashboard.tsx';
const HOME = 'app/(hub)/dashboard/page.tsx';

test('the focal no longer states the locked share at all — and never calls anything "planned"', () => {
  // Owner 2026-10-03: the dashboard's "% locked in" line was DROPPED (Suppliers shows what is
  // booked; Setnayan AI states the share on its own page). So the word cannot clash with home's.
  const focal = code(FOCAL);
  assert.doesNotMatch(focal, /lockedInPct|\}%[\s\S]{0,80}(locked in|booked)/);
  assert.ok(
    !/planned/.test(focal),
    'the word that made two different numbers look like one measure',
  );
});

test('and it reuses the wording the product already has for this value', () => {
  // Inventing a third phrase for a number named twice already is how a product
  // ends up with three vocabularies for one fact.
  assert.match(code('lib/setnayan-ai-activity.ts'), /% booked/);
  assert.match(
    code('app/dashboard/[eventId]/studio/setnayan-ai/_components/setnayan-ai-value.tsx'),
    /% booked/,
  );
});

test('home reports no planned share since the simpler My Home — the measure cannot drift from the event page', () => {
  /*
    🚨 THIS ASSERTION USED TO PIN THE LITERAL `${pct}% planned`, AND THAT MADE IT
    A GUARD AGAINST A FIX.

    Its job is to stop home quietly ADOPTING THE VENDOR-LOCK MEASURE — the whole
    point of this file is that two different numbers were wearing one word. That
    job says nothing about how home CAPTIONS its own figure.

    The board then had to remove that exact caption for an unrelated and correct
    reason (D-6: the ring already prints the number, so "7%" sat beside "7%
    planned"), and this assertion failed a change it has no opinion about — the
    one thing a guard must never do.

    🔑 PIN THE MEASURE, NOT THE WORDING. `pct` is home's checklist done/total and
    is what must keep feeding the card; the sibling test below already holds the
    other half (home must not read `briefing.lockedPct`). Between them the
    original harm is fully covered, and a caption may change without asking this
    file's permission.
  */
  /*
    ⚖ RE-AIMED 2 Dec 2026 (simpler My Home, drawing `prototypes/my_home_simpler_2026-12-02/` map card: "20 of 94 done"
    and "43 TASKS OVERDUE · 21%" → one number, "N need you"). Home no longer reports ANY planned share: the board's
    ring went with the board. The harm this file exists for — two different measures wearing one word — is now held
    by Home printing no share at all, plus the sibling test below (never the vendor-lock measure).
  */
  const home = code(HOME);
  assert.doesNotMatch(home, /Math\.round\(\(p\.done \/ p\.total\) \* 100\)|% planned|readPlanningProgress\(/, 'Home prints a planned share again — which measure is it, and does the event page agree?');
});

test('the two still read DIFFERENT sources, and that is the point', () => {
  // If one ever starts reading the other, the caption split becomes a lie in the
  // opposite direction.
  assert.ok(
    !/briefing\.lockedPct/.test(code(FOCAL)),
    'the dashboard dropped the vendor-lock measure; it must not return without an owner ruling',
  );
  assert.ok(
    !/briefing\.lockedPct/.test(code(HOME)),
    'home must not adopt the vendor-lock measure without an owner ruling',
  );
});
