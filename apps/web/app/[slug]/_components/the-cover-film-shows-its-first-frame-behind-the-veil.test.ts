/**
 * 🎞 THE COVER FILM SHOWS ITS FIRST FRAME BEHIND THE VEIL — ON AN IPHONE TOO (owner's iPhone, cale-ice, 13 Dec 2026).
 *
 * Behind "Tap or swipe up to unveil" the cover was solid black on iOS Safari, where it used to show the paused film's
 * first frame (Chromium still showed it). Since 9 Dec the cover clip stays transparent until it HAS a frame
 * (`data-clip-waiting`, so WebKit's empty dark box never covers the photo). But the veil's hold pauses the clip the
 * instant it starts (`lib/hub-veil.ts`), and WebKit then never fetches a frame: no `loadeddata`, so the clip never
 * came in. A seek is what makes a paused WebKit video decode and present a frame. So once the metadata is in and no
 * frame is, the clip asks for frame one again, and `seeked` / `canplay` count as framed.
 *
 * What stays as ruled: NO poster on the cover film (owner 2026-10-19: the still IS the film's first frame; a stored
 * poster is a separately grabbed JPEG — cale-ice's is all black), `#t=0.001`, muted, inline.
 *
 * Read from source (the component is a client island; its events need a real browser). ⚠ Not proven on WebKit here:
 * this repo's browser runs are Chromium only.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'scene-clip.tsx'), 'utf8');
/** The cover film's own `<video>` — the `firstFrame` branch, up to its closing tag. */
const COVER = (() => {
  const at = SRC.indexOf("if (play === 'loop' && firstFrame)");
  assert.ok(at > 0, 'the cover film branch is gone');
  const v = SRC.indexOf('<video', at);
  return SRC.slice(v, SRC.indexOf('/>', SRC.indexOf('tabIndex={-1}', v)));
})();

test('the cover film asks for its first frame, muted and inline, with no poster', () => {
  assert.match(COVER, /src=\{`\$\{src\}#t=0\.001`\}/);
  assert.match(COVER, /\n\s+muted\n/);
  assert.match(COVER, /\n\s+playsInline\n/);
  assert.doesNotMatch(COVER, /poster/, 'the cover film draws no poster: its still is its own first frame');
});

test('held paused with metadata but no frame, it seeks to frame one (what makes WebKit paint it)', () => {
  const meta = COVER.slice(COVER.indexOf('onLoadedMetadata='), COVER.indexOf('onSeeked='));
  assert.match(meta, /if \(v\.readyState < 2 && v\.paused\)/, 'the seek must wait for no frame and a paused clip');
  assert.match(meta, /v\.currentTime = 0\.001;/);
});

test('every sign of a frame brings the film in: loadeddata, seeked with a frame, canplay, playing', () => {
  assert.match(COVER, /onLoadedData=\{\(\) => setFramed\(true\)\}/);
  assert.match(COVER, /onSeeked=\{\(e\) => \{\s*if \(e\.currentTarget\.readyState >= 2\) setFramed\(true\);/);
  assert.match(COVER, /onCanPlay=\{\(\) => setFramed\(true\)\}/);
  assert.match(COVER, /onPlaying=\{\(\) => \(setRefused\(false\), setFramed\(true\)\)\}/);
});

test('it still waits transparent until framed (the 9 Dec rule: no empty dark box over the photo)', () => {
  assert.match(COVER, /'data-clip-waiting'/);
  assert.match(COVER, /opacity: shown \? 1 : 0/);
});

test('the safety net: metadata in but no frame signal, the film is shown after a short grace (never black forever)', () => {
  assert.match(SRC, /export const COVER_FRAME_GRACE_MS = \d+;/);
  assert.match(SRC, /if \(!firstFrame \|\| !hasMeta \|\| framed \|\| failed\) return;\s*const t = window\.setTimeout\(\(\) => setFramed\(true\), COVER_FRAME_GRACE_MS\);/);
  const meta = COVER.slice(COVER.indexOf('onLoadedMetadata='), COVER.indexOf('onSeeked='));
  assert.match(meta, /setHasMeta\(true\);/);
});

test('no poster: cale-ice\'s stored still is all black (measured 13 Dec 2026: 1280×719, mean 0), so a poster would keep the cover black', () => {
  assert.doesNotMatch(COVER, /\bposter\b/);
});
