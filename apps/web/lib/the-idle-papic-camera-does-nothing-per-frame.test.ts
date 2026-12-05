/**
 * the-idle-papic-camera-does-nothing-per-frame.test.ts — the guest camera held
 * open in the viewfinder runs the camera preview (≤30 fps) and NOTHING else.
 *
 * Owner, 5 Dec 2026: "still getting warm" — after #8754 capped the preview at
 * 30 fps and rested it while hidden, the phone still heated with the guest just
 * holding the viewfinder open. Two idle costs were still running:
 *
 *   1. THE MIC. The stream always opened with audio, so an idle viewfinder held
 *      a live microphone all night. Now the stream opens with NO mic
 *      (`soundForClipsOnly`) and a clip opens it for its own length
 *      (`openClipSound`, inside `startRecording`), releasing it in `onstop`.
 *   2. BLUR OVER THE PICTURE. `backdrop-blur` on the grid / flip / zoom buttons
 *      (and the lines in the controls stack) laid over the live video makes the
 *      GPU re-blur those regions on every camera frame.
 *
 * And it keeps what was already right from being undone: the MediaRecorder and
 * the 100 ms tick are created only in `startRecording`; no
 * requestAnimationFrame loop exists; the QR detect loop runs only while tagging.
 *
 * Read from the source with comments stripped (lib/strip-comments.ts), plus a
 * behavioural check of `openPapicStream` with a fake getUserMedia.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { openClipSoundTrack, openPapicStream } from '@/lib/papic-camera-stream';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const CAPTURE_REL = 'app/papic/guest/_components/papic-guest-capture.tsx';
const TOOLS_REL = 'app/papic/guest/_components/guest-camera-tools.tsx';
const HOOK_REL = 'lib/use-papic-camera.ts';

const capture = read(CAPTURE_REL);
const tools = read(TOOLS_REL);
const hook = read(HOOK_REL);

/** The body of `const startRecording = useCallback(` up to the next top-level hook constant. */
function startRecordingBody(src: string): { body: string; outside: string } {
  const start = src.indexOf('const startRecording = useCallback(');
  assert.ok(start > 0, `${CAPTURE_REL}: startRecording not found — update this guard`);
  const end = src.indexOf('const onShutterDown = useCallback(', start);
  assert.ok(end > start, `${CAPTURE_REL}: onShutterDown not found after startRecording — update this guard`);
  return { body: src.slice(start, end), outside: src.slice(0, start) + src.slice(end) };
}

function count(src: string, re: RegExp): number {
  return (src.match(new RegExp(re.source, 'g')) ?? []).length;
}

test('the guest camera opens its stream with no mic', () => {
  const call = capture.slice(capture.indexOf('usePapicCamera({'), capture.indexOf('usePapicCamera({') + 600);
  assert.match(call, /soundForClipsOnly:\s*true/, 'usePapicCamera must be called with soundForClipsOnly: true');
  assert.doesNotMatch(capture, /\bgetUserMedia\s*\(/, 'the guest camera must not ask for a stream of its own');
  assert.doesNotMatch(capture, /audio\s*:\s*true/, 'audio: true asked outside the clip path');
  // The hook only asks for sound with the camera when the page did not opt out.
  assert.match(hook, /audio:\s*!soundForClipsOnly/, `${HOOK_REL}: the stream's sound must follow soundForClipsOnly`);
});

test('the mic, the MediaRecorder and the tick exist only inside startRecording', () => {
  const { body, outside } = startRecordingBody(capture);
  const rules: Array<[string, RegExp]> = [
    ['openClipSound(', /\bopenClipSound\s*\(/],
    ['new MediaRecorder(', /\bnew\s+MediaRecorder\s*\(/],
    ['setInterval(', /\bsetInterval\s*\(/],
  ];
  for (const [name, re] of rules) {
    const inside = count(body, re);
    const out = count(outside, re);
    console.log(`${name} inside startRecording: ${inside}, outside: ${out}`);
    assert.equal(out, 0, `${name} appears outside startRecording — it would run while the viewfinder idles`);
    assert.ok(inside >= 1, `${name} not found in startRecording — the guard lost its anchor`);
  }
  // The clip's mic is released when the clip stops.
  assert.match(body, /onstop[\s\S]*mic\?\.stop\(\)/, 'the clip mic must be stopped in the recorder onstop');
});

test('no per-frame loop runs in the idle viewfinder', () => {
  assert.doesNotMatch(capture, /\brequestAnimationFrame\s*\(/, 'a requestAnimationFrame loop in the guest camera');
  assert.doesNotMatch(capture, /\brequestVideoFrameCallback\s*\(/, 'a per-frame video callback in the guest camera');
  // The QR detect loop only runs while the guest is tagging.
  const loopAt = capture.indexOf('makeQrDetector()');
  assert.ok(loopAt > 0, 'QR detector not found — update this guard');
  const before = capture.slice(Math.max(0, loopAt - 400), loopAt);
  assert.match(before, /if \(!tagging\) return;/, 'the QR detect loop must be gated on tagging');
});

test('nothing laid over the live picture is blurred (a GPU pass every frame)', () => {
  assert.doesNotMatch(tools, /backdrop-blur/, `${TOOLS_REL}: backdrop-blur over the live picture`);
  // The one allowed blur is the "opening the camera" scrim, shown only while the picture is not live.
  const blurs = capture.match(/backdrop-blur[^\s'"`]*/g) ?? [];
  assert.deepEqual(
    blurs.filter((b) => b !== 'backdrop-blur-[var(--sn-scrim-blur)]'),
    [],
    `${CAPTURE_REL}: backdrop-blur over the live picture`,
  );
});

test('openPapicStream with audio:false never asks for the mic; the clip sound asks for sound only', async () => {
  const asked: MediaStreamConstraints[] = [];
  const fakeStream = { getAudioTracks: () => [{ kind: 'audio' }] } as unknown as MediaStream;
  const ask = async (c: MediaStreamConstraints) => {
    asked.push(c);
    return fakeStream;
  };
  await openPapicStream(ask, { facing: 'environment', deviceId: null, audio: false });
  assert.equal(asked.length, 1);
  assert.equal(asked[0]!.audio, false);

  asked.length = 0;
  const track = await openClipSoundTrack(ask);
  assert.ok(track);
  assert.deepEqual(asked, [{ audio: true, video: false }]);

  // A refused mic returns null (the clip records without sound) — never throws.
  const refused = await openClipSoundTrack(async () => {
    throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
  });
  assert.equal(refused, null);

  // Default (the supplier camera) still opens with sound.
  asked.length = 0;
  await openPapicStream(ask, { facing: 'environment', deviceId: null });
  assert.equal(asked[0]!.audio, true);
});
