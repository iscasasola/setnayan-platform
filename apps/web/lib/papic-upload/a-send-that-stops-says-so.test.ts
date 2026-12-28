/**
 * 🚫 A SEND THAT STOPS SAYS SO — live fault, 1 Dec 2026, ~03:28 UTC.
 *
 * The owner opened his own seat camera (`/papic/seat/<token>`, Vercel log 03:27:57) for his wedding (`cale-ice`,
 * face mode `mode_a`), took one photo, and the chip said "Sending 1 of 1" for good. Nothing reached the server: no
 * new `papic_photos` row for the seat (its last was 22 Nov, before the seat moved onto the one camera), and since
 * that move the only seat shots that ever landed were on a `mode_b` event — no face pass.
 *
 * Between the shutter and the first request a seat shot on a mode_a event waits on the on-device face pass; after it
 * the PUT to R2 and the small lane calls. None of the three had an end (`putTimeoutMs` existed and was never passed),
 * and a shot "in progress" drew "Sending". Held here:
 *   1. a face pass that never answers holds a shot no longer than FACE_PASS_BUDGET_MS — it signs and lands;
 *   2. a PUT that never answers is aborted at `putTimeoutMs` (its signal is passed) and read as a network failure;
 *   3. a lane call that never answers gives up at LANE_CALL_BUDGET_MS;
 *   4. the chip stops saying "Sending" when nothing is moving, names the reason, and "Try again" takes the send over
 *      from a tab that holds it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  FACE_PASS_BUDGET_MS,
  LANE_CALL_BUDGET_MS,
  PapicUploader,
  type UploaderDeps,
} from './replayer';
import {
  STUCK_AFTER_ATTEMPTS,
  STUCK_AFTER_MS,
  chipLabel,
  chipState,
  stuckWords,
  type QueuedShot,
} from './schedule';
import { putTimeoutMs } from './transport';
import type { LocalPiece } from './store';
import type { CaptureLane } from './tiers';
import { attachBody, recordBody, signBody } from './lanes';

const CCID = '00000000-0000-4000-8000-000000000001';
const never = <T,>() => new Promise<T>(() => {});

/** A clock whose timers fire only when the test moves time. */
function fakeTime() {
  let now = 1_000_000;
  const timers: Array<{ at: number; fn: () => void; id: number }> = [];
  let seq = 0;
  return {
    now: () => now,
    setTimer: (fn: () => void, ms: number) => {
      const id = ++seq;
      timers.push({ at: now + ms, fn, id });
      return id;
    },
    clearTimer: (t: unknown) => {
      const i = timers.findIndex((x) => x.id === t);
      if (i >= 0) timers.splice(i, 1);
    },
    async advance(ms: number) {
      const until = now + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const next = timers[0];
        if (!next || next.at > until) break;
        timers.shift();
        now = next.at;
        next.fn();
        await flush();
      }
      now = until;
      await flush();
    },
  };
}

async function flush() {
  for (let k = 0; k < 30; k++) await new Promise((r) => setImmediate(r));
}

function memoryStore() {
  const shots = new Map<string, QueuedShot>();
  const blobs = new Map<string, Blob>();
  return {
    shots,
    async saveShot(s: QueuedShot) {
      shots.set(s.id, structuredClone(s));
    },
    async saveBlob(s: { id: string }, p: LocalPiece, b: Blob) {
      blobs.set(`${s.id}:${p}`, b);
    },
    async loadBlob(id: string, p: LocalPiece) {
      return blobs.get(`${id}:${p}`) ?? null;
    },
    async deleteBlob(id: string, p: LocalPiece) {
      blobs.delete(`${id}:${p}`);
    },
    async deleteShot(s: { id: string }, pieces: readonly LocalPiece[]) {
      for (const p of pieces) blobs.delete(`${s.id}:${p}`);
      shots.delete(s.id);
    },
    async loadShots() {
      return [...shots.values()];
    },
  };
}

