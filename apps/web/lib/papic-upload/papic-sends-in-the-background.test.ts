/**
 * 📤 PAPIC SENDS IN THE BACKGROUND (app 1.1, build 12 — PLAN § 2.3 / § 9.1c).
 *
 * The page hands each shot PHASE to the iPhone app's `SetnayanBackgroundSend` plugin, which iOS keeps sending after
 * the person leaves the app. Held here:
 *
 *   1 · NO HAND-OFF WITHOUT THE TOKEN — a page whose user-agent lacks `SetnayanBackgroundSend/1`, or that is not the
 *       iPhone app, gets no background sender and sends every byte itself, byte for byte as before (never a `stage`).
 *   2 · ONE JOB PER SHOT PHASE — with the sender, each phase is staged once and handed over once; every shot lands
 *       once; a phase iOS already sent is never staged again; iOS's results on the next open are applied.
 *   3 · A LANE THAT CANNOT STAGE sends that phase the web's way (sign + PUT), never drops it.
 *   4 · NO BASE64 OF A WHOLE CLIP — the bytes cross the bridge in CHUNK_BYTES slices, under the plugin's own ceiling.
 *   5 · iOS STILL HAVING A PHASE IS NOT A FAILURE (review 1) — iOS ends its own hold (`holdMs`) so no waiter is left;
 *       an original still with iOS (on its way, or waiting for any connection) never reads as offline, never counts an
 *       attempt, never holds a slot a new shot's web copy needs; a `begin` iOS refuses as `already_sending` asks iOS
 *       instead; a bridge that never answers is a network failure, and the next try asks iOS before it stages again.
 *   6 · MOBILE DATA TOO (owner, 9 Dec 2026: "Mobile data too, right away") — in the iPhone app an original sends on
 *       any connection, like the web on an iPhone today: no Wi-Fi hold on the page, in the hand-off or in iOS.
 *   7 · A WEEK-OLD ORIGINAL NEVER READS AS A LOST PHOTO — a shot whose photo landed but whose original was not sent in
 *       a week says only that the full-quality original was not sent.
 *   8 · THE PHONE REFUSING A HAND-OFF IS NOT THE NETWORK (review 2) — no space, a chunk or job refused, a bridge error:
 *       that phase goes the web's way at once (record first), never "offline"; out of space, nothing is handed over
 *       again this visit. A large original's copy has a budget that grows with its size, and iOS never drops a job
 *       still being written (`already_writing`). iOS ignores a late answer for an earlier job of the same key, keeps
 *       no presigned URL past a job's end, and never overwrites an unreadable ledger in silence.
 *
 * (The Android app never claiming `SetnayanBackgroundSend` is held in lib/the-android-app-matches-the-iphone.test.ts.)
 *
 * Sabotage (break → red → restore), listed in the PR body:
 *   · native-send.ts: drop the `hasBackgroundSend` check                    → test 1 RED
 *   · replayer.ts: hand over without checking `transport().phases`          → test 2 RED
 *   · native-send.ts: `CHUNK_BYTES = 64 * 1024 * 1024` (one string a clip)  → test 7 RED
 *   · replayer.ts: `stillWithIos` always `netFail`s                         → tests 8 and 9 RED
 *   · replayer.ts: the original holds its whole PUT budget (no FULL_PHASE_HOLD_MS) → tests 8 and 9 RED
 *   · Swift: `config.allowsCellularAccess = false` (the old Wi-Fi rule)     → test 9 RED
 *   · native-send.ts: `wifiOnly: job.phase === 'full'` in `begin`           → tests 7 and 9 RED
 *   · browser.ts: drop the iPhone-app line of `fullAllowed`                 → test 9 RED
 *   · replayer.ts: a week-old shot always drops as 'expired'               → test 13 RED
 *   · native-send.ts: a refused `begin` rethrows (the old way)               → test 10 RED
 *   · replayer.ts: `sendItself` net-fails instead                           → test 14 RED
 *   · replayer.ts: the send budget is the fixed ask budget                  → test 15 RED
 *   · Swift: drop `already_writing` / the generation check / the URL blank / the ledger set-aside → test 16 RED
 *   · native-send.ts: drop the `already_sending` catch                       → test 10 RED
 *   · SetnayanBackgroundSendPlugin.swift: `wait` without its own hold end    → test 11 RED
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { FULL_PHASE_HOLD_MS, HANDED_RECHECK_MS, PHASE_HANDOFF_EXTRA_MS, PapicUploader, SHOT_TTL_MS, type NewShot, type UploaderDeps } from './replayer';
import { APP_BACKGROUND_PUT_TTL_SECONDS } from './background-send';
import { attachBody, recordBody, signBody } from './lanes';
import { chipLabel, ORIGINAL_EXPIRED, worseRefusal, type QueuedShot } from './schedule';
import type { LocalPiece } from './store';
import type { CaptureLane, CapturePhase, CaptureTier } from './tiers';
import { fetchTransport, papicTransport, putTimeoutMs, setPapicTransport, type PapicTransport, type PhaseJob, type PhaseResult, type PhaseSender } from './transport';
import { ALREADY_SENDING, ALREADY_WRITING, CHUNK_BYTES, LANDED_PATH, NATIVE_SEND_PLUGIN, installNativeBackgroundSend, nativePhaseSender, phaseKey } from './native-send';

const WEB = join(__dirname, '..', '..');
const CCID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const IOS_UA_WITH = 'Mozilla/5.0 (iPhone) SetnayanApp SetnayanSignIn/1 SetnayanIAP/4 SetnayanPush/1 SetnayanReview/1 SetnayanBackgroundSend/1';
const IOS_UA_WITHOUT = 'Mozilla/5.0 (iPhone) SetnayanApp SetnayanSignIn/1 SetnayanIAP/4 SetnayanPush/1 SetnayanReview/1';

type Call = { method: string; options: Record<string, unknown> };
function fakeCapacitor(
  platform: 'ios' | 'android' | 'web' = 'ios',
  stub: { begin?: () => unknown; wait?: (options: Record<string, unknown>) => unknown } = {},
) {
  const calls: Call[] = [];
  const files = new Map<string, number>();
  return {
    calls,
    files,
    cap: {
      isNativePlatform: () => platform !== 'web',
      getPlatform: () => platform,
      nativePromise: async (plugin: string, method: string, options: Record<string, unknown> = {}) => {
        assert.equal(plugin, NATIVE_SEND_PLUGIN);
        calls.push({ method, options });
        if (method === 'begin' && stub.begin) return stub.begin();
        if (method === 'wait' && stub.wait) return stub.wait(options);
        if (method === 'append') {
          const k = `${options.key}:${options.tier}`;
          const at = files.get(k) ?? 0;
          assert.equal(options.offset, at, 'chunks arrive in order');
          const n = Buffer.from(String(options.data), 'base64').length;
          files.set(k, at + n);
          return { written: at + n };
        }
        if (method === 'wait') {
          const started = calls.some((c) => c.method === 'start' && c.options.key === options.key);
          return started ? { state: 'sent', landed: 'recorded' } : { state: 'none' };
        }
        if (method === 'results') return { jobs: [] };
        return {};
      },
    },
  };
}

// ── 1 · no hand-off without the token ───────────────────────────────────────
test('1 · no background sender without SetnayanBackgroundSend/1 on the iPhone bridge', () => {
  const origin = 'https://www.setnayan.com';
  assert.equal(nativePhaseSender({ userAgent: IOS_UA_WITHOUT, capacitor: fakeCapacitor('ios').cap, origin }), null, 'no token');
  assert.equal(nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: fakeCapacitor('android').cap, origin }), null, 'Android');
  assert.equal(nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: fakeCapacitor('web').cap, origin }), null, 'a browser');
  assert.equal(nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: undefined, origin }), null, 'no bridge');
  assert.equal(nativePhaseSender(null), null, 'no window');
  assert.ok(nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: fakeCapacitor('ios').cap, origin }), 'the 1.1 iPhone app');

  // Installing without the token leaves the page's own fetch transport in place.
  setPapicTransport(fetchTransport);
  assert.equal(installNativeBackgroundSend({ userAgent: IOS_UA_WITHOUT, capacitor: fakeCapacitor('ios').cap, origin }), false);
  assert.equal(papicTransport(), fetchTransport);
  assert.equal(papicTransport().phases, undefined);
  assert.equal(installNativeBackgroundSend({ userAgent: IOS_UA_WITH, capacitor: fakeCapacitor('ios').cap, origin }), true);
  assert.equal(papicTransport().name, 'ios-background');
  assert.ok(papicTransport().phases);
  setPapicTransport(fetchTransport);
});

test('1b · only native-send.ts installs a transport, and the uploader installs it before it starts', () => {
  const hits: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && /setPapicTransport\(/.test(readFileSync(p, 'utf8'))) {
        hits.push(relative(WEB, p));
      }
    }
  };
  for (const d of ['app', 'lib', 'components']) walk(join(WEB, d));
  assert.deepEqual(hits.sort(), ['lib/papic-upload/native-send.ts', 'lib/papic-upload/transport.ts']);
  const browser = readFileSync(join(WEB, 'lib/papic-upload/browser.ts'), 'utf8');
  assert.match(browser, /installNativeBackgroundSend\(\)/, 'the uploader installs the background sender');
});

// ── a fake server (the capture routes + `stage` + /api/papic/landed) and R2 ──
function fakeServer() {
  const st = {
    online: true,
    stageWorks: true,
    rows: new Map<string, Set<CaptureTier>>(),
    staged: new Map<string, number>(), // `${id}:${tier}` → bytes in R2
    pending: new Map<string, Record<string, unknown>>(), // land token → payload + phase + tiers
    ops: [] as string[],
    rowsCreated: 0,
  };
  const recordRow = (id: string, media: unknown) => {
    if (st.rows.has(id)) return true;
    const first: CaptureTier = media === 'clip' ? 'poster' : 'thumb';
    if (!st.staged.has(`${id}:${first}`)) return false;
    st.rows.set(id, new Set([first]));
    st.rowsCreated += 1;
    return true;
  };
  const call = async (_lane: CaptureLane, body: Record<string, unknown>) => {
    if (!st.online) return { httpStatus: 0, body: null };
    const id = String(body.client_capture_id);
    st.ops.push(`${body.op}:${body.op === 'stage' ? body.phase : body.op === 'sign' ? body.tier : ''}`);
    if (body.op === 'stage') {
      if (!st.stageWorks) return { httpStatus: 400, body: { error: 'bad_request' } };
      const pieces = body.pieces as Array<{ tier: CaptureTier; size_bytes: number }>;
      const token = `${'t'.repeat(30)}${String(st.pending.size).padStart(13, '0')}`;
      st.pending.set(token, { ...body, id });
      return {
        httpStatus: 200,
        body: { status: 'ok', phase: body.phase, landToken: token, uploads: pieces.map((p) => ({ tier: p.tier, uploadUrl: `r2://${id}:${p.tier}:${p.size_bytes}` })) },
      };
    }
    if (body.op === 'sign') return { httpStatus: 200, body: { status: 'ok', uploadUrl: `r2://${id}:${body.tier}:${body.size_bytes}` } };
    if (body.op === 'record') {
      if (st.rows.has(id)) return { httpStatus: 200, body: { status: 'ok', duplicate: true, captureId: `cap-${id}`, wantFull: true } };
      if (!recordRow(id, body.media_type)) return { httpStatus: 409, body: { error: 'object_missing', missing: ['thumb'] } };
      return { httpStatus: 200, body: { status: 'ok', captureId: `cap-${id}`, wantFull: true } };
    }
    if (body.op === 'attach') {
      const row = st.rows.get(id);
      if (!row) return { httpStatus: 409, body: { error: 'not_recorded_yet' } };
      for (const t of body.tiers as CaptureTier[]) {
        if (!st.staged.has(`${id}:${t}`)) return { httpStatus: 409, body: { error: 'object_missing', missing: [t] } };
        row.add(t);
      }
      return { httpStatus: 200, body: { status: 'ok' } };
    }
    return { httpStatus: 400, body: { error: 'bad_request' } };
  };
  const r2Put = (url: string, body: Blob) => {
    const [id, tier, size] = url.replace('r2://', '').split(':');
    assert.equal(Number(size), body.size, 'the PUT carries exactly the signed size');
    st.staged.set(`${id}:${tier}`, body.size);
  };
  /** /api/papic/landed: the token works once and runs the lane's record / attach. */
  const landed = (token: string): string => {
    const p = st.pending.get(token);
    if (!p) return 'unknown';
    st.pending.delete(token);
    const id = String(p.id);
    if (p.phase === 'record') return recordRow(id, p.media_type) ? 'recorded' : 'waiting';
    const row = st.rows.get(id);
    if (!row) return 'waiting';
    for (const piece of p.pieces as Array<{ tier: CaptureTier }>) row.add(piece.tier);
    return 'recorded';
  };
  const fetchLike: PapicTransport = {
    name: 'fake-fetch',
    async put(req) {
      r2Put(req.url, req.body);
      return { ok: true };
    },
  };
  return { st, call, r2Put, landed, fetchLike };
}

