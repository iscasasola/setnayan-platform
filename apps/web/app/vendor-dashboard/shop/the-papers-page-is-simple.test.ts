/**
 * the-papers-page-is-simple.test.ts — 📄 THE SUPPLIER'S "VERIFICATION AND DOCUMENTS" PAGE, KEPT SIMPLE.
 *
 * Owner rulings, 2 Dec 2026 (verbatim):
 *   · "if they submitted a different document, how can they delete the uploaded file?"
 *   · "Business permit cannot be detected."  ·  "each city has a different mayors permit"
 *   · "make that page also simple and easy to upload."
 *   · "on settings > papers — Verification and documents. no need for the portfolio samples, no need client
 *      reference, but yes on the social media. paste a link. and we auto detect what it is. and add another link."
 *   · "so just like documents 1 upload for the documents" · "for the link they can just type and put ',' or just keep
 *      adding."
 *
 * Pinned here:
 *   1 · portfolio samples and client references are not on the supplier page (stored data and the admin desk stay);
 *   2 · social media is ONE box: split, detected, newest-per-site said out loud, × to remove, saved in the old shape;
 *   3 · a filed paper can be removed only while editable, through a scoped server intent that deletes storage;
 *   4 · the intake logs every refused / unplaced page with no bytes, no key and no TIN;
 *   5 · a barangay clearance is told apart, and a permit is recognised whatever its city's layout.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import { detailsFigures } from '@/lib/shop-section-figures';
import { addLinks, classifyLink, removeLink, splitLinkInput } from '@/lib/social-links-box';
import { parseSocialLinks } from '@/lib/vendor-verification';
import {
  INTAKE_MESSAGE,
  intakeAuditEntries,
  maskLongNumbers,
  mergeIntake,
  removeFiledPaper,
  type PageRead,
} from '@/lib/paper-intake';
import { paperState, sawLine } from '@/lib/paper-intake-shared';
import { isBarangayClearance, isRecognisedRead, notRecognisedBecause } from '@/lib/paper-recognised';
import { PAPER_READ_PROMPT, type ModelPaperRead } from '@/lib/verification-paper-read';

const WEB = process.cwd();
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const DOCS = 'app/vendor-dashboard/shop/_components/docs-body.tsx';
const PLACE = 'app/vendor-dashboard/shop/_components/paper-upload-place.tsx';
const ACTIONS = 'app/vendor-dashboard/shop/inline-docs-actions.ts';
const SERVER = 'lib/paper-intake.server.ts';

const KEY = 'test-only-derived-key-not-a-secret';
const CTX = { nowIso: '2026-12-02T02:00:00.000Z', todayManila: '2026-12-02', key: KEY };
const m = (over: Partial<ModelPaperRead>): ModelPaperRead => ({
  registry: 'lgu', accountName: 'LIWANAG BLOOMS', ownerName: null, registrationNumber: null, rdo: null, address: null,
  city: null, barangay: null, expirationDate: null, readAs: null, couldNotRead: [], tin: null, unsure: [],
  issuer: null, markings: [], ...over,
});
const page = (r2Key: string, model: ModelPaperRead | null, extra: Partial<PageRead> = {}): PageRead => ({
  r2Key, page: null, fileProblem: null, model, qrTexts: [], ...extra,
});

// ── 1 · Portfolio + references are gone from the supplier page ────────────────────────────────────────────────────

test('1 · the papers page asks for the three papers and social media — no portfolio, no client references', () => {
  const docs = code(DOCS);
  assert.match(docs, /<PaperUploadPlace\b/, 'the one upload place is gone');
  assert.match(docs, /VENDOR_DOC_SLOTS\.find\(\(s\) => s\.key === 'social_media'\)/, 'social media is no longer found in the slot list');
  for (const gone of [/portfolio/i, /client_references|ClientReferencesInput|client reference/i, /OPTIONAL_DOC_SLOTS/, /<FileUpload\b/]) {
    assert.doesNotMatch(docs, gone, `the papers page still draws ${gone}`);
  }
  // The admin side keeps reading what older applications stored.
  assert.match(code('app/admin/verify/page.tsx'), /client_references/, 'the admin desk stopped reading stored references');
});

// ── 2 · Social media is ONE box ──────────────────────────────────────────────────────────────────────────────────

test('2a · one box splits on a comma, a space or a new line — a phone number keeps its spaces', () => {
  assert.deepEqual(splitLinkInput('facebook.com/liwanag, instagram.com/liwanag tiktok.com/@liwanag\nliwanag.ph'), [
    'facebook.com/liwanag',
    'instagram.com/liwanag',
    'tiktok.com/@liwanag',
    'liwanag.ph',
  ]);
  assert.deepEqual(splitLinkInput('+63 917 123 4567, @liwanag'), ['+63 917 123 4567', '@liwanag']);
});

test('2b · each link is detected: a known site, a phone → WhatsApp, a handle → Telegram, any other address → Website', () => {
  assert.equal(classifyLink('https://www.facebook.com/liwanag'), 'facebook');
  assert.equal(classifyLink('instagram.com/liwanag'), 'instagram');
  assert.equal(classifyLink('+63 917 123 4567'), 'whatsapp');
  assert.equal(classifyLink('@liwanagblooms'), 'telegram');
  assert.equal(classifyLink('liwanagblooms.ph'), 'website');
  assert.equal(classifyLink('hello'), null, 'a plain word is not a link');
});

test('2c · a second link for the same site keeps the NEWEST and says so; the stored shape is unchanged', () => {
  const first = addLinks({}, 'facebook.com/old');
  const r = addLinks(first.next, 'facebook.com/new, liwanag.ph, nope');
  assert.deepEqual(r.next, { facebook: 'facebook.com/new', website: 'liwanag.ph' });
  assert.deepEqual(r.replaced, ['facebook']);
  assert.deepEqual(r.notLinks, ['nope']);
  // The map the admin and every reader parse, byte for byte the old shape.
  assert.deepEqual(parseSocialLinks(r.next), r.next);
  assert.deepEqual(removeLink(r.next, 'facebook'), { website: 'liwanag.ph' });
});

test('2d · the page draws ONE box with × per link, saves on add and remove, and says when a link was replaced', () => {
  const docs = code(DOCS);
  assert.doesNotMatch(docs, /SOCIAL_PLATFORMS\.map/, 'the ten labelled inputs are back');
  assert.equal((docs.match(/<input\b/g) ?? []).length, 1, 'the social box is not ONE input');
  assert.match(docs, /aria-label=\{`Remove your \$\{siteLabel\(site\)\} link`\}/, 'a link has no × to remove it');
  assert.match(docs, /addLinks\(links, raw\)/);
  assert.match(docs, /replaced the earlier one/, 'a replaced link is dropped silently');
  assert.match(docs, /fd\.set\('social_json', JSON\.stringify\(next\)\)/, 'add/remove does not save');
  assert.doesNotMatch(docs, /Save links/, 'a separate Save button is back');
});

// ── 3 · A filed paper can be removed — only while editable, only the caller's own ───────────────────────────────

test('3a · removing a paper empties its slot entirely — no file, no read, no tries — and keeps only Setnayan’s asks', () => {
  const filed = mergeIntake({}, [page('r2://setnayan-vendor-verification/vendors/vp/verification/papers/a.jpg', m({ registry: 'bir', registrationNumber: '210334871000', ownerName: 'X' }))], CTX).next;
  const r = removeFiledPaper({ ...filed, bir_2303: { ...(filed.bir_2303 as object), attempts: 2 } }, 'bir_2303');
  assert.equal(r.removed, true);
  assert.equal(r.next.bir_2303, undefined, 'the slot kept something that could later count as read');
  assert.equal(paperState(r.next.bir_2303, null).kind, 'waiting', 'a removed paper still reads as in');
  const back = removeFiledPaper({ mayors_permit: { r2_key: 'k', attempts: 1, sent_back: { reason: 'Blurred' } } }, 'mayors_permit');
  assert.deepEqual(back.next.mayors_permit, { attempts: 0, sent_back: { reason: 'Blurred' } });
  assert.equal(removeFiledPaper({}, 'dti_certificate').removed, false);
});

test('3b · the Remove is on a filed paper ONLY while the papers are editable, and it asks first', () => {
  const place = code(PLACE);
  assert.match(place, /const removable = !locked && st\.isIn && Boolean\(s\?\.r2_key\)/, 'Remove is offered while locked or on an empty paper');
  assert.match(place, /<SwipeToDelete[\s\S]{0,200}word="Remove"/, 'a filed paper has no Remove');
  assert.match(place, /await confirm\(\{[\s\S]{0,300}destructive: true/, 'removing does not ask first');
  assert.match(place, /fd\.set\('intent', 'remove_paper'\)/);
});

test('3c · the remove intent is scoped to the caller’s own draft and deletes the file from storage', () => {
  const actions = code(ACTIONS);
  assert.match(actions, /if \(intent === 'remove_paper'\) \{\s*return removePaperIntent\(auth, formData\)/);
  const body = actions.slice(actions.indexOf('async function removePaperIntent('), actions.indexOf('async function countsFor('));
  assert.ok(body.length > 400, 'removePaperIntent is gone');
  assert.match(body, /latestOrWhy\(auth\.supabase, auth\.vendorProfileId\)/, 'the shop is not the session’s own');
  assert.match(body, /app\.status !== 'draft'/, 'a paper can be removed while waiting for review');
  assert.match(body, /\.eq\('vendor_profile_id', auth\.vendorProfileId\)\s*\.eq\('status', 'draft'\)/, 'the write is not scoped to the caller’s draft');
  assert.match(body, /row\.vendor_profile_id !== auth\.vendorProfileId/);
  assert.match(body, /deletePaperFile\(key, auth\.vendorProfileId\)/, 'the file is not deleted from storage');
  assert.doesNotMatch(body, /resolveEditableDraft/, 'a remove could start a new draft');
  assert.match(code(SERVER), /export async function deletePaperFile[\s\S]{0,200}vendorVerificationDocPolicy\(vendorProfileId\)/, 'the delete is not folder-pinned');
});

// ── 4 · Refused pages are logged, with nothing private ───────────────────────────────────────────────────────────

test('4 · every refused or unplaced page is logged — the reader’s guess, never bytes, a key or a TIN', () => {
  const pages = [
    page('r2://b/k-other', m({ registry: 'other', readAs: 'Read as a Barangay Business Clearance, TIN 210-334-871-000.', issuer: 'Office of the Punong Barangay', couldNotRead: ['address'] })),
    page('r2://b/k-file', null, { fileProblem: 'That file is damaged.' }),
    page('r2://b/k-ok', m({ registry: 'lgu', expirationDate: '2026-12-31', issuer: 'Office of the City Mayor, Pasig City' })),
  ];
  const r = mergeIntake({}, pages, CTX);
  const entries = intakeAuditEntries(pages, r.reports);
  assert.equal(entries.length, 2, 'the filed permit was logged, or a refusal was not');
  const json = JSON.stringify(entries);
  assert.doesNotMatch(json, /r2:\/\/|k-other|k-file|https?:\/\//, 'a file key or link reached the log');
  assert.doesNotMatch(json, /210-334-871-000|210334871/, 'a TIN reached the log');
  assert.equal(entries[0]!.registry, 'other');
  assert.match(String(entries[0]!.read_as), /Barangay Business Clearance/);
  assert.deepEqual(entries[0]!.could_not_read, ['address']);
  assert.equal(maskLongNumbers('valid 2026-12-31'), 'valid 2026-12-31', 'a date was masked as if it were a number');
  const server = code(SERVER);
  assert.match(server, /logRefusals\(args\.admin, targetTable, targetId, args\.vendorProfileId, intakeAuditEntries\(pages, out\.reports\)\)/);
  assert.match(server, /from\('admin_audit_log'\)\.insert/);
});

// ── 5 · Barangay clearance vs. any city's permit ─────────────────────────────────────────────────────────────────

test('5a · a barangay clearance is told apart, and the supplier is told which paper to bring', () => {
  const clearance = m({ registry: 'other', readAs: 'Read as a Barangay Business Clearance for LIWANAG BLOOMS.', issuer: 'Office of the Punong Barangay, Brgy. San Antonio' });
  assert.equal(isBarangayClearance(clearance), true);
  const r = mergeIntake({}, [page('c', clearance)], CTX);
  assert.equal(r.reports[0]!.message, INTAKE_MESSAGE.barangayClearance);
  assert.match(INTAKE_MESSAGE.barangayClearance, /barangay clearance — we need the Mayor’s \/ Business Permit from city hall/);
  assert.equal(r.next.mayors_permit, undefined, 'a barangay clearance was filed as the permit');
  // Even when the reader mis-called it a permit:
  const misread = mergeIntake({}, [page('c2', { ...clearance, registry: 'lgu', expirationDate: '2026-12-31' })], CTX);
  assert.equal(misread.next.mayors_permit, undefined);
  assert.equal(isRecognisedRead({ ...clearance, registry: 'lgu', expirationDate: '2026-12-31', issuer: 'City of Pasig' }), false);
  assert.equal(sawLine(clearance.readAs), 'We read this as a Barangay Business Clearance for LIWANAG BLOOMS.');
  assert.match(code(PLACE), /sawLine\(r\.saw\)/, 'the screen does not say what the reader saw');
  assert.match(PAPER_READ_PROMPT, /Barangay Business Clearance[^\n]*is NOT a Mayor's Permit[^\n]*"other"/);
});

test('5b · a permit is Recognised whatever its city’s layout — only a business name and a year are required', () => {
  const permits: ModelPaperRead[] = [
    // A city's, in BPLO wording, no owner and no permit number printed.
    m({ issuer: 'Business Permits and Licensing Office, City of Pasig', expirationDate: '2026-12-31', readAs: 'Read as a Business Permit for LIWANAG BLOOMS.' }),
    // A municipality's, with only the year.
    m({ issuer: 'Office of the Municipal Mayor, Municipality of Taytay, Province of Rizal', readAs: 'Read as a Mayor’s Permit 2026 for LIWANAG BLOOMS.' }),
    // Titled "Permit to Operate", issued by a licensing "Services" office.
    m({ issuer: 'Republic of the Philippines · Province of Cebu · Business Permit and Licensing Services', expirationDate: '2026-12-31', readAs: 'Read as a Permit to Operate for LIWANAG BLOOMS.' }),
  ];
  for (const p of permits) assert.equal(notRecognisedBecause(p), null, `${p.issuer} → ${notRecognisedBecause(p)}`);
  // Still needs a name and a year; still needs a government issuer.
  assert.notEqual(notRecognisedBecause(m({ issuer: 'City of Pasig', expirationDate: null, readAs: 'Read as a permit.' })), null);
  assert.notEqual(notRecognisedBecause(m({ issuer: 'Pasig Printing Services Inc.', expirationDate: '2026-12-31' })), null);
  assert.match(PAPER_READ_PROMPT, /"lgu"[^\n]*Permit to Operate[^\n]*Municipal Permit[^\n]*BPLO/);
});

test('6 · a read that failed is said, never "none on file": no second draft, no "upload first"', () => {
  const actions = code(ACTIONS);
  // The loader lets it throw; its two screens say they couldn't load, with Try again.
  const load = actions.slice(actions.indexOf('export async function loadInlineDocs('), actions.indexOf('async function renewalIsOpen('));
  assert.match(load, /const app = await fetchLatestApplication\(auth\.supabase, auth\.vendorProfileId\);/);
  // Every writer answers in words before it reads "no draft" out of it.
  assert.equal(actions.match(/if \('why' in latest\) return \{ ok: false, error: latest\.why \};/g)?.length, 4);
  assert.doesNotMatch(actions, /fetchLatestApplication\([^)]*\)\.catch\(\(\) => null\)/);
  // …and no screen counts papers it couldn't read, or asks for ones that may be in.
  const section = code('app/vendor-dashboard/shop/_components/verify-section.tsx');
  assert.match(section, /\{!submitted && !verify\.ownersOnly && verify\.measured !== false \? <SubmitBlock/);
  assert.match(section, /: failed \? null : requiredIn;/);
  assert.equal(detailsFigures({ verified: false, docsIn: null, docsTotal: 4, done: 2, of: 6 }).find((f) => f.key === 'docs')!.value, null);
});

/** A client that answers the application read with `app`, the shop's owner with `owner`, for the login `me`. */
function shopClient({ app, owner, me, ownerError }: { app: object | null; owner: string; me: string | null; ownerError?: boolean }) {
  const answer = (table: string) =>
    table === 'vendor_profiles'
      ? ownerError ? { data: null, error: { message: 'refused' } } : { data: { user_id: owner }, error: null }
      : { data: app, error: null };
  const q = (table: string): unknown =>
    new Proxy({}, { get: (_t, k) => (k === 'maybeSingle' ? async () => answer(table) : () => q(table)) });
  return { from: q, auth: { getUser: async () => ({ data: { user: me ? { id: me } : null } }) } } as never;
}

