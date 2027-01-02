/**
 * 🔁📥 The two things that can meet on the renewal day: the reader is away, and the shop sends its last paper. A paper
 * nobody read counts as sent, so the shop waits for the team's answer with its badge on. And a place a renewal asked
 * for keeps asking for the same paper, with the same words, when its file is taken out or sent back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileUnread, mergeIntake, removeFiledPaper, type PageRead } from './paper-intake';
import { readFileSync } from 'node:fs';
import { paperStanding, renewalEndedOn, renewalReadyToSend, seedRenewalDraft } from './papers-renewal';
import { countCompleteRequiredSlots, markSentBack, seedDraftAfterSendBack, sentBackOf, type DocUpload } from './vendor-verification';
import { planPapersHold, type HoldRow } from './papers-hold';
import type { ModelPaperRead } from './verification-paper-read';

const KEY = 'lab';
const DUE = '2027-03-30T15:59:59+00:00';
const EVENING = '2027-03-30T13:00:00.000Z';
const ctx = { nowIso: EVENING, todayManila: '2027-03-30', key: KEY };
const SLOTS = ['dti_certificate', 'bir_2303', 'mayors_permit', 'government_id'] as const;
const unread = (r2Key: string): PageRead => ({ r2Key, page: null, sha256: r2Key, fileProblem: null, model: null, qrTexts: [] });
const model = (registry: ModelPaperRead['registry'], expirationDate: string | null) =>
  ({ registry, accountName: 'Liwanag Lights', ownerName: 'Ana Reyes', registrationNumber: '1234567', rdo: null, address: '12 Mabini St', city: 'Pasig', barangay: 'Kapitolyo', expirationDate, readAs: null, couldNotRead: [], tin: null, issuer: 'City of Pasig', markings: [], unsure: [] }) as ModelPaperRead;
const paper = (m: ModelPaperRead) => ({ r2_key: `r2://${m.registry}`, attempts: 0, evidence: { model: m, qrTexts: [], read_at: '2026-03-01T00:00:00Z' } });
const LAST_YEAR = { dti_certificate: paper(model('dti', '2029-01-01')), bir_2303: paper(model('bir', null)), mayors_permit: paper(model('lgu', '2026-12-31')), government_id: paper(model('id', '2030-01-01')) };

/** Files a paper the reader never saw, as the shop does: it waits, then the shop says which one it is. */
function fileNobodyRead(draft: Record<string, unknown>, slot: (typeof SLOTS)[number], ref: string) {
  const r = fileUnread(mergeIntake(draft, [unread(ref)], ctx).next, { ref, slot, nowIso: EVENING, key: KEY });
  assert.ok(r.ok);
  return r.next;
}
const shop: HoldRow = { verification_state: 'verified', next_renewal_due_at: DUE, renewal_held_due_at: null, papers_lapsed_at: null };

test('on the last evening: the one ended paper, or all four, sent with nobody reading them: all sent, and held', () => {
  const draft = seedRenewalDraft(LAST_YEAR, '2027-03-30', 'app-1');
  assert.equal(countCompleteRequiredSlots(draft as never), 3, 'the permit ended');
  const one = fileNobodyRead(draft, 'mayors_permit', 'new-permit');
  assert.equal(countCompleteRequiredSlots(one as never), 4);
  const all = SLOTS.reduce<Record<string, unknown>>((d, slot) => fileNobodyRead(d, slot, `new-${slot}`), {});
  assert.equal(countCompleteRequiredSlots(all as never), 4);
  // The shop presses Submit itself: the page never sends a paper nobody read.
  assert.equal(renewalReadyToSend(SLOTS.map((s) => one[s])), false);
  const plan = planPapersHold(shop, { status: 'pending_review', submitted_at: EVENING }, new Date(EVENING));
  assert.ok(plan.kind === 'hold' && plan.trueDueAt === DUE);
});

test('a file that only waits for the reader is not in yet: nothing is sent, and nothing is held', () => {
  const draft = mergeIntake(seedRenewalDraft(LAST_YEAR, '2027-03-30', 'app-1'), [unread('new-permit')], ctx).next;
  assert.equal(countCompleteRequiredSlots(draft as never), 3);
  assert.equal(planPapersHold(shop, { status: 'draft', submitted_at: null }, new Date(EVENING)).kind, 'none');
});

test('taken out again, read or not: the row asks for the same paper with the same words', () => {
  const draft = seedRenewalDraft(LAST_YEAR, '2027-03-30', 'app-1');
  const asks = paperStanding('mayors_permit', draft.mayors_permit, true);
  assert.equal(asks?.kind, 'ended');
  const notRead = fileNobodyRead(draft, 'mayors_permit', 'new-permit');
  const read = mergeIntake(draft, [{ ...unread('read-permit'), model: model('lgu', '2027-12-31') }], ctx).next;
  for (const filed of [notRead, read]) {
    assert.equal(countCompleteRequiredSlots(filed as never), 4);
    assert.notEqual(paperStanding('mayors_permit', filed.mayors_permit, true)?.kind, 'ended', 'while it is in, nothing is asked');
    const out = removeFiledPaper(filed, 'mayors_permit');
    assert.ok(out.removed);
    assert.deepEqual(paperStanding('mayors_permit', out.next.mayors_permit, true), asks);
    assert.equal(countCompleteRequiredSlots(out.next as never), 3);
  }
});

test('sent back: the row says the team’s reason, and last year’s permit still doesn’t answer it', () => {
  const sent = fileNobodyRead(seedRenewalDraft(LAST_YEAR, '2027-01-10', 'app-1'), 'mayors_permit', 'new-permit');
  const next = seedDraftAfterSendBack(markSentBack(sent as never, ['mayors_permit'], 'The seal is cut off.', EVENING)) as Record<string, unknown>;
  assert.equal(sentBackOf(next.mayors_permit as DocUpload)?.reason, 'The seal is cut off.');
  assert.equal(paperStanding('mayors_permit', next.mayors_permit, true), null);
  // So the page doesn't say "We accept last year's permit" beside it.
  assert.equal(renewalEndedOn(next.mayors_permit), '2026-12-31');
  assert.match(readFileSync('app/vendor-dashboard/shop/_components/paper-upload-place.tsx', 'utf8'), /!standing && !asksForNew && !locked && lastYearsPermitMonth/);
  assert.equal(countCompleteRequiredSlots(next as never), 3);
  const again = mergeIntake(next, [{ ...unread('old-permit'), model: model('lgu', '2026-12-31') }], { ...ctx, nowIso: '2027-01-20T02:00:00Z', todayManila: '2027-01-20' });
  assert.equal(again.reports[0]!.outcome, 'expired');
});
