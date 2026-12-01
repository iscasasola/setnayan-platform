/**
 * the-hub-face-is-view-share-tools.test.ts — 🏠 THE HUB OPENS ON THE PAGE, WITH VIEW · SHARE ON TOP AND A THIRD CHIP,
 * TOOLS: A GRID OF THE EXISTING DOORS.
 *
 * Owner, 1 Dec 2026 (DECISION_LOG "OWNER — SIMPLER EVENT DASHBOARD DRAWING APPROVED"; drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/index.html` frames H1–H4; brief § 3.4; answer 5: "Your services" move
 * off Today into Hub › Tools).
 *
 * ── WHAT IT CLAIMS ──
 *   1. The resting bar reads "Tap any scene to edit it" over Look · Pages · Tools; Tools asks the shell's sheet to open
 *      (`MAKER_OPEN_TOOLS_EVENT`), and only where the shell mounts that sheet.
 *   2. Tools holds Studio's three (their editors, `openStudio`), Prints (the shipped page), the four services, E-Gifts and
 *      Event services — every tile a link or a press that opens something real.
 *   3. The service cards are Today's own (`home-cards/`), IMPORTED — never copied — and which service is on, offered and
 *      where it opens is Today's builder (`homePaidFacts` → `paidRow`) over the feature gate (`eventSkuActive`).
 *   4. A tile never shows a price, and a failed read says so (never "Not added").
 *   5. Share is the shipped strip (`StudioQrActions` → Download QR · Write to NFC · Copy link) and it left the ⚙.
 *   6. Prints left the ⚙ on the Hub (it is a Tools tile there).
 * ── NOT CLAIMED ── that the cards look right in the sheet (screenshots), or that a service's own page sells it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { HUB_TOOL_UNREAD, HUB_TOOLS_STUDIO, hubToolOpensCard, hubToolServiceLine } from '@/lib/event-hub-tools';
import type { PaidRow } from '@/lib/home-first-screen';
import { stripComments as strip } from '@/lib/strip-comments';

const WEB = path.resolve(__dirname, '../../../../..');
const L = 'app/dashboard/[eventId]/launch/_components';
const read = (rel: string) => readFileSync(path.join(WEB, rel), 'utf8');

test('1 · the resting bar is the hint over Look · Pages · Tools, and Tools opens the shell’s sheet', () => {
  const tools = strip(read(`${L}/stage-tools.tsx`));
  const rest = tools.slice(tools.indexOf('data-stage-rest=""'), tools.indexOf('data-stage-show=""'));
  assert.ok(rest.length > 200, 'anti-vacuity: the resting bar was not found');
  assert.ok(rest.indexOf('{STAGE_REST_WORDS}') < rest.indexOf('label="Look"'), 'the hint is not above the chips');
  assert.ok(rest.indexOf('label="Look"') < rest.indexOf('label="Pages"') && rest.indexOf('label="Pages"') < rest.indexOf('label={HUB_TOOLS_LABEL}'), 'the chips are not Look · Pages · Tools');
  assert.match(rest, /\{tools \? <ActionButton tone="neutral" icon=\{Plus\} label=\{HUB_TOOLS_LABEL\} onClick=\{openTools\}/, 'Tools is drawn where the shell has no sheet');
  assert.match(tools, /const openTools = \(\) => window\.dispatchEvent\(new Event\(MAKER_OPEN_TOOLS_EVENT\)\);/);
  const face = read(`${L}/hub-face.tsx`);
  assert.match(face, /window\.addEventListener\(MAKER_OPEN_TOOLS_EVENT, on\);/, 'the Tools sheet does not answer the chip');
  const shell = strip(read(`${L}/maker-shell.tsx`));
  assert.match(shell, /tools=\{Boolean\(hubDoors\)\}/, 'the chip is not tied to the sheet being mounted');
  assert.match(shell, /\{hubDoors \? \(\s*<HubToolsSheet/, 'the shell does not mount the Tools sheet with the chip');
});

test('2 · Tools is the existing doors — Studio’s three, Prints, the services, E-Gifts, Event services', () => {
  assert.deepEqual([...HUB_TOOLS_STUDIO], ['logo', 'mood', 'story']);
  const face = strip(read(`${L}/hub-face.tsx`));
  for (const mark of ["'data-hub-tool': t.key", "'data-hub-tool': 'prints'", "'data-hub-tool': s.key", "'data-hub-tool': 'gifts'", "'data-hub-tool': 'event-services'"]) {
    assert.ok(face.includes(mark), `Tools lost a tile (${mark})`);
  }
  assert.match(face, /onPress=\{go\(\(\) => tools\.openStudio\(t\.key\)\)\}/, 'a Studio tile does not open its editor');
  assert.match(face, /href=\{tools\.printsHref\}/, 'Prints does not open the shipped page');
  assert.match(face, /href=\{tools\.eventServicesHref\}/);
  /* No dead press: every tile is a Link (href) or a button with a real handler. */
  assert.doesNotMatch(face, /onClick=\{\(\) => \{\}\}|href="#"/);
  const shell = strip(read(`${L}/maker-shell.tsx`));
  assert.match(shell, /gifts: giftsTile \? \{ line: giftsTile\.status, open: \(\) => openStudio\('gifts'\) \} : null,\s*eventServicesHref: hubFace\.eventServicesHref,/);
  const page = strip(read('app/dashboard/[eventId]/launch/page.tsx'));
  assert.match(page, /eventServicesHref: storeShell \? null : routes\.dashboard\.eventServices\(eventId\),/);
  assert.match(page, /printsHref: eventNeeds\.hubDetails \? printsPageHref\(eventId\) : null,/);
});

