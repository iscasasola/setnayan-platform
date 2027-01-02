import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from '@/lib/strip-comments';
import { LAST_YEARS_PERMIT, lastYearsPermitTaken, manilaDayOf, nextYearsPapersDue, papersDueIn, permitEndedOn } from './papers-due';
import { deadlineAtApproval, permitDeadlineFrom, renewalOpenOn, renewalOpensOn } from './verified-badge';
import { mergeIntake, sameFileAnswer, type IntakeSlot, type PageRead } from './paper-intake';
import { permitOnFile } from './paper-intake-shared';
import { seedRenewalDraft } from './papers-renewal';
import { BRANCH_PAPER_SLOTS } from './vendor-branch-papers';
import type { ModelPaperRead } from './verification-paper-read';

/**
 * LAST YEAR'S MAYOR'S PERMIT, THROUGH JANUARY (owner, 2 Jan 2027: "Accept until January 31"). All synthetic.
 */

const KEY = 'test-only-derived-key-not-a-secret';
const at = (iso: string) => new Date(iso);
/** Sent and asked about at the same moment. */
const endedAt = (endsOn: string, iso: string) => {
  const day = manilaDayOf(iso)!;
  return permitEndedOn(endsOn, { sentOn: day, today: day });
};

test('the last minute of 31 January in Manila is in time; the first of February is not', () => {
  assert.equal(endedAt('2026-12-31', '2027-01-31T23:59:00+08:00'), null);
  assert.equal(endedAt('2026-12-31', '2027-02-01T00:00:00+08:00'), '2026-12-31');
  assert.equal(endedAt('2027-12-31', '2028-01-31T23:59:00+08:00'), null, 'every year');
  assert.equal(endedAt('2027-12-31', '2028-02-01T00:00:00+08:00'), '2027-12-31');
});

test('only 31 December of the year just past: 30 December, or two years ago, is over', () => {
  assert.equal(endedAt('2026-12-31', '2027-01-02T09:00:00+08:00'), null);
  assert.equal(endedAt('2026-12-30', '2027-01-02T09:00:00+08:00'), '2026-12-30');
  assert.equal(endedAt('2025-12-31', '2027-01-02T09:00:00+08:00'), '2025-12-31');
  assert.equal(endedAt('2027-01-05', '2027-01-06T09:00:00+08:00'), '2027-01-05');
  assert.equal(endedAt('2027-12-31', '2027-01-02T09:00:00+08:00'), null, 'this year’s is simply good');
});

test('the day it was SENT counts: sent 30 January (or in December), looked at on 3 February', () => {
  const feb3 = at('2027-02-03T10:00:00+08:00');
  assert.equal(permitDeadlineFrom('2026-12-31', feb3, '2027-01-30').ok, true);
  assert.equal(permitDeadlineFrom('2026-12-31', feb3, '2026-12-20').ok, true);
  assert.equal(permitDeadlineFrom('2026-12-31', feb3, '2027-02-01').ok, false);
  assert.equal(permitDeadlineFrom('2026-12-31', feb3).ok, false, 'no day known: judged as if sent now');
  assert.equal(permitDeadlineFrom('2026-12-31', at('2027-03-30T23:00:00+08:00'), '2027-01-30').ok, true);
  assert.equal(permitDeadlineFrom('2026-12-31', at('2027-03-31T00:00:00+08:00'), '2027-01-30').ok, false, 'its new one was due');
});

test('a shop approved on last year’s permit owes this year’s by 30 March of THIS year', () => {
  const jan = at('2027-01-12T10:00:00+08:00');
  assert.equal(deadlineAtApproval(jan, '2026-12-31'), papersDueIn(2027));
  assert.equal(deadlineAtApproval(jan, '2027-12-31'), papersDueIn(2028));
  assert.equal(deadlineAtApproval(jan), papersDueIn(2028), 'no permit day known: as ever');
  assert.equal(nextYearsPapersDue(at('2026-11-12T10:00:00+08:00'), '2026-12-31'), papersDueIn(2027));
  assert.equal(nextYearsPapersDue(at('2026-12-28T10:00:00+08:00'), '2027-12-31'), papersDueIn(2027), 'never later than before');
});