/** The seat lane (/api/papic/seat-capture): sign → one PUT of the original → record. */
function seatHarness(opts: {
  faceVectors?: UploaderDeps['prepare']['faceVectors'];
  put?: (req: { signal?: AbortSignal }) => Promise<{ ok: true } | { ok: false; status: number | null }>;
  call?: UploaderDeps['call'];
}) {
  const time = fakeTime();
  const calls: string[] = [];
  const signals: Array<AbortSignal | undefined> = [];
  let takeOvers = 0;
  const defaultCall = async (_lane: CaptureLane, body: Record<string, unknown>) => {
    calls.push(String(body.op));
    if (body.op === 'sign') return { httpStatus: 200, body: { status: 'ok', uploadUrl: 'https://r2.example/put' } };
    return { httpStatus: 200, body: { status: 'ok', captureId: 'photo-1', wantFull: false } };
  };
  const deps: UploaderDeps = {
    store: memoryStore(),
    transport: () => ({
      name: 'fake',
      put: async (req) => {
        signals.push(req.signal);
        return opts.put ? opts.put(req) : { ok: true };
      },
    }),
    call: opts.call
      ? async (lane, body) => {
          calls.push(String(body.op));
          return opts.call!(lane, body);
        }
      : defaultCall,
    bodies: { sign: signBody, record: recordBody, attach: attachBody },
    prepare: {
      photoPieces: async () => null,
      poster: async () => null,
      clipWeb: async () => null,
      faceVectors: opts.faceVectors ?? (async () => ({ vectors: [], subjectCenter: null })),
    },
    now: time.now,
    random: () => 0.5,
    fullAllowed: () => true,
    online: () => true,
    setTimer: time.setTimer,
    clearTimer: time.clearTimer,
    takeOver: () => {
      takeOvers += 1;
    },
  };
  const u = new PapicUploader(deps);
  u.register({ lane: 'seat', eventId: 'ev-1', ownerTag: 'seat-token' });
  const shoot = () =>
    u.addShot({
      id: CCID,
      lane: 'seat',
      eventId: 'ev-1',
      media: 'photo',
      capturedAtMs: time.now(),
      primary: new Blob([new Uint8Array(4000)], { type: 'image/jpeg' }),
      // mode_a: the clean frame for the face pass rides with the shot.
      faceSource: new Blob([new Uint8Array(500)], { type: 'image/jpeg' }),
      ownerTag: 'seat-token',
    });
  return { u, time, calls, signals, takeOvers: () => takeOvers, shoot };
}

test('1 · a face pass that never answers holds a seat shot no longer than its budget — the shot signs and lands', async () => {
  const h = seatHarness({ faceVectors: () => never() });
  await h.shoot();
  await h.time.advance(1000); // past the quiet wait: the face pass starts, and hangs
  assert.deepEqual(h.calls, [], 'nothing should be sent while the face pass is still inside its budget');
  assert.equal(chipLabel(h.u.snapshot().chip), 'Sending 1 of 1');
  await h.time.advance(FACE_PASS_BUDGET_MS);
  assert.deepEqual(h.calls, ['sign', 'record'], 'the shot never left the phone — the face pass still holds it');
  assert.equal(h.u.pending(), 0);
  assert.equal(chipLabel(h.u.snapshot().chip), 'All saved');
});

test('2 · a PUT that never answers is aborted at putTimeoutMs, with its signal passed, and read as a stalled connection', async () => {
  let aborted = false;
  const h = seatHarness({
    put: (req) =>
      new Promise((resolve) => {
        req.signal?.addEventListener('abort', () => {
          aborted = true;
          resolve({ ok: false, status: null });
        });
      }),
  });
  await h.shoot();
  await h.time.advance(1000);
  assert.equal(h.signals.length, 1);
  assert.ok(h.signals[0], 'the PUT was sent without an abort signal — a stalled PUT would never end');
  await h.time.advance(putTimeoutMs(4000));
  assert.ok(aborted, 'the stalled PUT was never aborted');
  const shot = h.u.snapshot().shots[0]!;
  assert.equal(shot.lastError, 'put_timeout');
});

test('3 · a lane call that never answers gives up at LANE_CALL_BUDGET_MS', async () => {
  const h = seatHarness({ call: () => never() });
  await h.shoot();
  await h.time.advance(1000);
  assert.deepEqual(h.calls, ['sign']);
  await h.time.advance(LANE_CALL_BUDGET_MS);
  assert.equal(h.u.snapshot().shots[0]!.lastError, 'timeout');
});

