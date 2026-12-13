import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { legacyRedirectTarget } from '@/lib/legacy-redirects';
import { addOnHref, appStoreDetailHref, ADD_ONS } from '@/lib/add-ons-catalog';

/**
 * one-event-hub-door.test.ts — the Event Hub is ONE page reached two ways.
 *
 * ─── THE RULING THIS HOLDS ───────────────────────────────────────────────
 * Owner, 2026-09-02, verbatim: *"do not use 2. i look at the roles of each. if
 * it is the same then adjust. Like in papic. when they enter an event, the menu
 * of papic description page becomes the control center of papic. i think that
 * should be the same for events hub."*
 *
 * The roles WERE the same and had been measured: `/website` declared
 * `metadata.title = 'Event Hub'` and called itself the calm landing for the
 * couple's public site; the catalog card keyed `landing-page` is labelled
 * "Event Hub" with the CTA "Open your Event Hub"; the event menu's own row
 * wears the word too. One name, one promise, one role, two doors.
 *
 * ─── WHY A GUARD AND NOT A COMMENT ───────────────────────────────────────
 * This exact collision was flagged for the owner in EH3 (see
 * `customer-nav-config.ts`) and survived in the tree for as long as it did
 * because nothing failed while it was true. A second surface re-claiming the
 * name is a silent regression: both pages render, neither 404s, and what a
 * person meets is one word offered twice. Nothing throws. So it is asserted.
 *
 * 🔑 ASKED OF THE REAL RESOLVERS, NEVER A COPY. The card's destination comes
 * from `appStoreDetailHref`/`addOnHref`, so a change to the catalog reaches
 * this test; re-typing `/launch` here would pin a string instead of a route.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(HERE, '..', '..');
const EVT = 'S89E-TESTEVENT';

/** Every `page.tsx` under `app/`, so no surface is out of the window. */
function everyPage(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) everyPage(full, out);
    else if (entry.name === 'page.tsx') out.push(full);
  }
  return out;
}

test('exactly ONE surface in the whole app declares the name "Event Hub Maker"', () => {
  const pages = everyPage(APP_DIR);
  /*
    The window is every page in the app, not the two files this change touched.
    A guard scoped to the files under edit cannot see the surface somebody adds
    next month, which is the only way this defect ever comes back.
  */
  assert.ok(pages.length > 100, `only ${pages.length} pages found — the walk is not reaching them`);

  /* ✏️ THE NAME IT GUARDS CHANGED 2026-09-03 (LS8), THE GUARD DID NOT WEAKEN.
     Owner ruling: "Event Hub" is the GUEST-FACING SITE, "Event Hub Controller"
     is the dashboard that governs it. This page is the dashboard, so it now
     declares the longer name — and the check below still says exactly one
     surface may declare it.

     🪤 THE OLD PATTERN WOULD HAVE MATCHED THE NEW TITLE. `title: 'Event Hub'`
     is a prefix of `title: 'Event Hub Controller'` only up to the quote, so the
     closing `'` is what keeps these two apart — without it this test would have
     kept passing while measuring the wrong string, which is the failure mode it
     was written against in the first place. */
  const claimants = pages.filter((p) =>
    /export const metadata\s*=\s*\{[^}]*title:\s*'Event Hub Maker'/.test(fs.readFileSync(p, 'utf8')),
  );

  assert.equal(
    claimants.length,
    1,
    claimants.length === 0
      ? 'NO surface declares "Event Hub Maker" — the maker lost its own name'
      : `${claimants.length} surfaces declare "Event Hub Maker": ` +
        `${claimants.map((c) => path.relative(APP_DIR, c)).join(' · ')}. ` +
        'One word, two doors, is the defect the 2026-09-02 ruling closed.',
  );

  assert.equal(
    path.relative(APP_DIR, claimants[0]!),
    path.join('dashboard', '[eventId]', 'launch', 'page.tsx'),
    'the name moved off the controller — it belongs to the page that IS the control centre',
  );
});

test('the product card and the event-menu slot are the same door', () => {
  // Both entrances resolve through the catalog, so this fails if either is
  // repointed alone. The menu row's own href is pinned in
  // `studio-rows-are-lit.test.ts`, against the nav builder that produces it.
  assert.equal(addOnHref('landing-page', EVT), `/dashboard/${EVT}/launch`);
  assert.equal(appStoreDetailHref('landing-page', EVT), `/dashboard/${EVT}/launch`);

  // The card must still BE a card. Retiring the entry instead of repointing it
  // would leave raw slugs on the surfaces that read this catalog.
  const entry = ADD_ONS.find((a) => a.key === 'landing-page');
  assert.ok(entry, 'the landing-page entry was deleted rather than repointed');
  assert.equal(entry!.label, 'Event Hub');
  assert.ok(entry!.opensDirect, 'the card must open its surface, not an /about page');
});

test('the old /website hub keeps its route and lands on the controller', () => {
  /*
    Deleting the route would 404 what still points at it — the Website Pro
    band, the Papic crew page, guest-columns, the invite step, `/event-page`'s
    redirect, and every couple's bookmark. The stub is the shipped shape from
    `website/launch/page.tsx` (retired 2026-07-25).
  */
  // 6 Dec 2026 (B4): the stub page became a row of the one middleware list — the route still answers, in one hop.
  assert.equal(legacyRedirectTarget('/dashboard/E1/website'), '/dashboard/E1/launch', '/website must redirect to the controller');
  assert.ok(!fs.existsSync(path.join(APP_DIR, 'dashboard', '[eventId]', 'website', 'page.tsx')),
    '/website is a page again — its forward lives in lib/legacy-redirects.ts');
});

test('every /website child route survived the merge', () => {
  /*
    ⛔ The children are the controller's doors, not casualties. Breaking one is
    a defect, not a simplification — so the whole set is enumerated rather than
    spot-checked, and a child that disappears fails here by name.
  */
  const CHILDREN = [
    'editor', 'editorial', 'our-story', 'privacy', 'hero-photo', 'colors',
    'what-to-bring', 'widgets', 'site-chrome', 'living-hero',
    'photo-moments', 'our-photos', 'special-message', 'stories',
  ];
  const websiteDir = path.join(APP_DIR, 'dashboard', '[eventId]', 'website');
  for (const child of CHILDREN) {
    // A child is a page, or (B4, 6 Dec 2026) a forward of the one middleware list into the controller.
    assert.ok(
      fs.existsSync(path.join(websiteDir, child, 'page.tsx')) || legacyRedirectTarget(`/dashboard/E1/website/${child}`),
      `/website/${child} lost its page and its forward — it is one of the controller's doors`,
    );
  }
  // 👗 `dress-code` LEFT on purpose (2026-10-04, DECISION_LOG "THE DRESS CODE IS
  // SET IN THE MOOD BOARD"; replace means remove): its address forwards to the
  // Mood Board, which carries the same form.
  assert.ok(!fs.existsSync(path.join(websiteDir, 'dress-code', 'page.tsx')), '/website/dress-code is back as a second dress-code page');
});
