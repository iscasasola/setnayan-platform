/**
 * owner-id.test.ts — 🪪 THE OWNER'S ID, 📄 TEN PAGES A DAY, 🧬 THE SAME FILE NEVER READ TWICE.
 *
 * Owner, 2 Dec 2026, verbatim:
 *   "National ID, Driver's License and Passport"
 *   "the national ID, Driver's license and passport has a specific look so you can identify if it is not that ID."
 *   "ID+ Live selfie is too expensive." / "but we still need the ID"
 *   "it is now 4 documents"
 *   "limit it to 10 pages. so all the files they upload, we get a copy? so you know it was sent before?"
 *     → keep a fingerprint, not a copy.
 *
 * Each rule is asserted on its own, so a regression names itself.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  checkPassportMrz,
  isLtoLicenseNumber,
  isPassportNumber,
  isPhilSysNumber,
  judgeOwnerId,
  maskIdNumber,
  mrzCheckDigit,
  parseIdType,
} from './owner-id';
import {
  NOT_A_TRY,
  PAPER_PAGES_PER_DAY,
  filedFingerprints,
  mergeIntake,
  sameFileAnswer,
  type IntakeSlot,
  type PageRead,
} from './paper-intake';
import { parseModelPaperJson, PAPER_READ_PROMPT, type ModelPaperRead } from './verification-paper-read';
import { notRecognisedBecause } from './paper-recognised';
import { IDENTITY_DOC_SLOTS } from './vendor-identity-retention-core';
import { REQUIRED_DOC_SLOT_KEYS } from './vendor-verification';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

const TODAY = '2026-12-02';
const CTX = { nowIso: '2026-12-02T02:00:00.000Z', todayManila: TODAY, key: 'owner-id-test-key' };

const biz = (over: Partial<ModelPaperRead>): ModelPaperRead => ({
  registry: 'dti', accountName: 'LIWANAG BLOOMS', ownerName: 'JUAN SANTOS DELA CRUZ', registrationNumber: '5512034',
  rdo: null, address: '1 Kalayaan Ave, Pasig', city: 'Pasig', barangay: null, expirationDate: '2030-01-01', readAs: null,
  couldNotRead: [], tin: null, unsure: [], issuer: 'Department of Trade and Industry', markings: [], ...over,
});
const id = (over: Partial<ModelPaperRead> = {}): ModelPaperRead => ({
  registry: 'id', idType: 'drivers_license', idNumber: 'D04-15-372918', mrz: [], ownerName: 'DELA CRUZ, JUAN S.',
  accountName: null, registrationNumber: null, rdo: null, address: null, city: null, barangay: null,
  expirationDate: '2029-08-14', readAs: null, couldNotRead: [], tin: null, unsure: [], issuer: 'Land Transportation Office',
  markings: [], ...over,
});
const page = (r2Key: string, model: ModelPaperRead | null, extra: Partial<PageRead> = {}): PageRead => ({
  r2Key, page: null, fileProblem: null, model, qrTexts: [], ...extra,
});
const slot = (next: Record<string, unknown>, k: string) => next[k] as IntakeSlot | undefined;

/** A valid TD3 second line for the number, birth date and expiry given. */
function mrzLine(num: string, dob: string, exp: string): string {
  const n = num.padEnd(9, '<');
  return `${n}${mrzCheckDigit(n)}PHL${dob}${mrzCheckDigit(dob)}M${exp}${mrzCheckDigit(exp)}`.padEnd(44, '<');
}

// ── The three IDs, told apart ─────────────────────────────────────────────────────────────────────────────────────

test('only three IDs are taken — anything else (UMID, voter’s, postal…) is not_allowed', () => {
  for (const t of ['umid', 'postal', 'voters', 'other_id', 'company id']) assert.equal(parseIdType(t), 'other_id', t);
  assert.equal(parseIdType('philsys'), 'philsys');
  assert.equal(parseIdType(null), null);
  const v = judgeOwnerId({ idType: 'other_id', idNumber: '0111-2222333-4', ownerName: 'X', expirationDate: null, mrz: [] }, TODAY);
  assert.equal(v.kind, 'not_allowed');
});