/** iOS, faked: sends a phase's PUTs and pings landed; remembers what it sent. */
function fakeIos(server: ReturnType<typeof fakeServer>) {
  const sent = new Map<string, PhaseResult>();
  const jobs: PhaseJob[] = [];
  const finishedAway: Array<{ key: string; clientCaptureId: string; phase: CapturePhase; result: PhaseResult }> = [];
  const forgotten: string[] = [];
  const sender: PhaseSender = {
    async handedOver(id, phase) {
      return sent.get(phaseKey(id, phase)) ?? null;
    },
    async send(job) {
      jobs.push(job);
      for (const p of job.pieces) server.r2Put(p.url, p.body);
      const result: PhaseResult = { sent: true, landed: server.landed(job.landToken) };
      sent.set(phaseKey(job.clientCaptureId, job.phase), result);
      return result;
    },
    async finished() {
      return finishedAway;
    },
    async forget(keys) {
      forgotten.push(...keys);
    },
    busy() {},
  };
  return { sender, sent, jobs, finishedAway, forgotten };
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
    async deleteShot(s: { id: string }) {
      shots.delete(s.id);
    },
    async loadShots() {
      return [...shots.values()];
    },
  };
}

function harness(transport: PapicTransport, server: ReturnType<typeof fakeServer>, store = memoryStore()) {
  let clock = 1_000_000;
  // Timers fire only in `advance` (the tests that need a give-up); `settle` wakes the loop by hand as before.
  const timers: Array<{ at: number; fn: () => void; off: boolean }> = [];
  const deps: UploaderDeps = {
    store,
    transport: () => transport,
    call: server.call,
    bodies: { sign: signBody, record: recordBody, attach: attachBody },
    prepare: {
      photoPieces: async () => ({
        thumb: new Blob([new Uint8Array(30)], { type: 'image/webp' }),
        tile: new Blob([new Uint8Array(80)], { type: 'image/webp' }),
        display: new Blob([new Uint8Array(300)], { type: 'image/webp' }),
      }),
      poster: async () => new Blob([new Uint8Array(200)], { type: 'image/webp' }),
      clipWeb: async () => new Blob([new Uint8Array(500)], { type: 'video/mp4' }),
      faceVectors: async () => ({ vectors: [], subjectCenter: null }),
    },
    now: () => clock,
    random: () => 0.5,
    fullAllowed: () => true,
    online: () => server.st.online,
    setTimer: (fn: () => void, ms: number) => {
      const t = { at: clock + ms, fn, off: false };
      timers.push(t);
      return t;
    },
    clearTimer: (t: unknown) => {
      if (t) (t as { off: boolean }).off = true;
    },
  };
  const u = new PapicUploader(deps);
  u.register({ lane: 'guest', eventId: 'ev-1', ownerTag: null });
  const settle = async () => {
    for (let i = 0; i < 400; i++) {
      clock += 10_000;
      u.wake();
      for (let k = 0; k < 20; k++) await new Promise((r) => setImmediate(r));
      if (u.pending() === 0) return;
    }
  };
  const flush = async () => {
    for (let k = 0; k < 40; k++) await new Promise((r) => setImmediate(r));
  };
  /** Moves the clock and fires every timer that came due — no `wake`, so a failure stays visible. */
  const advance = async (ms: number) => {
    clock += ms;
    for (const t of timers.filter((x) => !x.off && x.at <= clock).sort((a, b) => a.at - b.at)) {
      t.off = true;
      t.fn();
    }
    await flush();
  };
  /** Moves the clock and wakes the loop (a day passing with the page open). */
  const jump = async (ms: number) => {
    clock += ms;
    u.wake();
    await flush();
  };
  return { u, settle, store, flush, advance, jump, now: () => clock };
}

