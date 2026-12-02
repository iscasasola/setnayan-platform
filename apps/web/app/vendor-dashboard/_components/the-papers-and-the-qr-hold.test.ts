/**
 * the-papers-and-the-qr-hold.test.ts — 🧾📥🔦 A NEW SHOP'S STEPS 5 AND 6, AND THE TOUR AFTER THEM.
 *
 * Owner 7 Nov 2026 (build-sessions/PLAN-SUPPLIER-GO-LIVE-BUILD-2026-11-07.md, Track C1–C3; prototype
 * `open-shop-redesign.html` v21 — "Send your documents", "Download your QR", the spotlight after step 6):
 *
 *   A · THE QR LEADS TO THE SHOP'S OWN PAGE, `/<slug>` (`myPageUrl`) — a shop lives at the bare address since the
 *       address move (owner 2026-11-15); never the shortlist invite. Download is the one filled button; the file keeps the shipped name.
 *   B · THE PAPERS ARE `REQUIRED_DOC_SLOT_KEYS` — never a hand list — and step 5 draws them as THE ONE UPLOAD PLACE
 *       (`PaperUploadPlace`, the same one Your details draws; 15 Nov 2026 the three Add rows left). A refused read is
 *       said, never drawn as an empty place to upload into.
 *   C · THE TOUR IS THE HOUSE SPOTLIGHT (`SpotlightMount` → dim + gliding ring), started by the download, once; its
 *       record is step 6's ✓.
 *
 * Sabotage (7 Nov 2026, each run and reverted — see the PR body): page.tsx's QR back to `buildVendorInviteUrl` ·
 * `setupPapers` filtering by a hand list · the folds mounting `MiniTour` instead of `SpotlightMount` — each RED.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request.endsWith('.css') || request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const WEB = join(import.meta.dirname, '..', '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

/**
 * Five tabs (owner 1 Dec 2026): Today no longer mounts `SupplierSetupScreen` (a new shop's setup is ROWS on Today; the
 * papers' home is Settings › Papers and the QR's is the shop). The six folds still exist as a component — the dev lab
 * mounts it — so the lab's own fixtures are drawn here directly and every assertion on steps 5 and 6 is kept.
 */
async function drawLab(docs: 'none' | 'some' | 'checking' | 'fix' | 'unread' = 'none'): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SupplierSetupScreen } = await import('./supplier-setup-screen');
  const { LAB_SHOP_QR_URL } = await import('@/app/dev/supplier-lab/today-easy-lab');
  const { labPaperPayload, labSetupDetails } = await import('@/app/dev/supplier-lab/page-lab');
  const { buildFirstStepsRail } = await import('@/lib/vendor-first-steps');
  const { offerProgress } = await import('@/lib/supplier-setup');
  const { VENDOR_CATEGORIES } = await import('@/lib/vendors');
  const { REQUIRED_DOC_COUNT } = await import('@/lib/vendor-verification');
  const { renderUrlQrSvg } = await import('@/lib/qr');
  const { TOURS } = await import('@/lib/tours');
  const { SETUP_TOUR_KEY } = await import('@/lib/supplier-setup');
  const { ToastProvider } = await import('@/app/_components/toast/toast-provider');
  const qrSvg = await renderUrlQrSvg(LAB_SHOP_QR_URL, 220);
  const labCards = [
    { id: 'c1', service: 'catering', title: 'Classic buffet', pricePhp: 450 },
    { id: 'c2', service: 'catering', title: 'Premium buffet', pricePhp: 650 },
  ];
  const rail = buildFirstStepsRail({
    verified: false,
    profileDone: 4,
    profileTotal: 6,
    hasLogo: false,
    serviceCount: labCards.length,
    docsStatus: docs === 'checking' ? 'pending_review' : docs === 'fix' ? 'rejected' : docs === 'some' ? 'draft' : 'none',
    docsIn: 0,
    docsTotal: REQUIRED_DOC_COUNT,
    submitMissing: ['Finish your business profile'],
    customerCount: 0,
    inspiration: null,
    offer: offerProgress(['catering', 'grazing_table'], labCards, new Set<string>(VENDOR_CATEGORIES)),
  });
  const script = TOURS[SETUP_TOUR_KEY].spotlight ?? null;
  return renderToStaticMarkup(
    React.createElement(
      ToastProvider,
      null,
      React.createElement(SupplierSetupScreen, {
        d: labSetupDetails(docs, 'fresh'),
        rail,
        maker: React.createElement('p', null, 'The service maker opens here'),
        qr: { svg: qrSvg, url: LAB_SHOP_QR_URL },
        tour: script ? { script, seen: false, lab: true } : null,
        paperPayload: labPaperPayload(docs),
        today: '2026-10-14',
        lab: true,
      }),
    ),
  );
}