test('the day its new permit can come is the day the upload place opens', () => {
  const dueAt = deadlineAtApproval(at('2027-01-03T10:00:00+08:00'), '2026-12-31');
  assert.equal(renewalOpensOn(dueAt), '2027-01-29');
  assert.equal(renewalOpenOn({ verified: true, dueAt }, at('2027-01-28T23:59:00+08:00')), false);
  assert.equal(renewalOpenOn({ verified: true, dueAt }, at('2027-01-29T00:00:00+08:00')), true);
  assert.equal(renewalOpensOn(null), null);
});

const permit = (expirationDate: string | null, over: Partial<ModelPaperRead> = {}): ModelPaperRead => ({
  registry: 'lgu', accountName: 'LIWANAG BLOOMS', ownerName: 'JUAN DELA CRUZ', registrationNumber: 'BP-1', rdo: null,
  address: '12 Kalayaan Ave', city: 'Pasig', barangay: null, expirationDate, readAs: null, couldNotRead: [], tin: null, unsure: [], ...over,
});
const page = (r2Key: string, model: ModelPaperRead, extra: Partial<PageRead> = {}): PageRead => ({ r2Key, page: null, fileProblem: null, model, qrTexts: [], ...extra });
const ctx = (iso: string) => ({ nowIso: at(iso).toISOString(), todayManila: manilaDayOf(iso)!, key: KEY });
const filed = (next: Record<string, unknown>) => next.mayors_permit as IntakeSlot | undefined;

