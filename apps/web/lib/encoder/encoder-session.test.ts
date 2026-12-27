/**
 * S18 · the session's guards.
 *
 * The defect these exist to catch is the one this whole session was written to
 * fix: a pipeline that looks connected and sends nothing. So the tests assert
 * on WHAT REACHED THE FAKE `invoke`, never on internal counters — a counter can
 * be incremented by code that never called anything.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CONFIG_WAIT_CAPACITY,
  bufferMedia,
  buildConfigChunk,
  configComplete,
  createEncoderSession,
  sessionStillRuns,
  toEncodedChunk,
} from './encoder-session';
import { retryDelayMs } from './encoder-start-attempt';
import { RESUME_MARGIN_MS, forgetShow, rememberShow, resumeShowAt } from './show-memory';
import { ChunkKind, decodeDecoderConfigPayload, type EncodedChunk } from './ipc-contract';
import { chunkFromBase64 } from './ipc-envelope';
import type { MediaChunkWire } from './program-canvas.worker';

function wire(seq: number, keyframe = false, timestampMicros = seq * 33_333): MediaChunkWire {
  return { keyframe, timestampMicros, seq, data: new Uint8Array([seq & 0xff, 1, 2]).buffer };
}

type Call = { command: string; chunk: EncodedChunk };

/** Indexed access that fails the test rather than the type-checker. */
function at(calls: readonly Call[], index: number): Call {
  const call = calls[index];
  assert.ok(call, `expected a call at index ${index}, saw ${calls.length}`);
  return call;
}

function harness() {
  const calls: Call[] = [];
  const session = createEncoderSession({
    invoke: async (command, args) => {
      if (command === 'encoder_stop') return { bytesReceived: 7, chunksReceived: 3 };
      // `encoder_start` carries a token, not a chunk — only the media commands
      // are recorded, which is what every assertion below is about.
      if (typeof args.chunk !== 'string') return null;
      calls.push({ command, chunk: chunkFromBase64(args.chunk) });
      return null;
    },
    mintToken: async () => 'a-token',
  });
  return { calls, session };
}

/** Both configs, in the order the worker actually emits them. */
async function startAndConfigure(h: ReturnType<typeof harness>) {
  await h.session.start('S89EV-TEST');
  h.session.acceptConfig({
    kind: 'video',
    description: new Uint8Array([1, 2, 3]).buffer,
    codec: 'avc1.42E01F',
    width: 1280,
    height: 720,
  });
  h.session.acceptConfig({
    kind: 'audio',
    description: new Uint8Array([4, 5]).buffer,
    sampleRate: 48_000,
    numberOfChannels: 2,
  });
}

// ── THE GUARD THIS SESSION EXISTS FOR ────────────────────────────────────────
// Media must reach `encoder_push`. A session that accepts media and invokes
// NOTHING is precisely the shipped-and-disconnected state this work fixes, and
// it is invisible to every other assertion in this file.
test('accepted media actually reaches encoder_push', async () => {
  const h = harness();
  await startAndConfigure(h);
  h.session.acceptMedia({ video: [wire(0, true)], audio: [wire(1)] });
  await new Promise((r) => setImmediate(r));

  const pushes = h.calls.filter((c) => c.command === 'encoder_push');
  assert.equal(pushes.length, 2, 'both chunks must be pushed');
  assert.equal(at(pushes, 0).chunk.header.kind, ChunkKind.Video);
  assert.equal(at(pushes, 1).chunk.header.kind, ChunkKind.Audio);
});

// ── MEDIA BEFORE CONFIG ──────────────────────────────────────────────────────
// Rust's tagger counts `media_before_config` because a decoder handed a
// keyframe with no `avcC` produces nothing. Releasing on the FIRST config half
// instead of both is the natural wrong implementation, so the test asserts the
// half-configured state sends nothing at all.
test('media is held until BOTH config halves exist, and the config goes first', async () => {
  const h = harness();
  await h.session.start('S89EV-TEST');

  h.session.acceptMedia({ video: [wire(0, true)], audio: [] });
  await new Promise((r) => setImmediate(r));
  assert.equal(h.calls.length, 0, 'nothing may be sent before any config');

  h.session.acceptConfig({
    kind: 'video',
    description: new Uint8Array([1, 2, 3]).buffer,
    codec: 'avc1.42E01F',
    width: 1280,
    height: 720,
  });
  await new Promise((r) => setImmediate(r));
  assert.equal(h.calls.length, 0, 'the video half alone is not a config');
  assert.equal(h.session.isSending(), false);

  h.session.acceptConfig({
    kind: 'audio',
    description: new Uint8Array([4, 5]).buffer,
    sampleRate: 48_000,
    numberOfChannels: 2,
  });
  await new Promise((r) => setImmediate(r));

  assert.equal(at(h.calls, 0).command, 'encoder_config', 'the config must be the FIRST call');
  assert.equal(at(h.calls, 0).chunk.header.kind, ChunkKind.Config);
  const decoded = decodeDecoderConfigPayload(at(h.calls, 0).chunk);
  assert.deepEqual([...decoded.avcC], [1, 2, 3]);
  assert.deepEqual([...decoded.asc], [4, 5]);
  assert.equal(at(h.calls, 1).command, 'encoder_push', 'the held frame follows the config');
});

