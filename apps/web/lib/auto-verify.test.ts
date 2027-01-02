import test from 'node:test';
import assert from 'node:assert/strict';

import {
  decideAutoVerify,
  tinParts,
  foldBusinessName,
  maskTin,
  nameSimilarity,
  samePerson,
  tinDigits,
  urlCarriesNumber,
  type AutoVerifyInput,
  type PaperEvidence,
} from './auto-verify';
import type { ModelPaperRead } from './verification-paper-read';
import { expandQrText } from './qr-number-decode';
import type { LivePageResult } from './qr-live-check';

/**
 * CLEAN PAPERS VERIFY THE SHOP ON SUBMIT — every check failing ON ITS OWN.
 *
 * One clean, SYNTHETIC application (a fake shop, fake numbers) passes all six;
 * each test then breaks exactly one thing and asserts the decision becomes
 * `to_admin` with that check, and only that check, failing. Never `refuse`:
 * the machine has no such answer.
 */

// W1-B34: every paper names its issuing office and prints the lines its type always prints, or it is not
// Recognised (`lib/paper-recognised.ts`) — so the clean fixture carries them, and no word like "SAMPLE" in a name.
const ISSUED_BY = {
  dti: 'Department of Trade and Industry',
  sec: 'Securities and Exchange Commission',
  bir: 'Bureau of Internal Revenue',
  lgu: 'Office of the City Mayor, Pasig City',
  id: 'Land Transportation Office',
} as Record<string, string>;
const model = (over: Partial<ModelPaperRead>): ModelPaperRead => ({
  issuer: ISSUED_BY[over.registry ?? 'dti'] ?? null,
  markings: [],
  registry: 'dti',
  accountName: 'LIWANAG BLOOMS EVENT STYLING',
  ownerName: 'JUAN DELA CRUZ',
  registrationNumber: '5512034',
  rdo: '043',
  address: '12 Kalayaan Ave, Pasig City',
  city: 'Pasig',
  barangay: 'San Antonio',
  expirationDate: null,
  readAs: null,
  couldNotRead: [],
  tin: null,
  unsure: [],
  ...over,
});

const clean = (): AutoVerifyInput => ({
  todayManila: '2026-11-14',
  duplicates: { registrationNumber: false, tin: false },
  livePage: null,
  papers: [
    {
      slotKey: 'dti_certificate',
      fileProblem: null,
      qrTexts: ['https://bnrs.dti.gov.ph/verify?bn=5512034'],
      model: model({ registry: 'dti', expirationDate: '2030-02-02' }),
    },
    {
      slotKey: 'bir_2303',
      fileProblem: null,
      qrTexts: [],
      model: model({ registry: 'bir', registrationNumber: '210-334-871-000', tin: '210-334-871-000', accountName: 'Liwanag Blooms Event Styling' }),
    },
    {
      slotKey: 'mayors_permit',
      fileProblem: null,
      qrTexts: [],
      model: model({ registry: 'lgu', registrationNumber: '2026-0042', city: 'Pasig', expirationDate: '2026-12-31', accountName: 'Liwanag Blooms Event Styling Enterprises' }),
    },
    {
      // 🪪 The owner's ID (owner 2 Dec 2026) — a Driver's License in the OWNER's name, surname first as LTO prints it.
      slotKey: 'government_id',
      fileProblem: null,
      qrTexts: [],
      model: idModel(),
    },
  ],
});

function idModel(over: Partial<ModelPaperRead> = {}): ModelPaperRead {
  return model({
    registry: 'id',
    idType: 'drivers_license',
    idNumber: 'N01-12-123456',
    mrz: [],
    ownerName: 'DELA CRUZ, JUAN',
    accountName: null,
    registrationNumber: null,
    rdo: null,
    address: null,
    city: null,
    barangay: null,
    expirationDate: '2030-05-05',
    ...over,
  });
}

function paper(i: AutoVerifyInput, slot: PaperEvidence['slotKey']): PaperEvidence {
  return i.papers.find((p) => p.slotKey === slot)!;
}

