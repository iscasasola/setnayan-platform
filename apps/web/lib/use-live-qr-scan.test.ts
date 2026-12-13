/**
 * 📷 GUARD — A CAMERA CLOSED WHILE IT IS STILL OPENING STAYS CLOSED (review of PR #8869, 8 Dec 2026).
 *
 * The supplier's claim scanner opens its full-screen camera at once, so Done · ✕ · Finish · Back are live while
 * `start()` is still waiting on `getUserMedia` (and, on the first press, the `qr-scan` import). Before this guard a
 * close in that wait found no stream to stop; `getUserMedia` then resolved, kept its stream and flipped `scanning` on
 * with nothing on screen — the camera light stayed on. The next Start overwrote that stream without stopping it, and
 * because `scanning` was already true the effect that attaches the stream never ran again: a black viewfinder.
 *
 * `useLiveQrScan`'s `start` / `stop` are `openCamera` / `closeCamera` below plus React state, so these run the real
 * open and close with a fake camera: `onLive` is the hook's `setScanning(true)`, `onFailed` its error line.
 *
 * SABOTAGE, seen red before this shipped (PR comment): `openCamera` without the generation re-check → tests 1–3 red.
 *
 * Tests 6–7 (second review of PR #8869): switching service with the camera open must read the guest still in frame
 * again, for the new service, at once. `forgetLastCode` is what the hook's `forget()` runs; `answerCode` is its frame
 * check. SABOTAGE, seen red: `forgetLastCode` emptied to a no-op → test 6 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { answerCode, closeCamera, forgetLastCode, openCamera } from './use-live-qr-scan';

type FakeTrack = { stopped: boolean; stop(): void };
type FakeStream = { tracks: FakeTrack[]; getTracks(): FakeTrack[] };

function fakeStream(): FakeStream {
  const track: FakeTrack = { stopped: false, stop() { this.stopped = true; } };
  return { tracks: [track], getTracks: () => [track] };
}

/** A getUserMedia that answers only when the test says so — the permission prompt, a slow phone. */
function slowCamera() {
  const streams: FakeStream[] = [];
  const waiting: Array<() => void> = [];
  return {
    streams,
    getStream: () =>
      new Promise<FakeStream>((resolve) => {
        const s = fakeStream();
        streams.push(s);
        waiting.push(() => resolve(s));
      }),
    answer: (i: number) => waiting[i]!(),
  };
}

function scanner() {
  const refs = { stream: { current: null as FakeStream | null }, generation: { current: 0 } };
  const state = { scanning: false, failed: false };
  // The hook's own stop: close the camera, scanning off.
  const stop = () => {
    closeCamera(refs);
    state.scanning = false;
  };
  const start = (getStream: () => Promise<FakeStream>, loadDetector: () => Promise<void> = async () => undefined) =>
    openCamera({
      refs,
      getStream,
      loadDetector,
      onLive: () => {
        state.scanning = true;
      },
      onFailed: () => {
        state.failed = true;
      },
    });
  return { refs, state, stop, start };
}

test('1 · Done while getUserMedia is still waiting: the late stream is stopped and scanning stays off', async () => {
  const cam = slowCamera();
  const s = scanner();
  const opening = s.start(cam.getStream);
  s.stop(); // Done / ✕ / Finish / Back, before the camera answered
  cam.answer(0);
  await opening;
  assert.equal(cam.streams[0]!.tracks[0]!.stopped, true, 'the camera light stays on: the late stream was never stopped');
  assert.equal(s.refs.stream.current, null, 'the late stream is still held');
  assert.equal(s.state.scanning, false, 'scanning flipped on with no camera on screen');
  assert.equal(s.state.failed, false, 'a camera closed on purpose is not "No camera access"');
});

