/**
 * GUARD — THE COUNTDOWN VIDEO PAUSES WHEN THE PAGE IS LEFT, RESUMES ON RETURN, AND A LOST ENCODER IS SAID, NEVER A
 * STALL (owner, 7 Dec 2026, "Yes, add both"; lib/countdown-video-stay.ts + lib/reel-render.ts `runPaintedFrames`):
 *
 *   1 · while the page is hidden nothing is painted or encoded, and progress does not move;
 *   2 · on return the make goes on from the SAME frame with the SAME encoder — every frame encoded once, in order;
 *   3 · an encoder the browser closed, reclaimed or errored while away throws `PaintedVideoEncoderLostError` at once,
 *       and the page reaches the visible "Start this shape again" state — it never hangs;
 *   4 · "while you were away" is said only if the page WAS hidden during this make;
 *   5 · Stop while paused ends the make (no promise left waiting).
 *
 * Each property was sabotaged once and seen red before this shipped.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PaintedVideoEncoderLostError, runPaintedFrames, type PaintedEncoderLike } from './reel-render';
import {
  createVisibilityHold,
  LOST_LINE,
  MAKE_FAILED_LINE,
  MAKE_IDLE,
  makeIsBusy,
  makeReducer,
  type MakeEvent,
  type MakePhase,
  type VisibilityEnv,
} from './countdown-video-stay';

// ── fakes ──────────────────────────────────────────────────────────────────────────────────────────────────────────

type FakePage = {
  hidden: boolean;
  env: VisibilityEnv;
  listeners: Set<() => void>;
  set: (h: boolean) => void;
};

function fakePage(hidden = false): FakePage {
  const listeners = new Set<() => void>();
  const page: FakePage = {
    hidden,
    env: {
      isHidden: () => page.hidden,
      onVisibility: (cb: () => void) => {
        listeners.add(cb);
        return () => listeners.delete(cb);
      },
    },
    listeners,
    set(h: boolean) {
      page.hidden = h;
      for (const cb of [...listeners]) cb();
    },
  };
  return page;
}

function fakeEncoder() {
  const enc = {
    state: 'configured',
    encodeQueueSize: 0,
    encoded: [] as number[],
    keyFrames: [] as number[],
    flushed: 0,
    raised: null as Error | null,
    throwOnEncode: null as Error | null,
    rejectFlush: null as Error | null,
    encodeFrame(f: number, key: boolean) {
      if (enc.throwOnEncode) throw enc.throwOnEncode;
      enc.encoded.push(f);
      if (key) enc.keyFrames.push(f);
    },
    async flush() {
      if (enc.rejectFlush) throw enc.rejectFlush;
      enc.flushed++;
    },
    error: () => enc.raised,
  };
  return enc satisfies PaintedEncoderLike;
}

const tick = () => new Promise<void>((r) => setImmediate(r));
async function ticks(n: number) {
  for (let i = 0; i < n; i++) await tick();
}

/** A promise that must settle within `ms`, or the test fails as a HANG (the disease this guards). */
function within<T>(p: Promise<T>, ms = 2000): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`hung: did not settle within ${ms} ms`)), ms)),
  ]);
}

/**
 * The page's own flow (countdown-render.tsx `make` → `makeAndSave`), with the browser objects faked: the hold's
 * callbacks and the loop's outcome drive the one reducer, exactly as the component does.
 */
function makeFlow(opts: { page: ReturnType<typeof fakePage>; encoder: ReturnType<typeof fakeEncoder>; totalFrames: number; onFrame?: (f: number) => void | Promise<void> }) {
  let phase: MakePhase = MAKE_IDLE;
  const seen: MakePhase[] = [];
  const dispatch = (ev: MakeEvent) => {
    phase = makeReducer(phase, ev);
    seen.push(phase);
  };
  const abort = new AbortController();
  const painted: number[] = [];
  const run = async () => {
    dispatch({ type: 'start', hidden: opts.page.hidden });
    const hold = createVisibilityHold(
      { signal: abort.signal, onHidden: () => dispatch({ type: 'hidden' }), onVisible: () => dispatch({ type: 'visible' }) },
      opts.page.env,
    );
    try {
      await runPaintedFrames({
        totalFrames: opts.totalFrames,
        fps: 30,
        encoder: opts.encoder,
        signal: abort.signal,
        holdFrame: hold.holdFrame,
        prepareFrame: async (f) => {
          await tick();
          await opts.onFrame?.(f);
        },
        paintFrame: (f) => painted.push(f),
        onProgress: (p) => dispatch({ type: 'progress', fraction: p }),
        yieldToEncoder: tick,
      });
      dispatch({ type: 'made' });
    } catch (err) {
      if (abort.signal.aborted) dispatch({ type: 'cancelled' });
      else if (err instanceof PaintedVideoEncoderLostError) dispatch({ type: 'encoder-lost' });
      else dispatch({ type: 'failed', reason: MAKE_FAILED_LINE });
    } finally {
      hold.dispose();
    }
  };
  return { run, abort, painted, seen, phase: () => phase, listenerCount: () => opts.page.listeners.size };
}