test('3 · the service cards are Today’s, imported — and the facts are Today’s builder over the feature gate', () => {
  const cards = read(`${L}/hub-tool-cards.tsx`);
  for (const c of ['home-live-card', 'home-music-card', 'home-booth-card', 'home-planner-card']) {
    assert.match(cards, new RegExp(`from '\\.\\./\\.\\./_components/home-cards/${c}'`), `${c} is not imported from Today’s cards`);
  }
  assert.doesNotMatch(cards, /HomeServiceCard\b/, 'a card is redrawn here instead of imported');
  const reader = strip(read('lib/event-hub-tool-services.server.ts'));
  assert.match(reader, /homePaidFacts\(\{/, 'the services are not Today’s builder');
  assert.match(reader, /paidRow\(key, facts\[key\], eventId\)/);
  assert.match(reader, /eventSkuActive\(ent, eventId, sku\)/, 'owned is not the feature gate’s answer');
  assert.match(reader, /prices: new Map\(\)/, 'a tile reads a price');
});

test('4 · a tile never shows a price, and a failed read is said', () => {
  const row = (state: PaidRow['state'], extra: Partial<PaidRow> = {}): PaidRow => ({ state, href: '/x', line: {}, ...extra });
  assert.equal(hubToolServiceLine('live', row('owned')), 'On');
  assert.equal(hubToolServiceLine('music', row('add', { price: '₱1' })), 'Not added');
  assert.equal(hubToolServiceLine('ai', row('add', { price: 'Try it' })), 'Not added · Try it');
  assert.equal(hubToolServiceLine('booth', row('unread')), HUB_TOOL_UNREAD);
  assert.match(hubToolServiceLine('live', row('pending')), /Waiting/);
  for (const state of ['owned', 'pending', 'add', 'open', 'unread'] as const) {
    assert.doesNotMatch(hubToolServiceLine('live', row(state, { price: '₱9', line: { lead: 'Ready' } })), /₱/, `${state} shows a price`);
  }
  assert.equal(hubToolOpensCard('music', 'owned'), true);
  assert.equal(hubToolOpensCard('booth', 'open'), true);
  assert.equal(hubToolOpensCard('music', 'add'), false, 'a service not added opens a card instead of its page');
  const face = read(`${L}/hub-face.tsx`);
  assert.match(face, /tools\.services === 'unread' \? \(\s*<p role="alert"/, 'a failed services read is not said');
  const page = strip(read('app/dashboard/[eventId]/launch/page.tsx'));
  assert.match(page, /\.catch\(\(\): 'unread' => 'unread'\);/, 'a failed services read is not kept apart from "none"');
});

test('5 · Share is the shipped strip, on the top row — and it left the ⚙', () => {
  const face = read(`${L}/hub-face.tsx`);
  assert.match(face, /<StudioQrActions slug=\{slug\} path=\{livePath\} \/>/, 'Share is not the shipped Download QR · NFC · Copy link');
  const shell = strip(read(`${L}/maker-shell.tsx`));
  assert.match(shell, /<HubShareButton slug=\{slug\} livePath=\{hubFace\.livePath\} \/>/);
  assert.match(shell, /<HubDeskDoors slug=\{slug\} livePath=\{hubFace\.livePath\} \/>/, 'a desktop has no Share · Tools');
  assert.match(face, /data-hub-desk-tools=""/);
  const studio = strip(read(`${L}/studio-tools.tsx`));
  const share = studio.slice(studio.indexOf('data-hub-settings-group="share-print"'), studio.indexOf('if (bare) return compactRows;'));
  assert.ok(share.length > 100, 'anti-vacuity: the ⚙’s Share and print was not found');
  assert.doesNotMatch(share, /<StudioQrActions/, 'the share buttons are in two places');
  assert.match(share, /<StudioQrShown/, '"Show the event QR" left the ⚙ — it is a setting and stays');
});

test('6 · View is Preview as a guest + Open the live page (a new tab only where it has a way back)', () => {
  const face = read(`${L}/hub-face.tsx`);
  assert.match(face, /HUB_VIEW_ROWS\.live\.name\} href=\{livePath\} target=\{liveSameView \? undefined : '_blank'\}/, 'the live page opens a dead-end tab in an app');
  const play = read(`${L}/maker-play-menu.tsx`);
  assert.match(play, /export function OpenLivePageLink[\s\S]{0,700}target=\{sameView \? undefined : '_blank'\}/);
});
