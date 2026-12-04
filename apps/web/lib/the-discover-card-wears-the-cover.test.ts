/**
 * the-discover-card-wears-the-cover.test.ts — 🖼 A DISCOVER EVENT CARD WEARS
 * THE EVENT'S LOOK, NOT ONLY ITS MONOGRAM.
 *
 * Owner, 2026-10-03, on the cale-ice card: *"why is the cover like this? it
 * should have adjusted."* Discover drew `card.cover` (the mark) and nothing
 * else, while the dashboard's card for the same event wore its hero.
 *
 * Held here:
 *   1. RENDERED — a card whose event has a hero photo draws that photo (the
 *      shelves' own card, `DiscoverEventCard`), the mark still under it; a
 *      Classic public event with no hero draws the dashboard's PAPER
 *      INVITATION CARD (owner 2026-10-03, ruling A) — never in place of a
 *      photo; a card whose look could not be read draws the mark alone; a wake
 *      never wears a photo or the card; a theme's still keeps the hub scrim.
 *   2. ONE RESOLVER — the cover is the dashboard card's: the loader asks
 *      `resolveEventPoster` and narrows with `sceneCoverFor`, never a second
 *      order; and it reads the hero + the Save-the-Date background it needs.
 *   2b. WHAT THE COUPLE CUSTOMISED (owner 2026-10-03, amending A: *"if they
 *      customized it and changed its main background, it should also
 *      adjust"*) — through the hub's OWN answers (`guestLookFrom`,
 *      `guestMainGround`): Classic + nothing customised → the plain paper card;
 *      a background colour → the card's ground is that colour; a Pro main
 *      background image → that image; an UNAPPLIED draft never shows.
 *   3. ONLY LISTED PUBLIC EVENTS — the core never fills `scene`; the loader
 *      dresses the cards AFTER `selectDiscoverShelves` has applied the
 *      allow-list, so no unlisted event's photo is ever read here.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { stripComments } from './strip-comments';
import { posterFor, sceneCoverFor } from './event-poster';
import { selectDiscoverShelves, type DiscoverEventCard, type DiscoverEventRow } from './discover-events-core';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { guestMainGround } from './guest-main-ground';
import { encodeSiteBackground } from './ombre';
import { paperGroundOf } from './discover-events-core';

// The components compile to classic `React.createElement` under tsx.
(globalThis as unknown as { React: unknown }).React = React;

// The paper card is `<EventPoster>`, whose styles are a CSS module. Outside Next
// a `.css` import cannot load, so each class name maps to itself — the markup
// is what is asserted, never the stylesheet.
(Module as unknown as { _extensions: Record<string, (m: { exports: unknown }) => void> })._extensions['.css'] = (m) => {
  const classes = new Proxy({}, { get: (_t, k) => (typeof k === 'string' ? k : undefined) });
  m.exports = { __esModule: true, default: classes };
};
/* ── `server-only` shim (same as a-fee-lock-failure-keeps-its-reason.test.ts) ──
   so the hub's REAL look translation (`guestLookFrom`, in `app/[slug]/_lib/
   loaders.ts`) is what these tests run — never a copy of it. */
type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const CjsModule = (createRequire(__filename)('node:module') as { Module: CjsModuleCtor }).Module;
const STUB = join(process.cwd(), '__server_only_stub_discover_cover__.js');
{
  const stub = new CjsModule(STUB);
  stub.filename = STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[STUB] = stub;
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return STUB;
    return original.call(this, request, ...rest);
  };
}
const { guestLookFrom } = require('../app/[slug]/_lib/loaders') as typeof import('../app/[slug]/_lib/loaders');

// Loaded AFTER the `.css` hook above, so not a static import.
const { DiscoverEventCard: EventCard } = require('../app/_components/frontdoor/discover-event-card') as typeof import('../app/_components/frontdoor/discover-event-card');
const { DiscoverEventCover } = require('../app/_components/frontdoor/discover-event-cover') as typeof import('../app/_components/frontdoor/discover-event-cover');

