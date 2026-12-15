/**
 * 🎬 A SNIPPET PRESS RECORDS, AND A CLIP IS NEVER EMPTY (owner 14 Dec 2026, on an iPhone, four days before a wedding):
 *   "When I go to Snippet and press the shutter (it's already the red button), it still takes a photo momentarily and
 *    does not shift to snippet right away." — and, after recording, "That recording came back empty — try again."
 *
 * Root causes this pins (papic-guest-capture.tsx):
 *   1 · Snippet used the PHOTO shutter's 260 ms tap/hold line: an ordinary deliberate tap crossed it, so letting go
 *       stopped the clip the same press had started — before the mic answered (the take was dropped: nothing
 *       recorded) or a few frames after (iOS hands back an empty clip).
 *   2 · A pointercancel (iOS takes the finger for its microphone prompt) stopped a Snippet take mid-start.
 *   3 · One shared `chunksRef` / `startedAtRef`: a new take emptied the pieces of the clip still closing.
 *   4 · The recorder ran with no timeslice and was stopped at any length, with no ask for its data first.
 *   5 · Nothing at the capture itself refused a photo in Snippet; the keyboard "Take a photo" stayed live there.
 *
 * ⏱ THE 3-SECOND FLOOR (owner ruling 14 Dec 2026: "Do not allow stop button until 3 seconds, or when pressed stop,
 * will continue up to 3 seconds?" — it continues). A stop asked for in the first 3 s (a tap, a hold let go, or before
 * the recorder had even started) is never ignored and never a cancel: the clip keeps recording to 3 s and stops by
 * itself, while a thin arc on the shutter fills over those 3 s and the STOP square dims.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CLIP_TIMESLICE_MS,
  MIN_CLIP_MS,
  SNIPPET_HOLD_MS,
  clipOf,
  clipStopWait,
  pickClipMimeType,
  snippetReleaseStops,
} from '../../../lib/papic-snippet-take';

const CAM = readFileSync(join(__dirname, '_components/papic-guest-capture.tsx'), 'utf8');
const between = (a: string, b: string) => {
  const i = CAM.indexOf(a);
  assert.ok(i >= 0, `missing ${a}`);
  const j = CAM.indexOf(b, i + a.length);
  assert.ok(j > i, `missing ${b} after ${a}`);
  return CAM.slice(i, j);
};

test('the rules: a tap is not a hold, no clip under 3 seconds, data in slices, MP4 first', () => {
  assert.ok(SNIPPET_HOLD_MS >= 500, 'an ordinary tap would stop the clip it started');
  assert.equal(snippetReleaseStops(1000, 1000 + 300), false, 'a 300 ms tap stopped the clip');
  assert.equal(snippetReleaseStops(1000, 1000 + SNIPPET_HOLD_MS), true);
  assert.equal(snippetReleaseStops(0, 5000), false, 'no press, no stop');
  assert.equal(MIN_CLIP_MS, 3000, 'the owner’s floor is 3 seconds (14 Dec 2026)');
  assert.ok(MIN_CLIP_MS > SNIPPET_HOLD_MS, 'a hold let go before the floor must record on to it');
  assert.equal(clipStopWait(10_000, 10_200), 2800, 'a stop 0.2 s in records on to 3 s');
  assert.equal(clipStopWait(10_000, 10_000 + SNIPPET_HOLD_MS), 3000 - SNIPPET_HOLD_MS, 'a hold let go records on to 3 s');
  assert.equal(clipStopWait(10_000, 12_999), 1);
  assert.equal(clipStopWait(10_000, 13_000), 0, 'at 3 s, stop is instant');
  assert.equal(clipStopWait(10_000, 10_000 + MIN_CLIP_MS + 5), 0);
  assert.equal(clipStopWait(0, 10_200), 0, 'a recorder that never started is not waited on');
  assert.ok(CLIP_TIMESLICE_MS > 0 && CLIP_TIMESLICE_MS <= MIN_CLIP_MS, 'the first slice must land within the minimum clip');
  assert.equal(pickClipMimeType((t) => t === 'video/mp4' || t === 'video/webm'), 'video/mp4');
  assert.equal(pickClipMimeType((t) => t === 'video/webm'), 'video/webm');
  assert.equal(pickClipMimeType(() => { throw new Error('x'); }), '');
  assert.equal(pickClipMimeType(undefined), '');
  assert.equal(clipOf([], 'video/mp4'), null, 'an empty take is an honest null');
  assert.equal(clipOf([new Blob([])], 'video/mp4'), null);
  assert.equal(clipOf([new Blob(['ab']), new Blob([]), new Blob(['c'])], 'video/mp4')?.size, 3);
});

test('a Snippet press records at once — no aperture, no photo; the press keeps the mode it started in', () => {
  const down = between('const onShutterDown = useCallback(', 'const onShutterUp = useCallback(');
  assert.match(down, /const pressMode = modeRef\.current;\s*pressModeRef\.current = pressMode;/);
  const snippet = down.indexOf("if (pressMode === 'snippet') {");
  const iris = down.indexOf('irisRef.current?.press();');
  assert.ok(snippet > 0 && iris > snippet, 'the aperture closes before the Snippet branch returns');
  assert.match(down.slice(snippet, iris), /void startRecording\(\);\s*return;/);
  assert.doesNotMatch(down, /\bmode === 'snippet'|\bmode !== 'snippet'/, 'the press reads a render-time mode');
  // The mode the shutter obeys is set the instant the guest picks it.
  assert.match(between('const pickMode = useCallback(', '[lockedKind],'), /modeRef\.current = m;\s*setMode\(m\);/);
  // Letting go: only a real hold stops a clip the press started; a release never photographs in Snippet.
  const up = between('const onShutterUp = useCallback(', 'const onShutterCancel = useCallback(');
  assert.match(up, /if \(pressModeRef\.current === 'snippet'\) \{[\s\S]*?snippetReleaseStops\(snippetDownAtRef\.current, Date\.now\(\)\)[\s\S]*?return;\s*\}/);
  assert.doesNotMatch(up, /CLIP_HOLD_MS/, 'Snippet is back on the photo shutter’s 260 ms');
  // A cancel (iOS's own prompt takes the finger) never drops the Snippet take a tap started.
  const cancel = between('const onShutterCancel = useCallback(', '// ---- scan-to-tag');
  const snip = cancel.slice(cancel.indexOf("if (pressModeRef.current === 'snippet') {"), cancel.indexOf('return;'));
  assert.doesNotMatch(snip, /if \(recordingRef\.current\) stopRecording\(\)/);
  assert.match(snip, /if \(stopOnUpRef\.current\) \{\s*stopOnUpRef\.current = false;\s*stopRecording\(\);/);
});

test('in Snippet the capture itself refuses a photo, and the keyboard photo button is off', () => {
  const cap = between('const capture = useCallback(async () => {', 'const video = videoRef.current;');
  assert.match(cap, /if \(modeRef\.current === 'snippet'\) return;/);
  assert.match(CAM, /onClick=\{\(\) => void capture\(\)\} disabled=\{busy \|\| !ready \|\| tagging \|\| lockedKind === 'clip' \|\| mode === 'snippet'\}/);
  // What Snippet shows is what it records: no digital 2× on its preview, so nothing jumps as the press records.
  assert.match(CAM, /crop > 1 && mode !== 'snippet' && !recording \? `scale\(\$\{crop\}\)` : ''/);
});

test('the recorder: its own pieces per take, slices, data asked for before stop, a minimum length, a late slice waited for', () => {
  const rec = between('const startRecording = useCallback(() => {', '// ---- gesture shutter');
  assert.doesNotMatch(CAM, /chunksRef|startedAtRef\b/, 'a shared piece list is back — a new take empties the last');
  assert.match(rec, /const chunks: Blob\[\] = \[\];/);
  assert.match(rec, /pickClipMimeType\(MediaRecorder\.isTypeSupported/);
  assert.match(rec, /rec\.start\(CLIP_TIMESLICE_MS\);/);
  assert.match(rec, /if \(chunks\.length === 0\) await new Promise\(\(resolve\) => setTimeout\(resolve, LATE_DATA_MS\)\);/);
  assert.match(rec, /const clip = clipOf\(chunks, /);
  assert.match(rec, /if \(!clip\) \{[\s\S]{0,200}setSaveError\('That recording came back empty — try again\.'\);/, 'the honest error is gone');
  // A closing take never clobbers a newer one's REC state.
  assert.match(rec, /if \(takeRef\.current === take\) \{\s*recordingRef\.current = false;\s*setRecording\(false\);/);
  const stop = between('const endTake = useCallback(', 'const startRecording = useCallback(');
  assert.match(stop, /rec\.requestData\(\);[\s\S]{0,200}rec\.stop\(\);/);
  assert.match(stop, /const wait = clipStopWait\(recStartedAtRef\.current, Date\.now\(\)\);\s*if \(wait > 0\) \{/);
  // The camera never reopens under a recorder that has not closed yet.
  assert.match(CAM, /holdRestart: \(\) => recordingRef\.current \|\| clipClosingRef\.current > 0 \|\| recorderRef\.current !== null,/);
});

test('the 3-second floor: an early stop records on to 3 s and stops by itself — never ignored, never a cancel', () => {
  const stop = between('const stopRecording = useCallback(', 'const startRecording = useCallback(');
  // A running recorder: the early stop keeps the REC state, dims ('stopping'), and ends the take when the wait is up.
  assert.match(stop, /if \(wait > 0\) \{[\s\S]{0,160}setClipFloor\('stopping'\);[\s\S]{0,200}endTake\(rec\);\s*\}, wait\);\s*return;/);
  // A tap before the recorder started is held, not dropped; only the page going to rest drops such a take.
  assert.match(stop, /if \(how === 'tap' && recordingRef\.current\) \{\s*stopAskedRef\.current = takeRef\.current;\s*setClipFloor\('asked'\);\s*return;/);
  assert.match(CAM, /onRest: \(\) => \{\s*if \(recordingRef\.current\) stopRecording\('rest'\);/);
  // When that held take's recorder starts, it records exactly the floor, then stops.
  const rec = between('recStartedAtRef.current = startedAt;', '// ---- gesture shutter');
  assert.match(rec, /const stopAsked = stopAskedRef\.current === take;/);
  assert.match(rec, /setClipFloor\(stopAsked \? 'stopping' : 'filling'\);/);
  assert.match(rec, /\}, MIN_CLIP_MS\);/, 'the arc state ends with the floor');
  assert.match(rec, /setTimeout\(\(\) => stopRecording\(\), stopAsked \? Math\.min\(MIN_CLIP_MS, limit\) : limit\);/);
  // The hold-to-record let go before 3 s goes through the same waiting stop.
  const up = between('const onShutterUp = useCallback(', 'const onShutterCancel = useCallback(');
  assert.match(up, /snippetReleaseStops\(snippetDownAtRef\.current, Date\.now\(\)\)\) \{\s*stopRecording\(\);/);
  // The shutter shows it: data-floor on the camera, a thin arc animated in CSS over MIN_CLIP_MS — no per-frame state.
  assert.match(CAM, /data-floor=\{recording && clipFloor \? clipFloor : undefined\}/);
  assert.match(CAM, /className="pc-floor"[\s\S]{0,260}style=\{\{ animationDuration: `\$\{MIN_CLIP_MS\}ms` \}\}/);
  const CSS = readFileSync(join(__dirname, '_components/papic-challenges.css'), 'utf8');
  assert.match(CSS, /\.pc-cam\[data-floor='stopping'\] \.pc-shutter \.pc-ring \.pc-floor \{[^}]*animation-name: pc-floor-fill;/);
  assert.match(CSS, /@keyframes pc-floor-fill \{ from \{ stroke-dashoffset: 226\.2; \} to \{ stroke-dashoffset: 0; \} \}/);
  assert.match(CSS, /\.pc-cam\[data-floor='stopping'\] \.pc-shutter \.pc-dot,\s*\.pc-cam\[data-floor='asked'\] \.pc-shutter \.pc-dot \{ opacity: 0\.55; \}/);
  const reduced = CSS.slice(CSS.indexOf('@media (prefers-reduced-motion: reduce)'));
  assert.match(reduced.slice(0, reduced.indexOf('\n}')), /\.pc-floor \{ display: none; \}/, 'reduced motion: no sweep');
});