const photo = (n: number): NewShot => ({
  id: CCID(n),
  lane: 'guest',
  eventId: 'ev-1',
  media: 'photo',
  capturedAtMs: 1000 + n,
  primary: new Blob([new Uint8Array(2000)], { type: 'image/jpeg' }),
});
const clip = (n: number): NewShot => ({
  id: CCID(n),
  lane: 'guest',
  eventId: 'ev-1',
  media: 'clip',
  capturedAtMs: 1000 + n,
  durationMs: 8000,
  primary: new Blob([new Uint8Array(1_500_000)], { type: 'video/mp4' }),
  poster: new Blob([new Uint8Array(900)], { type: 'image/jpeg' }),
});

// ── 2 · without the sender, today's path, byte for byte ────────────────────
test('2 · without a background sender the replayer never stages: sign, PUT, record, attach as before', async () => {
  const server = fakeServer();
  const { u, settle } = harness(server.fetchLike, server);
  for (let i = 1; i <= 3; i++) await u.addShot(photo(i));
  await u.addShot(clip(4));
  await settle();
  assert.equal(u.pending(), 0);
  assert.equal(server.st.rowsCreated, 4);
  assert.equal(server.st.ops.filter((o) => o.startsWith('stage')).length, 0, 'never a stage without the sender');
  assert.ok(server.st.ops.some((o) => o.startsWith('sign')));
});