test('the upload takes it in January and refuses it from February, the shop’s and a branch’s alike', () => {
  for (const onlySlots of [undefined, BRANCH_PAPER_SLOTS]) {
    const inTime = mergeIntake({}, [page('a', permit('2026-12-31'))], { ...ctx('2027-01-31T23:59:00+08:00'), onlySlots });
    assert.equal(inTime.reports[0]!.outcome, 'read_ok');
    assert.equal(permitOnFile(filed(inTime.next)!).endsOn, '2026-12-31');
    assert.equal(permitOnFile(filed(inTime.next)!).sentOn, '2027-01-31');
    const late = mergeIntake({}, [page('a', permit('2026-12-31'))], { ...ctx('2027-02-01T00:00:00+08:00'), onlySlots });
    assert.equal(late.reports[0]!.outcome, 'expired');
    assert.match(late.reports[0]!.message, /^This Mayor's Permit ended on .+ — please upload your current one\.$/);
    assert.equal(filed(late.next), undefined);
  }
});

test('sent on 31 January while the reader was away, read on 1 February: still in time', () => {
  const r = mergeIntake({}, [page('a', permit('2026-12-31'), { sentAt: '2027-01-31T12:00:00Z' })], ctx('2027-02-01T08:00:00+08:00'));
  assert.equal(r.reports[0]!.outcome, 'read_ok');
  assert.equal(permitOnFile(filed(r.next)!).sentOn, '2027-01-31');
});

test('no other paper gets January: a DTI that ended on 31 December is over', () => {
  const r = mergeIntake({}, [page('a', permit('2026-12-31', { registry: 'dti' }))], ctx('2027-01-02T09:00:00+08:00'));
  assert.equal(r.reports[0]!.outcome, 'expired');
});

test('last year’s never replaces this year’s, and never answers a renewal that asks for the next one', () => {
  const jan = ctx('2027-01-30T09:00:00+08:00');
  const withNew = mergeIntake({}, [page('new', permit('2027-12-31'))], jan).next;
  const again = mergeIntake(withNew, [page('old', permit('2026-12-31'))], jan);
  assert.equal(again.reports[0]!.outcome, 'expired');
  assert.equal(filed(again.next)!.r2_key, 'new');

  const approved = mergeIntake({}, [page('old', permit('2026-12-31'))], ctx('2026-11-14T09:00:00+08:00')).next;
  const seed = seedRenewalDraft(approved, '2027-01-30', 'app-1');
  assert.deepEqual(filed(seed)!.renewal, { ended_on: '2026-12-31' }, 'the renewal asks for a new permit, in January too');
  assert.equal(mergeIntake(seed, [page('old2', permit('2026-12-31'))], jan).reports[0]!.outcome, 'expired');
  const unclear = mergeIntake(seed, [page('blur', permit(null, { couldNotRead: ['expiration_date'] }))], jan);
  assert.equal(unclear.reports[0]!.outcome, 'unreadable');
  assert.equal(mergeIntake(unclear.next, [page('old3', permit('2026-12-31'))], jan).reports[0]!.outcome, 'expired', 'the ask outlives an unclear copy');
  // A shop that lapsed on its 2026 permit may renew on 2027's in January 2028.
  assert.equal(mergeIntake(seed, [page('mid', permit('2027-12-31'))], ctx('2028-01-10T09:00:00+08:00')).reports[0]!.outcome, 'read_ok');
});

test('a permit turned back as over may be sent again in January, and only then', () => {
  const prior = new Map([['h#x', { outcome: 'expired', message: 'This Mayor\'s Permit ended', slot: 'mayors_permit' }]]);
  const same = (today: string) => sameFileAnswer({ sha256: 'h', page: null }, new Map(), prior, today);
  assert.equal(same('2027-01-02'), null);
  assert.equal(same('2027-02-01')?.outcome, 'same_file');
  const dti = new Map([['h#x', { outcome: 'expired', message: null, slot: 'dti_certificate' }]]);
  assert.equal(sameFileAnswer({ sha256: 'h', page: null }, new Map(), dti, '2027-01-02')?.outcome, 'same_file');
});

test('what the shop and the team read, and where', () => {
  assert.equal(LAST_YEARS_PERMIT.shop, 'We accept last year’s permit until January 31. Send your new one by March 30 to keep your Verified badge.');
  assert.equal(LAST_YEARS_PERMIT.team, 'Last year’s permit, accepted until January 31.');
  assert.ok(LAST_YEARS_PERMIT.shop.startsWith(LAST_YEARS_PERMIT.until));
  assert.equal(lastYearsPermitTaken('2026-12-31', { sentOn: '2026-12-20', today: '2026-12-31' }), false, 'not before its last day is over');
  assert.equal(lastYearsPermitTaken('2026-12-31', { sentOn: '2026-12-20', today: '2027-01-01' }), true);
  const src = (p: string) => stripComments(readFileSync(new URL(p, import.meta.url), 'utf8'));
  assert.match(src('../app/vendor-dashboard/shop/_components/paper-upload-place.tsx'), /LAST_YEARS_PERMIT\.shop/);
  assert.match(src('../app/admin/verify/page.tsx'), /LAST_YEARS_PERMIT\.team/);
  assert.match(src('./vendor-branch-review.server.ts'), /LAST_YEARS_PERMIT\.team/);
});

test('every place that asks uses the one rule', () => {
  const src = (p: string) => stripComments(readFileSync(new URL(p, import.meta.url), 'utf8'));
  for (const p of ['./paper-intake.ts', './auto-verify.ts', './verified-badge.ts']) assert.match(src(p), /permitEndedOn\(/, p);
  assert.match(src('../app/admin/verify/actions.ts'), /permitDeadlineFrom\(permitRaw, new Date\(\), permitFiled\(/);
  assert.match(src('./verification-decision.server.ts'), /deadlineAfterHold\(new Date\(now\), heldDueAt, permitEndsOn\)/);
});