const HERO = 'https://r2.example/hero/cale-ice.webp';
const STILL = 'https://media.example/velvet-poster.jpg';

const WEDDING = { solemn: false, twoPeople: true, eventWord: 'wedding' } as const;
const WAKE = { solemn: true, twoPeople: false, eventWord: 'wake' } as const;
const poster = (over: Partial<Parameters<typeof posterFor>[0]> = {}) =>
  posterFor({
    displayName: 'Cale & Ice',
    eventDate: '2026-12-12',
    venueName: null,
    words: WEDDING,
    theme: 'house',
    accent: null,
    heroSrc: null,
    ...over,
  });

function card(over: Partial<DiscoverEventCard> = {}): DiscoverEventCard {
  return {
    key: 'e1',
    href: '/cale-ice',
    title: 'Cale & Ice',
    typeLabel: 'Wedding',
    datePlate: 'Sat 12 Dec',
    cover: 'C&I',
    scene: null,
    paper: null,
    host: null,
    regionLabel: null,
    relation: null,
    askHref: null,
    ...over,
  };
}

/** The real card, as the shelves render it (`<EventCard card={c} />`). */
function shelves(items: DiscoverEventCard[]): string {
  return items.map((c) => renderToStaticMarkup(React.createElement(EventCard, { card: c }))).join('');
}

// ─── 1 · RENDERED ───────────────────────────────────────────────────────────

test('a Discover card whose event has a hero photo renders that photo', () => {
  const scene = sceneCoverFor(poster({ heroSrc: HERO }));
  assert.ok(scene && scene.kind === 'photo' && scene.ground === 'hero', 'the hero did not win the cover');
  const html = shelves([card({ scene })]);
  assert.match(html, /data-discover-card/, 'the card did not render');
  assert.match(html, new RegExp(`<img[^>]*src="${HERO.replace(/[.]/g, '\\.')}"`), 'the hero photo is not on the card');
  assert.match(html, /data-discover-cover="hero"/);
  // The mark is still drawn underneath, so a photo that fails shows it.
  assert.match(html, /class="fd-mono-cover"[^>]*>C&amp;I</);
  // Name only, no date (owner 2026-11-13): no corner date plate on the cover.
  assert.doesNotMatch(html, /fd-date/, 'a date plate came back onto the cover');
});

/** What the loader hands the card for an `invitation` poster (`dressCards`). */
const paperOf = (p: ReturnType<typeof posterFor>, ground: ReturnType<typeof paperGroundOf> = null) => ({
  poster: p,
  ground,
  markText: 'C & I',
  markSvg: null,
  markPlays: false,
});

/** The hub's look for a row, through `guestLookFrom` itself — Classic, as cale-ice is. */
const HOUSE_HUB = { theme: 'house' as const, accent: '#a9834b', monogram: 'C & I' };
const lookOf = (row: Record<string, unknown>) =>
  guestLookFrom(
    { role_palette: null, site_bg_color: null, site_button_color: null, site_font_key: null, site_art_direction: null, ...row } as never,
    HOUSE_HUB,
    false,
  );

test('2b·1 · Classic with nothing customised draws the PLAIN paper invitation card', () => {
  const ground = paperGroundOf(lookOf({}));
  assert.equal(ground, null, 'an uncustomised hub must give the plain paper');
  const html = shelves([card({ paper: paperOf(poster(), ground) })]);
  assert.match(html, /data-discover-cover="paper"/);
  assert.doesNotMatch(html, /data-paper-ground/, 'an uncustomised card painted a ground of its own');
  assert.doesNotMatch(html, /--color-cream/);
});

