/**
 * 🔒 WALKTHROUGH 5 — THE MECHANICAL FIXES (1 Dec 2026). Each test names the issue it holds shut.
 *
 *   C1 · Event settings: ✕ closes for good (a later render or a remount never re-opens it), one logo is ONE change, and
 *        the sheet loads as a Ghost of its rows, never a "Loading" line.
 *   S1 · A Shop door's ✕ steps back through the Sheet's own entry, as the phone's Back does — never a close-by-state that
 *        a risen page then reads as a tab re-tap.
 *   G1 · A stopped guest camera is never a dead end: a way back to the event, the steps per phone, and no "Add credits".
 *   S2 · The supplier console shows its Ghost, not the brand veil; the Chats skeleton is drawn once.
 * (C2 lives in `app/_components/nav/every-tab-keeps-its-last-view.test.ts` § 5; C3 in
 *  `app/dashboard/[eventId]/the-home-leads-with-one-next.test.ts`; C5 in `lib/the-budget-card-counts-the-list.test.ts`.)
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { emptyHubDraft, hubDraftCountedChanges, mergeHubDraft, planHubDraftApply } from '@/lib/hub-draft';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = (f: string) => readFileSync(join(WEB, f), 'utf8');
const code = (f: string) => stripComments(raw(f));

test('C1 · ✕ on Event settings closes it for good — the address, not the stale prop, decides', () => {
  const gear = code('app/dashboard/[eventId]/_components/home-settings-gear.tsx');
  assert.match(gear, /function addressAsksForSettings\(\): boolean \{[\s\S]*?searchParams\.has\('settings'\)/);
  assert.match(gear, /useState\(\(\) => openAtFirst && addressAsksForSettings\(\)\)/, 'a remount (a resize) re-opens a closed sheet');
  assert.match(gear, /if \(!openAtFirst \|\| openNow\.current \|\| !addressAsksForSettings\(\)\) return;/, 'a later render re-opens a closed sheet');
  // Closing still drops the words from the address — the thing the two checks above read.
  assert.match(gear, /for \(const k of LINK_WORDS\) url\.searchParams\.delete\(k\);/);
  assert.match(gear, /<FoldRowsSkeleton rows=\{helper \? 2 : 6\}/, 'the sheet loads as a line of words again');
  assert.doesNotMatch(gear, /<p[^>]*data-event-settings-opening/, 'the "Opening…" line is back');
});

test('C1 · ✕ stays closed when the page ARRIVED by a ?settings=1 link — the step-back’s landing loses the words too', () => {
  const gear = code('app/dashboard/[eventId]/_components/home-settings-gear.tsx');
  const close = gear.slice(gear.indexOf('const setOpen = useCallback('), gear.indexOf('const [got, setGot]'));
  assert.match(close, /dropLinkWords\(\);/, 'closing no longer drops the words from the address it stands on');
  assert.match(
    close,
    /window\.addEventListener\('popstate', dropLinkWords, \{ once: true \}\);/,
    'the Sheet’s step-back lands on the link’s own ?settings=1 entry and the next render re-opens the sheet',
  );
  assert.match(close, /window\.removeEventListener\('popstate', dropLinkWords\)/, 'a later Back of the person’s own is still edited');
  assert.match(gear, /function dropLinkWords\(\): void \{[\s\S]*?window\.history\.replaceState\(/, 'the words must leave by replace, never a new entry');
  const drop = gear.slice(gear.indexOf('function dropLinkWords'), gear.indexOf('export function HomeSettingsGear'));
  assert.match(drop, /__NA: _na, __PRIVATE_NEXTJS_INTERNALS_TREE: _tree, \.\.\.ours/, 'Next’s own marks ride along, so its router never learns the address');
  assert.match(drop, /window\.history\.replaceState\(ours, ''/);
  assert.doesNotMatch(drop, /replaceState\(window\.history\.state/, 'history.state carries __NA: Next ignores the change and writes ?settings=1 back (live, 1 Dec)');
});

test('C1 · one logo is ONE change on the Apply count — its drawing and its design move together', () => {
  const live = { events: {}, widgets: [], editorial: [] } as unknown as Parameters<typeof planHubDraftApply>[1];
  const d = mergeHubDraft(emptyHubDraft(), { events: { monogram_custom_svg: '<svg/>', monogram_studio_config: { font: 'cardo' } } } as Parameters<typeof mergeHubDraft>[1]);
  const changes = hubDraftCountedChanges(planHubDraftApply(d, live, false));
  assert.equal(changes.length, 1, `one logo counted as ${changes.length} changes ("Apply 2 changes")`);
});

test('S1 · a Shop door’s ✕ steps back through the Sheet’s own entry', () => {
  const door = code('app/vendor-dashboard/_components/shop-door-screen.tsx');
  assert.match(door, /const shutByX = \(\) => \{\s*if \(layerHolder\(window\.history\.state\)\) window\.history\.back\(\);\s*else shut\(\);\s*\};/);
  assert.match(door, /<ActionButton tone="neutral" iconOnly icon=\{X\} label="Close" onClick=\{shutByX\} \/>/, 'the ✕ closes by state again (dead at 1440)');
});

test('G1 · a stopped guest camera has a way back, the steps per phone, and sells nothing', () => {
  const cam = code('app/papic/guest/_components/papic-guest-capture.tsx');
  const card = cam.slice(cam.indexOf('if (camError) {'), cam.indexOf('if (enrolling) {'));
  assert.ok(card.length > 0, 'the camera-error card moved');
  assert.match(card, /data-papic-camera-stopped=""/);
  assert.match(card, /label="Back to the event" href=\{cameraExitHref\(exitTo\.slug, exitTo\.tab, added\)\}/, 'no way back from a blocked camera');
  assert.match(card, /iPhone:[\s\S]*Android:/, 'no steps for the phone in the hand');
  assert.match(card, /<ActionButton tone="brand" main icon=\{ReloadIcon\} label="Reload & try again"/);
  const off = cam.slice(cam.indexOf('if (blocked) {'), cam.indexOf('if (!accepted) {'));
  assert.match(off, /data-papic-camera-stopped=""/, 'the host-stopped camera still sells credits');
  assert.match(raw('app/globals.css'), /body:has\(\[data-papic-camera-stopped\]\) \[data-papic-add-credits\] \{\s*display: none;\s*\}/);
});

test('S2 · the supplier console shows its Ghost, not the veil — and Chats draws its skeleton once', () => {
  const veil = code('components/loading-activity.tsx');
  assert.match(veil, /if \(window\.location\.pathname\.startsWith\('\/vendor-dashboard'\)\) return;/, 'the veil washes the console again');
  const slot = 'app/vendor-dashboard/messages/@client/loading.tsx';
  assert.ok(existsSync(join(WEB, slot)), 'the client slot borrows the Chats skeleton again (two "Chats" headings)');
  assert.match(code(slot), /return null;/);
});

test('👻 the event’s Today, Guests and Suppliers show their own Ghost, never the gold veil (owner’s phone, 2 Dec 2026)', async () => {
  const { eventTabShowsItsGhost } = await import('../components/loading-activity');
  const id = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
  for (const p of [`/dashboard/${id}`, `/dashboard/${id}/guests`, `/dashboard/${id}/vendors`, `/dashboard/${id}/vendors/`]) {
    assert.equal(eventTabShowsItsGhost(p), true, p);
  }
  // Everything else keeps the shipped veil: My Home's pages, the event's other pages, deeper supplier pages.
  for (const p of ['/dashboard', '/dashboard/profile', '/dashboard/samahan', `/dashboard/${id}/memories`, `/dashboard/${id}/vendors/abc/workspace`, `/dashboard/${id}/launch`]) {
    assert.equal(eventTabShowsItsGhost(p), false, p);
  }
});