test('each ID has its own number shape', () => {
  assert.ok(isPhilSysNumber('4815-2963-7401-2286'));
  assert.ok(!isPhilSysNumber('4815-2963-7401')); // 12 digits is not a PhilSys number
  assert.ok(!isPhilSysNumber('A815-2963-7401-2286'));
  assert.ok(isLtoLicenseNumber('D04-15-372918'));
  assert.ok(isLtoLicenseNumber('D0415372918'));
  assert.ok(!isLtoLicenseNumber('0111-2222333-4')); // a UMID / SSS shape
  assert.ok(isPassportNumber('P4821937B'));
  assert.ok(isPassportNumber('EB4821937'));
  assert.ok(!isPassportNumber('4821937'));
});

test('a license or passport must carry an end date that has not passed; a National ID prints none', () => {
  assert.equal(judgeOwnerId({ idType: 'philsys', idNumber: '4815-2963-7401-2286', ownerName: 'X', expirationDate: null, mrz: [] }, TODAY).kind, 'ok');
  assert.equal(judgeOwnerId({ idType: 'drivers_license', idNumber: 'D04-15-372918', ownerName: 'X', expirationDate: '2026-01-01', mrz: [] }, TODAY).kind, 'expired');
  assert.equal(judgeOwnerId({ idType: 'drivers_license', idNumber: 'D04-15-372918', ownerName: 'X', expirationDate: null, mrz: [] }, TODAY).kind, 'person');
  assert.equal(judgeOwnerId({ idType: 'drivers_license', idNumber: '12345', ownerName: 'X', expirationDate: '2029-01-01', mrz: [] }, TODAY).kind, 'person');
});

test('a passport’s machine lines must add up — one wrong check digit goes to a person', () => {
  const good = mrzLine('P4821937B', '900101', '300505');
  const ok = checkPassportMrz(['P<PHLDELA<CRUZ<<JUAN<<<<<<<<<<<<<<<<<<<<<<<<<', good]);
  assert.deepEqual(ok, { ok: true, number: 'P4821937B' });
  // Line 2 alone works too, even though the number itself starts with P.
  assert.equal(checkPassportMrz([good])?.ok, true);
  const bad = good.slice(0, 9) + String((Number(good[9]) + 1) % 10) + good.slice(10);
  assert.equal(checkPassportMrz(['P<PHLX', bad])?.ok, false);
  const v = judgeOwnerId({ idType: 'passport', idNumber: 'P4821937B', ownerName: 'X', expirationDate: '2030-05-05', mrz: ['P<PHLX', bad] }, TODAY);
  assert.equal(v.kind, 'person');
  // The printed number must be the one in the machine lines.
  const other = judgeOwnerId({ idType: 'passport', idNumber: 'P9999999Z', ownerName: 'X', expirationDate: '2030-05-05', mrz: ['P<PHLX', good] }, TODAY);
  assert.equal(other.kind, 'person');
});

test('Recognised: the right issuer for each Philippine card; a test number is a test', () => {
  assert.equal(notRecognisedBecause(id()), null);
  assert.match(notRecognisedBecause(id({ issuer: 'Acme Printing', readAs: null }))!, /Land Transportation Office/);
  assert.equal(notRecognisedBecause(id({ idType: 'philsys', idNumber: '4815-2963-7401-2286', expirationDate: null, issuer: 'Philippine Statistics Authority' })), null);
  assert.match(notRecognisedBecause(id({ idType: 'philsys', idNumber: '4815-2963-7401-2286', issuer: 'Land Transportation Office', readAs: null }))!, /Philippine Statistics Authority/);
  assert.match(notRecognisedBecause(id({ idNumber: 'D12-34-567890' }))!, /test or sample/); // the 1234567890 run
  assert.match(notRecognisedBecause(id({ idType: 'other_id' }))!, /National ID, Driver’s License or Passport/);
});