// ── 1 + 2 · pause, then resume on the same frame with the same encoder ─────────────────────────────────────────────

test('hidden → nothing is painted or encoded and progress holds; visible → it carries on from the same frame', async () => {
  const page = fakePage();
  const encoder = fakeEncoder();
  let hideAt: number | null = 40;
  const flow = makeFlow({
    page,
    encoder,
    totalFrames: 120,
    onFrame: (f) => {
      if (f === hideAt) {
        hideAt = null;
        page.set(true); // the phone locks mid-frame: the hold catches it at the NEXT frame boundary
      }
    },
  });
  const done = flow.run();
  await ticks(200);

  const phase = flow.phase();
  assert.equal(phase.kind, 'making');
  assert.ok(phase.kind === 'making' && phase.paused && phase.away, 'the page shows Paused');
  const frozenAt = encoder.encoded.length;
  const frozenProgress = phase.kind === 'making' ? phase.progress : -1;
  assert.equal(frozenAt, 41, 'the frame in hand finishes, then the loop holds at the boundary');
  await ticks(200);
  assert.equal(encoder.encoded.length, frozenAt, 'NOTHING is encoded while hidden');
  assert.equal(flow.painted.length, frozenAt, 'NOTHING is painted while hidden');
  const still = flow.phase();
  assert.equal(still.kind === 'making' ? still.progress : -1, frozenProgress, 'paused time is not progress');
  assert.ok(frozenProgress > 0 && frozenProgress < 1);

  page.set(false);
  await within(done);
  assert.equal(flow.phase().kind, 'uploading', 'it finished and moved on to saving');
  assert.deepEqual(encoder.encoded, Array.from({ length: 120 }, (_, i) => i), 'every frame once, in order, no gap at the join');
  assert.equal(encoder.flushed, 1);
  assert.deepEqual(encoder.keyFrames, [0, 60], 'the keyframe rhythm is unchanged by the pause');
  assert.equal(flow.listenerCount(), 0, 'the hold stops listening when the make ends');
});

test('progress only moves forward, and never while paused', () => {
  let p: MakePhase = makeReducer(MAKE_IDLE, { type: 'start' });
  p = makeReducer(p, { type: 'progress', fraction: 0.3 });
  p = makeReducer(p, { type: 'progress', fraction: 0.2 });
  assert.equal(p.kind === 'making' && p.progress, 0.3);
  p = makeReducer(p, { type: 'hidden' });
  p = makeReducer(p, { type: 'progress', fraction: 0.5 });
  assert.equal(p.kind === 'making' && p.progress, 0.3, 'a paused make shows the % it reached');
  p = makeReducer(p, { type: 'visible' });
  p = makeReducer(p, { type: 'progress', fraction: Number.NaN });
  assert.equal(p.kind === 'making' && p.progress, 0.3, 'no fake figure from a bad number');
  p = makeReducer(p, { type: 'progress', fraction: 0.5 });
  assert.equal(p.kind === 'making' && p.progress, 0.5);
  assert.ok(makeIsBusy(p));
});

// ── 3 · a lost encoder reaches the visible restart state, never a hang ─────────────────────────────────────────────

for (const [name, lose] of [
  ['the browser closed (reclaimed) it', (e: ReturnType<typeof fakeEncoder>) => void (e.state = 'closed')],
  ['the encoder raised an error', (e: ReturnType<typeof fakeEncoder>) => void (e.raised = new DOMException('Codec reclaimed due to inactivity.', 'QuotaExceededError'))],
] as const) {
  test(`reclaimed while away (${name}) → "Start this shape again", never a stall`, async () => {
    const page = fakePage();
    const encoder = fakeEncoder();
    const flow = makeFlow({
      page,
      encoder,
      totalFrames: 300,
      onFrame: (f) => {
        if (f === 90) page.set(true);
      },
    });
    const done = flow.run();
    await ticks(400);
    assert.ok(flow.phase().kind === 'making');
    const before = encoder.encoded.length;
    lose(encoder); // the browser takes the encoder back while the couple is away
    page.set(false);
    await within(done);
    const end = flow.phase();
    assert.equal(end.kind, 'lost', 'the page shows the restart state');
    assert.ok(end.kind === 'lost' && end.progress > 0, 'with how far it had got');
    assert.equal(encoder.encoded.length, before, 'nothing is encoded into a dead encoder');
    assert.equal(encoder.flushed, 0, 'and nothing is muxed from half a stream');
    // One tap starts the same shape again from the first frame.
    const again = makeReducer(end, { type: 'start' });
    assert.deepEqual(again, { kind: 'making', progress: 0, paused: false, away: false });
  });
}