const between = (html: string, from: string, to?: string) => {
  const i = html.indexOf(from);
  assert.ok(i >= 0, `${from} is not drawn`);
  const j = to ? html.indexOf(to, i + from.length) : -1;
  return html.slice(i, j > i ? j : undefined);
};

// ── A · the QR ────────────────────────────────────────────────────────────────────────────────────────────────────

test('A1 · the shop’s QR is the shop’s own page, /<slug> — built by myPageUrl, never the shortlist invite; Today builds none', () => {
  const page = code('app/vendor-dashboard/page.tsx');
  // Five tabs (owner 1 Dec 2026): Today builds no QR (the setup ROWS link to their homes); the QR is the shop's, drawn by
  // the setup step's component and the lab. What the QR leads to is still held here.
  assert.doesNotMatch(page, /ownPageUrl|buildVendorInviteUrl|qrUrl|renderUrlQrSvg/, 'Today builds a QR again');
  assert.doesNotMatch(page, /siteOrigin\(\)\}\/\$\{[^}]*slug/, 'a shop address is typed by hand on Today — build it through ownPageUrl / shopPath');
  assert.match(code('app/dev/supplier-lab/today-easy-lab.tsx'), /LAB_SHOP_QR_URL = myPageUrl\('https:\/\/www\.setnayan\.com', 'titanena'\)/);
  const { myPageUrl } = require('@/lib/supplier-qr-codes') as typeof import('@/lib/supplier-qr-codes');
  assert.equal(myPageUrl('https://www.setnayan.com', 'titanena'), 'https://www.setnayan.com/titanena');
});

