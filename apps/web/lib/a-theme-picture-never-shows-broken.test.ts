/**
 * 🖼 A THEME PICTURE NEVER SHOWS BROKEN (owner 11 Dec 2026, on the Maker's Look › Theme cards: *"themes need to work
 * and load fast. no broken images please."*). Five stills were never uploaded; every card drew the browser's
 * broken-image glyph. The files are an upload job, but the code holds this:
 *
 *   1. Every theme with a picture names a poster key, at exactly the shape `scripts/upload-theme-loops-to-r2.ts`
 *      writes (and the extension it knows a content type for) — a key can never drift from what is uploaded.
 *   2. Every theme has its own plain paper (`palette.canvas`) — the colour a picture that fails falls back to.
 *   3. Every surface that draws a theme's still draws it over that paper and never as a bare `<img>` that could break:
 *      the Theme cards (through the one `StillOverSwatch`, fetched at the card's width), the home and Discover poster,
 *      and the guest Event Hub's ground (a CSS background, which draws nothing when it fails).
 *
 * Network-free on purpose: whether the files are ON the bucket is `pnpm theme-media:check` (it HEADs every key).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HUB_THEMES, themeMediaKey } from './invite-themes';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const raw = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const read = (rel: string) => stripComments(raw(rel));
const UPLOAD = 'scripts/upload-theme-loops-to-r2.ts';

test('1 · every theme with a picture names a poster key the upload script writes', () => {
  const script = raw(UPLOAD);
  const types = [...script.slice(script.indexOf('const TYPES'), script.indexOf('const BUCKET')).matchAll(/'(\.[a-z0-9]+)':/g)].map((m) => m[1]!);
  assert.ok(types.length >= 3, `anti-vacuity: the upload script's content types were not found (${types.join(', ')})`);
  const artLiteral = /\/\^theme-art\\\/.*?\$\//.exec(script)?.[0];
  assert.ok(artLiteral, 'anti-vacuity: the upload script no longer names how a still key maps to its source file');
  const artKey = new RegExp(artLiteral!.slice(1, -1));

  const withMedia = HUB_THEMES.filter((t) => t.media);
  assert.ok(withMedia.length >= 10, `anti-vacuity: only ${withMedia.length} themes carry a picture`);
  for (const t of withMedia) {
    const m = t.media!;
    assert.ok(m.poster, `${t.id} names no poster`);
    const key = themeMediaKey(m.poster);
    assert.ok(key, `${t.id}: ${m.poster} is not a public-bucket ref the upload script can write`);
    assert.ok(types.some((x) => key!.endsWith(x)), `${t.id}: ${key} has no content type in the upload script`);
    if (m.loop === null) {
      // A still theme (23 Nov redraw): its one picture, at the dated art key, named by the theme's id.
      assert.match(key!, artKey, `${t.id}: ${key} is not a still key the upload script maps to a source file`);
      assert.ok(key!.endsWith(`/${t.id}.webp`), `${t.id}: ${key} is not named by the theme's id`);
    } else {
      // A loop theme: its first frame beside its loop, one slug, in one dated folder.
      const loop = themeMediaKey(m.loop);
      assert.ok(loop, `${t.id}: ${m.loop} is not a public-bucket ref`);
      const p = /^theme-backgrounds\/(\d{4}-\d{2}-\d{2})\/([a-z0-9-]+)-poster\.jpg$/.exec(key!);
      assert.ok(p, `${t.id}: ${key} is not a loop's poster key`);
      assert.equal(loop, `theme-backgrounds/${p![1]}/${p![2]}-loop.mp4`, `${t.id}: its poster and loop are not one pair`);
    }
  }
});

test('2 · every theme has its own paper — the colour a failed picture falls back to', () => {
  for (const t of HUB_THEMES) assert.match(t.palette.canvas, /^#[0-9a-f]{6}$/i, `${t.id} has no paper colour to fall back to`);
});

test('3 · the one picture piece: invisible until it loads, removed when it fails, sized when asked', () => {
  const src = read('components/still-over-swatch.tsx');
  assert.match(src, /onError: \(\) => setState\('failed'\)/, 'a failed picture is not removed');
  assert.match(src, /state === 'shown' \? 'opacity-100' : 'opacity-0'/, 'a picture shows before it has loaded (a broken glyph could show)');
  assert.match(src, /el\?\.complete\) setState\(el\.naturalWidth > 0 \? 'shown' : 'failed'\)/, 'a picture that finished before mount is never read');
  assert.match(src, /sizes \?[\s\S]*?<Image\b[^>]*\bsizes=\{sizes\}/, 'a sized picture is not fetched at its drawn width');
});

test('4 · the Maker’s Theme cards draw each picture over the theme’s paper, at the card’s width, never a bare <img>', () => {
  const set = read('app/dashboard/[eventId]/launch/_components/maker-theme-set.tsx');
  const cards = set.slice(set.indexOf('export function ThemeSetCards'));
  assert.ok(cards.length > 1000, 'anti-vacuity: ThemeSetCards was not found');
  assert.doesNotMatch(cards, /<img\b/, 'a theme card draws a bare <img> again (the broken glyph could show)');
  assert.match(cards, /<StillOverSwatch src=\{poster\} swatch=\{paper \?\? 'transparent'\} sizes=\{CARD_SIZES\}/, 'a theme card’s picture is not laid over its paper at the card’s width');
  assert.match(cards, /loading=\{on \|\| t\.id === pick\.picked \? 'eager' : 'lazy'\}/, 'the tried and picked cards do not load first');
  assert.match(set, /const CARD_SIZES = '96px'/, 'the card width the picture is fetched at moved');
  assert.match(cards, /<li key=\{t\.id\} className="w-24 /,'the card is no longer 96 px wide — move CARD_SIZES with it');
});

test('5 · the home / Discover poster and the guest Event Hub ground never draw a theme still as an <img>', () => {
  const poster = read('app/_components/event-poster.tsx');
  const theme = poster.slice(poster.indexOf("poster.kind === 'theme'"), poster.indexOf("poster.kind === 'deep'"));
  assert.ok(theme.length > 100, 'anti-vacuity: the theme poster branch was not found');
  assert.doesNotMatch(theme, /<img\b/, 'the theme poster draws its still as an <img> again');
  assert.match(theme, /backgroundImage:/, 'the theme poster no longer paints its still');
  assert.match(raw('app/_components/event-poster.module.css'), /\.themeGround \{[^}]*var\(--hub-paper/, 'the theme poster no longer stands on the theme’s paper');
  assert.match(read('lib/event-poster.ts'), /'--hub-paper': themeColours\(theme\.id, null\)\.colours\.canvas/, 'the theme poster is not handed its paper');

  const ground = read('app/[slug]/_components/guest-look-scope.tsx');
  assert.match(ground, /data-theme-poster[\s\S]{0,200}backgroundImage:/, 'the guest ground no longer paints the theme still as a background');
});
