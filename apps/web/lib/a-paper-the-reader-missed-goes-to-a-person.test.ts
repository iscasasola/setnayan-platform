import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { claimWaiting, fileUnread, mergeIntake, openSealedSlot, registrationNumberOnPaper, type PageRead } from './paper-intake';
import { WAITING_KEY, paperNotRead, paperState, waitingPapers } from './paper-intake-shared';
import { decideAutoVerify, type PaperEvidence } from './auto-verify';
import { countCompleteRequiredSlots } from './vendor-verification';
import { renewalReadyToSend } from './papers-renewal';
import { slotR2Key } from './verification-paper-read';

/** 📥 While the reader is away a shop says which paper a kept file is: it is filed, and a person checks it. */
const NOW = '2027-01-02T03:00:00.000Z';
const KEY = 'lab';
const ctx = { nowIso: NOW, todayManila: '2027-01-02', key: KEY };
const unread = (r2Key: string): PageRead => ({ r2Key, page: null, sha256: r2Key, fileProblem: null, model: null, qrTexts: [] });
const waiting = mergeIntake({}, [unread('a'), unread('b'), unread('c')], ctx).next;
const file = (cur: unknown, ref: string, slot: 'dti_certificate' | 'bir_2303' | 'mayors_permit' | 'government_id', nowIso = NOW) =>
  fileUnread(cur, { ref, slot, nowIso, key: KEY });

test('filed under the paper the shop named: counted, sealed, for a person, and it waits no more', () => {
  const r = file(waiting, 'a', 'mayors_permit');
  assert.ok(r.ok);
  assert.deepEqual(waitingPapers(r.next[WAITING_KEY]).map((w) => w.r2_key).sort(), ['b', 'c']);
  assert.equal(countCompleteRequiredSlots(r.next as never), 1);
  const s = openSealedSlot('mayors_permit', r.next.mayors_permit, KEY);
  assert.ok(s && paperNotRead(s) && !s.evidence?.model && !s.manual);
  assert.equal(s.evidence?.sent_at, NOW, 'the day it was sent is the day it was kept');
  assert.equal(registrationNumberOnPaper(s), null);
  assert.deepEqual([paperState(s, null).kind, paperState(s, null).isIn], ['person', true]);
});

test('only a file that waits, only an empty place, never one being read', () => {
  assert.equal(file({}, 'a', 'bir_2303').ok, false);
  assert.equal(file(waiting, 'somebody-elses', 'bir_2303').ok, false);
  const one = file(waiting, 'a', 'bir_2303');
  assert.ok(one.ok);
  assert.equal(file(one.next, 'b', 'bir_2303').ok, false);
  const reading = claimWaiting(waiting, NOW, 4).next;
  assert.equal(file(reading, 'a', 'bir_2303', '2027-01-02T03:00:20.000Z').ok, false);
  assert.equal(file(reading, 'a', 'bir_2303', '2027-01-02T03:03:00.000Z').ok, true);
});

test('nothing approves by it: every unread paper fails the reading check by name', () => {
  const papers: PaperEvidence[] = (['dti_certificate', 'bir_2303', 'mayors_permit', 'government_id'] as const).map((slotKey) => ({ slotKey, model: null, qrTexts: [], fileProblem: null, manual: false, notRead: true }));
  const d = decideAutoVerify({ papers, livePage: null, duplicates: { registrationNumber: null, tin: null }, todayManila: '2027-01-02' });
  assert.equal(d.decision, 'to_admin');
  assert.match(JSON.stringify(d.checks), /Mayor's Permit was not read automatically/);
  assert.match(JSON.stringify(d.checks), /ID was not read automatically/);
  // A renewal never sends itself on a paper nobody read.
  const s = { r2_key: 'a', attempts: 0, not_read: true, evidence: { model: null, qrTexts: [], read_at: NOW } };
  assert.equal(renewalReadyToSend([s, s, s, s]), false);
});

test('the team reads the mark, a branch waits for the reader, and no new action carries it', () => {
  const admin = readFileSync('app/admin/verify/page.tsx', 'utf8');
  assert.match(admin, /NOT_READ_AUTOMATICALLY\}: \{unread\.join/);
  // The paper's own line finds its file: the finder takes the map, and the line holds one entry.
  assert.match(admin, /slotR2Key\(\{ \[slotKey\]: value \}, slotKey\)/);
  assert.equal(slotR2Key({ mayors_permit: { r2_key: 'r2://b/a.jpg' } }, 'mayors_permit'), 'r2://b/a.jpg');
  assert.match(readFileSync('lib/paper-intake.server.ts', 'utf8'), /!isReadableSlotKey\(slot\) \|\| store\.kind === 'branch'/);
  assert.match(readFileSync('app/vendor-dashboard/shop/inline-docs-actions.ts', 'utf8'), /unreadAs,\n/);
  assert.doesNotMatch(readFileSync('app/vendor-dashboard/branches/actions.ts', 'utf8'), /unreadAs/);
});
