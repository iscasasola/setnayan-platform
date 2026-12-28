/**
 * GUARD — PRINTS & TICKETS HOLDS EVERY FREE PRINT, AND NONE OF THEM IS PRO.
 *
 * Owner 2026-09-25 (DECISION_LOG "PRINTS & TICKETS HOLDS EVERY PRINT"): the
 * Maker's Prints & Tickets lists every free print, open to every event and
 * visible in the app-store shell. What goes red here:
 *   · a free print that stops being reachable from Prints & Tickets;
 *   · a free print whose button or thumbnail sits behind a Pro / store-shell
 *     condition on the page, or whose route asks the Pro question;
 *   · a free print whose URL the store shell's link guard would hide;
 *   · a button that opens a page instead of saving a file;
 *   · a file name that breaks the owner's `<event slug>-<print>` rule;
 *   · the crew-pairing QR (the event's master token) printed as the guest QR.
 *
 * 🗂 EXCEPT THE ALL-GUESTS FILES (owner 2026-10-17, DECISION_LOG "PRINTS: ONE SETTINGS SHEET, ONE DOWNLOAD PER PIECE, VIEW AS ▾ ON
 * GUEST PRINTS, ALL GUESTS ◆, EVERYTHING ◆": *"the Guest QR sheet and the place-card pack become Pro as all-guest files, while a
 * single guest stays free"*). Every guest's QR in one PDF and the whole place-card pack ask the event's Event Pro — on the page
 * (the zip's ◆ pattern, `allInOneFile`) and at their routes, AFTER their free answers (the pictures, the chart, one guest's card).
 * Everything else here stays exactly as it was: free, reachable, shown in the store shell.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';
import { freePrints } from './free-prints';
import { storeShellHidesHref } from './store-shell';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const EVENT = '11111111-2222-4333-8444-555555555555';
const WORKSPACE = 'app/dashboard/[eventId]/launch/_components/maker-prints.tsx';

/** The route file that answers a same-origin href. */
function routeFileFor(href: string): string {
  const path = href.split('?')[0]!;
  if (path.startsWith('/api/hub-print/')) return 'app/api/hub-print/[piece]/route.ts';
  if (path.startsWith('/api/website/qr/')) return 'app/api/website/qr/[slug]/route.ts';
  const m = path.match(/^\/dashboard\/[^/]+\/(.+)$/);
  assert.ok(m, `unexpected href ${href}`);
  return `app/dashboard/[eventId]/${m![1]}/route.ts`;
}

test('the free group names every print the owner and the controller listed', () => {
  const keys = freePrints(EVENT, 'cale-ice').map((p) => p.key);
  /* 🪧 The entrance seating chart is its own row since 2026-10-14 (owner, on the Studio › Prints previews). */
  assert.deepEqual(keys, ['guest-registry', 'qr-codes', 'seat-plan', 'seating-pack', 'seating-chart', 'blank-seating', 'caterer', 'event-qr']);
  // The event QR needs an address; without one it is left out rather than broken.
  assert.ok(!freePrints(EVENT, null).some((p) => p.key === 'event-qr'));
});

