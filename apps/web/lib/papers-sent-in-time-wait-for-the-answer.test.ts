import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHECKING_PAPERS, HOLD_DAYS, deadlineAfterHold, planPapersHold, type HoldRow } from './papers-hold';
import { hasVerifiedBadge } from './verified-badge';
import { papersLapseDue } from './papers-lapse';
import { renewalBucket, renewalNotice } from './papers-renewal';
import { shopPermitLine } from './shop-permit-line';

/** 🕰 Renewal papers all sent by the renewal day keep the badge until the team answers (owner, 2 Jan 2027). */
const DUE = '2027-03-30T15:59:59+00:00';
const row = (over: Partial<HoldRow> = {}): HoldRow => ({ verification_state: 'verified', next_renewal_due_at: DUE, renewal_held_due_at: null, papers_lapsed_at: null, ...over });
const sent = (submitted_at: string, status = 'pending_review') => ({ status, submitted_at });
const at = (iso: string) => new Date(iso);

test('sent on the last evening: held two weeks ahead with the true day kept, moved again each day, badge on', () => {
  const now = at('2027-03-30T15:30:00Z');
  const plan = planPapersHold(row(), sent('2027-03-30T15:30:00Z'), now);
  assert.ok(plan.kind === 'hold');
  assert.equal(plan.trueDueAt, DUE, 'the very value that was there');
  assert.equal(Date.parse(plan.dueAt) - now.getTime(), HOLD_DAYS * 86_400_000);
  const held = row({ next_renewal_due_at: plan.dueAt, renewal_held_due_at: DUE });
  const later = at('2027-04-05T02:00:00Z');
  assert.equal(hasVerifiedBadge(held, later), true);
  assert.equal(papersLapseDue(held, later), false);
  const again = planPapersHold(held, sent('2027-03-30T15:30:00Z', 'in_review'), later);
  assert.ok(again.kind === 'hold' && again.trueDueAt === DUE && Date.parse(again.dueAt) > Date.parse(plan.dueAt));
});

test('a pass that did not run for a day, or for thirteen, lapses nothing', () => {
  const held = row({ next_renewal_due_at: '2027-04-13T15:30:00+00:00', renewal_held_due_at: DUE });
  assert.equal(hasVerifiedBadge(held, at('2027-04-12T00:00:00Z')), true);
});

test('sent back, withdrawn, a paper removed, or nothing there: exactly the old day is back', () => {
  const held = row({ next_renewal_due_at: '2027-04-13T15:30:00+00:00', renewal_held_due_at: DUE });
  for (const app of [sent('2027-03-29T00:00:00Z', 'rejected'), sent('2027-03-29T00:00:00Z', 'withdrawn'), { status: 'draft', submitted_at: null }, null]) {
    assert.deepEqual(planPapersHold(held, app, at('2027-04-02T00:00:00Z')), { kind: 'release', dueAt: DUE });
  }
});

test('late, or never verified, or already lapsed: the ordinary rule', () => {
  assert.equal(planPapersHold(row(), sent('2027-03-30T16:00:00Z'), at('2027-03-30T16:00:00Z')).kind, 'none');
  assert.equal(planPapersHold(row({ verification_state: 'unverified' }), sent('2027-03-29T00:00:00Z'), at('2027-03-30T00:00:00Z')).kind, 'none');
  assert.equal(planPapersHold(row({ papers_lapsed_at: '2027-03-31T00:00:00Z' }), sent('2027-03-29T00:00:00Z'), at('2027-04-02T00:00:00Z')).kind, 'none');
  assert.equal(planPapersHold(row({ next_renewal_due_at: null }), sent('2027-03-29T00:00:00Z'), at('2027-04-02T00:00:00Z')).kind, 'none');
  // Sent in January: its day is still far, so nothing is moved yet.
  assert.equal(planPapersHold(row(), sent('2027-01-20T00:00:00Z'), at('2027-01-20T00:00:00Z')).kind, 'none');
});

test('a day that is not March 30 (one year from a press) is held and given back just the same', () => {
  const own = '2027-09-11T04:20:33.123456+00:00';
  const plan = planPapersHold(row({ next_renewal_due_at: own }), sent('2027-09-10T00:00:00Z'), at('2027-09-10T00:00:00Z'));
  assert.ok(plan.kind === 'hold' && plan.trueDueAt === own);
  const back = planPapersHold(row({ next_renewal_due_at: plan.dueAt, renewal_held_due_at: own }), null, at('2027-09-20T00:00:00Z'));
  assert.deepEqual(back, { kind: 'release', dueAt: own });
});

test('an approval counts the next year from the true day, never the moved one', () => {
  const march2028 = '2028-03-30T15:59:59.000Z';
  assert.equal(deadlineAfterHold(at('2027-04-08T00:00:00Z'), DUE), march2028);
  assert.equal(deadlineAfterHold(at('2028-01-04T00:00:00Z'), '2027-12-28T00:00:00Z'), march2028, 'the wait crossed New Year');
  assert.equal(deadlineAfterHold(at('2028-04-04T00:00:00Z'), '2027-12-28T00:00:00Z'), '2029-03-30T15:59:59.000Z');
  assert.equal(deadlineAfterHold(at('2027-02-01T00:00:00Z'), null), march2028);
});

test('nothing prints the moved day, nothing is asked, and the team sees the shop first', () => {
  const now = at('2027-04-05T02:00:00Z');
  const moved = '2027-04-19T02:00:00Z';
  assert.equal(shopPermitLine({ verification_state: 'verified', next_renewal_due_at: moved }, now, true).line, CHECKING_PAPERS);
  assert.equal(renewalNotice({ verified: true, dueAt: moved, held: true, lapsedAt: null }, now), null);
  assert.equal(renewalBucket({ verification_state: 'verified', next_renewal_due_at: moved, held: true }, now), 'held');
  const list = readFileSync('app/admin/accounts/_surfaces/renewals-list.tsx', 'utf8');
  assert.match(list, /ORDER: RenewalBucket\[\] = \['held', /);
});

test('the daily pass settles the waiting papers first and fails aloud; only one file writes the kept day', () => {
  const sweep = readFileSync('lib/verified-badge-sweep.ts', 'utf8');
  const body = sweep.slice(sweep.indexOf('export async function runVerifiedBadgeDeadlineSweep'));
  const settle = body.indexOf('settleAllPapersHolds(now)');
  assert.ok(settle > 0 && settle < body.indexOf('stampLapsedPapers(') && settle < body.indexOf('planBadgeDeadlineSweep('));
  assert.match(body, /if \(!\(await settleAllPapersHolds\(now\)\)\) \{[\s\S]{0,120}throw new Error\(/);
  const server = readFileSync('lib/papers-hold.server.ts', 'utf8');
  assert.equal((server.match(/renewal_held_due_at: plan\.kind === 'hold'/g) ?? []).length, 1);
  assert.match(readFileSync('app/vendor-dashboard/shop/inline-docs-actions.ts', 'utf8'), /await settlePapersHold\(auth\.vendorProfileId, now\);/);
  const decision = readFileSync('lib/verification-decision.server.ts', 'utf8');
  assert.match(decision, /if \(input\.decision === 'rejected'\) await settlePapersHold\(/);
  for (const f of ['app/admin/verify/actions.ts', 'app/admin/vendors/verification-bypass-actions.ts']) assert.match(readFileSync(f, 'utf8'), /await endOfHold\(/);
});
