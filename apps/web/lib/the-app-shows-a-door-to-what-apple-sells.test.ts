/**
 * the-app-shows-a-door-to-what-apple-sells.test.ts — 🍎 EVERY PRODUCT APPLE SELLS IN THE APP HAS A DOOR THERE, AND
 * WITH THE GATE OFF NOT ONE DOES.
 *
 * Measured on 1.0 (build 6), 2026-10-25: with In-App Purchase on, `studio/setnayan-ai`, `studio/pakanta`,
 * `studio/patiktok` and `studio/thank-you` OPENED in the app (`IAP_OPENED_ROUTE`) and each carried its Apple sheet —
 * but nothing in the app linked to them: Home's paid rows and the service parts list both hid every
 * `STORE_SHELL_HIDDEN_ADDON_KEYS` entry whenever `storeShell`, ignoring `iap`. App Review must be able to locate every
 * In-App Purchase product, or the build is rejected.
 *
 * 🔒 BOTH DIRECTIONS (guideline 3.1.1): builds in people's hands — and every build while the owner's switch is off —
 * have `iap` false, and there not one paid door may appear. Each part asserts both.
 *
 * The ONE rule is `isStoreShellHiddenAddon(key, iap)` (lib/store-shell.ts), derived from `IAP_OPENED_ROUTE`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADD_ONS, EVERY_ADD_ON, addOnHref, appStoreDetailHref } from './add-ons-catalog';
import { IAP_PRODUCTS } from './iap/products';
import { STORE_SHELL_HIDDEN_ADDON_KEYS, isStoreShellHiddenAddon, isStoreShellWebOnlyPath } from './store-shell';
import { homePaidFacts } from './home-paid-services';
import { homeServices } from './home-first-screen';
import { stripComments } from './strip-comments';

const E = '00000000-0000-4000-8000-000000000000';
const WEB = process.cwd();
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

/** The catalogue keys of every one-per-event Apple product — NONE since 2026-11-20 (Music Maker and Patiktok retired). */
const APPLE_UNLOCK_KEYS = [...new Set(IAP_PRODUCTS.filter((p) => p.kind === 'event-unlock').map((p) => p.serviceKey))].map((sk) => {
  const entry = EVERY_ADD_ON.find((a) => a.serviceKey === sk);
  assert.ok(entry, `Apple sells ${sk}, but no catalogue entry carries it — it can have no door`);
  return entry.key;
});

/**
 * 🆓 The Thank-You Video left the App Store on 2026-10-26 — FREE for every event (owner: "let us remove thank you from
 * the inapp purchase" → "make it free for now"). Its page still OPENS in the app where In-App Purchase is on, with no
 * pay step at all (FREE_FOR_ALL_SKUS reads it as owned), so its door must keep every property an Apple-sold door has.
 */
const APP_OPENED_FREE_KEYS = ['thank-you'];

/**
 * 💰 Setnayan AI left sale as its own product on 2026-11-04 (owner: *"Setnayan ai no separate purchase will be part of
 * event plus and event pro"*). Apple still sells it — INSIDE Event Plus and Event Pro — so its door keeps every
 * property an Apple-sold door has, for exactly as long as one of those two products is on sale (asserted below).
 */
const APP_INCLUDED_KEYS: ReadonlyArray<readonly [key: string, soldInside: readonly string[]]> = [
  ['setnayan-ai', ['EVENT_PLUS', 'COUPLE_WEBSITE_PRO']],
  // 🛒 Event services (`studio/website-pro`, owner 2026-11-23) is where the app sells Event Plus · Pro · Ultra through
  // Apple (24 Nov: its route opens where Apple sells — until then Pro and Ultra had no door in the app).
  ['website-pro', ['EVENT_PLUS', 'COUPLE_WEBSITE_PRO', 'EVENT_ULTRA']],
];
const APP_DOOR_KEYS = [...APPLE_UNLOCK_KEYS, ...APP_OPENED_FREE_KEYS, ...APP_INCLUDED_KEYS.map(([k]) => k)];