// ── 3 · one job per shot phase ─────────────────────────────────────────────
test('3 · with the sender: each phase is staged once and handed over once, never signed piece by piece', async () => {
  const server = fakeServer();
  const ios = fakeIos(server);
  const { u, settle } = harness({ ...server.fetchLike, phases: ios.sender }, server);
  for (let i = 1; i <= 3; i++) await u.addShot(photo(i));
  await u.addShot(clip(4));
  await settle();
  assert.equal(u.pending(), 0, 'every shot finished');
  assert.equal(server.st.rowsCreated, 4, 'every shot landed once');
  assert.equal(server.st.ops.filter((o) => o.startsWith('sign')).length, 0, 'no per-piece sign');
  const stages = server.st.ops.filter((o) => o.startsWith('stage'));
  assert.equal(new Set(ios.jobs.map((j) => phaseKey(j.clientCaptureId, j.phase))).size, ios.jobs.length, 'one hand-off per phase');
  assert.equal(stages.length, ios.jobs.length, 'one stage per hand-off');
  // A photo has three phases (record · display · full); the clip two (record · full).
  assert.equal(ios.jobs.length, 3 * 3 + 2);
  assert.ok(ios.jobs.filter((j) => j.phase === 'full').every((j) => j.pieces.every((p) => p.tier === 'original' || p.tier === 'clip_raw')));
});

test('4 · a phase iOS already sent is never staged again: the page only settles it', async () => {
  const server = fakeServer();
  const ios = fakeIos(server);
  // iOS sent shot 1's record phase while the page was away (its PUT is in R2; the landed ping recorded it).
  server.st.staged.set(`${CCID(1)}:thumb`, 30);
  server.st.rows.set(CCID(1), new Set(['thumb']));
  server.st.rowsCreated = 1;
  ios.sent.set(phaseKey(CCID(1), 'record'), { sent: true, landed: 'recorded' });
  const { u, settle } = harness({ ...server.fetchLike, phases: ios.sender }, server);
  await u.addShot(photo(1));
  await settle();
  assert.equal(u.pending(), 0);
  assert.equal(server.st.rowsCreated, 1, 'no second row');
  assert.equal(ios.jobs.filter((j) => j.phase === 'record').length, 0, 'the record phase was not handed over again');
  assert.equal(server.st.ops.filter((o) => o === 'stage:record').length, 0, 'nor staged again');
  assert.ok(server.st.ops.includes('record:'), 'the page settles it (idempotent: duplicate)');
});

test('5 · iOS results on the next open are applied, then forgotten', async () => {
  const server = fakeServer();
  const store = memoryStore();
  // A first visit saved the shot and its pieces, then the page went away.
  {
    const first = harness({ ...server.fetchLike }, { ...server, call: async () => ({ httpStatus: 0, body: null }) } as never, store);
    await first.u.addShot(photo(7));
    await first.settle(); // offline: the pieces are made and kept, nothing is sent
  }
  const saved = [...store.shots.values()][0]!;
  assert.ok(saved.prepared && saved.tiers.thumb && !saved.tiers.thumb.uploaded);
  // …and iOS finished its record phase meanwhile.
  server.st.staged.set(`${CCID(7)}:thumb`, 30);
  server.st.rows.set(CCID(7), new Set(['thumb']));
  const ios = fakeIos(server);
  ios.finishedAway.push({ key: phaseKey(CCID(7), 'record'), clientCaptureId: CCID(7), phase: 'record', result: { sent: true, landed: 'recorded' } });
  const { u, settle } = harness({ ...server.fetchLike, phases: ios.sender }, server, store);
  await u.load();
  assert.equal(u.snapshot().shots[0]!.tiers.thumb!.uploaded, true, 'the piece iOS sent is marked sent');
  assert.deepEqual(ios.forgotten, [phaseKey(CCID(7), 'record')]);
  await settle();
  assert.equal(u.pending(), 0);
  assert.equal(ios.jobs.filter((j) => j.phase === 'record').length, 0, 'never sent twice');
});

test('6 · a lane that cannot stage sends the phase the web way, and the shot still lands', async () => {
  const server = fakeServer();
  server.st.stageWorks = false;
  const ios = fakeIos(server);
  const { u, settle } = harness({ ...server.fetchLike, phases: ios.sender }, server);
  await u.addShot(photo(1));
  await u.addShot(clip(2));
  await settle();
  assert.equal(u.pending(), 0);
  assert.equal(server.st.rowsCreated, 2);
  assert.equal(ios.jobs.length, 0, 'nothing handed over');
  assert.ok(server.st.ops.some((o) => o.startsWith('sign')), 'signed and PUT from the page');
});

// ── 4 · no base64 of a whole clip ──────────────────────────────────────────
test('7 · a clip crosses the bridge in chunks, each under the plugin’s ceiling — never one base64 string', async () => {
  const fake = fakeCapacitor('ios');
  const sender = nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: fake.cap, origin: 'https://www.setnayan.com' })!;
  const size = 12_500_000 + 17; // a 12.5 MB clip
  const result = await sender.send({
    clientCaptureId: CCID(1),
    phase: 'full',
    landToken: 'x'.repeat(43),
    holdMs: FULL_PHASE_HOLD_MS,
    pieces: [{ tier: 'clip_raw', url: 'https://r2.example/put', contentType: 'video/mp4', body: new Blob([new Uint8Array(size)]) }],
  });
  assert.deepEqual(result, { sent: true, landed: 'recorded' });
  const begin = fake.calls.find((c) => c.method === 'begin')!;
  assert.equal(begin.options.landUrl, `https://www.setnayan.com${LANDED_PATH}`);
  assert.equal('wifiOnly' in begin.options, false, 'the original carries no Wi-Fi rule: it sends on any connection');
  assert.equal(JSON.stringify(begin.options).includes('data'), false, 'begin carries no bytes');
  const appends = fake.calls.filter((c) => c.method === 'append');
  assert.equal(appends.length, Math.ceil(size / CHUNK_BYTES));
  const nativeMaxBase64 = Math.ceil((1 << 20) / 3) * 4; // SetnayanBackgroundSendPlugin.swift maxChunkBase64Length
  for (const a of appends) assert.ok(String(a.options.data).length <= nativeMaxBase64, 'every chunk fits the plugin');
  assert.ok(Math.max(...appends.map((a) => String(a.options.data).length)) < size, 'no chunk is the whole clip');
  assert.equal(fake.files.get(`${CCID(1)}:full:clip_raw`), size, 'every byte arrived, in order');
  assert.deepEqual(fake.calls.map((c) => c.method).filter((m) => m !== 'append'), ['begin', 'start', 'wait']);
  assert.equal(fake.calls.find((c) => c.method === 'wait')!.options.holdMs, FULL_PHASE_HOLD_MS, 'iOS is told how long to hold');

  // The source agrees: base64 is made only of a slice, and the plugin refuses a chunk over 1 MiB.
  const src = readFileSync(join(WEB, 'lib/papic-upload/native-send.ts'), 'utf8');
  assert.ok(CHUNK_BYTES <= 1 << 20);
  assert.equal((src.match(/btoa\(/g) ?? []).length, 1, 'one base64 encoder');
  assert.match(src, /async function sliceToBase64\(slice: Blob\)/);
  assert.equal((src.match(/sliceToBase64\(/g) ?? []).length, 2, 'defined once, called once');
  assert.match(src, /data: await sliceToBase64\(slice\)/);
  assert.doesNotMatch(src, /readAsDataURL|FileReader/);
  const swift = readFileSync(join(WEB, '..', 'mobile/ios/App/App/SetnayanBackgroundSendPlugin.swift'), 'utf8');
  assert.match(swift, /static let maxChunkBytes = 1 << 20/);
  assert.match(swift, /data64\.utf8\.count <= PapicBackgroundSender\.maxChunkBase64Length/);
});

