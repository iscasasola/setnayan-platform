/**
 * Rotation status maths (node:test via tsx · `pnpm test:unit`).
 *
 * These four states drive the red banner on /admin/secrets, so an off-by-one at
 * the boundary is the difference between "you are fine" and "you are 1 day past
 * a 90-day service-role key". Time is injected, never read from the clock.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildMaintenanceRows,
  computeStatus,
  dueDate,
  dueLabel,
  formatAge,
  isAlarming,
  maintenanceAlert,
  noteSaysFailed,
  resolveLastRotated,
  DUE_SOON_WINDOW_DAYS,
} from './status';
import { SECRET_REGISTRY, getSecretDef } from './rotation-registry';

const NOW = new Date('2026-07-25T00:00:00.000Z');
const DAY = 86_400_000;

/** A date `days` before NOW. */
function daysAgo(days: number): Date {
  return new Date(NOW.getTime() - days * DAY);
}

test('policyDays null is always "manual" — even with no rotation ever recorded', () => {
  assert.equal(computeStatus({ policyDays: null }, null, NOW), 'manual');
  assert.equal(computeStatus({ policyDays: null }, daysAgo(5000), NOW), 'manual');
});

test('a scheduled secret with no recorded rotation is "unknown", not "ok"', () => {
  assert.equal(computeStatus({ policyDays: 90 }, null, NOW), 'unknown');
});

test('boundary: exactly at the policy age is still ok-side, one tick past is overdue', () => {
  const policyDays = 90;
  assert.equal(computeStatus({ policyDays }, daysAgo(90), NOW), 'due-soon');
  assert.equal(
    computeStatus({ policyDays }, new Date(NOW.getTime() - 90 * DAY - 1), NOW),
    'overdue',
  );
  assert.equal(computeStatus({ policyDays }, daysAgo(91), NOW), 'overdue');
});

test('boundary: the due-soon window opens exactly 14 days before the deadline', () => {
  const policyDays = 90;
  assert.equal(DUE_SOON_WINDOW_DAYS, 14);
  // 76 days old == policyDays - 14 exactly → still ok (strictly greater required).
  assert.equal(computeStatus({ policyDays }, daysAgo(76), NOW), 'ok');
  assert.equal(
    computeStatus({ policyDays }, new Date(NOW.getTime() - 76 * DAY - 1), NOW),
    'due-soon',
  );
  assert.equal(computeStatus({ policyDays }, daysAgo(89), NOW), 'due-soon');
});

test('a freshly rotated secret is ok; a future timestamp does not go negative-overdue', () => {
  assert.equal(computeStatus({ policyDays: 90 }, NOW, NOW), 'ok');
  assert.equal(computeStatus({ policyDays: 90 }, daysAgo(-5), NOW), 'ok');
});

test('short cadences work the same way (60-day Meta token)', () => {
  assert.equal(computeStatus({ policyDays: 60 }, daysAgo(30), NOW), 'ok');
  assert.equal(computeStatus({ policyDays: 60 }, daysAgo(50), NOW), 'due-soon');
  assert.equal(computeStatus({ policyDays: 60 }, daysAgo(61), NOW), 'overdue');
});

test('only overdue + unknown raise the banner', () => {
  assert.equal(isAlarming('overdue'), true);
  assert.equal(isAlarming('unknown'), true);
  assert.equal(isAlarming('due-soon'), false);
  assert.equal(isAlarming('ok'), false);
  assert.equal(isAlarming('manual'), false);
});