test('2b·2 · a custom background colour is the paper card\'s ground — the hub\'s own paper and ink', () => {
  const ground = paperGroundOf(lookOf({ site_bg_color: '#1e3a5f' }));
  assert.ok(ground, 'a saved background colour did not reach the card');
  assert.equal(ground.cream, '30 58 95', 'the card ground is not the couple\'s colour');
  assert.ok(ground.ink, 'the ink did not follow the colour');
  const html = shelves([card({ paper: paperOf(poster(), ground) })]);
  assert.match(html, /data-paper-ground="own"/);
  assert.match(html, /--color-cream:30 58 95/);
  assert.match(html, /background-color:rgb\(var\(--color-cream\)\)/);
  assert.match(html, /--m-paper:transparent/, 'the poster\'s own paper still covers the colour');
  assert.match(html, /--m-ink:rgb\(var\(--color-ink\)\)/, 'the card\'s words do not follow the hub\'s ink');
  // An ombré is the paper too, as on the hub.
  const ombre = paperGroundOf(lookOf({ site_bg_color: encodeSiteBackground({ kind: 'ombre', ombre: { shape: 'dawn', base: '#1e3a5f' } }) }));
  assert.ok(ombre?.ombre, 'an ombré did not reach the card');
  assert.match(shelves([card({ paper: paperOf(poster(), ombre) })]), /background-image:/);
});

test('2b·3 · a custom main background image (Pro) is the card\'s picture — on Classic too since 2026-10-06', () => {
  const MAIN = 'r2://setnayan-media/events/E1/main-background/p.jpg';
  const own = { main: { kind: 'photo', media: MAIN } };
  const resolved = guestMainGround('velvet', true, own, { landing_page_hero_image_url: null });
  assert.equal(resolved?.stillRef, MAIN, 'the hub\'s main background was not resolved');
  // The Classic "no photo or video" rule is dropped (owner 2026-10-06) — a Pro owner's own photo shows; a free couple's never.
  assert.equal(guestMainGround('house', true, own, {})?.stillRef, MAIN, 'Classic with Pro lost its own main background');
  assert.equal(guestMainGround('house', false, own, {}), null, 'a free couple on Classic showed Pro media');
  assert.equal(guestMainGround('galeriya', false, own, {}), null, 'a free couple showed Pro media');
  const SIGNED = 'https://r2.example/main-background/p.jpg';
  const html = shelves([card({ scene: { kind: 'photo', src: SIGNED, ground: 'main', legibility: null }, paper: paperOf(poster()) })]);
  assert.match(html, /data-discover-cover="main"/);
  assert.match(html, new RegExp(`<img[^>]*src="${SIGNED.replace(/[.]/g, '\\.')}"`), 'the main background is not on the card');
  assert.doesNotMatch(html, /fd-paper/, 'the paper card covered the main background');
});

test('2b·4 · an UNAPPLIED draft background never reaches the card — only published values are read', () => {
  // The published hero row says nothing; a draft would say "photo". The card
  // is resolved from the published row only, so nothing is drawn.
  assert.equal(guestMainGround('velvet', true, {}, {}), null);
  assert.match(LOADER, /from\('invitation_widgets'\)\s*\.select\('event_id, config_json'\)\s*\.eq\('widget_type', 'hero'\)/);
  assert.match(LOADER, /guestMainGround\(hub\.theme, ownsPro, heroConfig, r\)/, 'the card does not ask the hub\'s one main-background answer');
  assert.match(LOADER, /guestLookFrom\(row as unknown as EventShellRow, hub, false\)/, 'the card does not ask the hub\'s one look');
  assert.match(LOADER, /const look = hub \? io\.guestLook\(r, hub\) : null;/, 'the cover no longer draws the hub\'s one look');
  assert.match(LOADER, /paperGroundOf\(look\)/);
  assert.doesNotMatch(
    LOADER,
    /event_site_drafts|readHubDraft|overlayHubDraftWidgets|mergeHubDraft|draft_json|loadHostPreviewDraft/,
    'Discover read an unapplied draft',
  );
  const cols = /const COVER_COLUMNS =\s*'([^']*)'/.exec(LOADER)?.[1] ?? '';
  for (const c of ['site_bg_color', 'role_palette', 'landing_page_hero_video_r2_key']) {
    assert.match(cols, new RegExp(`\\b${c}\\b`), `the cover read dropped ${c}`);
  }
});