// ── 5 · iOS still having a phase is not a failure (review 1 of PR 3) ───────
/**
 * iOS, faked with the plugin's HELD answers: a `full` phase stays with iOS — `sending` until `release` (on its way, or
 * no connection at all) — and is delivered (PUT + landed) once it may go. Every hold the page asks for is kept.
 */
function heldIos(server: ReturnType<typeof fakeServer>) {
  const st = { release: false, holds: [] as Array<{ phase: CapturePhase; holdMs: number }>, jobs: [] as PhaseJob[] };
  const holding = new Map<string, PhaseJob>();
  const sent = new Map<string, PhaseResult>();
  const deliver = (key: string) => {
    const job = holding.get(key)!;
    holding.delete(key);
    for (const p of job.pieces) server.r2Put(p.url, p.body);
    sent.set(key, { sent: true, landed: server.landed(job.landToken) });
  };
  const answer = (key: string, phase: CapturePhase, holdMs: number): PhaseResult | null => {
    st.holds.push({ phase, holdMs });
    if (holding.has(key)) {
      if (!st.release) return { sent: false, pending: 'sending' };
      deliver(key);
    }
    return sent.get(key) ?? null;
  };
  const sender: PhaseSender = {
    async handedOver(id, phase, holdMs) {
      return answer(phaseKey(id, phase), phase, holdMs);
    },
    async send(job) {
      st.jobs.push(job);
      const key = phaseKey(job.clientCaptureId, job.phase);
      if (job.phase === 'full') {
        holding.set(key, job);
        return answer(key, job.phase, job.holdMs)!;
      }
      st.holds.push({ phase: job.phase, holdMs: job.holdMs });
      for (const p of job.pieces) server.r2Put(p.url, p.body);
      const result: PhaseResult = { sent: true, landed: server.landed(job.landToken) };
      sent.set(key, result);
      return result;
    },
    async finished() {
      return [];
    },
    async forget() {},
    busy() {},
  };
  return { sender, st };
}

const shotOf = (u: PapicUploader, n: number) => u.snapshot().shots.find((x) => x.id === CCID(n));

test('8 · held wait: an original iOS is still sending is not a failure — no attempt, never offline, asked again later', async () => {
  // The plugin holds `wait` only as long as the page asks, then answers `sending` itself (no waiter left behind).
  const fake = fakeCapacitor('ios', { wait: (o) => (Number(o.holdMs) >= 0 ? { state: 'sending' } : undefined) });
  const native = nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: fake.cap, origin: 'https://www.setnayan.com' })!;
  assert.deepEqual(await native.handedOver(CCID(1), 'full', FULL_PHASE_HOLD_MS), { sent: false, pending: 'sending' });
  assert.equal(fake.calls.at(-1)!.options.holdMs, FULL_PHASE_HOLD_MS);

  const server = fakeServer();
  const ios = heldIos(server);
  const h = harness({ ...server.fetchLike, phases: ios.sender }, server);
  await h.u.addShot(photo(1));
  await h.settle();
  // record + display landed; the original is with iOS.
  assert.equal(server.st.rowsCreated, 1);
  assert.equal(h.u.pending(), 1, 'only the original is left');
  assert.equal(ios.st.jobs.filter((j) => j.phase === 'full').length, 1, 'handed over once');
  await h.advance(1);
  const s = shotOf(h.u, 1)!;
  assert.equal(h.u.snapshot().online, true, 'never offline while iOS sends');
  assert.equal(s.attempts, 0, 'not an attempt');
  assert.ok(s.nextAttemptAtMs > h.now() && s.nextAttemptAtMs <= h.now() + HANDED_RECHECK_MS, 'asked again later');
  // The page's hold for each phase: the original only FULL_PHASE_HOLD_MS; the others their whole PUT budget.
  for (const x of ios.st.holds) {
    if (x.phase === 'full') assert.equal(x.holdMs, FULL_PHASE_HOLD_MS);
    else assert.ok(x.holdMs >= putTimeoutMs(1), `${x.phase} holds its PUT budget`);
  }
  ios.st.release = true;
  await h.settle();
  assert.equal(h.u.pending(), 0, 'the original lands when iOS finishes');
  assert.equal(server.st.ops.filter((o) => o === 'stage:full').length, 1, 'never staged twice');
});