test('resolveLastRotated takes the NEWEST of the DB stamp and the Vercel env timestamps', () => {
  const def = { envVars: ['R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] };

  // Vercel is newer than our stamp → Vercel wins.
  assert.deepEqual(
    resolveLastRotated(def, daysAgo(100), {
      R2_ACCESS_KEY_ID: daysAgo(10).getTime(),
      R2_SECRET_ACCESS_KEY: daysAgo(40).getTime(),
    }),
    daysAgo(10),
  );

  // Our stamp is newer → the stamp wins.
  assert.deepEqual(
    resolveLastRotated(def, daysAgo(3), {
      R2_ACCESS_KEY_ID: daysAgo(200).getTime(),
    }),
    daysAgo(3),
  );

  // Env-only (a secret rotated in the Vercel dashboard before this board existed).
  assert.deepEqual(
    resolveLastRotated(def, null, { R2_ACCESS_KEY_ID: daysAgo(7).getTime() }),
    daysAgo(7),
  );

  // Nothing anywhere → null, which computeStatus turns into 'unknown'.
  assert.equal(resolveLastRotated(def, null, {}), null);

  // Unrelated keys in the map are ignored.
  assert.equal(resolveLastRotated(def, null, { SOMETHING_ELSE: NOW.getTime() }), null);

  // Null/garbage timestamps are skipped, not coerced to 0 (epoch = maximally overdue).
  assert.equal(
    resolveLastRotated(def, null, { R2_ACCESS_KEY_ID: null, R2_SECRET_ACCESS_KEY: NaN }),
    null,
  );
});

test('formatAge reads as plain English at every scale', () => {
  assert.equal(formatAge(null, NOW), 'never recorded');
  assert.equal(formatAge(NOW, NOW), 'rotated today');
  assert.equal(formatAge(daysAgo(1), NOW), 'rotated 1 day ago');
  assert.equal(formatAge(daysAgo(12), NOW), 'rotated 12 days ago');
  assert.equal(formatAge(daysAgo(120), NOW), 'rotated ~4 months ago');
});

// ── Maintenance (owner 13 Dec 2026): failed runs, one-time jobs, due dates, the admin-home line ─────────────────

test('a note that starts "failed" is red whatever the age — the clock was not reset, the old secret still counts down', () => {
  assert.equal(computeStatus({ policyDays: 150 }, daysAgo(3), NOW, 'failed · 2026-07-24 · https://github.com/x/runs/1'), 'failed');
  assert.equal(computeStatus({ policyDays: 150 }, daysAgo(3), NOW, 'auto · valid until 2027-01-21 · https://x'), 'ok');
  assert.equal(computeStatus({ policyDays: 150 }, daysAgo(3), NOW, null), 'ok');
  assert.ok(isAlarming('failed'));
  assert.ok(noteSaysFailed('  failed · x'));
  assert.ok(!noteSaysFailed('it failed once'), 'only a note that STARTS with failed');
});

test('a one-time job: amber from 14 days before its first day until marked done, then done', () => {
  const job = { policyDays: null, oneTimeFrom: '2026-08-20' };
  assert.equal(computeStatus(job, null, NOW), 'ok', '26 days before: not yet');
  assert.equal(computeStatus(job, null, new Date('2026-08-06T00:00:00Z')), 'due-soon');
  assert.equal(computeStatus(job, null, new Date('2026-12-01T00:00:00Z')), 'due-soon', 'stays amber until done');
  assert.equal(computeStatus(job, daysAgo(1), new Date('2026-12-01T00:00:00Z')), 'ok');
  assert.equal(dueLabel(job, null), 'From 20 Aug 2026');
  assert.match(dueLabel(job, daysAgo(1)), /^Done /);
});

test('the due date is last done + policyDays; none when never recorded or manual', () => {
  assert.equal(dueDate({ policyDays: 150 }, NOW)?.toISOString(), new Date(NOW.getTime() + 150 * DAY).toISOString());
  assert.equal(dueDate({ policyDays: 150 }, null), null);
  assert.equal(dueDate({ policyDays: null }, NOW), null);
  assert.equal(dueLabel({ policyDays: 365 }, new Date('2026-12-13T00:00:00Z')), 'Due 13 Dec 2027');
  assert.equal(dueLabel({ policyDays: 365 }, null), 'No date recorded');
});

test('one computation: rows read the log, a newer Vercel date, and the note', () => {
  const rows = buildMaintenanceRows(
    SECRET_REGISTRY,
    [
      { secret_id: 'apple_client_secret', last_rotated_at: daysAgo(10).toISOString(), note: 'failed · 2026-07-24 · u' },
      { secret_id: 'domain_setnayan_com', last_rotated_at: daysAgo(400).toISOString(), note: null },
    ],
    {},
    NOW,
  );
  const by = (id: string) => rows.find((r) => r.def.id === id)!;
  assert.equal(rows.length, SECRET_REGISTRY.length);
  assert.equal(by('apple_client_secret').status, 'failed');
  assert.equal(by('domain_setnayan_com').status, 'overdue');
  assert.equal(by('apple_developer_membership').status, 'unknown');
  assert.ok(getSecretDef('apple_client_secret'));
});

test('the admin-home line: red first, then amber, a warning when unread, nothing when calm', () => {
  assert.equal(maintenanceAlert(['ok', 'manual'], false), null);
  assert.deepEqual(maintenanceAlert(['ok', 'due-soon'], false), { tone: 'warning', title: '1 maintenance item is due soon' });
  assert.equal(maintenanceAlert(['due-soon', 'failed', 'unknown'], false)?.tone, 'problem');
  assert.equal(maintenanceAlert(['due-soon', 'failed', 'unknown'], false)?.title, '2 maintenance items need you');
  assert.equal(maintenanceAlert([], true)?.tone, 'warning', 'an unread log is never an all-clear');
});
