/**
 * Live Studio program-bridge invariants (Node built-in test runner, run via tsx).
 *
 * The bridge is what keeps the OBS program pop-out from opening a SECOND WebRTC
 * viewer. That matters because lib/panood-webrtc is one-publisher → one-viewer
 * per camera slot: a second viewer's answer replaces the control room's peer and
 * steals the phone's stream, blacking out the operator's own monitor mid-event.
 * So these tests pin the contract that makes sharing possible instead:
 *
 *   1. IDENTITY — the child reads the SAME MediaStream object by reference (a
 *      clone would not play a live track).
 *   2. FAN-OUT — subscribers get every publish, stop after unsubscribe, and one
 *      throwing subscriber never starves the rest.
 *   3. ORPHAN STATES — each way the pop-out can lose its parent reports a
 *      distinct reason, so the UI can explain it rather than show a blank window
 *      that OBS would cheerfully keep broadcasting.
 *
 * `window` is synthesized here — these lib tests run in plain Node, no jsdom.
 *
 * Run: `pnpm test:unit`  (CI: the "unit tests" step).
 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  installProgramBridge,
  resolveProgramBridge,
  EMPTY_FRAME,
  clampSplitRatio,
  splitRatioFromPointer,
  SPLIT_RATIO_MIN,
  SPLIT_RATIO_MAX,
  type ProgramBridge,
  type ProgramFrame,
} from './panood-program-bridge';

type FakeWindow = { opener: unknown; [key: string]: unknown };

/** Minimal same-origin `window` stand-in; the bridge only touches `opener` + its own key. */
function installFakeWindow(): FakeWindow {
  const w: FakeWindow = { opener: null };
  (globalThis as { window?: unknown }).window = w;
  return w;
}

const frameWith = (over: Partial<ProgramFrame> = {}): ProgramFrame => ({
  ...EMPTY_FRAME,
  ...over,
});

/** Resolve and assert we got a live bridge rather than a failure string. */
function resolveOk(): ProgramBridge {
  const resolved = resolveProgramBridge();
  assert.notEqual(typeof resolved, 'string', `expected a bridge, got "${String(resolved)}"`);
  return resolved as ProgramBridge;
}

let win: FakeWindow;
beforeEach(() => {
  win = installFakeWindow();
});

test('serves the initial frame through the opener', () => {
  const bridge = installProgramBridge(frameWith({ label: 'Camera 1' }));
  win.opener = win; // the pop-out's opener IS the control room

  assert.equal(resolveOk().get().label, 'Camera 1');
  bridge.dispose();
});

test('passes the SAME MediaStream object by reference — never a clone', () => {
  // Reference identity is the entire mechanism: the child assigns the parent's
  // live track straight into its <video>. Structured-cloning would break it.
  const stream = { id: 'live-track' } as unknown as MediaStream;
  const bridge = installProgramBridge();
  win.opener = win;

  bridge.publish(frameWith({ source: 'cam1', stream }));
  assert.equal(resolveOk().get().stream, stream);
  bridge.dispose();
});

test('carries split-cam state so the pop-out composites what the operator sees', () => {
  const primary = { id: 'a' } as unknown as MediaStream;
  const secondary = { id: 'b' } as unknown as MediaStream;
  const bridge = installProgramBridge();
  win.opener = win;

  bridge.publish(
    frameWith({ source: 'cam1', stream: primary, secondaryStream: secondary, splitRatio: 0.3 }),
  );

  const frame = resolveOk().get();
  assert.equal(frame.stream, primary);
  assert.equal(frame.secondaryStream, secondary);
  assert.equal(frame.splitRatio, 0.3);
  bridge.dispose();
});

test('carries the host’s CUT separately from what is being sent (Wave 5)', () => {
  // On the free tier the program output is pinned to the one channel the event may
  // broadcast, so `source` (what is going out) and `requestedSource` (what the host
  // cut) genuinely differ. The pop-out needs both to NAME the difference on the
  // picture instead of silently airing a camera the controller says is off.
  const stream = { id: 'pinned' } as unknown as MediaStream;
  const bridge = installProgramBridge();
  win.opener = win;

  bridge.publish(frameWith({ source: 'cam1', requestedSource: 'cam3', stream }));
  const frame = resolveOk().get();
  assert.equal(frame.source, 'cam1', 'what actually goes out');
  assert.equal(frame.requestedSource, 'cam3', 'what the host cut');
  bridge.dispose();
});

test('EMPTY_FRAME reports no cut — a pop-out that has heard nothing claims nothing', () => {
  assert.equal(EMPTY_FRAME.requestedSource, null);
  // And it still fails closed on the legacy paywall, unchanged.
  assert.equal(EMPTY_FRAME.overlay, true);
});

test('pushes every update to subscribers and stops after unsubscribe', () => {
  const bridge = installProgramBridge();
  win.opener = win;

  const seen: (string | null)[] = [];
  const unsubscribe = resolveOk().subscribe((f) => seen.push(f.source));

  bridge.publish(frameWith({ source: 'cam1' }));
  bridge.publish(frameWith({ source: 'cam2' }));
  unsubscribe();
  bridge.publish(frameWith({ source: 'cam3' })); // must not be seen

  assert.deepEqual(seen, ['cam1', 'cam2']);
  bridge.dispose();
});

test('one throwing subscriber does not starve the others', () => {
  const bridge = installProgramBridge();
  win.opener = win;
  const resolved = resolveOk();

  let healthyCalls = 0;
  resolved.subscribe(() => {
    throw new Error('pop-out mid-teardown');
  });
  resolved.subscribe(() => {
    healthyCalls += 1;
  });

  bridge.publish(frameWith({ source: 'cam1' }));
  assert.equal(healthyCalls, 1);
  bridge.dispose();
});