test('9 · mobile data too: an original sends on any connection — no Wi-Fi hold on the page, the hand-off or iOS', async () => {
  // With no connection at all iOS holds the original; a new shot's web copy never waits on it, and nothing reads offline.
  const server = fakeServer();
  const ios = heldIos(server);
  const h = harness({ ...server.fetchLike, phases: ios.sender }, server);
  await h.u.addShot(photo(1));
  await h.settle();
  assert.equal(h.u.pending(), 1, 'shot 1 waits only for its original');
  assert.equal(ios.st.jobs.filter((j) => j.phase === 'full').length, 1, 'the original was handed to iOS at once');
  await h.u.addShot(photo(2));
  for (let i = 0; i < 20 && !server.st.rows.get(CCID(2))?.has('display'); i++) await h.advance(10_000);
  assert.ok(server.st.rows.get(CCID(2))?.has('display'), 'shot 2’s web copy landed while shot 1’s original is with iOS');
  const s1 = shotOf(h.u, 1)!;
  assert.equal(h.u.snapshot().online, true, 'an original with iOS is not offline');
  assert.equal(s1.attempts, 0, 'not an attempt');
  assert.ok(s1.nextAttemptAtMs > h.now() && s1.nextAttemptAtMs <= h.now() + HANDED_RECHECK_MS, 'asked again on the hand-off beat');
  assert.ok(
    ios.st.holds.filter((x) => x.phase === 'full').every((x) => x.holdMs === FULL_PHASE_HOLD_MS),
    'an original never holds a slot past FULL_PHASE_HOLD_MS',
  );
  ios.st.release = true;
  await h.settle();
  assert.equal(h.u.pending(), 0, 'both originals land once iOS can send');
  assert.equal(server.st.ops.filter((o) => o === 'stage:full').length, 2, 'each original staged once');

  // No Wi-Fi rule anywhere on the app's path.
  const read = (f: string) => readFileSync(join(WEB, f), 'utf8');
  const browser = read('lib/papic-upload/browser.ts');
  const gate = browser.slice(browser.indexOf('function fullAllowed(): boolean {'));
  assert.match(gate.split('\n')[1]!, /^\s*if \(hasBackgroundSend\(navigator\.userAgent\)\) return true;/, 'the iPhone app sends originals on any connection');
  for (const f of ['lib/papic-upload/native-send.ts', 'lib/papic-upload/transport.ts', 'lib/papic-upload/replayer.ts']) {
    assert.doesNotMatch(read(f), /wifiOnly|waiting_wifi|WIFI_RECHECK/, `${f} has no Wi-Fi hold`);
  }
  const swift = readFileSync(join(WEB, '..', 'mobile/ios/App/App/SetnayanBackgroundSendPlugin.swift'), 'utf8');
  assert.match(swift, /config\.allowsCellularAccess = true/, 'the session sends on mobile data');
  assert.doesNotMatch(swift, /allowsCellularAccess = (?!true\b)/, 'never a Wi-Fi-only session');
  assert.doesNotMatch(swift, /allows(Expensive|Constrained)NetworkAccess = false/, 'mobile data is not refused another way');
  assert.doesNotMatch(swift, /isDiscretionary = true/, 'iOS is never told it may wait for Wi-Fi and power');
  assert.equal((swift.match(/URLSessionConfiguration\.background\(/g) ?? []).length, 1, 'one session');
  assert.doesNotMatch(swift, /NWPathMonitor|waiting_wifi|wifiOnly|wifiSessionId/);
});

test('10 · a begin iOS refuses as already_sending asks iOS for that phase instead — never a second copy', async () => {
  const refused = Object.assign(new Error(ALREADY_SENDING), { code: undefined });
  const fake = fakeCapacitor('ios', {
    begin: () => Promise.reject(refused),
    wait: () => ({ state: 'sent', landed: 'recorded' }),
  });
  const native = nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: fake.cap, origin: 'https://www.setnayan.com' })!;
  const result = await native.send({
    clientCaptureId: CCID(3),
    phase: 'record',
    landToken: 'x'.repeat(43),
    holdMs: 1000,
    pieces: [{ tier: 'thumb', url: 'https://r2.example/put', contentType: 'image/webp', body: new Blob([new Uint8Array(30)]) }],
  });
  assert.deepEqual(result, { sent: true, landed: 'recorded' });
  assert.deepEqual(fake.calls.map((c) => c.method), ['begin', 'wait'], 'no bytes copied, nothing started again');
  // An earlier copy still being written: it is still with the app — wait for it, never a second writer.
  const writing = fakeCapacitor('ios', { begin: () => Promise.reject(new Error(ALREADY_WRITING)) });
  const nativeWriting = nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: writing.cap, origin: 'https://www.setnayan.com' })!;
  assert.deepEqual(
    await nativeWriting.send({ clientCaptureId: CCID(5), phase: 'full', landToken: 'x'.repeat(43), holdMs: 1000, pieces: [] }),
    { sent: false, pending: 'sending' },
  );
  assert.deepEqual(writing.calls.map((c) => c.method), ['begin'], 'nothing appended under the live writer');
  // Any other refusal is the phone saying no — never swallowed as sent, never thrown as a network failure.
  const other = fakeCapacitor('ios', { begin: () => Promise.reject(new Error('no_space')) });
  const nativeOther = nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: other.cap, origin: 'https://www.setnayan.com' })!;
  assert.deepEqual(
    await nativeOther.send({ clientCaptureId: CCID(4), phase: 'record', landToken: 'x'.repeat(43), holdMs: 1000, pieces: [] }),
    { sent: false, refused: 'no_space' },
  );
});