test('every free print is REACHABLE from Details (Prints & Tickets folded in), outside any Pro or store-shell condition', () => {
  const ws = read(WORKSPACE);
  // The free group is its own function (`freePrintParts`), before the invitation set.
  const start = ws.indexOf('export function freePrintParts(');
  const end = ws.indexOf('data-prints-set', start);
  assert.ok(start > 0 && end > start, 'the free group is its own part, before the invitation set');
  assert.ok(ws.indexOf('data-prints-free-group', start) < end, 'the free group marks its pictures');
  const group = ws.slice(start, end);
  // 🏕 …handed the pack's remembered Fold ▾ (owner 5 Dec 2026), which only sets the pack's own addresses — still every entry.
  assert.match(group, /freePrints\(eventId, slug, stamps, \{ seatingFold: input\?\.seatingFold \}\)\.map\(/, 'the section renders the whole list — no entry is picked out');
  assert.match(group, /fp\.saves\.map\(/, 'every save of every entry gets a button');
  assert.match(group, /src=\{fp\.preview\}/, 'every entry shows its real preview');
  assert.doesNotMatch(group, /access\.|offerPro|printReady/, 'nothing in the free group asks about the theme’s Pro');
  /* The only Pro question is the all-guests files' (2026-10-17) — each through `allInOneFile`, never a condition around a row. */
  for (const line of group.split('\n').filter((l) => /ownsPro|storeShell/.test(l) && !/^\s*input\?: Pick</.test(l))) {
    assert.match(line, /allInOneFile\(/, `the free group asks about Pro outside the all-guests files: ${line.trim()}`);
  }
  /* 2026-10-22: the Guest QR sheet left (it downloads free); 5 Dec 2026: the place-card pack left too (free in Plain) — no
     all-guests ◆ file is left in the group, so no ◆ note map either. */
  assert.doesNotMatch(ws, /ALL_GUESTS_NOTE|PLACE_CARDS_PRO_NOTE/, 'a free print became an all-guests ◆ file again');
  assert.doesNotMatch(group, /allInOneFile\(/, 'a free print is behind the ◆ door again');
  // …and the section itself is not wrapped in one: nothing between the return and the section tests access.
  const before = ws.slice(ws.indexOf('return ('), start);
  assert.doesNotMatch(before, /\{\s*(access\.|ownsPro|storeShell|!storeShell)[^}]*&&\s*\(/, 'the free group is not rendered conditionally');
  // …and Details draws EVERY entry as an item — navigator, picture, saves — with no condition.
  const details = read('app/dashboard/[eventId]/launch/_components/maker-details.tsx');
  assert.match(details, /const free = freePrintParts\(eventId, slug, prints\);/);
  assert.match(details, /\.\.\.free\.map\(\(f\) => f\.key\)\]/, 'every free print is an item of the navigator');
  assert.match(details, /for \(const f of free\) bodies\[f\.key\] = f\.body;/, 'every free print has its picture');
  assert.match(details, /for \(const f of free\) \{\s*editors\[f\.key\] =/, 'every free print has its saves');
});

test('no free print’s route asks the Pro question', () => {
  for (const fp of freePrints(EVENT, 'cale-ice')) {
    for (const href of [fp.preview, ...fp.saves.map((s) => s.href)]) {
      const file = routeFileFor(href);
      assert.ok(existsSync(join(WEB, file)), `${fp.key}: ${href} → ${file} does not exist`);
      const src = read(file);
      if (file.includes('hub-print')) {
        // The shared route: the free branch returns BEFORE the Pro read.
        const piece = href.split('/api/hub-print/')[1]!.split('?')[0]!;
        assert.ok(src.indexOf(`piece === '${piece}'`) > 0, `hub-print has no free branch for ${piece}`);
        assert.ok(src.indexOf(`piece === '${piece}'`) < src.indexOf('printOwnsPro('), `${piece} is answered before the Pro question`);
      } else if (file.endsWith('seating/print/route.ts')) {
        /* 🗂 The place-card pack was an all-guests file 2026-10-17 → 5 Dec 2026; it is free in Plain now. The plan decides only its
           LOOK (`seatingPackTier`: themed on Plus/Pro/Ultra, no Setnayan on Ultra), never whether it saves. */
        assert.doesNotMatch(src, /printOwnsPro|eventCoupleWebsiteProActive|isStoreShellRequest|printAccess|allInOneRefusal/, `${file} must not gate a free print`);
        assert.match(src, /const tier = await seatingPackTier\(/, 'the pack no longer asks its plan for its look');
      } else {
        assert.doesNotMatch(src, /printOwnsPro|eventCoupleWebsiteProActive|isStoreShellRequest|printAccess/, `${file} must not gate a free print`);
      }
    }
  }
});

test('the store shell shows every free print — its link guard hides none of them', () => {
  const here = 'https://setnayan.com/dashboard/x/launch?tool=details&item=guest-registry';
  for (const fp of freePrints(EVENT, 'cale-ice')) {
    for (const href of [fp.preview, ...fp.saves.map((s) => s.href)]) {
      assert.equal(storeShellHidesHref(href, here), false, `${fp.key}: the store shell would hide ${href}`);
    }
  }
});

test('file names follow the owner’s rule: <event slug>-<print>', () => {
  const byKey = Object.fromEntries(freePrints(EVENT, 'cale-ice').map((p) => [p.key, p.saves.map((s) => s.file)]));
  assert.deepEqual(byKey['guest-registry'], ['cale-ice-guest-registry.pdf']);
  assert.deepEqual(byKey['seat-plan'], ['cale-ice-seat-plan.pdf', 'cale-ice-seat-plan-blueprint.pdf']);
  assert.deepEqual(byKey['qr-codes'], ['cale-ice-qr-codes.pdf']);
  /* 🪧 The entrance chart (owner 2026-10-13, #6503) is its own row since 2026-10-14 — the SAME route, the route's own names (`chartFileStem`). */
  assert.deepEqual(byKey['seating-pack'], ['cale-ice-seating-pack.pdf']);
  assert.deepEqual(byKey['seating-chart'], ['cale-ice-seating-chart-by-table.pdf', 'cale-ice-seating-chart-a-to-z.pdf']);
  assert.deepEqual(byKey['event-qr'], ['cale-ice-event-qr.png']);
  assert.deepEqual(byKey['blank-seating'], ['cale-ice-blank-seating-sheet.pdf']);
  // …and the routes name the file the same way when saved without the button.
  assert.match(read('app/dashboard/[eventId]/seating/export/route.ts'), /printFileName\(event\.slug, mode === 'blueprint' \? 'seat-plan-blueprint' : 'seat-plan'\)/);
  assert.match(read('app/dashboard/[eventId]/seating/print/route.ts'), /printFileName\(event\.slug, picked \? `place-cards-\$\{[^`]+\}-picked` : oneGuest === null \? `seating-pack\$\{[^`]*'-signs'[^`]+\}` : `place-card-\$\{placeCardWord\(packUnits\)\}`\)/);
  assert.match(read('app/dashboard/[eventId]/seating/caterer/route.ts'), /printFileName\(event\.slug, 'caterer-meal-counts'\)/);
  assert.match(read('app/dashboard/[eventId]/seating/print/route.ts'), /printFileName\(event\.slug, 'blank-seating-sheet'\)/);
});

test('every print button SAVES — it never opens a page or a tab', () => {
  const ws = read(WORKSPACE);
  assert.doesNotMatch(ws, /target=["{]_blank|window\.open|<a\s[^>]*download/, 'no raw links to files — every file goes through PrintSaveButton');
  assert.ok((ws.match(/<PrintSaveButton\b/g) ?? []).length >= 6);
  const btn = read('app/dashboard/[eventId]/launch/_components/print-save-button.tsx');
  assert.match(btn, /ev\.preventDefault\(\)/, 'the click never navigates');
  assert.match(btn, /navigator\.share\(\{ files: \[file\] \}\)/, 'the phone path is the share sheet (Save to Files / the App Store app)');
  assert.match(btn, /a\.download = file\.name/, 'the desktop path is a real download');
  assert.match(btn, /NotAllowedError/, 'an expired tap keeps the file and asks for one more tap');
  assert.match(btn, /role="alert"/, 'a failure says so');
  // Every file-producing free route answers with an attachment, so even a click before hydration saves.
  for (const f of ['app/dashboard/[eventId]/seating/print/route.ts', 'app/dashboard/[eventId]/seating/caterer/route.ts', 'app/dashboard/[eventId]/seating/export/route.ts']) {
    assert.match(read(f), /attachment; filename=/, `${f} must send the PDF as an attachment`);
  }
});

test('the event QR is the GUEST code, never the crew-pairing code', () => {
  const qr = freePrints(EVENT, 'cale-ice').find((p) => p.key === 'event-qr')!;
  for (const href of [qr.preview, ...qr.saves.map((s) => s.href)]) {
    assert.doesNotMatch(href, /event-qr/, 'the /event-qr page carries the master pairing token — not for guests');
    assert.match(href, /^\/api\/website\/qr\//);
  }
});

test('🪧 the entrance chart row draws the chart\'s own default sheet — its shape and name are the chart\'s, written once here and held equal', async () => {
  const { DEFAULT_ENTRANCE_CHART_SIZE, chartSizeSpec, chartFileStem } = await import('./print-entrance-chart');
  const chart = freePrints(EVENT, 'cale-ice').find((p) => p.key === 'seating-chart')!;
  const spec = chartSizeSpec(DEFAULT_ENTRANCE_CHART_SIZE);
  assert.equal(chart.aspect, spec.wMm / spec.hMm, 'the chart row draws a different sheet from the chart’s default');
  assert.equal(chart.paper, spec.label);
  /* The same route draws its picture and saves its files — never a second renderer. */
  assert.match(chart.preview, /\/seating\/print\?chart=table&format=preview$/);
  for (const s of chart.saves) assert.match(s.href, /\/seating\/print\?chart=(?:table|az)&format=pdf$/);
  assert.deepEqual(chart.saves.map((s) => s.file), [`cale-ice-${chartFileStem('table')}.pdf`, `cale-ice-${chartFileStem('az')}.pdf`]);
  /* …and the pack no longer carries it. */
  const pack = freePrints(EVENT, 'cale-ice').find((p) => p.key === 'seating-pack')!;
  assert.ok(!pack.saves.some((s) => /chart=/.test(s.href)), 'the pack still saves the chart — two rows for one file');
});