test('premise · no one-per-event Apple product is on sale (Music Maker and Patiktok retired 2026-11-20) — Setnayan AI comes inside Plus/Pro, Thank You is free', () => {
  assert.deepEqual([...APPLE_UNLOCK_KEYS].sort(), []);
  assert.ok(!APPLE_UNLOCK_KEYS.includes('thank-you'), 'Thank You is sold by Apple again — it is free for every event');
  for (const [key, inside] of APP_INCLUDED_KEYS) {
    assert.ok(
      inside.some((sk) => IAP_PRODUCTS.some((p) => p.serviceKey === sk)),
      `${key} keeps an app door, but no Apple product that includes it (${inside.join(' / ')}) is on sale`,
    );
  }
});

test('1 · the ONE rule: each Apple-sold key (and free Thank You) has its door only where Apple sells; every other paid key stays hidden', () => {
  for (const key of APP_DOOR_KEYS) {
    assert.equal(isStoreShellHiddenAddon(key, true), false, `${key}: Apple sells it here, yet its door is hidden`);
    assert.equal(isStoreShellHiddenAddon(key, false), true, `${key}: a door with the gate OFF (3.1.1)`);
    assert.equal(isStoreShellHiddenAddon(key), true, `${key}: a caller that does not pass iap must answer as before`);
    // …and the door (the service's own page — Home's row, `addOnHref`) lands on a page the app opens, only with the gate on.
    const path = addOnHref(key, E).split('?')[0]!;
    assert.equal(isStoreShellWebOnlyPath(path, true), false, `${key}: its door ${path} is refused where Apple sells`);
    assert.equal(isStoreShellWebOnlyPath(path, false), true, `${key}: its door ${path} opens with the gate off`);
  }
  for (const key of STORE_SHELL_HIDDEN_ADDON_KEYS) {
    if (APP_DOOR_KEYS.includes(key) || key === 'papic') continue;
    assert.equal(isStoreShellHiddenAddon(key, true), true, `${key}: Apple does not sell it in the app — no door there`);
  }
  // The service parts list's door (Thank You under Papic — `ServiceParts`) is its own page, opened the same way.
  const ty = appStoreDetailHref('thank-you', E).split('?')[0]!;
  assert.equal(isStoreShellWebOnlyPath(ty, true), false, `Thank You's part door ${ty} is refused where Apple sells`);
  assert.equal(isStoreShellWebOnlyPath(ty, false), true);
  // A free key is never hidden by this rule.
  assert.equal(isStoreShellHiddenAddon('playlist', false), false);
});

/** Home's paid rows exactly as the page builds them — its `offered` and `refusesPath`, no prices in the app. */
function homeRows(storeShell: boolean, iap: boolean, active: ReadonlySet<string> = new Set()) {
  const reads: Record<string, { active: boolean; pending: boolean }> = {};
  for (const sku of ['SETNAYAN_AI', 'LIVE_STUDIO', 'PAKANTA', 'PATIKTOK_COMPILER', 'COUPLE_WEBSITE_PRO']) {
    reads[sku] = { active: active.has(sku), pending: false };
  }
  const paid = homePaidFacts({
    eventId: E,
    catalogue: ADD_ONS,
    reads,
    prices: storeShell ? new Map() : new Map([['PAKANTA', '₱2,500']]),
    offered: (a) => !(storeShell && isStoreShellHiddenAddon(a.key, iap)),
    sellableNow: () => true,
    aiSellable: true,
    refusesPath: (p) => storeShell && isStoreShellWebOnlyPath(p, iap),
  });
  return homeServices({ next: 'plan', storeShell, iap, papic: 'x', ai: 'y', paid, eventId: E });
}