test('11 · give-up: a bridge that never answers is a network failure, and the next try asks iOS before staging', async () => {
  const server = fakeServer();
  const ios = fakeIos(server);
  let hang = true;
  let asked = 0;
  const sender: PhaseSender = {
    ...ios.sender,
    handedOver(id, phase, holdMs) {
      asked += 1;
      return hang ? new Promise(() => {}) : ios.sender.handedOver(id, phase, holdMs);
    },
  };
  const h = harness({ ...server.fetchLike, phases: sender }, server);
  await h.u.addShot(photo(1));
  for (let i = 0; i < 30 && asked === 0; i++) await h.advance(10_000);
  assert.equal(asked, 1, 'iOS was asked first');
  assert.equal(server.st.ops.filter((o) => o.startsWith('stage')).length, 0, 'nothing staged while iOS has not answered');
  await h.advance(putTimeoutMs(30) + PHASE_HANDOFF_EXTRA_MS);
  const s = shotOf(h.u, 1)!;
  assert.equal(s.lastError, 'put_timeout');
  assert.equal(s.attempts, 1);
  assert.equal(h.u.snapshot().online, false, 'a bridge that never answers reads as a network failure');
  hang = false;
  await h.settle();
  assert.equal(h.u.pending(), 0);
  assert.equal(server.st.rowsCreated, 1, 'landed once');
  assert.ok(asked >= 2, 'the next try asked iOS again before staging');

  // iOS's side of the same promise: every held `wait` is ended by the plugin itself, so a page that gave up leaves no
  // waiter behind, and the page's give-up always comes after the plugin's own answer.
  const swift = readFileSync(join(WEB, '..', 'mobile/ios/App/App/SetnayanBackgroundSendPlugin.swift'), 'utf8');
  const wait = swift.slice(swift.indexOf('func wait(key: String, holdMs: Double'), swift.indexOf('func results(answer:'));
  assert.match(wait, /queue\.asyncAfter\(deadline: \.now\(\) \+ holdMs \/ 1000\)/, 'the plugin ends its own hold');
  assert.match(wait, /list\.remove\(at: i\)/, 'and removes exactly that waiter');
  assert.match(swift, /static let maxHoldMs: Double = 10 \* 60 \* 1000/);
  assert.ok(PHASE_HANDOFF_EXTRA_MS > 0, 'the page gives up only after the plugin’s hold');
});

test('12 · iOS ends what it never hears about, logs a lost ledger, and calls its event handler in Apple’s order', () => {
  const swift = readFileSync(join(WEB, '..', 'mobile/ios/App/App/SetnayanBackgroundSendPlugin.swift'), 'utf8');
  // A PUT URL lives as long on both sides; a task is given up when its URL dies.
  const life = /static let putUrlLife: TimeInterval = (\d+) \* (\d+) \* (\d+)/.exec(swift);
  assert.ok(life, 'putUrlLife is written as hours × minutes × seconds');
  assert.equal(Number(life[1]) * Number(life[2]) * Number(life[3]), APP_BACKGROUND_PUT_TTL_SECONDS, 'the same URL life as stage');
  assert.match(swift, /config\.timeoutIntervalForResource = Self\.putUrlLife/);
  // A job stuck in sending / landing ends by age, so `begin` never answers already_sending for ever.
  assert.match(swift, /static let staleAfter: TimeInterval = putUrlLife \+ 60 \* 60/);
  assert.match(swift, /job\.state == "sending" \|\| job\.state == "landing", now - job\.createdAt > Self\.staleAfter/);
  const begin = swift.slice(swift.indexOf('func begin(key: String'), swift.indexOf('func append(key: String'));
  assert.ok(begin.indexOf('prune()') >= 0 && begin.indexOf('prune()') < begin.indexOf('"already_sending"'), 'begin ends stale jobs first');
  // A ledger that cannot be written is said.
  const save = swift.slice(swift.indexOf('private func save()'), swift.indexOf('private func prune()'));
  assert.doesNotMatch(save, /try\?/);
  assert.match(save, /NSLog\(/);
  assert.doesNotMatch(save, /landToken/, 'never logs a token');
  // Apple's order: the handler is stored before the session is touched; events that finished first are not lost.
  const events = swift.slice(swift.indexOf('func handleEvents(identifier: String'), swift.indexOf('private func callEventHandler('));
  assert.ok(events.indexOf('eventHandlers[identifier] = completion') < events.indexOf('queue.async'), 'stored synchronously, first');
  assert.ok(events.indexOf('eventHandlers[identifier] = completion') < events.indexOf('session(identifier)'));
  assert.match(events, /finishedBeforeHandler\.remove\(identifier\)/);
  // The landed ping's background task is ended synchronously, inside iOS's expiration handler.
  const hold = swift.slice(swift.indexOf('final class BackgroundHold'));
  assert.match(hold, /beginBackgroundTask\(withName: name\) \{ self\.end\(\) \}/);
  assert.doesNotMatch(hold, /async/);
  assert.match(swift, /let hold = BackgroundHold\(name: "papic-landed"\)/);
});

test('13 · a week-old original never reads as a lost photo — only the full-quality original was not sent', async () => {
  // Shot 1: its photo landed (record + web copy); only the original is still with iOS. Shot 2: nothing landed.
  const server = fakeServer();
  const ios = heldIos(server);
  const h = harness({ ...server.fetchLike, phases: ios.sender }, server);
  await h.u.addShot(photo(1));
  await h.settle();
  assert.equal(h.u.pending(), 1, 'only shot 1’s original is left');
  await h.jump(SHOT_TTL_MS + 1);
  assert.equal(h.u.pending(), 0, 'a week later the shot leaves the phone');
  const chip = h.u.snapshot().chip;
  assert.deepEqual(chip, { kind: 'refused', count: 1, reason: ORIGINAL_EXPIRED });
  assert.equal(chipLabel(chip), 'Full quality not sent · 1', 'never “Couldn’t save”');
  assert.equal(server.st.rowsCreated, 1, 'the photo itself is at the event');

  // A shot that never reached the event still says it could not be saved.
  const server2 = fakeServer();
  server2.st.online = false;
  const h2 = harness({ ...server2.fetchLike, phases: heldIos(server2).sender }, server2);
  await h2.u.addShot(photo(2));
  await h2.flush();
  await h2.jump(SHOT_TTL_MS + 1);
  assert.equal(h2.u.snapshot().chip.kind, 'refused');
  assert.equal((h2.u.snapshot().chip as { reason: string }).reason, 'expired');

  // A lost photo outranks a lost original when both happen.
  assert.equal(worseRefusal(ORIGINAL_EXPIRED, 'expired'), 'expired');
  assert.equal(worseRefusal('expired', ORIGINAL_EXPIRED), 'expired');
  assert.equal(worseRefusal(null, ORIGINAL_EXPIRED), ORIGINAL_EXPIRED);

  // The words: saved at the event, and nothing that says the photo is gone.
  const chipSrc = readFileSync(join(WEB, 'app/papic/_components/upload-chip.tsx'), 'utf8');
  const words = /case ORIGINAL_EXPIRED:\s*return '([^']+)'/.exec(chipSrc);
  assert.ok(words, 'the chip explains an original that was not sent');
  assert.match(words[1]!, /saved at the event/);
  assert.match(words[1]!, /full-quality original/);
  assert.doesNotMatch(chipSrc, /without signal/, 'the reason is not guessed');
});