test('2 · Done while the detector is still loading (the first press): the stream is stopped and scanning stays off', async () => {
  let loaded!: () => void;
  const detector = new Promise<void>((r) => (loaded = r));
  const s = scanner();
  const stream = fakeStream();
  const opening = s.start(async () => stream, () => detector);
  await Promise.resolve();
  await Promise.resolve();
  s.stop();
  loaded();
  await opening;
  assert.equal(stream.tracks[0]!.stopped, true, 'the stream outlived Done');
  assert.equal(s.state.scanning, false, 'scanning flipped on after Done');
});

test('3 · Close in the wait, then Start again: one live stream, the first one stopped — never two', async () => {
  const cam = slowCamera();
  const s = scanner();
  const first = s.start(cam.getStream);
  s.stop();
  const second = s.start(cam.getStream);
  cam.answer(1);
  await second;
  cam.answer(0); // the first press's camera answers last
  await first;
  assert.equal(cam.streams[0]!.tracks[0]!.stopped, true, 'the first stream leaked');
  assert.equal(cam.streams[1]!.tracks[0]!.stopped, false, 'the live stream was stopped');
  assert.equal(s.refs.stream.current, cam.streams[1], 'the late first stream took the live one’s place');
  assert.equal(s.state.scanning, true);
});

test('4 · Start over a stream already held: the old one is stopped first', async () => {
  const s = scanner();
  const old = fakeStream();
  s.refs.stream.current = old;
  const next = fakeStream();
  await s.start(async () => next);
  assert.equal(old.tracks[0]!.stopped, true, 'the old stream was overwritten, not stopped');
  assert.equal(s.refs.stream.current, next);
  assert.equal(s.state.scanning, true);
});

test('5 · The plain path still works: the camera answers, scanning is on; a refusal says so', async () => {
  const s = scanner();
  const stream = fakeStream();
  await s.start(async () => stream);
  assert.equal(s.state.scanning, true);
  assert.equal(stream.tracks[0]!.stopped, false);

  const r = scanner();
  await r.start(async () => {
    throw new Error('NotAllowedError');
  });
  assert.equal(r.state.scanning, false);
  assert.equal(r.state.failed, true, 'a refused camera must say "No camera access"');
});

const lastSeen = () => ({ code: { current: '' }, at: { current: 0 } });

test('6 · forget(): the code still in view is answered on the very next frame — the service switch reads the guest again', () => {
  const last = lastSeen();
  const QR = 'S89G-GUEST000001';
  assert.equal(answerCode(last, QR, 1_000, 2_500), true, 'a new code in view is not answered');
  // Held in view: answered once, not again on every frame.
  assert.equal(answerCode(last, QR, 1_100, 2_500), false, 'a code held in view is answered on every frame');
  assert.equal(answerCode(last, QR, 1_200, 2_500), false);
  // The supplier switches service with the guest still in frame: the next frame answers it, no 2.5 s pause.
  forgetLastCode(last);
  assert.equal(answerCode(last, QR, 1_300, 2_500), true, 'after forget() the code in view is still held as answered — the switch is silent');
  assert.equal(answerCode(last, QR, 1_400, 2_500), false, 'after forget() the code is answered on every frame');
});

test('7 · the frame check is unchanged: once per different code, again only after it was out of view', () => {
  const last = lastSeen();
  assert.equal(answerCode(last, null, 0, 2_500), false, 'an empty frame was answered');
  assert.equal(answerCode(last, 'A', 0, 2_500), true);
  assert.equal(answerCode(last, 'A', 2_000, 2_500), false);
  assert.equal(answerCode(last, 'A', 4_000, 2_500), false, 'a code held in view keeps refreshing its time');
  assert.equal(answerCode(last, 'A', 7_000, 2_500), true, 'a code back after a pause is not answered again');
  assert.equal(answerCode(last, 'B', 7_010, 2_500), true, 'a different code is not answered');
  // No repeatAfterMs (the guest door, Find a seat): once per different code, never the same again.
  const once = lastSeen();
  assert.equal(answerCode(once, 'A', 0, null), true);
  assert.equal(answerCode(once, 'A', 60_000, null), false, 'without repeatAfterMs the same code was answered again');
});
