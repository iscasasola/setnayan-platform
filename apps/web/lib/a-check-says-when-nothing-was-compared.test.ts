/**
 * 🔎 The reviewer's list of checks says "not compared" when a paper it needs was never read, and names the paper. It
 * never says that names, addresses, dates or numbers differ when one side of them is unknown.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { decideAutoVerify, type PaperEvidence } from './auto-verify';
import type { ModelPaperRead } from './verification-paper-read';

const base: ModelPaperRead = {
  registry: 'dti', accountName: 'Liwanag Lights', ownerName: 'Ana Reyes', registrationNumber: '1234567', rdo: null, address: '12 Mabini St', city: 'Pasig', barangay: 'Kapitolyo',
  expirationDate: null, readAs: null, couldNotRead: [], tin: null, issuer: null, markings: [], unsure: [],
};
const READ: Record<PaperEvidence['slotKey'], ModelPaperRead> = {
  dti_certificate: base,
  bir_2303: { ...base, registry: 'bir', registrationNumber: '123-456-789-000' },
  mayors_permit: { ...base, registry: 'lgu', expirationDate: '2027-12-31' },
  government_id: { ...base, registry: 'id', accountName: null, registrationNumber: null, expirationDate: '2030-01-01' },
};
const SLOTS = Object.keys(READ) as Array<PaperEvidence['slotKey']>;

function said(unread: readonly string[], change: Partial<Record<PaperEvidence['slotKey'], Partial<ModelPaperRead>>> = {}, notRead = true) {
  const d = decideAutoVerify({
    papers: SLOTS.map((slotKey) =>
      unread.includes(slotKey)
        ? { slotKey, model: null, qrTexts: [], fileProblem: null, notRead }
        : { slotKey, model: { ...READ[slotKey], ...change[slotKey] }, qrTexts: [], fileProblem: null }),
    livePage: null,
    duplicates: { registrationNumber: unread.includes('dti_certificate') ? null : false, tin: unread.includes('bir_2303') ? null : false },
    todayManila: '2027-03-10',
  });
  assert.equal(d.decision, 'to_admin');
  return Object.fromEntries(d.checks.map((c) => [c.key, c])) as Record<string, { pass: boolean; detail: string }>;
}

test('nobody read any paper: nothing is said to differ, to be out of date or to be wrong', () => {
  const c = said(SLOTS);
  assert.ok(Object.values(c).every((x) => !x.pass));
  assert.equal(c.name_agrees!.detail, 'Not compared: nobody has read these papers.');
  assert.equal(c.bir_matches_permit!.detail, 'Not compared: nobody has read these papers.');
  assert.equal(c.nothing_expired!.detail, 'Not checked: nobody has read these papers.');
  assert.equal(c.not_on_another_shop!.detail, 'Not checked: nobody has read these papers.');
  assert.equal(c.qr_official!.detail, 'Not compared: nobody has read the DTI or SEC certificate. Check its QR by hand.');
  assert.doesNotMatch(Object.values(c).map((x) => x.detail).join('\n'), /differ|don't match|Out of date|is not a 9-digit|could not be run|No QR/);
});

test('one paper read and the other not: the unread one is named', () => {
  const c = said(['mayors_permit']);
  assert.equal(c.name_agrees!.detail, "Not compared: nobody has read the Mayor's Permit.");
  assert.equal(c.bir_matches_permit!.detail, "Not compared: nobody has read the Mayor's Permit.");
  assert.equal(c.nothing_expired!.detail, "Not checked: nobody has read the Mayor's Permit.");
  assert.equal(c.not_on_another_shop!.pass, true, 'the two papers it needs were read');
  assert.equal(said(['bir_2303']).not_on_another_shop!.detail, 'Not checked: nobody has read the BIR 2303.');
  assert.match(said(['dti_certificate', 'bir_2303']).owner_id!.detail, /^(Not compared: nobody has read these papers\. The ID is for Ana Reyes\.|The owner’s ID is not recognised)/);
  // A paper the reader tried and could not read is not "nobody".
  assert.equal(said(['bir_2303'], {}, false).bir_matches_permit!.detail, 'Not compared: the BIR 2303 was not read.');
});

test('what was read still says what is wrong with it', () => {
  const other = { accountName: 'Another Business', ownerName: 'Ben Cruz' };
  assert.match(said(['mayors_permit'], { bir_2303: other }).name_agrees!.detail, /^The names differ: "Liwanag Lights" and "/);
  assert.match(said([], { bir_2303: { ...other, city: 'Makati' } }).bir_matches_permit!.detail, /the names differ; the addresses differ/);
  const late = said(['mayors_permit'], { dti_certificate: { expirationDate: '2026-01-01' } }).nothing_expired!.detail;
  assert.equal(late, "Not checked: nobody has read the Mayor's Permit. Out of date: the DTI certificate ran out on 2026-01-01.");
  assert.match(said(['dti_certificate'], { bir_2303: { registrationNumber: '12' } }).not_on_another_shop!.detail, /nobody has read the DTI or SEC certificate; the TIN on the BIR 2303 is not a 9-digit TIN/);
});