test('14 · a phone that refuses the hand-off still sends: that phase goes the web’s way at once, record first', async () => {
  // Out of space: the very first `begin` is refused. The record still lands — through the web — and nothing reads offline.
  const server = fakeServer();
  const full = fakeCapacitor('ios', { begin: () => Promise.reject(new Error('no_space')) });
  const native = nativePhaseSender({ userAgent: IOS_UA_WITH, capacitor: full.cap, origin: 'https://www.setnayan.com' })!;
  const h = harness({ ...server.fetchLike, phases: native }, server);
  await h.u.addShot(photo(1));
  for (let i = 0; i < 20 && !server.st.rows.has(CCID(1)); i++) await h.advance(10_000);
  assert.equal(server.st.rowsCreated, 1, 'a disk-full begin still lands the record, via the web');
  assert.ok(server.st.ops.includes('sign:thumb'), 'the record went the web’s way (sign + PUT)');
  assert.equal(h.u.snapshot().online, true, 'the phone saying no is not offline');
  assert.equal(shotOf(h.u, 1)?.attempts ?? 0, 0, 'not an attempt');
  await h.settle();
  await h.u.addShot(photo(2));
  await h.settle();
  assert.equal(h.u.pending(), 0, 'every phase of both shots landed');
  assert.equal(full.calls.filter((c) => c.method === 'begin').length, 1, 'out of space: nothing handed over again this visit');

  // A refusal about ONE shot (a bad chunk, a job the app lost) sends that shot the web's way; the next is handed over.
  const server2 = fakeServer();
  const ios2 = fakeIos(server2);
  let sends = 0;
  const sender2: PhaseSender = {
    ...ios2.sender,
    async send(job) {
      return ++sends === 1 ? { sent: false, refused: 'bad_request' } : ios2.sender.send(job);
    },
  };
  const h2 = harness({ ...server2.fetchLike, phases: sender2 }, server2);
  await h2.u.addShot(photo(3));
  await h2.settle();
  await h2.u.addShot(photo(4));
  await h2.settle();
  assert.equal(h2.u.pending(), 0);
  assert.equal(server2.st.rowsCreated, 2);
  assert.ok(ios2.jobs.some((j) => j.clientCaptureId === CCID(4)), 'shot 4 is still handed over');
  assert.ok(!ios2.jobs.some((j) => j.clientCaptureId === CCID(3)), 'shot 3 went the web’s way for the rest of the visit');
});

test('15 · a large original’s copy across the bridge has a budget that grows with its size', async () => {
  // The copy takes 45 s — past the old fixed budget (2 s hold + 30 s) — and must not be given up and staged again.
  const server = fakeServer();
  const ios = fakeIos(server);
  let release: (() => void) | null = null;
  const sender: PhaseSender = {
    ...ios.sender,
    send(job) {
      if (job.phase !== 'full') return ios.sender.send(job);
      return new Promise((resolve) => {
        release = () => void ios.sender.send(job).then(resolve);
      });
    },
  };
  const h = harness({ ...server.fetchLike, phases: sender }, server);
  await h.u.addShot(photo(1));
  for (let i = 0; i < 40 && !release; i++) await h.advance(5_000);
  assert.ok(release, 'the original is being copied');
  await h.advance(45_000);
  const s = shotOf(h.u, 1)!;
  assert.equal(s.attempts, 0, 'a slow copy is not given up');
  assert.equal(h.u.snapshot().online, true);
  release!();
  await h.flush();
  await h.settle();
  assert.equal(h.u.pending(), 0);
  assert.equal(server.st.ops.filter((o) => o === 'stage:full').length, 1, 'staged once, never looped');
});

test('16 · iOS never drops a live writer, ignores late answers, keeps no URL past a job, and never loses a ledger silently', () => {
  const swift = readFileSync(join(WEB, '..', 'mobile/ios/App/App/SetnayanBackgroundSendPlugin.swift'), 'utf8');
  const fn = (from: string, to: string) => swift.slice(swift.indexOf(from), swift.indexOf(to));
  // already_writing: refused while the writer took a chunk recently; checked before the old job is dropped.
  const begin = fn('func begin(key: String', 'func append(key: String');
  assert.match(begin, /existing\.state == "writing",\s*Date\(\)\.timeIntervalSince1970 - \(existing\.lastWriteAt \?\? existing\.createdAt\) < Self\.writerQuietAfter/);
  assert.ok(begin.indexOf('"already_writing"') > 0 && begin.indexOf('"already_writing"') < begin.indexOf('drop(key)'), 'checked before the drop');
  assert.match(fn('func append(key: String', 'func start(key: String'), /jobs\[key\]\?\.lastWriteAt = Date\(\)\.timeIntervalSince1970/);
  // Every task carries its job's generation; a late or ended answer is ignored.
  assert.match(swift, /task\.taskDescription = "\\\(key\)\|\\\(u\.tier\)\|\\\(Self\.generation\(job\)\)"/);
  assert.match(swift, /task\.taskDescription = "\\\(key\)\|landed\|\\\(gen\)"/);
  const done = fn('didCompleteWithError error: Error?)', 'func urlSessionDidFinishEvents(');
  assert.match(done, /parts\.count == 3/);
  assert.match(done, /Self\.generation\(job\) == gen, job\.state == "sending"/);
  const landed = fn('private func landed(_ key: String, gen: String', '// MARK: URLSession delegate');
  assert.match(landed, /Self\.generation\(job\) == gen, job\.state == "sending" \|\| job\.state == "landing"/);
  // No presigned URL outlives its job in the ledger.
  assert.match(fn('private func finish(_ key: String)', 'private lazy var pingSession'), /for i in job\.uploads\.indices \{ job\.uploads\[i\]\.url = "" \}/);
  // An unreadable ledger is set aside and said, never silently replaced by an empty one.
  const load = fn('private func loadIfNeeded()', 'private func save()');
  assert.doesNotMatch(load, /try\? JSONDecoder/);
  assert.match(load, /moveItem\(at: ledgerURL, to: aside\)/);
  assert.match(load, /NSLog\(/);
  assert.doesNotMatch(load, /landToken/, 'never logs a token');
});
