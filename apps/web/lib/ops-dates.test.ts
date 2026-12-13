/**
 * ops-dates.test.ts — the Apple client secret (and any other date in lib/ops-dates.ts) can't run out unnoticed.
 * From 14 days before a date, CI is red with the renewal steps. Quiet until then.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OPS_DATES, opsDatesDue } from './ops-dates';

test('nothing the site depends on runs out within 14 days', () => {
  const due = opsDatesDue(new Date());
  assert.deepEqual(
    due.map((d) => d.what),
    [],
    `Renew before it runs out:\n${due.map((d) => `  · ${d.what}: last good day ${d.expires}. How: ${d.renew}`).join('\n')}`,
  );
});

test('the window is real: 15 days before is quiet, 14 days before and after are due', () => {
  const d = { ...OPS_DATES[0]!, renewedBy: undefined };
  const at = (days: number) => new Date(Date.parse(`${d.expires}T00:00:00Z`) + days * 86_400_000);
  assert.equal(opsDatesDue(at(-15), [d]).length, 0);
  assert.equal(opsDatesDue(at(-14), [d]).length, 1);
  assert.equal(opsDatesDue(at(1), [d]).length, 1);
  assert.match(d.expires, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(d.expires, '2027-06-11', 'the secret made 13 Dec 2026 lasts 180 days');
});

test('a date renewed by a workflow: the workflow exists and runs on a schedule (else the countdown would be the only alarm)', () => {
  for (const d of OPS_DATES.filter((x) => x.renewedBy)) {
    const file = join(process.cwd(), '../..', d.renewedBy!);
    assert.ok(existsSync(file), `${d.renewedBy} is gone: renew by hand, or bring it back`);
    assert.match(readFileSync(file, 'utf8'), /schedule:[\s\S]*?- cron: '/, `${d.renewedBy} has no schedule`);
  }
  assert.equal(opsDatesDue(new Date('2027-06-10T00:00:00Z')).length, 0, 'a renewed date never counts down');
});