test('the reader is told how each ID looks, and an ID’s fields are parsed', () => {
  for (const words of ['Philippine Identification Card', 'Philippine Statistics Authority', 'Land Transportation Office', 'Pasaporte', 'machine-readable', '"other_id"']) {
    assert.ok(PAPER_READ_PROMPT.includes(words), `the prompt no longer says ${words}`);
  }
  const m = parseModelPaperJson(JSON.stringify({ registry: 'id', id_type: 'passport', id_number: 'P4821937B', mrz: ['A', 'B'], owner_name: 'X', confident: {} }));
  assert.equal(m?.idType, 'passport');
  assert.equal(m?.idNumber, 'P4821937B');
  assert.deepEqual(m?.mrz, ['A', 'B']);
  // A business paper carries no ID fields at all.
  const b = parseModelPaperJson(JSON.stringify({ registry: 'dti', id_type: 'passport', id_number: '1', confident: {} }));
  assert.equal(b?.idType, undefined);
});

test('an ID number is shown with only its last four', () => {
  assert.equal(maskIdNumber('D04-15-372918'), '•••• 2918');
  assert.equal(maskIdNumber(null), null);
});

// ── Filed by the one upload place ─────────────────────────────────────────────────────────────────────────────────

test('the owner’s ID is the fourth required document, swept 90 days after the decision', () => {
  assert.ok(REQUIRED_DOC_SLOT_KEYS.has('government_id'));
  assert.equal(REQUIRED_DOC_SLOT_KEYS.size, 4);
  assert.ok((IDENTITY_DOC_SLOTS as readonly string[]).includes('government_id'), 'the ID would be kept forever');
});

test('an ID is filed in its own slot, and only its last four digits are shown back', () => {
  const r = mergeIntake({}, [page('id', id())], CTX);
  assert.equal(r.reports[0]!.outcome, 'read_ok');
  assert.equal(slot(r.next, 'government_id')?.r2_key, 'id');
  assert.equal(r.reports[0]!.fields?.id_number, '•••• 2918');
  assert.equal(r.reports[0]!.fields?.id_kind, 'Driver’s License');
});

test('any other ID is refused with the owner’s sentence and is NOT a try', () => {
  const r = mergeIntake({}, [page('umid', id({ idType: 'other_id' }))], CTX);
  assert.equal(r.reports[0]!.outcome, 'other');
  assert.match(r.reports[0]!.message, /National ID, Driver’s License or Passport/);
  assert.equal(slot(r.next, 'government_id'), undefined);
  assert.deepEqual(r.discard, ['umid'], 'a refused ID was kept');
});

test('an ended ID is refused, not a try', () => {
  const r = mergeIntake({}, [page('old', id({ expirationDate: '2025-01-01' }))], CTX);
  assert.equal(r.reports[0]!.outcome, 'expired');
  assert.match(r.reports[0]!.message, /owner’s ID ended/);
});

test('the ID must be the OWNER’s — a manager’s own ID is refused; the owner’s, printed surname-first, is filed', () => {
  const dti = mergeIntake({}, [page('dti', biz({}))], CTX).next;
  const manager = mergeIntake(dti, [page('mgr', id({ ownerName: 'SANTOS, MARIA' }))], CTX);
  assert.equal(manager.reports[0]!.outcome, 'different_name');
  assert.ok(NOT_A_TRY.includes('different_name'));
  const owner = mergeIntake(dti, [page('own', id())], CTX);
  assert.equal(owner.reports[0]!.outcome, 'read_ok');
});

