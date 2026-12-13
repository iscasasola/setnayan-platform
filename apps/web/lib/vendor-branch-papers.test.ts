import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { INTAKE_MESSAGE, mergeIntake, type IntakeSlot, type PageRead } from './paper-intake';
import type { ModelPaperRead } from './verification-paper-read';
import {
  BRANCH_PAPER_SLOTS,
  branchPaperFolder,
  branchPaperKeys,
  branchPapersComplete,
  isBranchPaperSlot,
} from './vendor-branch-papers';

/**
 * 🏬 A BRANCH'S OWN TWO PAPERS (owner 8 Dec 2026, Q2: "each branch needs its own Business Permit and its own BIR 2303;
 * the DTI/SEC and the owner's ID come from the main shop"). All SYNTHETIC.
 */

const KEY = 'test-only-derived-key-not-a-secret';
const CTX = { nowIso: '2026-11-14T02:00:00.000Z', todayManila: '2026-11-14', key: KEY };
const BRANCH = { ...CTX, onlySlots: BRANCH_PAPER_SLOTS };
const m = (over: Partial<ModelPaperRead>): ModelPaperRead => ({
  registry: 'dti', accountName: 'SAMPLE BLOOMS', ownerName: 'JUAN DELA CRUZ', registrationNumber: '5512034',
  rdo: null, address: '1 Sample St, Cebu City', city: 'Cebu City', barangay: null, expirationDate: null, readAs: null,
  couldNotRead: [], tin: null, unsure: [], ...over,
});
const page = (r2Key: string, model: ModelPaperRead | null): PageRead => ({ r2Key, page: null, fileProblem: null, model, qrTexts: [] });

test('the two papers a branch sends are its Business Permit and its BIR 2303 — never the DTI/SEC or the ID', () => {
  assert.deepEqual([...BRANCH_PAPER_SLOTS].sort(), ['bir_2303', 'mayors_permit']);
  assert.equal(isBranchPaperSlot('dti_certificate'), false);
  assert.equal(isBranchPaperSlot('government_id'), false);
  assert.equal(isBranchPaperSlot('bir_2303'), true);
});

test('complete only when BOTH papers carry a file — the same test the database makes', () => {
  assert.equal(branchPapersComplete({}), false);
  assert.equal(branchPapersComplete({ bir_2303: { r2_key: 'a' } }), false);
  assert.equal(branchPapersComplete({ bir_2303: { r2_key: 'a' }, mayors_permit: { r2_key: '  ' } }), false);
  assert.equal(branchPapersComplete({ bir_2303: { r2_key: 'a' }, mayors_permit: { r2_key: 'b' } }), true);
  assert.equal(branchPapersComplete(null), false);
  assert.equal(branchPapersComplete([]), false);
  assert.deepEqual(branchPaperKeys({ bir_2303: { r2_key: 'a' }, mayors_permit: { r2_key: 'b' }, dti_certificate: { r2_key: 'x' } }), ['a', 'b']);
});

test('a branch paper is filed inside the shop’s own private verification folder, one folder per branch', () => {
  assert.equal(branchPaperFolder('vp1', 'b1'), 'vendors/vp1/verification/branches/b1');
  // The folder pin that guards the shop's papers (`vendors/<id>/verification/`) guards these too.
  assert.ok(branchPaperFolder('vp1', 'b1').startsWith('vendors/vp1/verification/'));
});

test('the branch upload place files ONLY its two papers — a DTI sent to it is refused, not a try, not kept', () => {
  const r = mergeIntake(
    {},
    [
      page('dti', m({ registry: 'dti' })),
      page('permit', m({ registry: 'lgu', expirationDate: '2026-12-31' })),
      page('bir', m({ registry: 'bir', registrationNumber: '210-334-871-001' })),
    ],
    BRANCH,
  );
  assert.equal(r.next.dti_certificate, undefined, 'a branch never holds a DTI');
  assert.equal((r.next.mayors_permit as IntakeSlot | undefined)?.r2_key, 'permit');
  assert.equal((r.next.bir_2303 as IntakeSlot | undefined)?.r2_key, 'bir');
  assert.equal(r.reports[0]!.outcome, 'other');
  assert.equal(r.reports[0]!.message, INTAKE_MESSAGE.notABranchPaper);
  assert.ok(r.discard.includes('dti'), 'the refused file is not kept');
  // The SAME page sent to the shop's place files as its DTI — the branch rule is the place's, not the reader's.
  const shop = mergeIntake({}, [page('dti', m({ registry: 'dti' }))], CTX);
  assert.equal((shop.next.dti_certificate as IntakeSlot | undefined)?.r2_key, 'dti');
});

test('the server refuses a branch before the shop is verified, and a second request while one is open', () => {
  // The plain answers ride the add action BEFORE the insert; the database refuses the same two
  // (`tests/db/a-branch-waits-for-its-papers-one-at-a-time.db.test.ts`).
  const src = readFileSync(path.join(__dirname, '../app/vendor-dashboard/branches/actions.ts'), 'utf8');
  const add = src.slice(src.indexOf('export async function createBranch'), src.indexOf('export async function renewBranch'));
  const verified = add.indexOf("if (verification !== 'verified') return err(SHOP_NOT_VERIFIED);");
  const oneAtATime = add.indexOf('if (waiting) return err(');
  const insert = add.indexOf(".from('vendor_branches').insert(");
  assert.ok(verified > 0, 'the add action no longer asks for a verified shop');
  assert.ok(oneAtATime > 0, 'the add action no longer refuses a second open request');
  assert.ok(insert > oneAtATime && oneAtATime > verified, 'both refusals must come before the insert');
  // Cancel is for an accepted branch only; a request is deleted instead.
  const cancel = src.slice(src.indexOf('export async function cancelBranch'));
  assert.match(cancel.slice(0, cancel.indexOf('\n}\n')), /\.eq\('review_state', 'accepted'\)/);
});

test('no admin tool accepts a branch without both papers — the one writer asks before it writes', () => {
  const src = readFileSync(path.join(__dirname, 'vendor-branch-review.server.ts'), 'utf8');
  const decide = src.slice(src.indexOf('export async function decideBranchRequest'), src.indexOf('export type WaitingBranchRequest'));
  const ask = decide.indexOf('if (!branchPapersComplete(');
  const write = decide.indexOf(".update(");
  assert.ok(ask > 0, 'the accept no longer asks for both papers');
  assert.ok(write > ask, 'the papers must be asked for before the decision is written');
  // Only a WAITING request is decided, and the update is pinned to it (a raced second press moves nothing).
  assert.match(decide, /if \(branch\.review_state !== 'waiting'\)/);
  assert.match(decide, /\.eq\('review_state', 'waiting'\)/);
  // The supplier is told through the allowlisted status notice.
  assert.match(decide, /notifyVendorStatusChange\(/);
});

test('the supplier screen: Add waits while a request is open; the request has Send for review and Delete request', () => {
  const src = readFileSync(path.join(__dirname, '../app/vendor-dashboard/_components/branch-manager.tsx'), 'utf8');
  assert.match(src, /<ActionButton tone="brand" icon=\{Plus\} label="Add a branch" waiting \/>/);
  assert.match(src, /label="Send for review"/);
  assert.match(src, /label="Delete request"/);
  assert.match(src, /routes\.vendorDashboard\.verify\(\)/, 'before the shop is verified, one line links to its papers');
  // The add form asks for the name only — the place comes from the permit.
  const add = src.slice(src.indexOf('function AddBranchForm('), src.indexOf('function BranchRequestCard('));
  assert.doesNotMatch(add, /branch_city|branch_latitude|BranchPinMap/);
});
