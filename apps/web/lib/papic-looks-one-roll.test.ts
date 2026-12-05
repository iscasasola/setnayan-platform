/**
 * One roll across the event (owner 2026-12-05, "PAPIC LOOKS PLAY THEIR TRUE ROLES", choices 5 + 6):
 *   • a clip's poster is developed through the event look (the gallery thumbnail matches the photos);
 *   • the event pool plays clips under the look's colour;
 *   • the privacy page says what the outline model does, in the approved words.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WEB = join(__dirname, '..');
const read = (...p: string[]) => readFileSync(join(WEB, ...p), 'utf8');
const CAMERA = read('app', 'papic', 'guest', '_components', 'papic-guest-capture.tsx');

test('the clip poster is developed through the look before it is encoded', () => {
  const at = CAMERA.indexOf('const grabPoster = useCallback(');
  const body = CAMERA.slice(at, CAMERA.indexOf('}, [videoRef]);', at));
  const dev = body.indexOf('developCanvas(canvas, styleRef.current)');
  assert.ok(dev > 0, 'the poster is no longer developed — the thumbnail will not match the roll');
  assert.ok(body.indexOf("toBlob(resolve, 'image/jpeg'") > dev, 'the poster is encoded before the look');
});

test('the pool plays clips under the event look', () => {
  assert.match(read('app', 'papic', 'pool', 'page.tsx'), /clipLook=\{cssPreviewFilter\(asPapicStyle\(ev\.papic_style/);
  assert.match(read('app', 'papic', 'pool', 'gate.ts'), /papic_style/);
  assert.match(read('app', 'papic', 'pool', '_components', 'pool-grid.tsx'), /style=\{clipLook !== 'none' \? \{ filter: clipLook \} : undefined\}/);
});

test('the privacy page says what the outline model does', () => {
  const page = read('app', '(shell)', 'privacy', 'page.tsx').replace(/\s+/g, ' ');
  for (const words of [
    'the Papic camera finds the outline of people in each picture',
    'This happens on your phone',
    'is not a face scan, is used once for that photo, and is never stored or sent anywhere',
  ]) {
    assert.ok(page.includes(words), `the privacy page no longer says: "${words}"`);
  }
});

// ── EVERY PAPIC CLIP PLAYER, NOT ONLY THE POOL (owner 2026-12-05, choice 6) ────────────────────────────────────────
// The pool was the first; the other places a Papic clip PLAYS take the same look, the same way: the event's
// `papic_style` → `cssPreviewFilter` → `filter:` on the <video>. Only a Papic camera's clip — a supplier's clip and an
// upload (the host's uploads camera, a guest's "Add from phone") are their own groups and play as shot.

test("the shared viewer lays the caller's look over a clip, and only a clip", () => {
  const lightbox = read('app', '_components', 'gallery', 'gallery-lightbox.tsx');
  assert.match(lightbox, /const clipStyle = clipLook && clipLook !== 'none' \? \{ filter: clipLook \} : undefined;/);
  const videos = lightbox.match(/<video\b[^>]*?(?:\/>|>)/gs) ?? [];
  assert.ok(videos.length >= 2, `expected the viewer's two clip players, found ${videos.length}`);
  for (const v of videos) assert.match(v, /style=\{clipStyle\}/, 'a clip player in the shared viewer plays without the look');
  assert.doesNotMatch(lightbox, /<img\b[^>]*clipStyle/s, 'a photo was developed by the camera — never filter it again');
  assert.match(read('app', '_components', 'gallery', 'photo-viewer.tsx'), /clipLook=\{clipLook\}/);
});

test('event Memories plays Papic camera clips under the look — never a supplier clip or an upload', () => {
  const page = read('app', 'dashboard', '[eventId]', 'memories', 'page.tsx');
  assert.match(page, /\.select\('[^']*\bpapic_style\b[^']*'\)/, 'the Memories page no longer reads the event look');
  assert.match(page, /clipLook=\{cssPreviewFilter\(asPapicStyle\(ev\?\.papic_style/);
  assert.match(read('app', '_components', 'memories', 'event-memories-gallery.tsx'), /clipLook=\{clipLook\}/);
  assert.match(
    read('app', '_components', 'memories', 'memories-photo-viewer.tsx'),
    /clipLook=\{item\.memSource === 'papic' && item\.roll \? clipLook : undefined\}/,
    'the viewer must gate the look on a Papic camera clip (not suppliers, not uploads)',
  );
  const gallery = read('lib', 'papic-gallery.ts');
  assert.match(gallery, /couple_approved_for_showcase, preserved_at, phone_upload'/, 'the guest read lost `phone_upload`');
  assert.match(gallery, /roll: !isHostCameraSeatIndex\(/, "a seat clip's roll must exclude the host's uploads camera");
  assert.match(gallery, /roll: !\(r as \{ phone_upload\?: string \| null \}\)\.phone_upload,/, 'a guest phone upload must not be the roll');
  assert.match(gallery, /source: 'vendor' as const,\s*roll: false,/, "a supplier's capture is never the roll");
});

test("the public story's living clips play under the look — Papic camera clips only", () => {
  const data = read('app', '[slug]', '_components', 'editorial', 'data.ts');
  const eventSelects = data.match(/\.from\('events'\)\s*\.select\(\s*'event_id, slug, event_type[^']*'/g) ?? [];
  assert.ok(eventSelects.length >= 2, 'the editorial event read (and its fallback) moved');
  for (const sel of eventSelects) assert.match(sel, /\bpapic_style\b/, 'an editorial event read no longer carries papic_style');
  assert.match(data, /photo_type', 'clip'\)/);
  assert.match(data, /poster_r2_key, captured_at, moderation_state, paparazzi_seats\(seat_index\)'\)/, 'the clip read lost its seat');
  assert.match(data, /roll: !isHostCameraSeatIndex\(/, "the host's uploads camera must not join the roll");
  assert.match(data, /it\.kind === 'clip' && it\.roll && rollLook !== 'none' \? \{ look: rollLook \} : \{\}/);
  assert.match(
    read('app', '[slug]', '_components', 'editorial', 'living-moments.tsx'),
    /style=\{media\.look && media\.look !== 'none' \? \{ filter: media\.look \} : undefined\}/,
  );
});

test('the surfaces that show a clip as its still play nothing — a player added there must carry the look', () => {
  // The library wall and the moderation grid draw a clip's POSTER (developed by the camera since part 3/3), never a
  // <video>. Should one ever play there, it must not play plain.
  for (const parts of [
    ['app', 'dashboard', '(account)', 'library', '_components', 'memories-wall-viewer.tsx'],
    ['app', 'dashboard', '(account)', 'library', '_components', 'memories-chapters.tsx'],
    ['app', 'dashboard', '[eventId]', 'studio', 'papic', 'moderation', 'page.tsx'],
  ]) {
    const src = read(...parts);
    if (/<video\b/.test(src)) assert.match(src, /filter: /, `${parts.at(-1)} now plays a clip without the event look`);
  }
});