test('7 · "none sent" is said to the owner only: a teammate is told whose papers they are', async () => {
  const { fetchLatestApplication, PapersAreTheOwners } = await import('@/lib/vendor-verification');
  assert.equal(await fetchLatestApplication(shopClient({ app: null, owner: 'a', me: 'a' }), 'v'), null);
  assert.equal(await fetchLatestApplication(shopClient({ app: null, owner: 'a', me: null }), 'v'), null);
  await assert.rejects(fetchLatestApplication(shopClient({ app: null, owner: 'a', me: 'b' }), 'v'), PapersAreTheOwners);
  await assert.rejects(fetchLatestApplication(shopClient({ app: null, owner: 'a', me: 'b', ownerError: true }), 'v'), (e) => !(e instanceof PapersAreTheOwners));
  // Your details' row, for a teammate: whose they are, or that they are being checked. Never "4 left".
  const { docsRow } = await import('@/lib/supplier-details');
  const docs = { measured: false, ownersOnly: true, isVerified: false, status: null, requiredIn: 0, requiredTotal: 4 } as const;
  assert.equal(docsRow(docs).badge.word, 'The owner’s');
  assert.equal(docsRow({ ...docs, status: 'pending_review' }).state, 'checking');
  assert.equal(docsRow({ ...docs, isVerified: true }).state, 'done');
  // The section draws no upload place and no Submit for them.
  const section = code('app/vendor-dashboard/shop/_components/verify-section.tsx');
  assert.match(section, /\{verify\.ownersOnly \? null : \(\s*<div className="space-y-2\.5">\s*<DocsStep/);
  assert.match(section, /key=\{submitted \? 'sent' : 'draft'\}/);
});
