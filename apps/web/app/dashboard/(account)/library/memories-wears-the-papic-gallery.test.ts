/**
 * memories-wears-the-papic-gallery.test.ts — owner 2026-10-22: *"Memories must look similar to the gallery of papic.
 * Somewhat but not exactly"*, and, of the counts line the prototype drew at the top ("14 frames · 2 clips · 3 with
 * you"), *"remove these"*. Contract: `prototypes/people_and_memories_template_2026-10-22.html` M1–M4 + its §5 map.
 *
 * Read from the CODE (comments stripped):
 *   1 · THE TOP IS THE LIFE-FLASH TILE — no counts line; the clip and with-you marks are ON the tiles; the foot line
 *       only explains a capped list.
 *   2 · EVERY EVENT KEEPS ITS PLACE — an empty event keeps its heading and its monogram tile (owner 2026-08-19).
 *   3 · NOTHING SHIPPED LOST ITS SEAT — every row of the §5 map is still reached.
 *   4 · A FAILED READ SAYS SO — a refused wall or events read never draws "nothing yet".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from '@/lib/strip-comments';

const HERE = __dirname;
const code = (rel: string) => {
  const src = readFileSync(join(HERE, rel), 'utf8');
  assert.ok(src.length > 400, `${rel} is missing or a stub`);
  return stripComments(src);
};
const CH = code('_components/memories-chapters.tsx');
const THUMB = code('_components/memories-thumb.tsx');
const PAGE = code('_components/memories-segment.tsx');
const WALL = code('_components/memories-wall-viewer.tsx');

const between = (src: string, a: string, b: string) => {
  const i = src.indexOf(a);
  assert.ok(i >= 0, `${a} is gone — re-anchor this guard`);
  const j = src.indexOf(b, i + a.length);
  return src.slice(i, j < 0 ? undefined : j);
};

// ── 1 · the top is the Life-Flash tile ──────────────────────────────────────

test('🔴 no counts line at the top — the page starts with the Life-Flash tile (owner: "remove these")', () => {
  const intro = between(CH, 'const intro = (', 'if (picked) {');
  const first = intro.indexOf('<');
  assert.ok(intro.slice(first).startsWith('<>\n') || intro.slice(first).startsWith('<>'), 'the intro is not a fragment');
  assert.ok(intro.indexOf('<LifeFlashTile') >= 0, 'the Life-Flash tile left the top');
  for (const counted of ['frames ·', '· clips', 'with you</']) {
    assert.ok(!CH.includes(counted) && !PAGE.includes(counted), `a counts line came back ("${counted}")`);
  }
  assert.ok(!/data-memories-counts/.test(CH + PAGE), 'a counts line block came back');
});

test('🔴 the clip and the with-you marks live on the tile itself', () => {
  const tile = between(CH, 'function Tile(', '\nfunction Heading(');
  assert.match(tile, /item\.withMe \? \([\s\S]{0,120}data-tile-with-me=""/, 'the gold you-are-in-it dot left the tile');
  assert.match(tile, /item\.isClip \? \([\s\S]{0,120}data-tile-clip=""/, 'the clip ▶ left the tile');
});

test('🔴 the foot line is drawn only where it explains a capped list', () => {
  const all = between(CH, 'const events = albumsForLens(albums, lens);', 'function MonogramTile(');
  assert.match(all, /\{more > 0 \? \(\s*<p[^>]*data-memories-capped=""/, 'the "showing the newest" line is drawn on an uncapped list');
  assert.match(CH, /const more = picked \? 0 : total - shown\.length;/);
  // One event is never capped, so it carries no foot line at all.
  const one = between(CH, 'if (picked) {', 'const events = albumsForLens(albums, lens);');
  assert.ok(!/frames?'? kept|frames kept/.test(one), 'the one-event view prints a foot line that explains nothing');
});

test('🔒 Life-Flash is quiet — and NOT pressable — until there is something to play (controller, question 3)', () => {
  const lf = between(CH, 'export function LifeFlashTile(', '\nexport function MemoriesUnreadable(');
  const quiet = between(lf, 'if (!hasFrames) {', '  return (\n    <Link');
  assert.ok(!/<Link|<a |href=/.test(quiet), 'the quiet Life-Flash row became a door to nothing');
  assert.match(lf, /href="\/dashboard\/life-flash"/, 'the Life-Flash door is gone');
});

// ── 2 · every event keeps its place ─────────────────────────────────────────

test('🔴 every event is a chapter — an empty one keeps its heading and its monogram tile', () => {
  const lensAlbums = between(CH, 'export function albumsForLens(', '\nexport async function MemoriesChapters(');
  assert.ok(!/count/.test(lensAlbums), 'events are filtered by their count — an empty event vanishes');
  const all = between(CH, 'const events = albumsForLens(albums, lens);', 'function MonogramTile(');
  assert.match(all, /events\.map\(\(album\) =>/);
  assert.match(all, /mine\.length > 0 \? mine\.map\(\(it\) => <Tile key=\{it\.key\} item=\{it\} \/>\) : <MonogramTile album=\{album\} unknown=\{wall\.unreadable\} \/>/);
  // …in the shelf's order: by the event date, undated last.
  assert.match(PAGE, /if \(da\) return -1;\s*if \(db\) return 1;/);
});

// ── 3 · nothing shipped lost its seat (the §5 map) ──────────────────────────

const SEATS: Array<[string, string, RegExp]> = [
  ['Life-Flash door (lifeStoryEnabled)', PAGE, /lifeFlash=\{lifeStoryEnabled\(\)\}/],
  ['The heading opens the event where the cover did (album.href)', CH, /href=\{album\.href\}/],
  ['Gallery › door on each event heading (hosts only — GalleryDoor)', CH, /door=\{<GalleryDoor event=\{album\.event\} \/>\}/],
  ['Show — the five lenses', PAGE, /\.\.\.LENSES\.map\(/],
  ['Show — "Also kept"', PAGE, /\.\.\.KEPT\.map\(\(\{ key, label \}\) => \(\{ key, label, group: 'Also kept'/],
  ['Show — every lens and "Also kept" — in the ≡ menu', THUMB, /\.\.\.show\.map\(\(o\) => \(\{\s*\.\.\.o,\s*key: `show:\$\{o\.key\}`/],
  ['The Event choice in the ≡ menu', THUMB, /\.\.\.\(events \?\? \[\]\)\.map\(\(o\) => \(\{ \.\.\.o, key: `event:\$\{o\.key\}`/],
  ['⤓ Download all in the ≡ menu, once a hosted event is picked', THUMB, /download \? \[\{ key: 'download', label: 'Download all'/],
  // (2026-11-04: the per-event download moved from the one-zip route to Download all by chapter — owner 2026-11-03,
  //  "zips by chapter, ~2 GB numbered parts". The seat is the same pick, its address is the parts page.)
  ['Per-event download (Download all by chapter)', PAGE, /\/memories\/download-all/],
  ['The People lens — faces and Open People', PAGE, /<AlaalaLensBody lens="people" wall=\{wall\}/],
  ['Albums by event', PAGE, /active === 'albums' \?[\s\S]{0,300}<PhotosTab userId=\{user\.id\} \/>/],
  ['Editorials', PAGE, /<EditorialsTab userId=\{user\.id\} \/>/],
  ['Saved suppliers', PAGE, /<VendorsTab userId=\{user\.id\} \/>/],
  // (2026-10-26: the Papic page is gone — the couple's frame opens the event's Memories, where the photos live.)
  // (2026-10-30: a frame opens the photo itself in the shared viewer template; your own event's Memories is its
  //  "Event" button — `memories-wall-viewer.tsx`, owner: "the same template will show but no need for tagging".)
  ['A frame opens the photo in the viewer (WallOpen)', CH, /<WallOpen item=\{item\}/],
  ['…and your own event’s Memories from it (owned)', WALL, /item\.role === 'couple'\) \{[\s\S]{0,200}router\.push\(`\/dashboard\/\$\{item\.eventId\}\/memories`\)/],
  ['The day’s chapters come from the run of show (the one engine’s day split)', CH, /chapterDays\(\{/],
];
for (const [what, src, re] of SEATS) {
  test(`🔒 still reachable: ${what}`, () => assert.match(src, re, `"${what}" lost its seat`));
}

test('🔴 THE ONE THUMB ROW (owner 2026-10-22): ≡ · "Search memories" — no band, no ＋ (nothing is added here)', () => {
  // 🏠 Since 11 Nov 2026 ("HOME IS THE PROFILE", v3 rows 6–7) Memories is a section of Home: its one row is Home's
  // PINNED ROW (`Memories ▾` · no number · no action · ⚙), and the search is the first row of the body.
  // 🔁 RE-AIMED 2 Dec 2026 (owner, "MY HOME SIMPLER: YES TO ALL 10", answer 8): Memories is its own page — its row is
  // the shared page top (`AccountListTop`: your name · Memories · its one count · sliders · ⚙), not Home's pinned
  // "Memories ▾". The sliders hold the same list; still no ＋ (nothing is added here).
  assert.match(THUMB, /from '\.\.\/\.\.\/_components\/account-list-top';/, 'Memories draws its own top instead of the shared one');
  assert.ok(!/gs\.lower|sn-glass-row/.test(THUMB), 'Memories brought back a band of its own');
  const row = between(THUMB, '<AccountListTop', '\n        />');
  assert.ok(row.includes('<ListSliders') && row.includes('<HomeGear'), 'the top lost its sliders or ⚙');
  assert.doesNotMatch(row, /\bPlus\b|ActionButton/, 'a ＋ appeared on Memories — nothing is added here');
  assert.match(THUMB, /<HomeFindRow words="Search memories"/, 'the search left the first row');
  const words = (THUMB.match(/placeholder="([^"]+)"/) ?? [])[1] ?? '';
  assert.equal(words, 'Search memories');
  // The field narrows what is on the page, by name — every chapter carries its name.
  assert.match(CH, /data-memories-filter-name=\{album\.event\.display_name\}/);
  assert.match(CH, /data-memories-filter-name=\{`\$\{picked\.event\.display_name\} \$\{c\.label\}`\}/);
});

// ── 4 · a failed read says so ───────────────────────────────────────────────

test('🔴 a refused wall says "could not be loaded" — never the empty line', () => {
  const intro = between(CH, 'const intro = (', 'if (picked) {');
  const refused = intro.indexOf('wall.unreadable ? (');
  const empty = intro.indexOf('lensEmptyLine(');
  assert.ok(refused >= 0 && empty > refused, 'the empty line can be drawn before the refusal is checked');
  assert.match(intro, /\{!albumsMeasured \? <MemoriesUnreadable what="events" \/> : null\}/, 'a refused events read is silent');
  // …and an event's heading over a refused wall gives no count and no "nothing yet" — it is not known.
  assert.match(CH, /: wall\.unreadable \? undefined : null\}/, 'an event says "nothing yet" over a refused wall read');
  assert.match(CH, /<MonogramTile album=\{album\} unknown=\{wall\.unreadable\} \/>/);
  // A refused run of show falls to time-of-day chapters, never a blank gallery.
  assert.match(CH, /catch \{[\s\S]{0,160}blocks = \[\];/);
});