test('4 · the chip says "Sending" only while something moves — then the reason, in words, and Try again', async () => {
  const base: QueuedShot = {
    id: CCID,
    lane: 'seat',
    eventId: 'ev-1',
    media: 'photo',
    capturedAtMs: 0,
    queuedAtMs: 0,
    prepared: true,
    tiers: { original: { contentType: 'image/jpeg', size: 4000, uploaded: false } },
    settled: {},
    wantFull: null,
    attempts: 0,
    nextAttemptAtMs: 0,
  };
  const at = (nowMs: number, shot: QueuedShot, extra: Partial<Parameters<typeof chipState>[0]> = {}) =>
    chipState({ shots: [shot], online: true, doneThisVisit: 0, refused: null, nowMs, ...extra });

  assert.equal(chipLabel(at(1000, base)), 'Sending 1 of 1', 'a fresh shot is sending');
  assert.deepEqual(at(STUCK_AFTER_MS + 1, base), { kind: 'stuck', waiting: 1, reason: 'not_started' });
  assert.equal(chipLabel(at(STUCK_AFTER_MS + 1, base)), 'Not sent · 1 on this phone');
  assert.deepEqual(at(STUCK_AFTER_MS + 1, { ...base, prepared: false }), { kind: 'stuck', waiting: 1, reason: 'preparing' });
  assert.equal(
    at(STUCK_AFTER_MS + 1, base, { inFlight: () => true }).kind,
    'sending',
    'a piece genuinely on its way (a slow PUT) is still "Sending"',
  );
  assert.equal(at(STUCK_AFTER_MS + 1, { ...base, nextAttemptAtMs: STUCK_AFTER_MS + 5000 }).kind, 'sending', 'a back-off is waiting, not stuck');
  assert.deepEqual(at(STUCK_AFTER_MS + 1, base, { sender: false }), { kind: 'stuck', waiting: 1, reason: 'other_tab' });
  // A send the server keeps refusing with a "try again" code says why at once.
  assert.deepEqual(at(1000, { ...base, attempts: STUCK_AFTER_ATTEMPTS, lastError: 'unauthenticated' }), {
    kind: 'stuck',
    waiting: 1,
    reason: 'unauthenticated',
  });
  assert.match(stuckWords('unauthenticated'), /signed out/);
  assert.match(stuckWords('other_tab'), /Another Setnayan tab/);
  assert.match(stuckWords('put_timeout'), /stalled/);
  assert.match(stuckWords('record_failed'), /kept on this phone/);
  // 📶 A poor line: one shot fails while others land. That is sending, for as long as shots really land — then it says why.
  const failing = { ...base, attempts: 5, lastError: 'network', nextAttemptAtMs: 90_000 };
  assert.equal(at(50_000, failing, { landedAtMs: 50_000 - STUCK_AFTER_MS }).kind, 'sending');
  assert.deepEqual(at(50_001, failing, { landedAtMs: 50_000 - STUCK_AFTER_MS }), { kind: 'stuck', waiting: 1, reason: 'network' });
  assert.equal(at(1000, failing, { landedAtMs: 0 }).kind, 'stuck', 'nothing landed yet: never "Sending" for good');
  // No clock handed in (an older caller): never judged stuck by time.
  assert.equal(chipState({ shots: [base], online: true, doneThisVisit: 0, refused: null }).kind, 'sending');
});

test('5 · Try again takes the send over from a tab that holds it, and asks every waiting shot again', async () => {
  const h = seatHarness({});
  h.u.sender = false;
  h.u.retryNow();
  assert.equal(h.takeOvers(), 1);
  h.u.sender = true;
  h.u.retryNow();
  assert.equal(h.takeOvers(), 1, 'the sender does not steal from itself');
});

test('6 · the wiring: the chip draws Try again on "stuck", re-reads itself on a beat, and the browser can steal the lock', () => {
  const web = join(__dirname, '..', '..');
  const chip = readFileSync(join(web, 'app/papic/_components/upload-chip.tsx'), 'utf8');
  assert.match(chip, /snap\.chip\.kind === 'stuck'[\s\S]{0,400}retryNow\(\)[\s\S]{0,300}Try again/);
  assert.match(chip, /case 'stuck':\s*return stuckWords\(state\.reason\)/);
  assert.match(chip, /setInterval\(\(\) => setSnap\(papicUploader\(\)\.snapshot\(\)\)/);
  const browser = readFileSync(join(web, 'lib/papic-upload/browser.ts'), 'utf8');
  assert.match(browser, /steal: true/);
  assert.match(browser, /takeOver: takeOverSending/);
  const replayer = readFileSync(join(web, 'lib/papic-upload/replayer.ts'), 'utf8');
  // Every lane call goes through the budgeted wrapper — never a bare `this.deps.call(` on a send path.
  assert.equal((replayer.match(/this\.deps\.call\(/g) ?? []).length, 1, 'a lane call skips LANE_CALL_BUDGET_MS');
  assert.match(replayer, /signal: ctl\?\.signal/);
  assert.match(replayer, /within\(prepare\.faceVectors\(clean\), FACE_PASS_BUDGET_MS/);
});