function onlyFails(i: AutoVerifyInput, key: string) {
  const d = decideAutoVerify(i);
  assert.equal(d.decision, 'to_admin');
  const failed = d.checks.filter((c) => !c.pass).map((c) => c.key);
  assert.deepEqual(failed, [key], `expected only ${key} to fail, got ${failed.join(',')}`);
  assert.ok(d.reason.length > 10, 'the admin is given the exact reason');
  return d;
}

test('clean papers → verify, eight of eight', () => {
  const d = decideAutoVerify(clean());
  assert.equal(d.decision, 'verify', d.reason);
  assert.equal(d.checks.length, 8);
  assert.ok(d.checks.every((c) => c.pass));
  assert.deepEqual(
    d.checks.map((c) => c.label),
    [
      'All three business papers read',
      'The name agrees across them',
      'Nothing expired',
      'The DTI/SEC QR is official and carries the same number',
      'The number and TIN are on no other shop',
      'The reader was confident',
      'The BIR 2303 and the permit match',
      'The owner’s ID is the owner on the papers',
    ],
  );
});

/* 7 */
test('7 fails alone — the BIR 2303 and the permit name different barangays; both addresses are shown', () => {
  const i = clean();
  paper(i, 'mayors_permit').model = { ...paper(i, 'mayors_permit').model!, barangay: 'Kapitolyo', address: '9 Other St' };
  const d = onlyFails(i, 'bir_matches_permit');
  assert.match(d.reason, /BIR 2303: ".*San Antonio.*" · permit: ".*Kapitolyo.*"/);
});
test('7 fails alone — a different city, or no barangay read', () => {
  const i = clean();
  paper(i, 'bir_2303').model = { ...paper(i, 'bir_2303').model!, city: 'Makati' };
  onlyFails(i, 'bir_matches_permit');
  const j = clean();
  paper(j, 'mayors_permit').model = { ...paper(j, 'mayors_permit').model!, barangay: null };
  onlyFails(j, 'bir_matches_permit');
});
test('7 — "Brgy. Sto. Niño, City of Pasig" and "Barangay Santo Nino, Pasig City" are one place', () => {
  const i = clean();
  paper(i, 'bir_2303').model = { ...paper(i, 'bir_2303').model!, barangay: 'Brgy. Sto. Niño', city: 'City of Pasig' };
  paper(i, 'mayors_permit').model = { ...paper(i, 'mayors_permit').model!, barangay: 'Santo Nino', city: 'Pasig City' };
  assert.equal(decideAutoVerify(i).decision, 'verify');
});

test('THE SHOP NAME IS FREE — a shop name different from the DTI name still auto-verifies', () => {
  // The decision is never even given the shop name: only the papers' registered names.
  const i = clean() as AutoVerifyInput & { businessName?: string };
  i.businessName = 'BLOOMS BY JUAN — A COMPLETELY DIFFERENT SHOP NAME';
  assert.equal(decideAutoVerify(i).decision, 'verify');
  const src = readFileSync(join(WEB, 'lib', 'auto-verify.ts'), 'utf8');
  assert.ok(!/business_name|businessName/.test(stripComments(src)), 'the automatic name check reads the shop name');
});

test('TIN branch codes: 9, 12 or 14 digits; same base + different branch is not the same TIN', () => {
  assert.equal(tinParts('123-456-789-00001')?.branch, 1);
  assert.equal(tinParts('123-456-789-000')?.branch, 0);
  assert.equal(tinParts('123456789')?.branch, 0);
  assert.equal(tinParts('123-456-789-0000'), null, 'a 13-digit TIN is not one');
  assert.notDeepEqual(tinParts('123-456-789-00001'), tinParts('123-456-789-00002'));
  assert.deepEqual(tinParts('123-456-789-000'), tinParts('123-456-789-00000'), 'the head office either way');
});