test('a Classic public event with no hero draws the dashboard\'s paper invitation card on Discover', () => {
  // cale-ice in production, 2026-10-03: Classic, no hero photo, a Save-the-Date
  // background that Classic never shows. The poster is the invitation card.
  const p = poster({ theme: 'house', heroSrc: null, backgroundSrc: null, eventDate: '2026-12-18' });
  assert.equal(p.kind, 'invitation');
  assert.equal(sceneCoverFor(p), null, 'Classic must not wear a picture');
  const html = shelves([card({ paper: paperOf(p) })]);
  assert.match(html, /data-discover-cover="paper"/, 'the card did not take the paper cover');
  assert.match(html, /class="fd-paper"/);
  // The dashboard card's own words, from the same poster facts: the names and
  // the mark in its circle — and, since 2026-11-13, NO date (name only).
  assert.match(html, />Cale</, 'the first name is not on the card');
  assert.match(html, />Ice</, 'the second name is not on the card');
  assert.match(html, />C &amp; I</, 'the mark is not in the card');
  assert.doesNotMatch(html, /18 December 2026/, 'the date came back onto the card');
  assert.doesNotMatch(html, /<img/, 'a Classic card drew a picture');
  assert.doesNotMatch(html, /fd-date/, 'a date plate came back onto the card');
});

test('the paper card never displaces a picture', () => {
  const scene = sceneCoverFor(poster({ heroSrc: HERO }));
  const html = shelves([card({ scene, paper: paperOf(poster()) })]);
  assert.match(html, /data-discover-cover="hero"/);
  assert.doesNotMatch(html, /fd-paper/);
});

test('a card whose look could not be read keeps the monogram, and nothing else', () => {
  const html = shelves([card()]);
  assert.match(html, /data-discover-cover="mark"/);
  assert.match(html, /class="fd-mono-cover"[^>]*>C&amp;I</);
  assert.doesNotMatch(html, /<img/, 'a card with no look drew a picture');
});

test('a wake never wears a photo on Discover — its cover is the mark', () => {
  const scene = sceneCoverFor(poster({ words: WAKE, heroSrc: HERO }));
  assert.deepEqual(scene, { kind: 'quiet' });
  const html = renderToStaticMarkup(React.createElement(DiscoverEventCover, { card: card({ scene }) }));
  assert.match(html, /data-discover-cover="mark"/);
  assert.doesNotMatch(html, /<img/);
});

test("a theme's still is worn under the hub's own scrim", () => {
  const scene = sceneCoverFor(poster({ theme: 'velvet', themeStillSrc: STILL }));
  assert.ok(scene && scene.kind === 'theme');
  const html = renderToStaticMarkup(React.createElement(DiscoverEventCover, { card: card({ scene }) }));
  assert.match(html, new RegExp(`src="${STILL.replace(/[.]/g, '\\.')}"`));
  assert.match(html, /class="fd-event-scrim"/);
  assert.match(html, /--hub-scrim:/, 'the theme scrim tone did not reach the cover');
});

// ─── 2 · ONE RESOLVER ──────────────────────────────────────────────────────

const WEB = join(__dirname, '..');
// ⚡ 2026-10-11 — the loader is TWO files: the cover's ROW read (and the
// `COVER_COLUMNS` it selects) moved to `lib/home-public-reads-core.ts`, where it
// is remembered; the cover itself is still dressed in `lib/discover-events.ts`.
const LOADER =
  stripComments(readFileSync(join(WEB, 'lib/discover-events.ts'), 'utf8')) +
  stripComments(readFileSync(join(WEB, 'lib/home-public-reads-core.ts'), 'utf8')) +
  // …and the body that draws the cover moved to `lib/event-cover-given.ts`, where it is
  // handed its readers (as a viewer is shown it, or from remembered public facts).
  stripComments(readFileSync(join(WEB, 'lib/event-cover-given.ts'), 'utf8'));