test('A2 · drawn: the code, where it leads (/<slug>), "put it on your photos", Download filled — the shipped file name', async () => {
  const html = await drawLab();
  const qr = between(html, 'data-setup-body="qr"');
  assert.match(qr, /data-qr-card="setup-shop"/);
  assert.match(qr, /<svg/, 'step 6 draws no code');
  const words = text(qr);
  assert.match(words, /Scanning it opens your page — www\.setnayan\.com\/titanena\b/);
  assert.doesNotMatch(words, /setnayan\.com\/v\//, 'the QR line names the old /v/ address');
  assert.match(words, /Put it on your photos, posts and cards so couples find you\./);
  // Download is the filled (main) button; Share is not. The order stays Share · Copy link · Download (owner 2026-11-06).
  const dl = qr.match(/<a[^>]*data-qr-download=""[^>]*>/)?.[0] ?? '';
  assert.match(dl, /download="setnayan-shop-qr\.svg"/, 'the QR file was renamed');
  assert.match(dl, /ab-main/, 'Download is not the filled button on step 6');
  assert.doesNotMatch(qr.match(/<button[^>]*data-qr-share=""[^>]*>/)?.[0] ?? '', /ab-main/, 'Share is still filled on step 6');
  assert.match(code('app/vendor-dashboard/_components/setup-qr-step.tsx'), /SETUP_QR_FILENAME = 'setnayan-shop-qr\.svg'/);
  // The days-off row stays under it (a door kept).
  assert.match(qr, /data-form-row="setup-days-off"/);
});

// ── B · the papers ────────────────────────────────────────────────────────────────────────────────────────────────

test('B1 · the papers are REQUIRED_DOC_SLOT_KEYS — never a hand list; drawn as the ONE upload place, never three Add rows', async () => {
  const { setupPapers } = await import('@/lib/setup-papers');
  const { DOC_SLOTS, REQUIRED_DOC_SLOT_KEYS } = await import('@/lib/vendor-verification');
  const rows = setupPapers({ measured: true, status: null, uploads: {} })!;
  assert.deepEqual(rows.map((r) => r.key), DOC_SLOTS.filter((s) => REQUIRED_DOC_SLOT_KEYS.has(s.key)).map((s) => s.key));
  assert.equal(rows.length, REQUIRED_DOC_SLOT_KEYS.size);
  const src = code('lib/setup-papers.ts');
  assert.match(src, /DOC_SLOTS\.filter\(\(s\) => REQUIRED_DOC_SLOT_KEYS\.has\(s\.key\)\)/, 'the rows are not read off REQUIRED_DOC_SLOT_KEYS');
  for (const k of REQUIRED_DOC_SLOT_KEYS) assert.doesNotMatch(src, new RegExp(`'${k}'`), `lib/setup-papers.ts hand-lists ${k}`);
  // Drawn (owner 2026-11-14 "supplier papers demo approved"; 15 Nov the three Add rows left Today): one upload button
  // for all three, then the three papers in the slots' order — DTI or SEC · BIR 2303 · Business Permit.
  const docs = between(await drawLab(), 'data-setup-body="docs"', 'data-setup-body="qr"');
  assert.equal((docs.match(/data-setup-paper-place=""/g) ?? []).length, 1, 'step 5 is not the one paper place');
  const words = text(docs);
  assert.match(words, /Please upload your 4 documents here\./);
  assert.equal((words.match(/Upload your papers/g) ?? []).length, 1, 'step 5 has more than one upload button');
  assert.match(words, /Your four documents 0 of 4/);
  const i = (w: string) => words.indexOf(w);
  assert.ok(i('DTI or SEC registration') > 0 && i('DTI or SEC registration') < i('BIR 2303 Waiting') && i('BIR 2303 Waiting') < i('Business Permit Waiting'));
  // 🪪 The owner's ID is the fourth (owner 2 Dec 2026, "it is now 4 documents").
  assert.ok(i('Business Permit Waiting') < i('Owner’s ID Waiting'));
  assert.doesNotMatch(docs, /data-setup-paper="|setup-paper-add/, 'the three separate Add rows are back on Today');
});

test('B2 · how the papers stand is read off the latest application — and drawn by the one place', async () => {
  const { setupPapers } = await import('@/lib/setup-papers');
  const one = { dti_certificate: { r2_key: 'vendors/x/verification/dti_certificate/a.pdf' } };
  const st = (status: string | null) => setupPapers({ measured: true, status, uploads: one })!.map((r) => r.state);
  assert.deepEqual(st(null), ['none', 'none', 'none', 'none']);
  assert.deepEqual(st('draft'), ['uploaded', 'none', 'none', 'none']);
  assert.deepEqual(st('pending_review'), ['review', 'none', 'none', 'none']);
  assert.deepEqual(st('approved'), ['approved', 'none', 'none', 'none']);
  assert.deepEqual(st('rejected'), ['new_copy', 'new_copy', 'new_copy', 'new_copy']);
  // Drawn: one in a draft → "1 of 3", the first MISSING paper marked; under review → nothing to upload.
  const some = text(between(await drawLab('some'), 'data-setup-body="docs"', 'data-setup-body="qr"'));
  assert.match(some, /Your four documents 1 of 4/);
  const checking = text(between(await drawLab('checking'), 'data-setup-body="docs"', 'data-setup-body="qr"'));
  assert.match(checking, /Your four documents 4 of 4/);
  assert.doesNotMatch(checking, /Upload your papers/, 'papers under review can still be uploaded over');
  // An OLD send-back (it named no paper) says its reason once, above the place.
  const fix = between(await drawLab('fix'), 'data-setup-body="docs"', 'data-setup-body="qr"');
  assert.equal((fix.match(/data-setup-papers-reason=""/g) ?? []).length, 1);
  assert.match(text(fix), /Setnayan sent them back: The BIR 2303 photo is cut off at the bottom/);
});

test('B3 · a refused read is said — never an empty place to upload into', async () => {
  const { setupPapers } = await import('@/lib/setup-papers');
  assert.equal(setupPapers({ measured: false, status: null, uploads: null }), null);
  const docs = between(await drawLab('unread'), 'data-setup-body="docs"', 'data-setup-body="qr"');
  assert.match(docs, /data-could-not-load/, 'a refused papers read is not said');
  assert.doesNotMatch(docs, /data-setup-paper-place/, 'a refused read is drawn as a place to upload');
  assert.match(code('app/vendor-dashboard/profile/details-data.ts'), /papers: setupPapers\(\{ measured: verifyMeasured,/);
  assert.match(code('app/vendor-dashboard/_components/supplier-setup-screen.tsx'), /papersMeasured=\{d\.papers !== null\}/);
});

test('B4 · the upload is the shipped one — Your details\' own PaperUploadPlace, its read and its save; nothing of its own', () => {
  const c = code('app/vendor-dashboard/_components/setup-paper-place.tsx');
  assert.match(c, /import \{ PaperUploadPlace \} from '\.\.\/shop\/_components\/paper-upload-place';/);
  assert.match(c, /import \{ loadInlineDocs, type InlineDocsPayload \} from '\.\.\/shop\/inline-docs-actions';/);
  assert.match(c, /<PaperUploadPlace payload=\{payload\} vendorProfileId=\{vendorProfileId\} isVerified=\{isVerified\} onSaved=\{reload\} \/>/);
  // No second upload, no second save, no second bucket: the place owns all three.
  assert.doesNotMatch(c, /<FileUpload\b|updateDocUploadInline|bucket=/, 'step 5 grew an upload of its own');
  const shipped = code('app/vendor-dashboard/shop/_components/paper-upload-place.tsx');
  assert.match(shipped, /bucket="vendor-verification"/, 'the shipped papers moved bucket — move this with them');
  assert.match(code('app/vendor-dashboard/shop/_components/docs-body.tsx'), /<PaperUploadPlace\b/, 'Your details no longer draws the same place');
  assert.doesNotMatch(c, /Founding|31 Jan 2027/);
});

// ── C · the tour ──────────────────────────────────────────────────────────────────────────────────────────────────

test('C1 · the tour after step 6 is the HOUSE spotlight — SpotlightMount, never a centred card or a carousel', async () => {
  const folds = code('app/vendor-dashboard/_components/supplier-setup-folds.tsx');
  assert.match(folds, /import \{ SpotlightMount \} from '@\/app\/_components\/spotlight-mount';/);
  assert.match(folds, /<SpotlightMount tourKey=\{SETUP_TOUR_KEY\}/, 'the setup tour is not mounted through the shared spotlight');
  assert.doesNotMatch(folds, /MiniTour|GuidedTourCard|GuidedTour\b/, 'the setup tour is drawn as a carousel / centred card');
  const { TOURS } = await import('@/lib/tours');
  const { SETUP_TOUR_KEY } = await import('@/lib/supplier-setup');
  const t = TOURS[SETUP_TOUR_KEY];
  assert.equal(t.slides.length, 0, 'the setup tour carries carousel slides');
  assert.deepEqual(
    t.spotlight?.steps.map((s) => [s.anchor, s.title]),
    // Five tabs (owner 1 Dec 2026): the setup folds became rows of Today's one list, and Coming up and the Shop row left
    // Today — so the first stop lights the list (`today-needs`) and those two stops are gone.
    [
      ['today-needs', 'Get your shop live'],
      ['supplier-messages', 'Messages'],
      ['tab-vendor-dashboard', 'The menu'],
    ],
    'the stops are not the five-tabs Today’s, in order',
  );
  // The first stop is drawn on the one list itself (the folds' own anchor is kept for the lab).
  assert.match(code('app/vendor-dashboard/_components/supplier-today-first-screen.tsx'), /data-tour="today-needs"/);
  assert.match(folds, /data-tour="today-setup"/);
});

test('C2 · the download starts it, once — and its record is step 6’s ✓ (a refused read: neither)', async () => {
  assert.match(code('app/vendor-dashboard/_components/setup-qr-step.tsx'), /onDownloaded=\{tour\?\.qrSaved\}/, 'the download does not start the tour');
  assert.match(code('app/_components/save-file-link.tsx'), /if \(state\.k !== 'saved' \|\| said\.current === state\) return;/, 'the tour could start on a tap that saved nothing');
  const folds = code('app/vendor-dashboard/_components/supplier-setup-folds.tsx');
  assert.match(folds, /const canTour = tour != null && tour\.seen === false;/, 'the tour runs again, or on a refused read');
  const { assembleSetup } = await import('@/lib/supplier-setup');
  const { buildFirstStepsRail } = await import('@/lib/vendor-first-steps');
  const rail = buildFirstStepsRail({
    verified: false, profileDone: 2, profileTotal: 6, hasLogo: false, serviceCount: 0, docsStatus: 'none', docsIn: 0, docsTotal: 4,
    submitMissing: [], customerCount: 0, notAvailableCount: 3, offer: null,
  });
  const qr = (qrSaved: boolean | null) =>
    assembleSetup({ checklist: [], rail, offer: null, docs: { status: null, docsIn: 0, docsTotal: 4 }, shopName: null, qrSaved }).folds.find((f) => f.key === 'qr')!;
  assert.equal(qr(true).done, true);
  assert.equal(qr(false).done, false, 'days off marked ticks "Download your QR"');
  assert.equal(qr(null).done, false);
  assert.equal(qr(null).badge?.word, 'Couldn’t load');
  // Five tabs (owner 1 Dec 2026): Today no longer reads the setup tour (it mounts none); the record stays step 6's ✓.
  assert.doesNotMatch(code('app/vendor-dashboard/page.tsx'), /readTourSeen|SETUP_TOUR_KEY/);
  const seen = code('lib/tour-seen.server.ts');
  assert.match(seen, /if \(error\) \{\s*logQueryError\([^;]*\);\s*return null;\s*\}/, 'a refused tour read reads as "not yet"');
  assert.doesNotMatch(seen, /\?\? false|return false/, 'a refused tour read reads as "not yet"');
});