/* 1 */
test('1 fails alone — a paper not read', () => {
  const i = clean();
  paper(i, 'bir_2303').model = null;
  const d = decideAutoVerify(i);
  assert.equal(d.decision, 'to_admin');
  assert.equal(d.checks.find((c) => c.key === 'papers_read')!.pass, false);
});
test('1 fails alone — a line listed as unreadable', () => {
  const i = clean();
  paper(i, 'mayors_permit').model = { ...paper(i, 'mayors_permit').model!, couldNotRead: ['address'] };
  onlyFails(i, 'papers_read');
});
test('1 fails alone — the wrong kind of paper in a box', () => {
  const i = clean();
  paper(i, 'mayors_permit').model = { ...paper(i, 'mayors_permit').model!, registry: 'bir' };
  onlyFails(i, 'papers_read');
});
test('1 fails alone — a damaged / refused file', () => {
  const i = clean();
  paper(i, 'mayors_permit').fileProblem = 'The PDF does not open — it may be damaged.';
  onlyFails(i, 'papers_read');
});
test('TYPED VALUES NEVER AUTO-VERIFY — a manual slot goes to a person even when every value is perfect', () => {
  const i = clean();
  paper(i, 'mayors_permit').manual = true;
  const d = onlyFails(i, 'papers_read');
  assert.match(d.reason, /typed in by the supplier/);
});

/* 2 */
test('2 fails alone — a different name; "similar" never passes', () => {
  const i = clean();
  // The DTI paper differs (the BIR ↔ permit pair is check 7's, so it is left matching).
  paper(i, 'dti_certificate').model = { ...paper(i, 'dti_certificate').model!, accountName: 'LIWANAG BLOOM EVENT STYLING', ownerName: 'JUAN DELA CRUS' };
  const d = onlyFails(i, 'name_agrees');
  assert.match(d.reason, /LIWANAG BLOOM EVENT STYLING/);
  assert.match(d.reason, /% alike/);
});
test('names fold case, punctuation, &/and and legal suffixes — then must match EXACTLY', () => {
  assert.equal(foldBusinessName('Rosa & Co. Catering, INC.'), foldBusinessName('ROSA AND CO CATERING'));
  assert.equal(foldBusinessName('Bituin Enterprises'), foldBusinessName('BITUIN ENTERPRISE'));
  assert.equal(foldBusinessName('Bituin Corp.'), 'bituin');
  assert.equal(foldBusinessName('Co Ling Catering'), 'co ling catering', 'a leading "Co" is a name, not a suffix');
  assert.notEqual(foldBusinessName('Bituin Photo'), foldBusinessName('Bituin Photos'));
  assert.ok(nameSimilarity('Bituin Photo', 'Bituin Photos') > 0.85, 'shown as close…');
});
test('a sole proprietor: the owner name carries the match when the trade names differ', () => {
  const i = clean();
  paper(i, 'mayors_permit').model = { ...paper(i, 'mayors_permit').model!, accountName: 'JDC LIGHTS' };
  assert.equal(decideAutoVerify(i).decision, 'verify');
});