test('2 · Home › Your services: the app draws Setnayan AI where Apple sells — none with the gate off (Music Maker and Patiktok retired 2026-11-20)', () => {
  const on = homeRows(true, true);
  assert.deepEqual(on.map((s) => s.key).sort(), ['ai'], 'the Apple-sold rows are missing from the app Home');
  for (const s of on) {
    assert.ok(s.paid, `${s.key}: no row facts`);
    // Not owned: Event services, where the plans that carry the AI are sold (the old `studio/setnayan-ai` only forwarded there).
    assert.match(s.paid.href, new RegExp(`^/dashboard/${E}/studio/website-pro\\?add=ai$`), `${s.key}: its row opens ${s.paid.href}`);
    assert.equal(isStoreShellWebOnlyPath(s.paid.href.split('?')[0]!, true), false, `${s.key}: its row opens a page the app refuses`);
    assert.doesNotMatch(`${s.status} ${s.paid.price ?? ''}`, /₱|PHP|GCash|BDO/i, `${s.key}: a web price or rail in the app`);
  }
  // Owned → the normal "open" row (On); not owned → the row that opens the page with Apple's buy step.
  const owned = homeRows(true, true, new Set(['SETNAYAN_AI']));
  assert.equal(owned.find((s) => s.key === 'ai')?.paid?.state, 'owned');
  // …and owned opens the AI's work in Suppliers (DECISION_LOG 2026-10-29), a page the app never refuses.
  assert.equal(owned.find((s) => s.key === 'ai')?.paid?.href, `/dashboard/${E}/vendors`);
  assert.equal(isStoreShellWebOnlyPath(`/dashboard/${E}/vendors`, true), false);
  assert.equal(on.find((s) => s.key === 'ai')?.paid?.state, 'add');
  // Never Papic / Live Watch (their Apple rows draw them) nor the Event Hub (the control row's tile).
  assert.equal(on.some((s) => s.key === 'papic' || s.key === 'live' || s.key === 'hub'), false);
  // 🔒 THE OTHER HALF — the gate off, or no facts: nothing.
  assert.deepEqual(homeRows(true, false), [], 'a paid row in the app with the gate OFF (3.1.1)');
  assert.deepEqual(homeServices({ next: 'plan', storeShell: true, iap: true, papic: 'x', ai: 'y' }), [], 'a facts-less row in the app');
  // The web is untouched by the gate.
  assert.deepEqual(homeRows(false, false).map((s) => s.key), homeRows(false, true).map((s) => s.key));
});

test('3 · every door site asks the ONE rule with `iap` — never the raw set, never the route rule without `iap`', () => {
  const page = code('app/dashboard/[eventId]/page.tsx');
  // Home's paid rows are read and composed by the event's one Today reader (the page awaits and draws them).
  const reader = code('lib/event-today-read.server.ts');
  assert.match(reader, /offered: \(a\) =>\s*!\(storeShell && isStoreShellHiddenAddon\(a\.key, iap\)\)/, 'Home paid rows: offered');
  assert.match(reader, /refusesPath: \(p\) => storeShell && isStoreShellWebOnlyPath\(p, iap\)/, 'Home paid rows: refusesPath');
  assert.match(reader, /if \(shell && !iap\) return null;/, 'Home reads the paid rows in the app only where Apple sells');
  assert.match(reader, /const price = !shell && /, 'a web price is read for the app');
  assert.match(reader, /homePaid\.aiPricePhp > 0 && !storeShell\)/, 'the AI web price is set for the app');
  assert.match(reader, /const homeServicesInput: Parameters<typeof homeServices>\[0\] = \{[\s\S]*?storeShell,\s*iap,/);
  // Thank You's Home row: Apple's branch, gated by the one rule, opening its page.
  assert.match(page, /thankYou: canViewPapicCounts && appleThankYouOffered/);
  assert.match(page, /!isStoreShellHiddenAddon\(appleThankYouEntry\.key, iap\)/);
  assert.match(page, /open: thankYouVideoHref\(eventId\)/); // 🎬 R3: its page is in Memories
  const parts = code('app/dashboard/[eventId]/studio/_components/service-parts.tsx');
  assert.match(parts, /\{ storeShell, iap \}\] = await Promise\.all\(\[resolveProfileByEvent\(eventId\), getIapGate\(\)\]\)/);
  assert.match(parts, /storeShell && \(isStoreShellHiddenAddon\(entry\.key, iap\) \|\| isStoreShellWebOnlyPath\(href\.split\('\?'\)\[0\]!, iap\)\)/);
  for (const [rel, src] of [['page.tsx', page], ['event-today-read.server.ts', reader], ['service-parts.tsx', parts]] as const) {
    assert.doesNotMatch(src, /STORE_SHELL_HIDDEN_ADDON_KEYS\.has\(/, `${rel} checks the raw set again — it ignores iap`);
    assert.doesNotMatch(src, /isStoreShellWebOnlyPath\([^()]*(?:\([^()]*\)[^()]*)*\)(?<!, iap\))/, `${rel} asks the route rule without iap`);
  }
  const shell = code('app/dashboard/[eventId]/_components/home-first-screen.tsx');
  assert.match(shell, /apple\?\.thankYou \? \(\s*<AppleServiceRow\s+marker="thank-you"/, 'the Thank-You row is not drawn in the app');
});