test('the ID never makes a business paper look like a different shop (an SEC company prints no owner)', () => {
  const withId = mergeIntake({}, [page('id', id())], CTX).next;
  const sec = mergeIntake(withId, [page('sec', biz({ registry: 'sec', accountName: 'LIWANAG EVENTS INC.', ownerName: null, issuer: 'Securities and Exchange Commission' }))], CTX);
  assert.equal(sec.reports[0]!.outcome, 'read_ok');
});

test('all four in one upload are each filed under their own slot', () => {
  const r = mergeIntake({}, [
    page('dti', biz({})),
    page('bir', biz({ registry: 'bir', registrationNumber: '210334871000', issuer: 'Bureau of Internal Revenue', expirationDate: null })),
    page('permit', biz({ registry: 'lgu', registrationNumber: '2026-1', expirationDate: '2026-12-31', issuer: 'Office of the City Mayor, Pasig City' })),
    page('id', id()),
  ], CTX);
  assert.deepEqual(r.discard, []);
  for (const k of ['dti_certificate', 'bir_2303', 'mayors_permit', 'government_id']) assert.ok(slot(r.next, k)?.r2_key, k);
});

// ── 📄 Ten pages a day · 🧬 the same file never read twice ────────────────────────────────────────────────────────

test('ten pages a day, and the server counts every page it sends to the reader', () => {
  assert.equal(PAPER_PAGES_PER_DAY, 10);
  const src = stripComments(read('lib/paper-intake.server.ts'));
  assert.match(src, /PAPER_PAGES_PER_DAY - usedToday/, 'the day’s count no longer limits reading');
  assert.match(src, /budget -= 1;\s*sentToReader\.push\(p\);\s*return readPage\(/, 'a page is read without being counted');
  assert.match(src, /await logReads\(/, 'the pages read are not logged, so tomorrow’s count would be wrong');
  // The old per-paper path cannot read a paper for free.
  assert.match(stripComments(read('app/vendor-dashboard/shop/inline-docs-actions.ts')), /isReadableSlotKey\(slotKey\) && String\(formData\.get\('r2_ref'\)/);
});

test('a page past the limit, or the same file again, is never a try and its copy is not kept', () => {
  const r = mergeIntake({}, [
    page('late', null, { skip: { outcome: 'daily_limit', message: 'Try again tomorrow' } }),
    page('again', null, { skip: { outcome: 'same_file', message: 'again' } }),
  ], CTX);
  assert.deepEqual(r.reports.map((x) => x.outcome), ['daily_limit', 'same_file']);
  assert.deepEqual(r.discard.sort(), ['again', 'late']);
  assert.ok(NOT_A_TRY.includes('daily_limit') && NOT_A_TRY.includes('same_file'));
});

test('the fingerprint: a file already on file is "already in"; one refused before gets the same answer; others are read', () => {
  const filed = mergeIntake({}, [page('id', id(), { sha256: 'aaa' })], CTX).next;
  const onFile = filedFingerprints(filed);
  assert.equal(onFile.get('aaa#x'), 'government_id');
  const prior = new Map([['bbb#x', { outcome: 'unreadable', message: 'This copy isn’t clear enough', slot: 'bir_2303' }]]);
  assert.match(sameFileAnswer({ sha256: 'aaa', page: null }, onFile, prior, '2026-12-08')!.message, /already in as your owner’s ID/);
  assert.match(sameFileAnswer({ sha256: 'bbb', page: null }, onFile, prior, '2026-12-08')!.message, /sent this exact file before/);
  assert.equal(sameFileAnswer({ sha256: 'ccc', page: null }, onFile, prior, '2026-12-08'), null);
  // A read that failed on OUR side (the checker was busy) is tried again, not repeated back.
  const busy = new Map([['ddd#x', { outcome: 'reader_unavailable', message: null, slot: null }]]);
  assert.equal(sameFileAnswer({ sha256: 'ddd', page: null }, onFile, busy, '2026-12-08'), null);
  // The fingerprint is stored with the read — never the bytes.
  assert.equal(slot(filed, 'government_id')?.evidence?.sha256, 'aaa');
});