test('reports no-opener when the pop-out is opened directly or bookmarked', () => {
  assert.equal(resolveProgramBridge(), 'no-opener');
});

test('reports opener-closed when the control room tab is gone', () => {
  win.opener = { closed: true };
  assert.equal(resolveProgramBridge(), 'opener-closed');
});

test('reports no-bridge when the opener is not a control room', () => {
  win.opener = { closed: false };
  assert.equal(resolveProgramBridge(), 'no-bridge');
});

test('reports no-bridge instead of throwing on a cross-origin opener', () => {
  win.opener = new Proxy(
    { closed: false },
    {
      get(_t, prop) {
        if (prop === 'closed') return false;
        throw new Error('SecurityError: cross-origin');
      },
    },
  );
  assert.equal(resolveProgramBridge(), 'no-bridge');
});

test('dispose removes the bridge so a stale pop-out cannot bind to a dead console', () => {
  const bridge = installProgramBridge();
  win.opener = win;
  assert.notEqual(typeof resolveProgramBridge(), 'string');

  bridge.dispose();
  assert.equal(resolveProgramBridge(), 'no-bridge');
});

/* -------------------------------------------------------------------------- */
/*  Split-cam ratio math (PR #5)                                              */
/* -------------------------------------------------------------------------- */

test('clampSplitRatio keeps both panes legible', () => {
  assert.equal(clampSplitRatio(0.5), 0.5);
  assert.equal(clampSplitRatio(0), SPLIT_RATIO_MIN); // a 0%-wide pane reads as a glitch
  assert.equal(clampSplitRatio(1), SPLIT_RATIO_MAX);
  assert.equal(clampSplitRatio(-5), SPLIT_RATIO_MIN);
  assert.equal(clampSplitRatio(42), SPLIT_RATIO_MAX);
});

test('clampSplitRatio collapses non-finite input to an even split', () => {
  // A divider dragged before layout can produce NaN; an even split is the only
  // safe fallback, since this frame may be going to air.
  assert.equal(clampSplitRatio(Number.NaN), 0.5);
  assert.equal(clampSplitRatio(Number.POSITIVE_INFINITY), 0.5);
  assert.equal(clampSplitRatio(Number.NEGATIVE_INFINITY), 0.5);
});

test('splitRatioFromPointer maps pointer position across the track', () => {
  const track = { left: 100, width: 400 };
  assert.equal(splitRatioFromPointer(300, track), 0.5); // dead centre
  assert.equal(splitRatioFromPointer(200, track), 0.25);
  assert.equal(splitRatioFromPointer(100, track), SPLIT_RATIO_MIN); // clamped at the edge
  assert.equal(splitRatioFromPointer(500, track), SPLIT_RATIO_MAX);
});

test('splitRatioFromPointer returns null for an unlaid-out track', () => {
  // Returning null (not 0.5) lets the caller LEAVE the ratio alone rather than
  // snapping the operator's divider to a clamp bound mid-drag.
  assert.equal(splitRatioFromPointer(300, { left: 0, width: 0 }), null);
  assert.equal(splitRatioFromPointer(300, { left: 0, width: Number.NaN }), null);
});

/* -------------------------------------------------------------------------- */
/*  Re-resolution after a console reload (2026-07-21)                          */
/* -------------------------------------------------------------------------- */

test('a reloaded console installs a DIFFERENT bridge object over the same key', () => {
  // This identity change is the only signal the pop-out has. A browser reload runs no React
  // cleanup, so the old bridge is never disposed and `opener.closed` stays false — the pop-out
  // would otherwise hold a dead bridge and keep broadcasting a frozen frame.
  const first = installProgramBridge();
  win.opener = win;
  const a = resolveOk();

  // Reload: the new tree installs over the same key WITHOUT the old one disposing.
  const second = installProgramBridge();
  const b = resolveOk();

  assert.notEqual(a, b, 'a re-resolve must see a new object, or the pop-out cannot self-heal');
  first.dispose();
  second.dispose();
});

test('re-resolving after dispose reports a failure rather than a stale bridge', () => {
  const bridge = installProgramBridge();
  win.opener = win;
  assert.notEqual(typeof resolveProgramBridge(), 'string');

  bridge.dispose(); // console unmounted cleanly
  assert.equal(resolveProgramBridge(), 'no-bridge', 'must degrade, not hand back the dead bridge');
});

test('the program window tells the control room when the browser refused its sound, and again after either side came back', () => {
  installFakeWindow();
  const heard: boolean[] = [];
  installProgramBridge(EMPTY_FRAME, (silent) => heard.push(silent));
  const bridge = (globalThis as unknown as { window: Record<string, ProgramBridge> }).window.__setnayanPanoodProgramV1!;
  bridge.saySilent?.(true);
  bridge.saySilent?.(false);
  assert.deepEqual(heard, [true, false]);

  const surface = readFileSync(new URL('../app/panood/program/[eventId]/program-surface.tsx', import.meta.url), 'utf8');
  assert.match(surface, /bridge\.saySilent\?\.\(silentRef\.current\)/, 'a control room that came back hears it again');
  assert.match(surface, /=== 'NotAllowedError'\) onSilent\?\.\(true\)/);
  const host = readFileSync(new URL('../app/panood/control/[eventId]/_components/program-bridge.tsx', import.meta.url), 'utf8');
  assert.match(host, /silent \? \([\s\S]{0,400}plays without sound\. Close that window and open it again\./);
  assert.match(host, /Application Audio Capture/);
});
