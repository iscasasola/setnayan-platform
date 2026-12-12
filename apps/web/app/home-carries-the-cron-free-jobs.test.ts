/**
 * GUARD — the homepage is a SCHEDULER, and replacing it must not silently
 * switch three background jobs off.
 *
 * `app/(hub)/page.tsx` is about to be replaced: the owner ruled on 2026-08-13 that
 * the new front door becomes `/` and the June cinematic homepage is retired
 * completely. The visible half of that swap is obvious. **The invisible half is
 * this file.**
 *
 * `/` runs three jobs on the back of its guaranteed public traffic, via
 * `after()`:
 *
 *   • `runAdminDigestFlush`          — the admin morning digest
 *   • `runDailyEmailJobs`            — anniversary digests · renewal reminders ·
 *                                      the Papic full-res drop warning
 *   • `maybeRunInterconnectionProbes` — the interconnection probes
 *
 * 🚨 **THESE REPLACED RETIRED CRONS. THERE IS NO SCHEDULER BEHIND THEM.** If a
 * port drops them, nothing throws, no test fails, no log line appears — the
 * emails simply stop being sent. Couples stop getting anniversary digests,
 * vendors stop getting renewal reminders, and nobody is warned before their
 * full-resolution photos are compressed. **The only symptom is an absence**,
 * which is this codebase's most expensive recurring defect shape (the phantom
 * column · the phantom enum value · the phantom RPC argument · the blocked
 * iframe · the unresolved `r2://`).
 *
 * How often the page re-renders is asserted for the same reason: these jobs only fire when it does. Today it is
 * request-rendered (it awaits `searchParams`), so they run on every view; a STATIC page with no revalidation window
 * would throttle them to almost never while leaving every call site intact.
 *
 * ⚠️ IF YOU ARE PORTING THE FRONT DOOR AND THIS TEST FAILS, the fix is to carry
 * the three `after()` calls into the new page — NOT to delete this test. If the
 * jobs are ever given a real scheduler, delete the guard in the SAME commit
 * that creates it, and say so here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = join(__dirname, '(hub)', 'page.tsx');
const SRC = readFileSync(PAGE, 'utf8');

/** Source with comments stripped, so a mention in a docblock can never satisfy
 *  an assertion about code. This is the difference between a guard and a
 *  decoration: on 2026-08-11 a check passed because a COMMENT contained the
 *  string it was looking for. */
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const JOBS = [
  {
    fn: 'runAdminDigestFlush',
    what: 'the admin morning digest',
  },
  {
    fn: 'runDailyEmailJobs',
    what: 'anniversary digests, renewal reminders and the Papic full-res drop warning',
  },
  {
    fn: 'maybeRunOAuthRefresh',
    what:
      'the Google connection refresh — five live grants had EXPIRED access ' +
      'tokens because its only runner was a cron route this repo never ' +
      'schedules, and it is also the only writer that seals a token',
  },
  {
    fn: 'maybeRunInterconnectionProbes',
    what: 'the interconnection probes',
  },
  {
    // 📏 2026-11-23 (PR #8191): the storage meter's Records, measured once a Manila night from 03:00. It replaced a
    // pg_cron job the repo never runs (cron.job stays empty); the homepage's public traffic is what lets it catch up.
    fn: 'maybeRunSupplierStorageMeasure',
    what: 'the nightly measure of what every supplier’s records weigh (the storage meter)',
  },
  {
    // ⏳ Owner 7 Dec 2026: the Event Ultra countdown video is kept only until the event day ends — public traffic
    // carries the hourly claim so a quiet admin console cannot keep a family's file past its day.
    fn: 'maybeRunCountdownVideoSweep',
    what: 'the countdown video deleted once the event day ends, and the reminder the day before',
  },
  {
    fn: 'maybeRunOwnerApprovals',
    what:
      "the owner's own two-admin requests, which run 24 hours after he types " +
      'the word (DECISION_LOG 2026-11-13) — with no runner they would wait forever',
  },
  {
    // 📣 Owner 30 Nov 2026: on 29 Nov posts moved at 05:11 sat unhanded to Facebook until an admin visit at 12:25.
    fn: 'runSocialFlush',
    what: 'the Facebook hand-off — a post moved onto a slot would wait for an admin visit and miss its hour',
  },
] as const;

test('ANCHOR — the page source was actually read', () => {
  // Every assertion below passes vacuously against an empty string.
  assert.ok(SRC.length > 2000, `app/(hub)/page.tsx read as ${SRC.length} chars — too short to be the real page`);
  assert.ok(CODE.includes('export default'), 'comment-stripping ate the code; the scan would prove nothing');
});

for (const { fn, what } of JOBS) {
  test(`/ still schedules ${fn} — ${what}`, () => {
    assert.ok(
      CODE.includes(fn),
      `app/(hub)/page.tsx no longer references ${fn}.\n` +
        `That job replaced a RETIRED CRON — there is no scheduler behind it, so ` +
        `dropping it silently stops ${what}. Nothing will throw. Carry the after() ` +
        `call into the new page rather than deleting this guard.`,
    );

    // Not just present — actually SCHEDULED. A leftover import, or a call that
    // was moved out of after() into dead code, must not satisfy this.
    const scheduled = new RegExp(String.raw`after\(\s*\(\s*\)\s*=>\s*[^)]*\b${fn}\b`);
    assert.ok(
      scheduled.test(CODE),
      `${fn} appears in app/(hub)/page.tsx but is not inside an after(() => …) call. ` +
        `An import that nothing schedules is exactly the shape of this bug.`,
    );
  });
}

test('/ re-renders often enough for the jobs to fire — per request, or within a revalidation window', () => {
  /* ⚡ 2026-11-18: `revalidate = 300` was removed because the page awaits `searchParams`, so Next renders it per request
     and the window never applied. The jobs then run on EVERY view. The guard still holds the real danger: a STATIC
     page with no window would starve them. */
  const perRequest = /await\s+searchParams\b/.test(CODE) || /export\s+const\s+dynamic\s*=\s*'force-dynamic'/.test(CODE);
  const m = CODE.match(/export\s+const\s+revalidate\s*=\s*(\d+)/);
  assert.ok(perRequest || m, 'app/(hub)/page.tsx is neither request-rendered nor revalidated — the cron-free jobs would almost never run');
  if (m) {
    const seconds = Number(m[1]);
    assert.ok(
      seconds > 0 && seconds <= 3600,
      `revalidate is ${seconds}s. These jobs only run when the page re-renders, ` +
        `so a very long (or zero/never) window throttles them to almost never while ` +
        `every call site still looks correct.`,
    );
  }
});
