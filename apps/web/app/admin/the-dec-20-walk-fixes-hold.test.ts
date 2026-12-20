import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DOOR_CHOICE } from '@/app/[slug]/_components/door-choice-words';

/**
 * THE 20 DEC 2026 WALK OF THE PUBLIC SITE AND ADMIN — WHAT IT FIXED STAYS FIXED.
 *
 * Owner, 20 Dec 2026: *"yes keep going. i will leave my laptop on. you do not ask decisions from me."* · on the
 * door's words: *"whatever your recommendations are"*.
 *
 *   1 · "TODAY" IS THE MANILA DAY. The server's clock is UTC, which is still yesterday until 8 a.m. in Manila. Four
 *       places read the UTC day: the event date's `min` on the first onboarding screen (yesterday could be picked),
 *       the admin "record a payment" action when no date came with the form (dated the day before, while the form's
 *       own date row opened on the Manila day), the category export's file name and PDF date, and the dispute desk's
 *       quarter (for eight hours it counted, and named, the old quarter).
 *   2 · A DATE SHOWN TO AN ADMIN IS THE MANILA DATE. The dispute desk printed "acknowledged" and "delivered" dates on
 *       the server with no time zone: anything done before 8 a.m. Manila read as the day before — on forfeit evidence.
 *   3 · A FULL READ IS NOT THE WHOLE LIST. Problems reads at most its limit of open rows and showed that number as the
 *       count. Full, it now says "N+" and that more are open.
 *   4 · THE GUEST DOOR'S THIRD CHOICE SAYS "Sign in" — the house word, and what the card it opens is titled.
 *
 * MUTATION: put `new Date().toISOString().slice(0, 10)` back in any of the four, drop a `timeZone`, or show
 * `read.open.length` alone → this fails.
 */

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
/** Code only: a comment that quotes the old line must not trip (or satisfy) a check. */
const code = (rel: string) =>
  read(rel)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const UTC_DAY = /new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/;

test('1 · today is the Manila day on the four places that read the UTC day', () => {
  const needs = code('app/onboarding/_shared/needs-step.tsx');
  assert.doesNotMatch(needs, UTC_DAY);
  assert.match(needs, /eventDateMinFor\(manilaToday\(\), when\.dateExempt === true\)/);

  const generic = code('app/onboarding/[type]/_components/generic-onboarding.tsx');
  assert.doesNotMatch(generic, UTC_DAY);
  assert.match(generic, /todayISO \?\? manilaToday\(\)/);

  const pay = code('app/admin/payments/actions.ts');
  assert.doesNotMatch(pay, UTC_DAY);
  assert.match(pay, /\.test\(paidAtRaw\) \? paidAtRaw : manilaTodayISO\(\)/);

  const exp = code('app/admin/categories/export/route.ts');
  assert.doesNotMatch(exp, UTC_DAY);
  assert.match(exp, /const day = manilaTodayISO\(\);/);
});

test('1b · the dispute desk’s quarter is cut on the Manila calendar', () => {
  const src = code('app/admin/disputes/page.tsx');
  const fn = /function currentQuarterStart\([\s\S]*?\n\}/.exec(src)?.[0] ?? '';
  assert.ok(fn, 'currentQuarterStart moved — re-point this guard');
  assert.doesNotMatch(fn, /\.getMonth\(\)|\.getFullYear\(\)/, 'the server-local calendar is UTC, not Manila');
  assert.match(fn, /MANILA_OFFSET_MS/);
  assert.doesNotMatch(src, /quarterStart\.getMonth\(\)|quarterStart\.getFullYear\(\)/, 'the quarter’s label reads the Manila calendar too');

  // The rule itself, on the hour it used to get wrong: 1 Oct 2026 03:00 Manila is 30 Sep 19:00 UTC.
  const MANILA = 8 * 3_600_000;
  const start = (now: Date) => {
    const m = new Date(now.getTime() + MANILA);
    const month = m.getUTCMonth();
    return new Date(Date.UTC(m.getUTCFullYear(), month - (month % 3), 1) - MANILA);
  };
  assert.equal(start(new Date('2026-09-30T19:00:00Z')).toISOString(), '2026-09-30T16:00:00.000Z', 'Q4 began at Manila midnight');
  assert.equal(start(new Date('2026-09-30T15:59:00Z')).toISOString(), '2026-06-30T16:00:00.000Z', 'one minute earlier is still Q3');
});

test('2 · every date the dispute desk and the category export print names Manila', () => {
  for (const rel of ['app/admin/disputes/page.tsx', 'app/admin/categories/export/route.ts']) {
    const calls = code(rel).match(/toLocaleDateString\([^)]*\)/g) ?? [];
    assert.ok(calls.length > 0, `${rel}: no date is printed here any more — re-point this guard`);
    for (const c of calls) assert.match(c, /timeZone: 'Asia\/Manila'/, `${rel}: ${c}`);
  }
});

test('3 · a full Problems read says "+" and that more are open', () => {
  const reader = code('lib/telemetry/fault-issues.server.ts');
  assert.match(reader, /openCapped: \(openRes\.data \?\? \[\]\)\.length >= limit/);
  const page = code('app/admin/app-performance/_surfaces/problems-list.tsx');
  assert.match(page, /count=\{read\.openCapped \? `\$\{formatCount\(read\.open\.length\)\}\+` : read\.open\.length\}/);
  assert.match(page, /\{read\.openCapped \? \(\s*<p data-problems-capped=""/);
});

test('4 · the guest door’s third choice says "Sign in"', () => {
  assert.equal(DOOR_CHOICE.login, 'Lost your QR? Sign in');
  assert.doesNotMatch(Object.values(DOOR_CHOICE).join(' '), /\bLog ?in\b/i);
});