/* 3 */
test('3 fails alone — an expired permit', () => {
  const i = clean();
  paper(i, 'mayors_permit').model = { ...paper(i, 'mayors_permit').model!, expirationDate: '2026-11-13' };
  onlyFails(i, 'nothing_expired');
});
test("3 fails alone — last year's permit, and a permit with no date", () => {
  const i = clean();
  i.todayManila = '2027-02-03';
  paper(i, 'mayors_permit').model = { ...paper(i, 'mayors_permit').model!, expirationDate: '2026-12-31' };
  onlyFails(i, 'nothing_expired');
  // Sent by January 31 it is taken, whenever the check runs (`last-years-permit.test.ts`).
  paper(i, 'mayors_permit').sentOn = '2027-01-30';
  const taken = decideAutoVerify(i).checks.find((c) => c.key === 'nothing_expired')!;
  assert.equal(taken.pass, true);
  assert.match(taken.detail, /last year's, accepted until January 31/);
  const j = clean();
  paper(j, 'mayors_permit').model = { ...paper(j, 'mayors_permit').model!, expirationDate: null };
  // W1-B34: a permit with no valid-until is also missing a line every permit prints, so it is not Recognised either.
  assert.deepEqual(decideAutoVerify(j).checks.filter((c) => !c.pass).map((c) => c.key), ['papers_read', 'nothing_expired']);
});
test('3 fails alone — an expired DTI certificate; a BIR with no expiry passes', () => {
  const i = clean();
  paper(i, 'dti_certificate').model = { ...paper(i, 'dti_certificate').model!, expirationDate: '2025-01-01' };
  onlyFails(i, 'nothing_expired');
  assert.equal(decideAutoVerify(clean()).checks.find((c) => c.key === 'nothing_expired')!.detail.includes('BIR 2303 has no expiry date'), true);
});

/* 4 */
test('4 fails alone — a COPIED official QR whose number differs from the paper', () => {
  const i = clean();
  paper(i, 'dti_certificate').qrTexts = ['https://bnrs.dti.gov.ph/verify?bn=9900001'];
  const d = onlyFails(i, 'qr_official');
  assert.match(d.reason, /different number/);
});
test('4 fails alone — a look-alike host', () => {
  // 🧾 2 Dec 2026: plain `http://bnrs.dti.gov.ph/…` left this list — it is what DTI really prints (the owner's own
  // certificate). The scheme proves nothing a forger could not print; the HOST and the NUMBER do (see the real-QR test).
  for (const evil of ['https://bnrs.dti.gov.ph.evil.com/verify?bn=5512034', 'https://evil-dti.gov.ph/?bn=5512034', 'https://dti.gov.ph@evil.com/?bn=5512034', 'http://bnrs.dti.gov.ph.evil.com/verify?bn=5512034']) {
    const i = clean();
    paper(i, 'dti_certificate').qrTexts = [evil];
    onlyFails(i, 'qr_official');
  }
});
test('4 — the number must be a whole token, not a substring of a longer one', () => {
  assert.equal(urlCarriesNumber('https://bnrs.dti.gov.ph/v?bn=55120345', '5512034'), false);
  assert.equal(urlCarriesNumber('https://bnrs.dti.gov.ph/v/5512034', '5512034'), true);
  assert.equal(urlCarriesNumber('https://bnrs.dti.gov.ph/v?bn=5512034', 'BN 5512-034'), false, 'the B N letters are part of the folded number');
});
test('4 fails alone — no QR; a SEC paper with a DTI QR', () => {
  const i = clean();
  paper(i, 'dti_certificate').qrTexts = [];
  onlyFails(i, 'qr_official');
  const j = clean();
  paper(j, 'dti_certificate').model = { ...paper(j, 'dti_certificate').model!, registry: 'sec', issuer: ISSUED_BY.sec };
  onlyFails(j, 'qr_official');
});
const live = (over: Partial<LivePageResult>): LivePageResult => ({
  url: 'https://bnrs.dti.gov.ph/verify?bn=5512034', outcome: 'reached', httpStatus: 200, numberOnPage: true,
  nameOnPage: true, status: 'Registered', validity: null, scriptOnly: false, note: '', ...over,
});
test('4 — a live page that disagrees fails; one that agrees is recorded as stronger; an unreachable one falls back', () => {
  const i = clean();
  i.livePage = live({ nameOnPage: false });
  onlyFails(i, 'qr_official');
  const j = clean();
  j.livePage = live({});
  assert.match(decideAutoVerify(j).checks.find((c) => c.key === 'qr_official')!.detail, /registry page shows the same/);
  for (const outcome of ['timeout', 'unreachable', 'redirect_off_list', 'blocked_address'] as const) {
    const k = clean();
    k.livePage = live({ outcome, numberOnPage: null, nameOnPage: null });
    assert.equal(decideAutoVerify(k).decision, 'verify', `a ${outcome} page falls back to the number-in-link rule`);
  }
  // 🏷 The page's own status (2 Dec 2026): REGISTERED is recorded; CANCELLED / EXPIRED go to a person; none read is unknown.
  const reg = clean();
  reg.livePage = live({ status: 'REGISTERED' });
  assert.match(decideAutoVerify(reg).checks.find((c) => c.key === 'qr_official')!.detail, /\(REGISTERED\)/);
  for (const bad of ['CANCELLED', 'EXPIRED', 'not registered']) {
    const c = clean();
    c.livePage = live({ status: bad });
    assert.match(onlyFails(c, 'qr_official').reason, new RegExp(bad));
  }
  const unread = clean();
  unread.livePage = live({ status: null });
  assert.equal(decideAutoVerify(unread).decision, 'verify');
  // …and never passes on its own: a page that agrees cannot rescue a copied QR.
  const m = clean();
  paper(m, 'dti_certificate').qrTexts = ['https://bnrs.dti.gov.ph/verify?bn=9900001'];
  m.livePage = live({});
  onlyFails(m, 'qr_official');
});

/* 5 */
test('5 fails alone — a duplicate TIN; a duplicate number; a lookup that could not run', () => {
  for (const dup of [{ registrationNumber: false, tin: true }, { registrationNumber: true, tin: false }, { registrationNumber: null, tin: false }]) {
    const i = clean();
    i.duplicates = dup;
    onlyFails(i, 'not_on_another_shop');
  }
});
test('5 fails alone — a TIN that is not 9–12 digits, or differs where it is printed again', () => {
  const i = clean();
  paper(i, 'bir_2303').model = { ...paper(i, 'bir_2303').model!, registrationNumber: '210-334-87', tin: null };
  // W1-B34: a 2303 without a real TIN is also missing the line every 2303 prints, so it is not Recognised either.
  assert.deepEqual(decideAutoVerify(i).checks.filter((c) => !c.pass).map((c) => c.key), ['papers_read', 'not_on_another_shop']);
  const j = clean();
  paper(j, 'mayors_permit').model = { ...paper(j, 'mayors_permit').model!, tin: '999-334-871-000' };
  onlyFails(j, 'not_on_another_shop');
  assert.equal(tinDigits('210 334 871 000'), '210334871000');
  assert.equal(tinDigits('210-334-871'), '210334871');
  assert.equal(tinDigits('21033487'), null);
  assert.equal(tinDigits('210-334-871-0000A'), null);
  assert.equal(tinDigits('210-334-871-00001'), '21033487100001', 'a 5-digit branch code is a TIN');
  assert.equal(maskTin('210-334-871-000'), '•••••••••000');
});

/* 6 */
test('6 fails alone — the model marked a line unsure', () => {
  const i = clean();
  paper(i, 'bir_2303').model = { ...paper(i, 'bir_2303').model!, unsure: ['registration_number'] };
  onlyFails(i, 'reader_confident');
});

test('THE MODEL BEING DOWN → to_admin, never a refusal', () => {
  const i = clean();
  for (const p of i.papers) p.model = null;
  const d = decideAutoVerify(i);
  assert.equal(d.decision, 'to_admin');
  assert.ok(['verify', 'to_admin'].includes(d.decision));
});

/* ── NO CLIENT PATH CAN VERIFY ───────────────────────────────────────────── */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';

const WEB = join(new URL('.', import.meta.url).pathname, '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}
const SOURCES = [...walk(join(WEB, 'app')), ...walk(join(WEB, 'lib'))];
const rel = (p: string) => p.slice(WEB.length + 1);

test('the decision engine lives in a plain server module, never a "use server" file', () => {
  const engine = stripComments(readFileSync(join(WEB, 'lib', 'verification-decision.server.ts'), 'utf8'));
  assert.ok(!/^\s*['"]use server['"]/m.test(engine), 'the engine became a server-action route');
  assert.match(engine, /^import 'server-only';/m);
});

test('only the admin actions and the automatic path call the engine', () => {
  const callers = SOURCES.filter((f) => /\bapplyApplicationDecision\s*\(/.test(stripComments(readFileSync(f, 'utf8')))).map(rel).sort();
  assert.deepEqual(callers, ['app/admin/verify/actions.ts', 'lib/auto-verify.server.ts', 'lib/verification-decision.server.ts']);
});

test('the automatic path is reached only from Submit, and nothing from the form reaches it', () => {
  const callers = SOURCES.filter((f) => /\brunAutoVerifyOnSubmit\s*\(/.test(stripComments(readFileSync(f, 'utf8')))).map(rel).sort();
  // + the admin supplier record's "Run the checks again" (owner 11 Dec 2026, ruling 18): it passes `rerunByAdminUserId`,
  // which holds the result for a person and never approves (held by lib/admin-help/supplier.test.ts).
  assert.deepEqual(callers, ['app/vendor-dashboard/shop/inline-docs-actions.ts', 'lib/admin-help/supplier.server.ts', 'lib/auto-verify.server.ts']);
  const src = stripComments(readFileSync(join(WEB, 'app', 'vendor-dashboard', 'shop', 'inline-docs-actions.ts'), 'utf8'));
  const call = src.slice(src.indexOf('runAutoVerifyOnSubmit({'), src.indexOf('runAutoVerifyOnSubmit({') + 260);
  assert.ok(!/formData|_formData/.test(call), 'the form reaches the automatic decision');
  assert.match(call, /applicationId: app\.application_id/);
  assert.match(call, /vendorProfileId: auth\.vendorProfileId/);
  // …and it runs only after the application has moved to pending_review.
  assert.ok(src.indexOf("status: 'pending_review'") < src.indexOf('runAutoVerifyOnSubmit({'));
});

test('the automatic decision reads only SEALED slots', () => {
  const s = stripComments(readFileSync(join(WEB, 'lib', 'auto-verify.server.ts'), 'utf8'));
  assert.match(s, /openSealedSlot\(k, row\.doc_uploads\?\.\[k\], key\)/);
  assert.ok(!/parsePaperRead|\.read\b(?!\()/.test(s.replace(/readFile|\.read\(\)/g, '')), 'the decision reads the unsealed display block');
  assert.match(s, /actor: \{ user_id: null \},\s*automatic:/);
});

test('verification_state is written by the engine alone in the automatic path', () => {
  for (const f of ['lib/auto-verify.server.ts', 'lib/auto-verify.ts', 'lib/paper-intake.ts', 'lib/paper-intake.server.ts', 'lib/qr-live-check.server.ts']) {
    const s = stripComments(readFileSync(join(WEB, f), 'utf8'));
    assert.ok(!/verification_state|public_visibility|\.from\('vendor_profiles'\)\s*\.update/.test(s), `${f} writes the badge itself`);
  }
});

/* 🧾 THE REAL DTI QR (owner's own certificate, 2 Dec 2026): plain http, the number base64-encoded in keyword2 */
test('4 passes — a real BNRS QR: http, and the number base64 in the link ("ODI5NzUwOA" = 8297508)', () => {
  // The server expands the base64 value first (`expandQrText`, server-only so the phone never downloads it).
  const real = expandQrText('http://bnrs.dti.gov.ph/search/search_this?keyword=&keyword2=ODI5NzUwOA');
  assert.match(real, /#decoded=8297508$/);
  assert.equal(urlCarriesNumber(real, '8297508'), true);
  assert.equal(urlCarriesNumber(real, '8297509'), false, 'a different number never matches the encoded one');
  assert.equal(urlCarriesNumber(expandQrText('http://bnrs.dti.gov.ph/search?keyword2=ODI5NzUwODk'), '8297508'), false, 'a longer number is not a match');
  assert.equal(expandQrText('not a url'), 'not a url');
  assert.equal(urlCarriesNumber('http://bnrs.dti.gov.ph/search?keyword2=ODI5NzUwOA', '8297508'), false, 'unexpanded, the pure check sees no number');
  const i = clean();
  paper(i, 'dti_certificate').qrTexts = [real];
  paper(i, 'dti_certificate').model = { ...paper(i, 'dti_certificate').model!, registrationNumber: '8297508' };
  const c = decideAutoVerify(i).checks.find((x) => x.key === 'qr_official')!;
  assert.ok(c.pass, c.detail);
});

test('4 still fails — http on a look-alike host, and a credentials-bearing link', () => {
  const i = clean();
  paper(i, 'dti_certificate').qrTexts = ['http://bnrs.dti.gov.ph.evil.com/search?keyword2=NTUxMjAzNA'];
  assert.equal(decideAutoVerify(i).checks.find((x) => x.key === 'qr_official')!.pass, false);
  paper(i, 'dti_certificate').qrTexts = ['ftp://bnrs.dti.gov.ph/5512034'];
  assert.equal(decideAutoVerify(i).checks.find((x) => x.key === 'qr_official')!.pass, false, 'only http/https');
});

test('the server expands every QR before the decision, and the pure file never ships the decoder', () => {
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const { join } = require('node:path') as typeof import('node:path');
  const server = readFileSync(join(__dirname, 'auto-verify.server.ts'), 'utf8');
  assert.match(server, /qrTexts: \(s\?\.evidence\?\.qrTexts \?\? \[\]\)\.map\(expandQrText\)/, 'the real DTI QR (base64 number) would fail check 4 again');
  const pure = readFileSync(join(__dirname, 'auto-verify.ts'), 'utf8');
  assert.doesNotMatch(pure, /qr-number-decode|base64Text|atob\(/, 'the decoder moved into a file the phone downloads (Maker budget)');
});

/* 🧑 ONE PERSON, TWO PRINTINGS (owner walk 2 Dec 2026: his real DTI + BIR 2303 read as "a different shop name") */
test('samePerson — surname first, a middle initial and a generation mark are the same person; a shared word alone is not', () => {
  assert.equal(samePerson('CASASOLA, INDALECIO S. II', 'INDALECIO SACDALAN CASASOLA II'), true);
  assert.equal(samePerson('DELA CRUZ, JUAN P.', 'JUAN PEDRO DELA CRUZ'), true);
  assert.equal(samePerson('JUAN', 'JUAN DELA CRUZ'), false, 'one shared first name is never a match');
  assert.equal(samePerson('CASASOLA, MARIA S.', 'INDALECIO SACDALAN CASASOLA'), false, 'a relative is not the owner');
  assert.equal(samePerson('JUAN DELA CRUZ', 'JUAN SANTOS'), false);
  assert.equal(samePerson('SETNAYAN SOFTWARE DEVELOPMENT SERVICE', 'INDALECIO SACDALAN CASASOLA II'), false);
});

test('2 passes — a sole proprietor whose BIR 2303 names the taxpayer surname first and prints no trade name', () => {
  const i = clean();
  paper(i, 'dti_certificate').model = { ...paper(i, 'dti_certificate').model!, ownerName: 'JUAN PEDRO DELA CRUZ' };
  paper(i, 'bir_2303').model = { ...paper(i, 'bir_2303').model!, accountName: null, ownerName: 'DELA CRUZ, JUAN P.' };
  paper(i, 'mayors_permit').model = { ...paper(i, 'mayors_permit').model!, ownerName: 'JUAN P. DELA CRUZ' };
  const d = decideAutoVerify(i);
  assert.ok(d.checks.find((c) => c.key === 'name_agrees')!.pass, d.reason);
});

test('2 still fails — the same owner on a paper that prints ANOTHER business name', () => {
  const i = clean();
  paper(i, 'dti_certificate').model = { ...paper(i, 'dti_certificate').model!, ownerName: 'JUAN PEDRO DELA CRUZ' };
  paper(i, 'bir_2303').model = { ...paper(i, 'bir_2303').model!, accountName: 'KUSINA ROSARIO CATERING', ownerName: 'DELA CRUZ, JUAN P.' };
  paper(i, 'mayors_permit').model = { ...paper(i, 'mayors_permit').model!, ownerName: 'JUAN P. DELA CRUZ' };
  assert.equal(decideAutoVerify(i).checks.find((c) => c.key === 'name_agrees')!.pass, false);
});


// ---------------------------------------------------------------------------
// 🪪 8 · The owner's ID (owner 2 Dec 2026: "National ID, Driver's License and Passport" · no selfie)
// ---------------------------------------------------------------------------

function withId(m: ModelPaperRead | null, extra: Partial<PaperEvidence> = {}): AutoVerifyInput {
  const i = clean();
  const p = paper(i, 'government_id');
  p.model = m;
  Object.assign(p, extra);
  return i;
}

test('8 fails alone — no owner’s ID was sent', () => {
  const i = clean();
  i.papers = i.papers.filter((p) => p.slotKey !== 'government_id');
  onlyFails(i, 'owner_id');
});

test('8 fails alone — the ID is somebody else’s (a manager’s own ID is not the owner’s)', () => {
  const d = onlyFails(withId(idModel({ ownerName: 'SANTOS, MARIA' })), 'owner_id');
  assert.match(d.reason, /SANTOS, MARIA/);
});

test('8 fails alone — an ID we do not take (a UMID)', () => {
  onlyFails(withId(idModel({ idType: 'other_id' })), 'owner_id');
});

test('8 fails alone — an expired license', () => {
  const d = onlyFails(withId(idModel({ expirationDate: '2026-01-01' })), 'owner_id');
  assert.match(d.reason, /ran out/);
});

test('8 fails alone — a license number that is not an LTO number', () => {
  onlyFails(withId(idModel({ idNumber: '12345' })), 'owner_id');
});

test('8 fails alone — a license that does not show the LTO as its issuer', () => {
  onlyFails(withId(idModel({ issuer: 'Acme Printing Services', readAs: 'Read as a company ID.' })), 'owner_id');
});

test('8 fails alone — typed after three tries', () => {
  onlyFails(withId(idModel(), { manual: true }), 'owner_id');
});

test('8 passes — a National ID (16 digits, no end date) and a Passport whose machine lines add up', () => {
  const philsys = idModel({ idType: 'philsys', idNumber: '4815-2963-7401-2286', expirationDate: null, issuer: 'Philippine Statistics Authority' });
  assert.equal(decideAutoVerify(withId(philsys)).decision, 'verify');
  // ICAO 9303 specimen-style line, check digits computed: number P4821937B? → 9 chars "P4821937B".
  const line2 = mrzLine('P4821937B', '900101', '300505');
  const passport = idModel({ idType: 'passport', idNumber: 'P4821937B', issuer: 'Department of Foreign Affairs', mrz: ['P<PHLDELA<CRUZ<<JUAN<<<<<<<<<<<<<<<<<<<<<<<<<', line2] });
  assert.equal(decideAutoVerify(withId(passport)).decision, 'verify', decideAutoVerify(withId(passport)).reason);
  // One wrong check digit → a person.
  const broken = line2.slice(0, 9) + String((Number(line2[9]) + 1) % 10) + line2.slice(10);
  onlyFails(withId(idModel({ idType: 'passport', idNumber: 'P4821937B', issuer: 'Department of Foreign Affairs', mrz: ['P<PHLX', broken] })), 'owner_id');
});

test('8 — an SEC company prints no owner, so a person checks the ID holder', () => {
  const i = clean();
  paper(i, 'dti_certificate').model = { ...paper(i, 'dti_certificate').model!, ownerName: null };
  paper(i, 'bir_2303').model = { ...paper(i, 'bir_2303').model!, ownerName: null };
  const d = decideAutoVerify(i);
  assert.equal(d.decision, 'to_admin');
  assert.ok(d.checks.find((c) => c.key === 'owner_id' && !c.pass));
});

function mrzLine(num: string, dob: string, exp: string): string {
  const cd = (f: string) => {
    const w = [7, 3, 1];
    let sum = 0;
    for (let k = 0; k < f.length; k++) {
      const ch = f[k]!;
      const v = ch >= '0' && ch <= '9' ? ch.charCodeAt(0) - 48 : ch >= 'A' && ch <= 'Z' ? ch.charCodeAt(0) - 55 : 0;
      sum += v * w[k % 3]!;
    }
    return String(sum % 10);
  };
  const n = num.padEnd(9, '<');
  const line = `${n}${cd(n)}PHL${dob}${cd(dob)}M${exp}${cd(exp)}`;
  return line.padEnd(44, '<');
}