const CORE = stripComments(readFileSync(join(WEB, 'lib/discover-events-core.ts'), 'utf8'));
const SHELVES = stripComments(readFileSync(join(WEB, 'app/_components/frontdoor/front-door-discover.tsx'), 'utf8'));

test('the shelves render THIS card — the one the render tests above draw', () => {
  assert.match(SHELVES, /import \{ DiscoverEventCard as EventCard \} from '\.\/discover-event-card'/);
  assert.match(SHELVES, /<EventCard key=\{c\.key\} card=\{c\} \/>/);
  assert.doesNotMatch(SHELVES, /fd-mono-cover/, 'a second, mark-only cover came back into the shelves');
});

test("the cover is the dashboard card's: resolveEventPoster → sceneCoverFor, never a second order", () => {
  // ⚡ 2026-10-11 — the poster's composing is `eventPosterGiven`, which
  // `resolveEventPoster` itself calls (held in lib/event-poster.test.ts); the
  // cover asks that same rule with the words and the look it was handed.
  assert.match(LOADER, /poster = eventPosterGiven\(/, 'the loader no longer asks the one poster rule');
  assert.match(LOADER, /sceneCoverFor\(poster\)/, 'the loader no longer narrows with sceneCoverFor');
  assert.doesNotMatch(LOADER, /posterFor\(|resolveHubLook\(|resolveThemeGround\(/, 'a second cover resolver appeared');
  const cols = /const COVER_COLUMNS =\s*'([^']*)'/.exec(LOADER)?.[1] ?? '';
  for (const c of ['std_background', 'landing_page_hero_image_url', 'invite_theme']) {
    assert.match(cols, new RegExp(`\\b${c}\\b`), `the cover read dropped ${c}`);
  }
  // The hero is still narrowed through the gate, and still signed by the one signer — handed in as `io.sign`.
  assert.match(LOADER, /renderableImageSrc\(\s*await io\.sign\(resolveHero\(r\)\.photoRef\)/);
  assert.match(LOADER, /sign: \(ref\) => displayUrlForStoredAsset\(ref\)/, 'the cover is no longer signed by the public-bucket signer');
  assert.match(LOADER, /logQueryError\('discover-events\.covers'/, 'a refused cover read must be logged');
});

test('the paper card is drawn by <EventPoster> from the same poster, only for an invitation poster', () => {
  assert.match(LOADER, /let paperPoster = poster\?\.kind === 'invitation' \? poster : null;/, 'the paper card must be the invitation poster only');
  // A theme still drops to the paper card ONLY where the hub draws no loop.
  assert.match(LOADER, /mainGroundIsNone\(hubMainGround\(heroConfig\)\)/);
  assert.match(LOADER, /pageGround\(\{ theme: hub\.theme, ombre: Boolean\(look\?\.ombre\), heroGround: false \}\)\.themeLoop/);
  assert.match(LOADER, /resolveEventMonogramSvg\(r\)/, 'the mark must be read through the gate');
  assert.match(LOADER, /logoPlaysFor\(r\.event_id, resolveEventMonogramSvg\(r\)\)/);
  assert.match(LOADER, /markPlays: coupleLogoPlays\(markSvg, true\) \? await io\.logoAnimationOn\(\)/, 'a still logo must cost no read');
  const cols = /const COVER_COLUMNS =\s*'([^']*)'/.exec(LOADER)?.[1] ?? '';
  for (const c of ['monogram_custom_svg', 'monogram_uploaded_svg']) {
    assert.match(cols, new RegExp(`\\b${c}\\b`), `the cover read dropped ${c}`);
  }
  const COVER = stripComments(readFileSync(join(WEB, 'app/_components/frontdoor/discover-event-cover.tsx'), 'utf8'));
  assert.match(COVER, /<EventPoster\b[\s\S]*?markPlays=\{paper\.markPlays\}/, 'the cover must draw the dashboard poster');
  const CSS = readFileSync(join(WEB, 'app/_components/frontdoor/front-door.css'), 'utf8');
  assert.match(CSS, /\.fd-thumb-event \{\s*aspect-ratio: 3 \/ 4;/, 'the event cover lost the poster shape');
});

// ─── 3 · ONLY LISTED PUBLIC EVENTS ─────────────────────────────────────────

test('the core never fills a cover — and an unlisted event is never a card to dress', () => {
  assert.match(CORE, /\bscene: null,/, 'the core must leave the cover to the loader');
  assert.match(CORE, /\bpaper: null,/, 'the core must leave the paper card to the loader');
  assert.doesNotMatch(CORE, /\bpaper:(?!\s*(?:null\b|DiscoverPaper\b))/, 'the pure core decided a paper card');
  assert.doesNotMatch(CORE, /\bscene:(?!\s*(?:null\b|DiscoverScene\b))/, 'the pure core decided a cover');
  const row = (over: Partial<DiscoverEventRow>): DiscoverEventRow => ({
    event_id: 'x',
    slug: 'x',
    display_name: 'X',
    event_date: '2026-12-12',
    event_end_date: null,
    event_date_precision: 'day',
    event_type: 'wedding',
    region: null,
    archived: false,
    landing_page_visibility: 'public',
    scheduled_launch_at: null,
    monogram_text: null,
    rsvp_ask_config: null,
    ...over,
  });
  const out = selectDiscoverShelves({
    events: [row({ event_id: 'pub' }), row({ event_id: 'unl', slug: 'unl', landing_page_visibility: 'unlisted' })],
    hostsByEvent: new Map(),
    people: new Map(),
    memberEventIds: new Set(),
    viewerRegion: null,
    todayISO: '2026-10-03',
    now: Date.parse('2026-10-03T04:00:00Z'),
  });
  assert.deepEqual(out.world.map((c) => [c.key, c.scene, c.paper]), [['pub', null, null]]);
  // The loader dresses exactly the shelved cards, after the allow-list ran (since the shop-card build it awaits the
  // covers and the host photos together in one Promise.all, so the anchor is the call, not its `await`).
  const select = LOADER.indexOf('selectDiscoverShelves({');
  const dress = LOADER.indexOf('dressCards([...shelves.people, ...shelves.world])');
  assert.ok(select > -1 && dress > select, 'covers must be read only for cards that passed selectDiscoverShelves');
});

// ─── 4 · NAME ONLY, NO DATE (owner 2026-11-13) ─────────────────────────────
// Owner, verbatim: *"events should only say event name no date"*. Every cover on Discover and on the Home
// board prints the event's name and never a date: no weekday, no date line, no "Date to be set", no corner
// "SAT 12 DEC" plate. And the name is not said twice (2026-10-11, *"yes ad drop so it is not twice"*): when
// the cover prints it, the title line under the cover is screen-reader words only.

const DATE_ON_COVER = /Saturday|Friday|December 2026|Date to be set|Sat 12 Dec|fd-date/;

/** Only the cover's markup — the part of the card that is the picture. */
function coverOnly(html: string): string {
  const at = html.indexOf('fd-thumb');
  const end = html.indexOf('fd-imeta');
  return html.slice(at, end === -1 ? undefined : end);
}

test('4·1 · no Discover cover prints a date — the paper card, the invitation on a photo, the mark', () => {
  const dated = poster({ displayName: 'Ana & Miguel', eventDate: '2026-12-12' });
  const photo = poster({ displayName: 'Ana & Miguel', eventDate: '2026-12-18', heroSrc: HERO });
  const photoScene = sceneCoverFor(photo);
  assert.ok(photoScene && photoScene.kind === 'photo');
  const cards = {
    paper: card({ title: 'Ana & Miguel',  paper: paperOf(dated) }),
    'photo with names': card({ title: 'Ana & Miguel',  scene: photoScene, scenePoster: { poster: photo, ground: null, markText: 'A & M', markSvg: null, markPlays: false } }),
    'bare photo': card({ title: 'Ana & Miguel',  scene: photoScene }),
    mark: card({ title: 'Ana & Miguel' }),
    undated: card({ title: 'Ana & Miguel',  paper: paperOf(poster({ displayName: 'Ana & Miguel', eventDate: null })) }),
  };
  for (const [name, c] of Object.entries(cards)) {
    const html = shelves([c]);
    assert.doesNotMatch(coverOnly(html), DATE_ON_COVER, `the ${name} cover printed a date`);
  }
  // …while the names ARE on the covers that carry them.
  assert.match(shelves([cards['photo with names']]), />Ana</, 'the photo cover lost the names');
  assert.match(shelves([cards.paper]), />Ana</, 'the paper cover lost the names');
});

test('4·2 · the name is said once: a cover that prints it drops the visible title line', () => {
  const photo = poster({ displayName: 'Ana & Miguel', heroSrc: HERO });
  const scene = sceneCoverFor(photo);
  const said = shelves([card({ title: 'Ana & Miguel',  scene, scenePoster: { poster: photo, ground: null, markText: 'A & M', markSvg: null, markPlays: false } })]);
  assert.match(said, /class="fd-ttl fd-ttl-said"/, 'the title line is still printed under a cover that names the event');
  assert.match(said, /<a[^>]*class="fd-stretch"[^>]*><span class="sr-only">Ana &amp; Miguel<\/span><\/a>/, 'the card lost its link or its accessible name');
  const paperSaid = shelves([card({ title: 'Ana & Miguel',  paper: paperOf(poster({ displayName: 'Ana & Miguel' })) })]);
  assert.match(paperSaid, /fd-ttl-said/, 'the paper card still prints the title twice');
  // A bare picture and the mark alone print no name, so the line stays visible.
  for (const c of [card({ title: 'Ana & Miguel',  scene }), card({ title: 'Ana & Miguel' })]) {
    const html = shelves([c]);
    assert.doesNotMatch(html, /fd-ttl-said/, 'a cover with no name lost its title line');
    assert.match(html, /class="fd-stretch"[^>]*>Ana &amp; Miguel</);
  }
});

test('4·3 · Home and Discover ask the poster for the name only; the other screens are not changed silently', () => {
  const home = stripComments(readFileSync(join(WEB, 'app/(hub)/dashboard/page.tsx'), 'utf8'));
  const cover = stripComments(readFileSync(join(WEB, 'app/_components/frontdoor/discover-event-cover.tsx'), 'utf8'));
  const posterSrc = stripComments(readFileSync(join(WEB, 'app/_components/event-poster.tsx'), 'utf8'));
  const tags = (src: string) => [...src.matchAll(/<EventPoster\b[\s\S]*?\/>/g)].map((m) => m[0]);
  // 2 Dec 2026 (simpler My Home): the board's posters are retired; Home draws no EventPoster now. Any that returns must
  // still ask for the name only.
  assert.ok(tags(home).every((t) => /\bnameOnly\b/.test(t)), 'a Home poster prints the date');
  assert.equal(tags(cover).length, 2, 'expected the photo and the paper poster on the Discover cover');
  assert.ok(tags(cover).every((t) => /\bnameOnly\b/.test(t)), 'a Discover poster still prints the date');
  assert.doesNotMatch(cover, /datePlate|fd-date/, 'the Discover cover reads a date again');
  // The prop is opt-in: the poster's default still prints the date for the screens he has not ruled on.
  assert.match(posterSrc, /nameOnly = false/, 'nameOnly became the default, changing screens beyond Home and Discover');
});