// ── THE HELD BUFFER IS BOUNDED ───────────────────────────────────────────────
test('the pre-config buffer drops the OLDEST past capacity, and counts it', () => {
  const buffer: EncodedChunk[] = [];
  const chunk = (seq: number) => toEncodedChunk(wire(seq), 'video');

  assert.equal(bufferMedia(buffer, [chunk(1), chunk(2)], 3), 0);
  assert.equal(buffer.length, 2);

  assert.equal(bufferMedia(buffer, [chunk(3), chunk(4)], 3), 1, 'one over capacity');
  assert.equal(buffer.length, 3);
  // The OLDEST went — the newest frames are the ones worth keeping, because
  // Rust's WireGate refuses everything until a keyframe anyway.
  assert.deepEqual(buffer.map((c) => c.header.seq), [2, 3, 4]);
});

test('an unconfigured session cannot grow without bound', async () => {
  const h = harness();
  await h.session.start('S89EV-TEST');
  for (let i = 0; i < CONFIG_WAIT_CAPACITY + 50; i += 1) {
    h.session.acceptMedia({ video: [wire(i)], audio: [] });
  }
  await startAndConfigure(h);
  await new Promise((r) => setImmediate(r));
  const pushes = h.calls.filter((c) => c.command === 'encoder_push');
  assert.equal(pushes.length, CONFIG_WAIT_CAPACITY, 'capped at capacity, not unbounded');
});

// ── THE WIRE FORMAT ──────────────────────────────────────────────────────────
// `ContractError.keyframe_on_non_video` is a real refusal in the Rust decoder.
// The worker marks every AAC frame `keyframe: true` (they are all independent),
// so passing that flag straight through would make every audio chunk illegal.
test('audio never carries the keyframe flag, whatever the worker marked', () => {
  const audio = toEncodedChunk(wire(4, true), 'audio');
  assert.equal(audio.header.keyframe, false);
  const video = toEncodedChunk(wire(4, true), 'video');
  assert.equal(video.header.keyframe, true, 'video keeps it');
});

test('timestamps survive as microseconds, not milliseconds', () => {
  const chunk = toEncodedChunk(wire(9, false, 1_234_567), 'video');
  assert.equal(chunk.header.tsUs, 1_234_567n);
});

test('configComplete needs both halves', () => {
  assert.equal(configComplete({ avcC: null, asc: null }), false);
  assert.equal(configComplete({ avcC: new Uint8Array([1]), asc: null }), false);
  assert.equal(configComplete({ avcC: null, asc: new Uint8Array([1]) }), false);
  assert.equal(configComplete({ avcC: new Uint8Array([1]), asc: new Uint8Array([2]) }), true);
});

test('the config chunk is stamped 0, not with a media timestamp', () => {
  const chunk = buildConfigChunk({ avcC: new Uint8Array([1]), asc: new Uint8Array([2]) });
  assert.equal(chunk.header.tsUs, 0n);
  assert.equal(chunk.header.kind, ChunkKind.Config);
});

// ── STOP ─────────────────────────────────────────────────────────────────────
test('stop reports both sides and stops sending', async () => {
  const h = harness();
  await startAndConfigure(h);
  h.session.acceptMedia({ video: [wire(0, true)], audio: [] });
  await new Promise((r) => setImmediate(r));

  const outcome = await h.session.stop();
  assert.equal(outcome.bytesReceived, 7);
  assert.equal(outcome.chunksReceived, 3);
  assert.equal(h.session.isSending(), false);

  const before = h.calls.length;
  h.session.acceptMedia({ video: [wire(1)], audio: [] });
  await new Promise((r) => setImmediate(r));
  assert.equal(h.calls.length, before, 'a stopped session sends nothing more');
});

test('a picture counts as sent when the desktop app accepted it, not when it was handed over; sound alone is no picture', async () => {
  let refuse = true;
  let t = 1_000;
  const session = createEncoderSession({
    invoke: async (command) => {
      if (command === 'encoder_push' && refuse) throw new Error('channel_full_or_closed');
      return null;
    },
    mintToken: async () => 'a-token',
    now: () => t,
  });
  const settled = () => new Promise((r) => setImmediate(r));
  await startAndConfigure({ calls: [], session });
  session.acceptMedia({ video: [wire(0, true)], audio: [] });
  await settled();
  assert.equal(session.pictureAcceptedAt(), null, 'refused');
  refuse = false;
  session.acceptMedia({ video: [], audio: [wire(1)] });
  await settled();
  assert.equal(session.pictureAcceptedAt(), null, 'sound only');
  t = 5_000;
  session.acceptMedia({ video: [wire(2, true)], audio: [] });
  await settled();
  assert.equal(session.pictureAcceptedAt(), 5_000);
});

// ── AFTER A RELOAD, AND AFTER THE APP LOST ITS SESSION ───────────────────────