test('an encoder that dies DURING a frame (encode throws, flush rejects) is lost too, never a hang', async () => {
  for (const kind of ['encode', 'flush'] as const) {
    const page = fakePage();
    const encoder = fakeEncoder();
    const flow = makeFlow({
      page,
      encoder,
      totalFrames: 60,
      onFrame: (f) => {
        if (f === 20) page.set(true);
        if (f === 21) {
          if (kind === 'encode') encoder.throwOnEncode = new DOMException('Cannot call encode on a closed codec.', 'InvalidStateError');
          else encoder.rejectFlush = new DOMException('Aborted due to close()', 'AbortError');
        }
      },
    });
    const done = flow.run();
    await ticks(100);
    page.set(false);
    await within(done);
    assert.equal(flow.phase().kind, 'lost', `${kind}: the restart state`);
  }
});

// ── 4 · "while you were away" only if the page was hidden ──────────────────────────────────────────────────────────

test('an encoder that dies while the couple never left is the plain failure line, not "while you were away"', async () => {
  const page = fakePage();
  const encoder = fakeEncoder();
  const flow = makeFlow({
    page,
    encoder,
    totalFrames: 60,
    onFrame: (f) => {
      if (f === 10) encoder.state = 'closed';
    },
  });
  await within(flow.run());
  assert.deepEqual(flow.phase(), { kind: 'failed', reason: MAKE_FAILED_LINE });
  assert.notEqual(MAKE_FAILED_LINE, LOST_LINE);
  assert.match(LOST_LINE, /while you were away/);
});

test('a make started while hidden waits, and counts as away', async () => {
  const page = fakePage(true);
  const encoder = fakeEncoder();
  const flow = makeFlow({ page, encoder, totalFrames: 30 });
  const done = flow.run();
  await ticks(50);
  assert.equal(encoder.encoded.length, 0, 'nothing starts on a hidden page');
  const p = flow.phase();
  assert.ok(p.kind === 'making' && p.paused && p.away);
  page.set(false);
  await within(done);
  assert.equal(encoder.encoded.length, 30);
});

// ── 5 · Stop while paused ──────────────────────────────────────────────────────────────────────────────────────────

test('Stop while paused ends the make at once and leaves nothing waiting', async () => {
  const page = fakePage();
  const encoder = fakeEncoder();
  const flow = makeFlow({
    page,
    encoder,
    totalFrames: 300,
    onFrame: (f) => {
      if (f === 5) page.set(true);
    },
  });
  const done = flow.run();
  await ticks(50);
  flow.abort.abort();
  await within(done);
  assert.equal(flow.phase().kind, 'idle');
  assert.equal(flow.listenerCount(), 0);
});

test('the hold: nothing while visible; a pending promise while hidden that settles on visible, abort or dispose', async () => {
  const page = fakePage();
  const abort = new AbortController();
  const hold = createVisibilityHold({ signal: abort.signal }, page.env);
  assert.equal(hold.holdFrame(), undefined, 'a visible page is never held');
  page.set(true);
  const h1 = hold.holdFrame();
  assert.ok(h1 instanceof Promise);
  page.set(false);
  await within(h1);
  page.set(true);
  const h2 = hold.holdFrame();
  abort.abort();
  await within(h2 as Promise<void>);
  assert.equal(hold.holdFrame(), undefined, 'an aborted make is never held');
  const page2 = fakePage(true);
  const hold2 = createVisibilityHold({}, page2.env);
  const h3 = hold2.holdFrame();
  hold2.dispose();
  await within(h3 as Promise<void>);
  assert.equal(page2.listeners.size, 0);
});

test('picking another shape clears the lost state; it never stops a running make', () => {
  const lost: MakePhase = { kind: 'lost', progress: 0.4 };
  assert.deepEqual(makeReducer(lost, { type: 'shape-changed' }), MAKE_IDLE);
  const running = makeReducer(MAKE_IDLE, { type: 'start' });
  assert.equal(makeReducer(running, { type: 'shape-changed' }), running);
  assert.ok(!makeIsBusy(lost), 'the restart button is pressable');
});
