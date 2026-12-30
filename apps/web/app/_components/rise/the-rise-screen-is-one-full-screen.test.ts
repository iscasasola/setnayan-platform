/**
 * 🔒 RISE FULL SCREEN IS ONE SCREEN, AND THE SHOP TAB OPENS INTO IT (Build 5 · Lane A slice 1; owner 2026-11-10
 * *"risefull screen is what we call it"* · *"fullscreen everything"* · on the Shop screenshot *"Most of these will be the
 * fullscreen grow design"*; HOUSE_TEMPLATES T4 "NO GUARD — needs one for … no popup sheet where a Rise belongs").
 *
 * Held here:
 *   1 · WHERE IT COMES FROM — only a fresh press on something pressable, still on the page; a deep link / a reload has
 *       none and the screen simply appears (the picked client's hard-load rule).
 *   2 · HOW IT MOVES — a clip from the tapped rect to the whole screen on THE ONE rise (`RISE_MS` · `RISE_EASE`, never a
 *       number of its own); reduced motion = the short fade; no origin = no motion.
 *   3 · WHAT IT IS — a full-screen modal on the pop layer token, drawn on <body>; the bars step away (`useChromeAway`);
 *       the house modal contract (`useModalA11y`: focus, Esc, the page held and put back on the same pixel); the phone's
 *       Back closes it (`useBackCloses`); the close plays the SAME frames in reverse; a tab re-tap still reaches the top.
 *   4 · ONE PART — no other file draws a `data-rise-screen`; every ⚙ rises through `MenuSettingsButton` (rendered:
 *       the risen frame, never the sheet), every other ⚙ keeps its sheet byte-for-byte.
 *   5 · THE SHOP TAB MAP — ⚙ · Logo · Share · Promote · QR · Cover · View shop · each Analytics card · each Badge open the
 *       ONE `RiseScreen` BELOW 701 (a phone); none of those files draws a popup `<Sheet` itself; View shop stays in the
 *       app (the only new tab left is the risen page's own "Open in browser ↗"). ⚖ NARROWED 2026-11-16 (owner, DECISION_LOG
 *       "FROM 701px THE SHOP DOORS OPEN AS THE 440px RIGHT PANEL"): from 701 the doors other than ⚙ open through
 *       `ShopDoorScreen` as the right panel — 🔒 `vendor-dashboard/shop/each-shop-door-is-the-panel-from-701.test.ts`.
 *       This file still holds the phone: below 701 the door IS `RiseScreen`, with the props it was given.
 *
 * 🛡 SABOTAGE (seen RED, then restored — 2026-11-10): `<RiseScreen` → `<Sheet open` in shop-badge-row.tsx (red: 5);
 * `rise` dropped from `ShopSettings`' ⚙ (red: 5); `direction: 'reverse'` removed from the close (red: 3);
 * `RISE_ORIGIN_FRESH_MS` check `>` → `<` (red: 1).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as React from 'react';
import { stripComments } from '@/lib/strip-comments';
import { RISE_EASE, RISE_MS, RISE_REDUCED_MS } from '@/lib/rise-motion';
import { RISE_FULL_CLIP, RISE_ORIGIN_FRESH_MS, pickRiseOrigin, riseClip, riseScreenMotion } from '@/lib/rise-screen';

(globalThis as unknown as { React: unknown }).React = React;

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const SCREEN = code('app/_components/rise/rise-screen.tsx');

test('1 · a rise comes from a fresh press on something still on the page — else it simply appears', () => {
  const el = { id: 'promote' };
  const live = () => true;
  assert.equal(pickRiseOrigin({ el, at: 1000 }, 1000 + 300, live), el, 'a fresh press is not the origin');
  assert.equal(pickRiseOrigin({ el, at: 1000 }, 1000 + RISE_ORIGIN_FRESH_MS, live), el, 'the edge of the window is lost');
  assert.equal(pickRiseOrigin({ el, at: 1000 }, 1000 + RISE_ORIGIN_FRESH_MS + 1, live), null, 'a stale press still rises a deep link');
  assert.equal(pickRiseOrigin({ el, at: 1000 }, 999, live), null, 'a press from the future');
  assert.equal(pickRiseOrigin({ el, at: 1000 }, 1100, () => false), null, 'an origin that left the page is still used');
  assert.equal(pickRiseOrigin(null, 1100, live), null);
  assert.ok(RISE_ORIGIN_FRESH_MS > 0 && RISE_ORIGIN_FRESH_MS <= 2000, 'the window is not a short one');
});

test('2 · the rise: a clip from the tapped rect on THE ONE rise; the short fade when reduced; nothing without an origin', () => {
  const vp = { width: 375, height: 812 };
  const m = riseScreenMotion({ top: 300, left: 16, width: 80, height: 40 }, vp, false);
  assert.ok(m);
  assert.equal(m.frames.length, 2);
  assert.equal(m.frames[0]!.clipPath, 'inset(300px 279px 472px 16px round 14px)', 'the first frame is not the tapped rect');
  assert.equal(m.frames[1]!.clipPath, RISE_FULL_CLIP, 'the last frame is not the whole screen');
  assert.equal(m.timing.duration, RISE_MS, 'the rise keeps a length of its own');
  assert.equal(m.timing.easing, RISE_EASE);
  // A rect partly off screen clips at the screen's edge (never a negative inset).
  assert.equal(riseClip({ top: -20, left: -4, width: 400, height: 60 }, vp), 'inset(0px 0px 772px 0px round 14px)');
  const r = riseScreenMotion({ top: 300, left: 16, width: 80, height: 40 }, vp, true);
  assert.deepEqual(r?.frames, [{ opacity: 0 }, { opacity: 1 }], 'reduced motion still moves');
  assert.equal(r?.timing.duration, RISE_REDUCED_MS);
  assert.equal(riseScreenMotion(null, vp, false), null, 'a deep link animates from nowhere');
  assert.doesNotMatch(code('lib/rise-screen.ts'), /duration:\s*\d/, 'a typed duration in place of the tokens');
  assert.doesNotMatch(SCREEN, /duration:\s*\d/, 'a typed duration in place of the tokens');
});

test('3 · a full-screen modal on the pop layer; bars away; the house modal contract; Back; the exact reverse; tab re-tap', () => {
  assert.match(SCREEN, /className="fixed inset-0 z-sn-pop /, 'not a full screen on the pop layer token');
  assert.doesNotMatch(SCREEN, /\bz-\[?\d+\]?\b|zIndex:/, 'a raw z-index — use the layer tokens');
  assert.match(SCREEN, /role="dialog"\s+aria-modal="true"/);
  assert.match(SCREEN, /host \? createPortal\(screen, host\) : screen/, 'not drawn on <body>');
  assert.match(SCREEN, /useChromeAway\(true\);/, 'the bars stay while the screen is up');
  assert.match(SCREEN, /useModalA11y\(\{ open: Boolean\(host\), onClose: close, containerRef: rootRef, back: false \}\)/, 'not the house modal contract (or the page is not held)');
  assert.doesNotMatch(SCREEN, /lockScroll: false/, 'the page under it is not held — ✕ would not return to the same scroll');
  assert.match(SCREEN, /const backClose = useBackCloses\(true, playClose\);/, 'the phone’s Back leaves the page');
  // ⤵ An inner Done / Not now steps out through the SAME close (the reverse, the Back entry), and a purchase in flight holds
  // every way out (13 Nov rollout).
  assert.match(SCREEN, /<RiseCloseContext\.Provider value=\{close\}>/, 'an inner close skips the reverse');
  assert.match(SCREEN, /if \(closingRef\.current \|\| busyRef\.current\) return;/, 'a busy screen still closes');
  assert.match(SCREEN, /riseOriginNow\(\)/, 'the screen does not rise out of what was tapped');
  // 🎞 13 Nov 2026 (motion approved): the shape grows from the tapped thing's own corner, and the close plays the SAME
  // frames backwards, mirrored at 80 % (`closeTiming`), after the chrome and the steps have left.
  assert.equal([...SCREEN.matchAll(/riseScreenMotion\(rectOf\(originRef\.current\), viewport\(\), reduced, radiusOf\(originRef\.current\), kindRef\.current\)/g)].length, 2, 'the open and the close are not the same motion');
  assert.match(SCREEN, /el\.animate\(m\.frames, \{ \.\.\.m\.closeTiming, delay: shapeDelay, direction: 'reverse', fill: 'forwards' \}\)/, 'the close is not the open played backwards');
  // The grow's parts play on the way in AND mirrored on the way out — the page behind, the steps, the chrome last.
  assert.equal([...SCREEN.matchAll(/playBehind\(el, plan, (?:false|true)\);/g)].length, 2, 'the page behind does not step back and forward again');
  assert.equal([...SCREEN.matchAll(/playGrowParts\(riseParts\(el\), plan, (?:false|true)\);/g)].length, 2, 'the content steps / chrome do not play both ways');
  assert.match(SCREEN, /window\.addEventListener\(TAB_RESELECT_EVENT, on\)/, 'a tab re-tap no longer gets past an open screen');
  // The head: ✕ first (left), the title over its one line, the ⓘ last (the settings prototype's `.fs-head`).
  // (the JSX attributes — the grow's helpers name the same parts as selectors higher up the file)
  const head = SCREEN.slice(SCREEN.indexOf('data-rise-head=""'), SCREEN.indexOf('data-rise-body=""'));
  assert.ok(head.indexOf('data-rise-close') < head.indexOf('{title ?'), '✕ is not at the head’s left');
  assert.ok(head.indexOf('{title ?') < head.indexOf('data-rise-info-button'), 'ⓘ is not at the head’s right');
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx$/.test(name)) out.push(p);
  }
  return out;
}

test('4 · ONE part: nobody else draws a risen screen; every ⚙ rises through the shared door (one named exception)', async () => {
  const drawers = walk(join(WEB, 'app'))
    .filter((p) => /data-rise-screen=/.test(stripComments(readFileSync(p, 'utf8'))))
    .map((p) => relative(WEB, p));
  assert.deepEqual(drawers, ['app/_components/rise/rise-screen.tsx'], 'a second full-screen shell');

  const { renderToStaticMarkup } = await import('react-dom/server');
  const { MenuSettingsButton } = await import('@/app/_components/menu-settings-button');
  // 🧭 SETTINGS V2 (owner 2026-11-13, "one setting shell approved"): rise is the ONLY frame — every ⚙ rises; the one
  // exception is `inLayer` (the picked client, already a risen layer; its in-place swap is the next step).
  const draw = (inLayer: boolean) =>
    renderToStaticMarkup(
      React.createElement(MenuSettingsButton, { menu: 'shop', open: true, onOpenChange: () => {}, inLayer }, React.createElement('p', null, 'rows')),
    );
  const risen = draw(false);
  assert.match(risen, /data-rise-screen="settings-shop"/, 'a ⚙ does not open the risen screen');
  assert.match(risen, /data-menu-settings-sheet="shop"/, 'the risen ⚙ lost its rows’ hook');
  assert.match(risen, />rows</);
  assert.match(risen, /Shop settings/, 'the risen ⚙ is not headed by the menu’s own name');
  assert.doesNotMatch(risen, /data-sheet=""/, 'a ⚙ still opens the popup sheet');
  assert.doesNotMatch(code('app/_components/menu-settings-button.tsx'), /\brise\??:/, 'the `rise` switch is back — rise is the only frame');
  // Inside a layer that already rose, never a second risen screen on top.
  assert.doesNotMatch(draw(true), /data-rise-screen/, 'a ⚙ opened inside a risen layer stacks a second full screen');
});

test('5 · the Shop tab map: every door rises into the ONE screen — no popup sheet left; View shop stays in the app', () => {
  const files = {
    cover: code('app/vendor-dashboard/shop/_components/shop-cover.tsx'),
    badges: code('app/vendor-dashboard/shop/_components/shop-badge-row.tsx'),
    // 🔁 Build 6 Lane I: the five-card carousel is gone (no fact twice). Its graphs are tiles of ONE Analytics (Shop ›
    // Analytics), and each tile rises through the same ONE screen.
    analytics: code('app/vendor-dashboard/performance/_components/graph-tile.tsx'),
  };
  // Below 701 every door IS the ONE risen screen: it opens through `ShopDoorScreen`, whose phone branch is `RiseScreen`
  // with the very props it was handed, and whose server render (the phone's first paint) is that branch.
  const door = code('app/vendor-dashboard/_components/shop-door-screen.tsx');
  // (A door that OPENED as the 701+ panel stays the panel until it closes itself — it never becomes a full-screen door
  // mid-open; held by each-shop-door-is-the-panel-from-701.test.ts § 4.)
  assert.match(door, /if \(!panel(?: && !wasPanel)?\) return <RiseScreen \{\.\.\.props\} \/>;/, 'below 701 a Shop door no longer rises');
  assert.match(door, /const panelOnServer = \(\) => false;/, 'the server (a phone’s first paint) no longer draws the risen screen');
  for (const [name, src] of Object.entries(files)) {
    assert.match(src, /import \{ ShopDoorScreen \} from '@\/app\/vendor-dashboard\/_components\/shop-door-screen';/, `${name} does not open the ONE risen screen`);
    assert.doesNotMatch(src, /<Sheet\b/, `${name} still opens a popup sheet where a Rise belongs`);
    assert.doesNotMatch(src, /<RiseScreen\b/, `${name} rises past the door (it would stay full screen from 701)`);
  }
  // The cover's doors: Logo · Promote · QR · Cover (ParamSheet) · Share · View shop — each through the door.
  const fn = (src: string, name: string) => src.slice(src.indexOf(`function ${name}(`), src.indexOf('\n}\n', src.indexOf(`function ${name}(`)));
  // 🔁 RE-AIMED 2026-12-01 (five tabs, owner; drawing frame `shop`): the face's sheets are the logo, the cover and the
  // three ✎ editors (`FaceSheetFrame`), plus Share and View my page. Promote and Storage left for their tiles.
  for (const f of ['FaceSheetFrame', 'ShareSheet', 'ViewShopScreen']) assert.match(fn(files.cover, f), /<ShopDoorScreen\b/, `${f} does not rise`);
  for (const id of ['logo', 'cover', 'about']) assert.match(files.cover, new RegExp(`<FaceSheetFrame open=\\{sheet === '${id}'\\}`), `the ${id} door lost its screen`);
  assert.match(fn(files.badges, 'AwardStageScreen'), /<ShopDoorScreen\b/, 'an award does not rise');
  assert.match(fn(files.analytics, 'GraphCard'), /<ShopDoorScreen\b/, 'an analytics card does not rise');
  // ⚙ — the pinned row's and the cover's (`?gear=1`) — through the ONE door, risen.
  // (Settings v2: rise is the only frame, so the Shop ⚙ rises without a switch — and never as `inLayer`.)
  assert.match(code('app/vendor-dashboard/shop/_components/shop-settings.tsx'), /<MenuSettingsButton menu="shop" open=/, 'the Shop ⚙ lost its one door');
  assert.doesNotMatch(code('app/vendor-dashboard/shop/_components/shop-settings.tsx'), /<MenuSettingsButton[^>]*\binLayer\b/, 'the Shop ⚙ opens a popup sheet');
  // View shop: both doors are buttons that rise the page in the app; the only new tab is "Open in browser ↗" inside it.
  // RE-AIMED (five tabs): ONE View my page — the face's main button — rises the page in the app.
  assert.match(files.cover, /label="View my page"\s*onClick=\{\(\) => setViewOpen\(true\)\}/, 'View my page does not rise');
  assert.equal([...files.cover.matchAll(/target="_blank"/g)].length, 1, 'View shop opens a new tab again');
  assert.match(fn(files.cover, 'ViewShopScreen'), /target="_blank"[\s\S]{0,200}data-view-shop-browser=""/, 'the risen page lost its "Open in browser ↗"');
});

// ⤴ 13 Nov rollout, batch 2 (build-sessions/RISE-AUDIT-2026-11-13.md § B): the lock and upsell explainers that were still a
// popup sheet or a drawer of their own rise through the ONE screen. 🛡 SABOTAGE (seen RED, then restored): `<RiseScreen` →
// `<Sheet open` in iap-papic-sheet.tsx.
test('6 · every lock / upsell explainer rises — no popup sheet, no drawer of its own', () => {
  const explainers = [
    'app/_components/iap/iap-unlock-sheet.tsx',
    'app/_components/iap/iap-papic-sheet.tsx',
    'app/_components/iap/iap-live-watch-sheet.tsx',
    'app/_components/app-store/choose-plan-sheet.tsx',
    'app/_components/lock/locked-feature.tsx',
    'app/_components/lock/limit-sheet.tsx',
  ];
  for (const rel of explainers) {
    const src = code(rel);
    assert.match(src, /import \{ RiseScreen\b[^}]*\} from '@\/app\/_components\/rise\/rise-screen';/, `${rel} does not open the ONE risen screen`);
    assert.match(src, /<RiseScreen\b/, `${rel} does not rise`);
    assert.doesNotMatch(src, /<Sheet\b|role="dialog"/, `${rel} still opens a popup where a Rise belongs`);
  }
  // A purchase in flight holds every way out; the inner Done / Not now fall back the same way ✕ does.
  for (const rel of explainers.slice(0, 3)) {
    assert.match(code(rel), /busy=\{buying\}/, `${rel}: ✕ closes mid-purchase`);
    assert.match(code(rel), /<WithRiseClose fallback=\{closed\}>/, `${rel}: an inner close skips the fall`);
  }
});

// ⤴ 13 Nov rollout, batch 3 (build-sessions/RISE-AUDIT-2026-11-13.md § H): the avatar sheet's rows RISE their page over the
// page you are on — an intercepted route whose LAYOUT is the ONE screen (it stands the moment the tap lands, the page streams
// into it), the SAME page re-exported (never a second body), headed by the row's own words; the slot clears on any other
// navigation; the sheet stays mounted under it (the row keeps its rect) but steps aside. Proved end to end in app/dev/rise-route-lab (✕ and the phone's Back both land on the first URL).
// 🛡 SABOTAGE (seen RED, then restored): `onClick={supplierSheet ? undefined : close}` → `onClick={close}` in
// account-switcher.tsx.
test('7 · every avatar row rises its page — one screen, the same page, the sheet under it', () => {
  const SLOT = 'app/vendor-dashboard/@rise';
  const rows: Record<string, string> = { profile: 'details', website: 'page', team: 'helpers', subscription: 'plan', settings: 'settings' };
  for (const [dir, key] of Object.entries(rows)) {
    const layout = code(`${SLOT}/(.)${dir}/layout.tsx`);
    assert.match(layout, /<RiseRoute title=\{label\} line=\{sub\} data=/, `${dir}: the row's page does not rise`);
    assert.match(layout, new RegExp(`avatarRowWords\\('${key}'\\)`), `${dir}: the risen page is not headed by the row's own words`);
    assert.equal(code(`${SLOT}/(.)${dir}/page.tsx`).trim(), `export { default } from '../../${dir}/page';`, `${dir}: a second page body`);
  }
  // Every supplier row's href has its intercept (a row added later must rise too).
  const rowsSrc = code('app/vendor-dashboard/_components/supplier-avatar-rows.ts');
  for (const m of rowsSrc.matchAll(/href: '\/vendor-dashboard\/([a-z-]+)'/g)) {
    assert.ok(Object.prototype.hasOwnProperty.call(rows, m[1]!), `the avatar row to /vendor-dashboard/${m[1]} does not rise`);
  }
  // The slot is drawn by the supplier layout and clears on every other navigation.
  assert.match(code('app/vendor-dashboard/layout.tsx'), /\{children\}<\/BasicSetupHold>\s*<\/MoneyCheck>\s*(\{\s*\}\s*)?<Arriving>\{rise\}<\/Arriving>/, 'the supplier layout does not draw the rise slot');
  // `page.tsx` and `[...rest]` draw only the panel a tab's `?panel=` names (#8843, `lib/supplier-panels.ts`), and nothing
  // when none is named — so a tab tap still clears the slot.
  assert.match(code(`${SLOT}/default.tsx`), /return null;/, 'default.tsx: the slot keeps a risen page up after a tab tap');
  for (const f of ['page.tsx', '[...rest]/page.tsx']) {
    assert.match(code(`${SLOT}/${f}`), /^\s*return (?:null|<SupplierPanelFromQuery searchParams=\{searchParams\} \/>);\s*\}\s*$/m, `${f}: the slot keeps a risen page up after a tab tap`);
  }
  assert.match(
    code('app/vendor-dashboard/_components/supplier-panel-from-query.tsx'),
    /const open = readSupplierPanel\(search\[SUPPLIER_PANEL_PARAM\]\);[\s\S]*?if \(!open \|\| !modules\) return null;/,
    'a tab with no ?panel= keeps something risen',
  );
  // RiseRoute: ✕ / Back pop ours then the route's; a tab re-tap steps over both.
  const route = code('app/_components/rise/rise-route.tsx');
  assert.match(route, /if \(st\?\.\[LAYER_MARK\]\) window\.history\.go\(-2\);\s*else router\.back\(\);/, 'the risen page does not leave through both Back entries');
  // The sheet stays under the risen page (the row keeps its rect) but steps aside.
  const sheet = code('app/_components/account-switcher/account-switcher.tsx');
  assert.match(sheet, /onClick=\{supplierSheet \? undefined : close\} data-switcher-shop-row=\{r\.key\}/, 'the sheet closes under the risen page — ✕ has no row to fall back into');
  assert.equal([...sheet.matchAll(/<div data-account-sheet-layer="">/g)].length, 2, 'a sheet layer that never steps aside');
  assert.match(
    readFileSync(join(WEB, 'app/_components/frontdoor/front-door.css'), 'utf8'),
    /html\[data-chrome-away\] \[data-account-sheet-layer\] \{\s*visibility: hidden;/,
    'the sheet draws over the risen page',
  );
});

// ⤴ 16 Nov (W1 walk): the half-height sheets that are FORMS rise through the ONE screen — Discover's Filters (place,
// selects, checkboxes, Apply) and the Booked QR deal (client · date · service · schedule · proof). DECISION_LOG
// 2026-11-10 "RISE FULL SCREEN"; pickers and menus (the chat ＋, a code viewer) stay the half sheet, 2026-11-12.
// Discover keeps the shipped form (`FilterDrawerForm`, the same fields `/explore`'s drawer draws).
// 🛡 SABOTAGE (seen RED, then restored): `<FilterDrawer {...drawer} open` back in discover-filter-sheet.tsx;
// `rise: key === 'locked'` removed from qr-codes.tsx; the QR list's `<RiseScreen` branch removed.
test('8 · Discover Filters and the Booked QR rise full screen — the ＋ and the code viewers stay half', () => {
  const filters = code('app/_components/frontdoor/discover-filter-sheet.tsx');
  assert.match(filters, /<RiseScreen title="Filters" fill onClose=\{onClose\} data="discover-filters" kind="stack">/, 'Discover Filters does not rise');
  assert.match(filters, /<FilterDrawerForm \{\.\.\.drawer\}/, 'Discover Filters is not the shipped filter form');
  assert.doesNotMatch(filters, /<FilterDrawer\b(?!Form)|createPortal/, 'Discover Filters still opens the half-height drawer');
  const drawer = code('app/(shell)/explore/_components/filter-drawer.tsx');
  assert.match(drawer, /export function FilterDrawerForm\(/);
  assert.equal([...drawer.matchAll(/name="city"/g)].length, 1, 'the filter fields were copied — one form, two frames');
  const qr = code('app/vendor-dashboard/invite/_components/qr-codes.tsx');
  assert.match(qr, /rise: key === 'locked',/, 'the Booked deal form no longer rises');
  const list = code('app/vendor-dashboard/invite/_components/qr-code-list.tsx');
  assert.match(list, /\{row\?\.rise \? \(\s*<RiseScreen title=\{row\.name\}/, 'a rising QR row is drawn in the half sheet');
  assert.match(list, /open=\{row !== null && !row\.rise\}/, 'the Booked form opens twice — risen and in the sheet');
  // The chat ＋ is a menu: it stays the half sheet (2026-11-12 "A POP-UP SHEET OPENS AT HALF THE SCREEN").
  const plus = code('app/vendor-dashboard/messages/[threadId]/_components/thread-tools-sheet.tsx');
  assert.doesNotMatch(plus, /<RiseScreen\b/, 'the chat ＋ menu rises — it stays half with drag-up');
});