/** The desktop app as its commands behave: one session, `not_authorized` without one, a chunk judged only with one. */
function app() {
  let alive = false;
  let full = false;
  const got: Call[] = [];
  const starts: number[] = [];
  return {
    got,
    starts,
    end: () => (alive = false),
    fill: (yes: boolean) => (full = yes),
    invoke: async (command: string, args: Record<string, unknown>) => {
      if (command === 'encoder_start') {
        alive = true;
        starts.push(got.length);
        return { authorized: true };
      }
      if (!alive) throw 'not_authorized'; // Tauri rejects with the bare string
      if (command === 'encoder_stop') return null;
      const chunk = chunkFromBase64(String(args.chunk));
      if (full) throw 'channel_full_or_closed';
      got.push({ command, chunk });
      return null;
    },
  };
}
const settled = () => new Promise((r) => setImmediate(r));

test('a reloaded page finds the session the app still holds, and goes on in it later on the same timeline', async () => {
  const rust = app();
  assert.equal(await sessionStillRuns(rust.invoke), false);
  const before = createEncoderSession({ invoke: rust.invoke, mintToken: async () => 't' });
  await startAndConfigure({ calls: [], session: before });
  before.acceptMedia({ video: [wire(0, true, 9_000_000)], audio: [] });
  await settled();
  assert.equal(before.sentTo(), 9_000_000);

  assert.equal(await sessionStillRuns(rust.invoke), true);
  assert.equal(rust.got.length, 2, 'asking sent nothing');
  const after = createEncoderSession({ invoke: rust.invoke, mintToken: () => assert.fail('no new session') });
  after.continueAt(14_000_000);
  after.adopt();
  after.acceptConfig({ kind: 'video', description: new Uint8Array([1]).buffer, codec: 'x', width: 1, height: 1 });
  after.acceptConfig({ kind: 'audio', description: new Uint8Array([2]).buffer, sampleRate: 48_000, numberOfChannels: 2 });
  after.acceptMedia({ video: [wire(0, true, 0)], audio: [wire(0, true, 21_333)] });
  await settled();
  assert.deepEqual(rust.starts, [0], 'one start in all');
  assert.equal(at(rust.got, 2).command, 'encoder_config');
  assert.equal(at(rust.got, 3).chunk.header.tsUs, 14_000_000n);
  assert.equal(at(rust.got, 4).chunk.header.tsUs, 14_021_333n, 'picture and sound are moved alike');
});

test('a session the app ended is reported once, and the next start sends the config again', async () => {
  const rust = app();
  let lost = 0;
  const session = createEncoderSession({ invoke: rust.invoke, mintToken: async () => 't', onLost: () => (lost += 1) });
  await startAndConfigure({ calls: [], session });
  rust.end();
  session.acceptMedia({ video: [wire(0, true), wire(1), wire(2)], audio: [wire(3)] });
  await settled();
  assert.equal(lost, 1);
  assert.equal(session.isSending(), false);
  await session.start('S89EV-TEST');
  const from = rust.got.length - 1;
  assert.equal(at(rust.got, from).command, 'encoder_config');
  session.acceptMedia({ video: [wire(60, true)], audio: [] });
  await settled();
  assert.equal(at(rust.got, from + 1).chunk.header.keyframe, true);
});

test('after a picture the line had no room for, pictures wait for one that stands alone; the sound goes on', async () => {
  const rust = app();
  const session = createEncoderSession({ invoke: rust.invoke, mintToken: async () => 't' });
  await startAndConfigure({ calls: [], session });
  rust.fill(true);
  session.acceptMedia({ video: [wire(0, true)], audio: [] });
  await settled();
  rust.fill(false);
  session.acceptMedia({ video: [wire(1), wire(2)], audio: [wire(5)] });
  session.acceptMedia({ video: [wire(60, true), wire(61)], audio: [] });
  await settled();
  assert.deepEqual(rust.got.slice(1).map((c) => c.chunk.header.seq), [5, 60, 61]);
  assert.equal(session.picturesRefused(), 3);
});

test('the place in the show is kept for the same event only, and time goes on while the page loads', () => {
  const kept = new Map<string, string>();
  const at = {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  };
  assert.equal(resumeShowAt('one', 0, at), null);
  rememberShow('one', 60_000_000, 1_000, at);
  assert.equal(resumeShowAt('one', 5_000, at), 64_000_000 + RESUME_MARGIN_MS * 1_000);
  assert.equal(resumeShowAt('two', 5_000, at), null);
  assert.ok(resumeShowAt('one', 0, at)! > 60_000_000, 'a clock set back does not go back in the show');
  forgetShow(at);
  assert.equal(resumeShowAt('one', 5_000, at), null);
  kept.set('setnayan.show-timeline', 'not json');
  assert.equal(resumeShowAt('one', 5_000, at), null);
});

test('the attempts slow down to one every half minute and never stop', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 500].map(retryDelayMs), [3_000, 5_000, 10_000, 20_000, 30_000, 30_000]);
});
