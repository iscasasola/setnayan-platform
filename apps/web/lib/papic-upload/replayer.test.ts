/**
 * The save-first replayer, driven end to end against a fake server and a fake
 * R2 — the whole loop the browser runs, without a browser.
 *
 * Owner 2026-10-23: "each phone can shoot continuously while uploading online
 * works on the background". Proven here:
 *   • ten photos and two clips taken OFFLINE are all kept on the phone;
 *   • on reconnect every one lands — once (no duplicate row, no double spend),
 *     even when the answer to a record is lost and the record is replayed;
 *   • every thumbnail goes up before any display copy, every display copy
 *     before any original;
 *   • a shot refused for credits stays on the phone, visibly, and lands after
 *     a top-up; a shot refused for good is dropped and counted;
 *   • the chip never says "All saved" while anything waits.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PapicUploader, type UploaderDeps, type NewShot } from './replayer';
import { chipLabel, type QueuedShot } from './schedule';
import type { LocalPiece } from './store';
import type { CaptureLane, CaptureTier } from './tiers';
import { recordBody, signBody, attachBody } from './lanes';

const CCID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function memoryStore() {
  const shots = new Map<string, QueuedShot>();
  const blobs = new Map<string, Blob>();
  return {
    shots,
    blobs,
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

/** A server with the capture routes' rules, and an R2 that records every PUT. */
function fakeServer() {
  const st = {
    online: false,
    credits: Infinity as number,
    closed: false,
    blocked: false,
    terms: false,
    ownerTag: null as string | null,
    ownerTagsRecorded: [] as Array<unknown>,
    staged: new Map<string, number>(), // `${ccid}:${tier}` → size
    rows: new Map<string, { tiers: Set<CaptureTier> }>(),
    recordCalls: 0,
    rowsCreated: 0,
    putLog: [] as string[], // tiers in PUT order
    loseNextRecordAnswer: new Set<string>(),
  };
  const call = async (_lane: CaptureLane, body: Record<string, unknown>) => {
    if (!st.online) return { httpStatus: 0, body: null };
    const id = String(body.client_capture_id);
    const row = st.rows.get(id);
    if (body.op === 'sign') {
      const tier = body.tier as CaptureTier;
      if (st.ownerTag && body.owner_tag && body.owner_tag !== st.ownerTag) return { httpStatus: 409, body: { error: 'other_owner' } };
      if (!row && st.blocked) return { httpStatus: 403, body: { status: 'blocked' } };
      if (!row && st.terms) return { httpStatus: 403, body: { status: 'terms_required' } };
      if (!row && st.closed) return { httpStatus: 403, body: { error: 'guest_capture_closed' } };
      if (!row && st.credits <= 0) return { httpStatus: 409, body: { status: 'camera_points_exhausted' } };
      if (row && (tier === 'thumb' || tier === 'poster' || tier === 'clip_web')) {
        return { httpStatus: 200, body: { status: 'ok', already: true } };
      }
      return { httpStatus: 200, body: { status: 'ok', uploadUrl: `r2://${id}:${tier}:${body.size_bytes}` } };
    }
    if (body.op === 'record') {
      st.recordCalls += 1;
      if (row) return { httpStatus: 200, body: { status: 'ok', duplicate: true, captureId: `cap-${id}`, wantFull: true } };
      const first = body.media_type === 'clip' ? ['poster'] : ['thumb'];
      const missing = first.filter((t) => !st.staged.has(`${id}:${t}`));
      if (missing.length) return { httpStatus: 409, body: { error: 'object_missing', missing } };
      if (st.credits <= 0) return { httpStatus: 409, body: { status: 'camera_points_exhausted' } };
      st.ownerTagsRecorded.push(body.owner_tag);
      st.credits -= 1;
      st.rows.set(id, { tiers: new Set(first as CaptureTier[]) });
      st.rowsCreated += 1;
      if (st.loseNextRecordAnswer.delete(id)) return { httpStatus: 0, body: null }; // landed, answer lost
      return { httpStatus: 200, body: { status: 'ok', captureId: `cap-${id}`, wantFull: true, remaining: st.credits } };
    }
    if (body.op === 'attach') {
      if (!row) return { httpStatus: 409, body: { error: 'not_recorded_yet' } };
      for (const t of body.tiers as CaptureTier[]) {
        if (!st.staged.has(`${id}:${t}`)) return { httpStatus: 409, body: { error: 'object_missing', missing: [t] } };
        row.tiers.add(t);
      }
      return { httpStatus: 200, body: { status: 'ok' } };
    }
    return { httpStatus: 400, body: { error: 'bad_request' } };
  };
  const transport = {
    name: 'fake',
    async put(req: { url: string; body: Blob }) {
      if (!st.online) return { ok: false as const, status: null };
      const [id, tier, size] = req.url.replace('r2://', '').split(':');
      assert.equal(Number(size), req.body.size, 'the PUT carries exactly the signed size');
      st.staged.set(`${id}:${tier}`, req.body.size);
      st.putLog.push(tier!);
      return { ok: true as const };
    },
  };
  return { st, call, transport };
}

function harness(
  prepareOverride: Partial<UploaderDeps['prepare']> = {},
  opts: {
    camera?: boolean;
    timers?: boolean;
    store?: ReturnType<typeof memoryStore>;
    sees?: (body: Record<string, unknown>) => void;
  } = {},
) {
  const store = opts.store ?? memoryStore();
  const server = fakeServer();
  let clock = 1_000_000;
  // Fake timers (opt-in): a timer fires once the fake clock passes it (`runTimers`). Off, a timer never fires.
  const timers: Array<{ at: number; fn: () => void }> = [];
  const deps: UploaderDeps = {
    store,
    transport: () => server.transport,
    call: (lane, body) => {
      opts.sees?.(body);
      return server.call(lane, body);
    },
    bodies: { sign: signBody, record: recordBody, attach: attachBody },
    prepare: {
      photoPieces: async (o) => ({
        thumb: new Blob([new Uint8Array(30)], { type: 'image/webp' }),
        tile: new Blob([new Uint8Array(80)], { type: 'image/webp' }),
        display: new Blob([new Uint8Array(300)], { type: 'image/webp' }),
        ...(o.size === 0 ? {} : {}),
      }),
      poster: async () => new Blob([new Uint8Array(200)], { type: 'image/webp' }),
      clipWeb: async () => new Blob([new Uint8Array(500)], { type: 'video/mp4' }),
      faceVectors: async () => ({ vectors: [], subjectCenter: null }),
      ...prepareOverride,
    },
    now: () => clock,
    random: () => 0.5,
    fullAllowed: () => true,
    online: () => server.st.online,
    setTimer: opts.timers
      ? (fn: () => void, ms: number) => {
          const t = { at: clock + ms, fn };
          timers.push(t);
          return t;
        }
      : () => null,
    clearTimer: opts.timers
      ? (t: unknown) => {
          const i = timers.indexOf(t as (typeof timers)[number]);
          if (i >= 0) timers.splice(i, 1);
        }
      : () => {},
  };
  const u = new PapicUploader(deps);
  // The guest camera for ev-1 is open on this page (or, `camera: false`, only the Event Hub's sender).
  u.register({ lane: 'guest', eventId: 'ev-1', ownerTag: null, ...(opts.camera === false ? { camera: false } : {}) });
  const runTimers = async () => {
    for (const t of timers.filter((x) => x.at <= clock)) {
      timers.splice(timers.indexOf(t), 1);
      t.fn();
    }
    for (let k = 0; k < 20; k++) await new Promise((r) => setImmediate(r));
  };
  const settle = async (rounds = 400) => {
    for (let i = 0; i < rounds; i++) {
      clock += 10_000;
      u.wake();
      for (let k = 0; k < 20; k++) await new Promise((r) => setImmediate(r));
      if (u.pending() === 0) return;
    }
  };
  return { u, store, server, settle, runTimers, tick: () => clock, advance: (ms: number) => { clock += ms; } };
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
  // ≥ 6 MB, the size the old route could never take.
  primary: new Blob([new Uint8Array(6_500_000)], { type: 'video/mp4' }),
  poster: new Blob([new Uint8Array(900)], { type: 'image/jpeg' }),
});

// ── a line that comes back (28 Dec 2026) ────────────────────────────────────

test('📶 when the line is back the waiting shots go one after another, not at the end of their long pauses', async () => {
  const { u, server, advance, runTimers } = harness({}, { timers: true });
  server.st.online = true;
  for (let i = 1; i <= 8; i++) await u.addShot(photo(i));
  // Every shot is prepared and has failed the line many times: minutes to wait, except the first, whose turn comes now.
  for (let k = 0; k < 10; k++) { advance(3_000); await runTimers(); }
  const shots = (u as unknown as { shots: Map<string, QueuedShot> }).shots;
  assert.equal(shots.size, 0, 'a good line sends all of them (positive control)');
  server.st.online = false;
  for (let i = 11; i <= 18; i++) await u.addShot(photo(i));
  for (let k = 0; k < 10; k++) { advance(3_000); await runTimers(); }
  assert.equal(shots.size, 8);
  for (const s of shots.values()) Object.assign(s, { attempts: 9, lastError: 'network', nextAttemptAtMs: Number.MAX_SAFE_INTEGER });
  const stays = shots.get(CCID(18))!;
  Object.assign(stays, { lastError: 'record_failed' });
  server.st.online = true;
  shots.get(CCID(11))!.nextAttemptAtMs = 0;
  u.kick();
  // No clock moves here: whatever goes, goes because another shot landed.
  for (let k = 0; k < 40; k++) await runTimers();
  const landed = [...shots.values()].filter((s) => s.settled.display).map((s) => s.id);
  assert.deepEqual(landed, [11, 12, 13, 14, 15, 16, 17].map(CCID));
  assert.equal(stays.settled.record, undefined, 'a server fault keeps its own pause');
  assert.equal(u.snapshot().chip.kind, 'sending');
  advance(21_000);
  assert.equal(u.snapshot().chip.kind, 'stuck');
});

test('📶 the line comes back: what failed before does not turn the count red, but twenty seconds of nothing does, however often it comes and goes', async () => {
  const { u, server, advance } = harness();
  server.st.online = false;
  for (let i = 1; i <= 3; i++) await u.addShot(photo(i));
  const inner = u as unknown as { shots: Map<string, QueuedShot>; netFailedAt: number; notify(): void; landedAtMs: number };
  const failed = () => { for (const s of inner.shots.values()) Object.assign(s, { prepared: true, attempts: 5, lastError: 'network', nextAttemptAtMs: 0 }); };
  const down = () => { inner.netFailedAt = 1; inner.notify(); failed(); };
  const back = () => { server.st.online = true; inner.netFailedAt = 0; inner.notify(); };
  down();
  advance(600_000);
  assert.equal(u.snapshot().chip.kind, 'offline');
  back();
  assert.equal(u.snapshot().chip.kind, 'sending');
  // A line that answers and still lets nothing through gets that wait once.
  advance(15_000); down(); advance(6_000); back();
  assert.equal(u.snapshot().chip.kind, 'stuck');
  // Something landed since: the next return is new again.
  inner.landedAtMs = (inner as unknown as { lineBackAtMs: number }).lineBackAtMs;
  advance(60_000);
  down(); back();
  assert.equal(u.snapshot().chip.kind, 'sending');
  // The server's own fault is not the line's.
  for (const s of inner.shots.values()) s.lastError = 'record_failed';
  assert.equal(u.snapshot().chip.kind, 'stuck');
});

test('offline: 10 photos + 2 clips are all kept on the phone, and the shutter never waits on the network', async () => {
  const { u, store, server } = harness();
  server.st.online = false;
  for (let i = 1; i <= 10; i++) await u.addShot(photo(i));
  await u.addShot(clip(11));
  await u.addShot(clip(12));
  for (let k = 0; k < 50; k++) await new Promise((r) => setImmediate(r));
  assert.equal(u.pending(), 12);
  assert.equal(store.shots.size, 12, 'every shot is in IndexedDB');
  assert.equal(server.st.rowsCreated, 0);
  assert.equal(chipLabel(u.snapshot().chip), 'Offline · 12 waiting');
});

test('reconnect: every shot lands exactly once — even when a record answer is lost', async () => {
  const { u, store, server, settle } = harness();
  for (let i = 1; i <= 10; i++) await u.addShot(photo(i));
  await u.addShot(clip(11));
  await u.addShot(clip(12));
  server.st.loseNextRecordAnswer.add(CCID(3));
  server.st.loseNextRecordAnswer.add(CCID(11));
  server.st.online = true;
  await settle();
  assert.equal(u.pending(), 0, 'nothing left waiting');
  assert.equal(server.st.rowsCreated, 12, 'twelve shots, twelve rows');
  assert.equal(server.st.rows.size, 12, 'no duplicate row');
  assert.ok(server.st.recordCalls >= 14, 'the two lost answers were replayed');
  assert.equal(store.shots.size, 0, 'the phone keeps nothing it has sent');
  assert.equal(store.blobs.size, 0, 'no bytes left behind');
  for (let i = 1; i <= 10; i++) {
    const t = server.st.rows.get(CCID(i))!.tiers;
    assert.ok(t.has('thumb') && t.has('display') && t.has('tile') && t.has('original'), `photo ${i} complete`);
  }
  assert.equal(chipLabel(u.snapshot().chip), 'All saved');
});

test('order: every first piece before any display copy, every display copy before any original', async () => {
  const { u, server, settle } = harness();
  for (let i = 1; i <= 6; i++) await u.addShot(photo(i));
  server.st.online = true;
  await settle();
  const log = server.st.putLog;
  const lastThumb = log.lastIndexOf('thumb');
  const firstDisplay = Math.min(log.indexOf('display'), log.indexOf('tile'));
  const lastDisplay = Math.max(log.lastIndexOf('display'), log.lastIndexOf('tile'));
  const firstOriginal = log.indexOf('original');
  assert.ok(lastThumb < firstDisplay, `a display copy went before a thumbnail: ${log.join(',')}`);
  assert.ok(lastDisplay < firstOriginal, `an original went before a display copy: ${log.join(',')}`);
});

test('credits: a refused shot stays on the phone, says so, and lands after a top-up', async () => {
  const { u, server, settle } = harness();
  server.st.online = true;
  server.st.credits = 2;
  for (let i = 1; i <= 4; i++) await u.addShot(photo(i));
  await settle(30);
  assert.equal(server.st.rowsCreated, 2);
  assert.equal(u.pending(), 2, 'the two over the limit are kept');
  assert.equal(chipLabel(u.snapshot().chip), 'Credits ran out · 2 not sent');
  server.st.credits = 10; // the host topped up
  await settle();
  assert.equal(server.st.rowsCreated, 4);
  assert.equal(u.pending(), 0);
});

test('🔒 a closed window KEEPS the shot on the phone — it is never erased, and lands when the window allows', async () => {
  const { u, server, settle, store, advance } = harness();
  server.st.online = true;
  server.st.closed = true;
  await u.addShot(photo(1));
  await settle(10);
  assert.equal(u.pending(), 1, 'the shot is still on the phone');
  assert.equal(store.shots.size, 1, 'and still in IndexedDB');
  assert.equal(server.st.rowsCreated, 0);
  assert.equal(chipLabel(u.snapshot().chip), 'Not sent · 1 kept on this phone');
  // Ten days later: never aged out while kept (the queue TTL is 7 days).
  advance(10 * 24 * 60 * 60 * 1000);
  await settle(1);
  assert.equal(u.pending(), 1, 'a kept shot is never aged out');
  server.st.closed = false; // the host reopened (or the server judged the shutter in-window)
  await settle();
  assert.equal(server.st.rowsCreated, 1);
  assert.equal(u.pending(), 0);
});

test('only BLOCKED drops a shot — and the drop is counted, never shown as saved', async () => {
  const { u, server, settle } = harness();
  server.st.online = true;
  server.st.blocked = true;
  await u.addShot(photo(1));
  await settle(10);
  assert.equal(u.pending(), 0);
  assert.equal(server.st.rowsCreated, 0);
  assert.equal(chipLabel(u.snapshot().chip), 'Couldn’t save 1');
});

test('📣 a photo that leaves the phone without reaching the event is told, with its reason — and nothing else is', async () => {
  const told: string[] = [];
  const listen = (u: PapicUploader) => {
    (u as unknown as { deps: UploaderDeps }).deps.outcomes = { note: () => {}, read: () => null, lost: (s, code) => void told.push(`${s.media}:${code}`) };
  };
  // A week without an answer.
  const week = harness();
  listen(week.u);
  await week.u.addShot(clip(1));
  week.advance(7 * 24 * 60 * 60 * 1000 - 60_000);
  await week.settle(1);
  assert.deepEqual([week.u.pending(), told], [1, []], 'gone before its seven days');
  week.advance(120_000);
  await week.settle(1);
  assert.deepEqual([week.u.pending(), told], [0, ['clip:expired']]);
  // The event takes nothing more from this guest.
  const shut = harness();
  listen(shut.u);
  shut.server.st.online = true;
  shut.server.st.blocked = true;
  await shut.u.addShot(photo(1));
  await shut.settle(10);
  assert.deepEqual(told, ['clip:expired', 'photo:blocked']);
  // One that lands is not lost.
  const fine = harness();
  listen(fine.u);
  fine.server.st.online = true;
  await fine.u.addShot(photo(1));
  await fine.settle();
  assert.deepEqual([fine.server.st.rowsCreated, told.length], [1, 2]);
});

test('🗑 Remove takes only shots the event refused, of the person this page speaks for — from the phone too', async () => {
  const { u, server, settle, store } = harness();
  server.st.online = true;
  server.st.closed = true;
  await u.addShot(photo(1));
  await u.addShot(photo(2));
  await settle(5);
  server.st.online = false;
  await u.addShot(photo(3)); // never answered: it may still go
  await u.addShot({ ...photo(4), eventId: 'ev-OTHER' });
  (u as unknown as { shots: Map<string, QueuedShot> }).shots.get(CCID(4))!.keptReason = 'guest_capture_closed'; // someone else's
  assert.equal(await u.removeKept([CCID(1), CCID(3), CCID(4)]), 1);
  assert.deepEqual([...store.shots.keys()].sort(), [CCID(2), CCID(3), CCID(4)]);
  assert.equal([...store.blobs.keys()].some((k) => k.startsWith(CCID(1))), false, 'its bytes stayed behind');
  assert.equal(u.snapshot().chip.kind === 'refused', false, 'a photo the guest removed is not a loss');
  assert.ok(await u.localOriginal(CCID(2)), 'the others can still be saved');
});

test('🔒 a shot of another event or another person waits — never sent from a camera that is not its own', async () => {
  const { u, server, settle } = harness();
  server.st.online = true;
  await u.addShot({ ...photo(1), eventId: 'ev-OTHER' });
  await u.addShot({ ...photo(2), ownerTag: 'tag-A' });
  server.st.ownerTag = 'tag-B'; // this phone now speaks for someone else
  await settle(10);
  assert.equal(server.st.rowsCreated, 0, 'nothing recorded into the wrong event or person');
  assert.equal(u.pending(), 2, 'both kept');
  assert.match(chipLabel(u.snapshot().chip) ?? '', /kept on this phone/);
  // Their own cameras open again → they land.
  server.st.ownerTag = 'tag-A';
  u.register({ lane: 'guest', eventId: 'ev-OTHER', ownerTag: null });
  u.wake();
  await settle();
  assert.equal(server.st.rowsCreated, 2);
});

test('a phone that refuses to store bytes (a private mode) still sends the shot while the page is open', async () => {
  const { u, store, server, settle } = harness();
  store.saveBlob = async () => {
    throw new Error('QuotaExceededError');
  };
  server.st.online = false;
  await u.addShot(photo(1));
  assert.equal(chipLabel(u.snapshot().chip), 'Keep this page open · not saved on the phone', 'never "safe on this phone"');
  server.st.online = true;
  await settle();
  assert.equal(server.st.rowsCreated, 1);
  assert.equal(u.pending(), 0);
});

test('🔒 photo terms not yet accepted KEEP the shot — accepting them sends the same shot', async () => {
  const { u, server, settle, store } = harness();
  server.st.online = true;
  server.st.terms = true;
  await u.addShot(photo(1));
  await settle(10);
  assert.equal(u.pending(), 1, 'kept, not dropped (re-review 2026-10-24)');
  assert.equal(store.shots.size, 1);
  assert.equal(chipLabel(u.snapshot().chip), 'Not sent · 1 kept on this phone');
  server.st.terms = false; // the guest accepted the terms (the camera wakes the uploader)
  u.wake();
  await settle();
  assert.equal(server.st.rowsCreated, 1);
  assert.equal(u.pending(), 0);
});

test('🔒 a shot adopted from the old queue (nobody noted who took it) waits for "Send as me" — never sent as whoever is signed in', async () => {
  const { u, server, settle, store, advance } = harness();
  server.st.online = true;
  u.register({ lane: 'guest', eventId: 'ev-2', ownerTag: 'tag-me' });
  await u.addShot({ ...photo(1), eventId: 'ev-2', adopted: true });
  await settle(10);
  assert.equal(server.st.rowsCreated, 0, 'not recorded under the camera that happens to be open');
  assert.equal(server.st.putLog.length, 0, 'not even uploaded');
  const chip = u.snapshot().chip;
  assert.deepEqual(chip.kind === 'kept' ? chip.reason : null, 'confirm_owner');
  // Never aged out while it waits for the person.
  advance(10 * 24 * 60 * 60 * 1000);
  await settle(1);
  assert.equal(u.pending(), 1);
  assert.equal(store.shots.size, 1);
  // "Send as me": it takes THIS camera's tag and lands under it.
  assert.equal(await u.confirmAdopted(), 1);
  await settle();
  assert.equal(server.st.rowsCreated, 1);
  assert.deepEqual(server.st.ownerTagsRecorded, ['tag-me']);
});

test('"Send as me" claims nothing for an event with no camera open on this page', async () => {
  const { u, server, settle } = harness();
  server.st.online = true;
  await u.addShot({ ...photo(1), eventId: 'ev-ELSEWHERE', adopted: true });
  assert.equal(await u.confirmAdopted(), 0);
  await settle(5);
  assert.equal(server.st.rowsCreated, 0);
  assert.equal(u.pending(), 1);
});

test('🏷 the mark goes to the COPIES only — the original is sent exactly as the shutter saved it', async () => {
  const seen: Array<{ what: string; input: Blob; mark: unknown }> = [];
  const { u, server, settle } = harness({
    photoPieces: async (o, mark) => {
      seen.push({ what: 'photo', input: o, mark });
      return {
        thumb: new Blob([new Uint8Array(30)], { type: 'image/webp' }),
        tile: new Blob([new Uint8Array(80)], { type: 'image/webp' }),
        display: new Blob([new Uint8Array(300)], { type: 'image/webp' }),
      };
    },
    poster: async (src, mark) => {
      seen.push({ what: 'poster', input: src, mark });
      return new Blob([new Uint8Array(200)], { type: 'image/webp' });
    },
  });
  const mark = { kind: 'setnayan' } as const;
  const primary = new Blob([new Uint8Array(2000).fill(7)], { type: 'image/jpeg' });
  await u.addShot({ ...photo(1), primary, mark });
  await u.addShot({ ...clip(2), mark });
  server.st.online = true;
  await settle();
  const photoCall = seen.find((c) => c.what === 'photo');
  const posterCall = seen.find((c) => c.what === 'poster');
  assert.deepEqual(photoCall?.mark, mark, 'the photo copies were not handed the mark');
  assert.deepEqual(posterCall?.mark, mark, 'the clip poster was not handed the mark');
  // The copy-maker READS the original; nothing it returns is ever stored as the original.
  assert.equal(photoCall?.input.size, 2000);
  assert.deepEqual(new Uint8Array(await photoCall!.input.arrayBuffer()), new Uint8Array(2000).fill(7), 'the original was altered before its copies were made');
  const row = server.st.rows.get(CCID(1))!;
  assert.ok(row.tiers.has('original'), 'the original still travels');
});

/**
 * 📤 WALKTHROUGH 4 (1 Dec 2026): THE CAMERA THAT DID NOT SEND STILL REACHES "All saved".
 * The owner's phone: every tier on the server, and the camera's chip "Sending 1 of 3" until the page was closed — this
 * page was not the tab sending them. Two uploaders on one phone queue (two tabs): the one that shoots is not the
 * sender; the other sends. The shooting tab's chip follows to the end, by the note the sender leaves — and a shot the
 * sender dropped reads as refused there, never as saved.
 */
test('📤 a tab that did not send its shots still reaches "All saved" — and a refused one says so', async () => {
  const notes = new Map<string, import('./replayer').ShotOutcome>();
  const outcomes = { note: (id: string, o: import('./replayer').ShotOutcome) => void notes.set(id, o), read: (id: string) => notes.get(id) ?? null };
  const sending = harness();
  (sending.u as unknown as { deps: UploaderDeps }).deps.outcomes = outcomes;
  const shooting = new PapicUploader({ ...(sending.u as unknown as { deps: UploaderDeps }).deps, outcomes });
  shooting.sender = false;
  shooting.register({ lane: 'guest', eventId: 'ev-1', ownerTag: null });

  sending.server.st.online = true;
  for (const n of [1, 2, 3]) await shooting.addShot(photo(n));
  assert.equal(chipLabel(shooting.snapshot().chip), 'Sending 1 of 3', 'the walkthrough’s chip, before the fix had anything to read');

  await sending.u.reload(); // the sender reads the shots the other tab saved
  await sending.settle();
  assert.equal(sending.u.pending(), 0, 'the sender landed them');

  await shooting.reload(); // the recheck (2 s timer, the storage event or the broadcast)
  assert.equal(shooting.pending(), 0);
  assert.equal(chipLabel(shooting.snapshot().chip), 'All saved');

  // A shot the sender DROPS is never "saved" in the tab that shot it.
  await shooting.addShot(photo(4));
  sending.server.st.blocked = true;
  await sending.u.reload();
  await sending.settle();
  await shooting.reload();
  assert.match(chipLabel(shooting.snapshot().chip) ?? '', /^Couldn’t save 1$/);
});

/*
 * 🎬 WALKTHROUGH 4, THE CLIP RUN (1 Dec 2026): one Snippet (poster + clip_web + clip_raw, 10 MB) and two photos — every
 * tier settled on the server, the chip stayed at "Sending 1 of 3". "1 of 3" is a page where NOTHING finished; a sender
 * page walks to "3 of 3" and "All saved". Both pages are driven here with the clip run: the page that sends it, and the
 * page that shot it while another camera tab held the send lock.
 */
test('🎬 one clip and two photos reach "All saved" — on the page that sent them and on the page that only shot them', async () => {
  // The page that sends: its chip walks to the end.
  const one = harness();
  one.server.st.online = true;
  const walked: string[] = [];
  one.u.subscribe((s) => {
    const l = String(chipLabel(s.chip));
    if (walked[walked.length - 1] !== l) walked.push(l);
  });
  await one.u.addShot(clip(1));
  await one.u.addShot(photo(2));
  await one.u.addShot(photo(3));
  await one.settle();
  assert.equal(one.u.pending(), 0);
  assert.equal(walked[walked.length - 1], 'All saved', `the sending page's chip: ${walked.join(' → ')}`);
  assert.ok(one.server.st.staged.has(`${CCID(1)}:clip_raw`), 'the full clip went up');

  // The page that only shot them: the sender is another tab.
  const notes = new Map<string, import('./replayer').ShotOutcome>();
  const outcomes = { note: (id: string, o: import('./replayer').ShotOutcome) => void notes.set(id, o), read: (id: string) => notes.get(id) ?? null };
  const sending = harness();
  (sending.u as unknown as { deps: UploaderDeps }).deps.outcomes = outcomes;
  const shooting = new PapicUploader({ ...(sending.u as unknown as { deps: UploaderDeps }).deps, outcomes });
  shooting.sender = false;
  shooting.register({ lane: 'guest', eventId: 'ev-1', ownerTag: null });
  sending.server.st.online = true;
  await shooting.addShot(clip(1));
  await shooting.addShot(photo(2));
  await shooting.addShot(photo(3));
  assert.equal(chipLabel(shooting.snapshot().chip), 'Sending 1 of 3', 'the walkthrough’s stuck chip');
  await sending.u.reload();
  await sending.settle();
  assert.equal(sending.u.pending(), 0, 'the other tab landed the clip and both photos');
  await shooting.reload();
  assert.equal(chipLabel(shooting.snapshot().chip), 'All saved');
});

// ── ⏳ live fault 6 Dec 2026 (the owner's iPhone: "Not sent · 4 on this phone", the ✕ dead after each shot) ──────────

const flush = async () => {
  for (let k = 0; k < 40; k++) await new Promise((r) => setImmediate(r));
};

test('⏳ one slow shot holds nobody up — a shot already prepared sends its display copy and original', async () => {
  // Shot 2's copies never finish (a frozen decode): shot 1 is prepared and must not wait behind it.
  let calls = 0;
  const { u, server, advance } = harness({
    photoPieces: async () => {
      calls += 1;
      if (calls >= 2) return new Promise(() => {}); // never settles
      return {
        thumb: new Blob([new Uint8Array(30)], { type: 'image/webp' }),
        tile: new Blob([new Uint8Array(80)], { type: 'image/webp' }),
        display: new Blob([new Uint8Array(300)], { type: 'image/webp' }),
      };
    },
  });
  await u.addShot(photo(1));
  await u.addShot(photo(2));
  server.st.online = true;
  for (let i = 0; i < 12; i++) {
    advance(10_000);
    u.wake();
    await flush();
  }
  const row = server.st.rows.get(CCID(1));
  assert.ok(row, 'shot 1 was never recorded');
  assert.ok(row.tiers.has('display') && row.tiers.has('original'), `shot 1 held behind shot 2: ${[...row.tiers].join(',')}`);
  assert.equal(u.pending(), 1, 'only the slow shot still waits');
  assert.ok(u.snapshot().shots.every((s) => s.id === CCID(2)));
});

test('⏳ …while a quick prepare still keeps every thumbnail ahead of any display copy', async () => {
  const { u, server, settle } = harness();
  for (let i = 1; i <= 4; i++) await u.addShot(photo(i));
  server.st.online = true;
  await settle();
  const log = server.st.putLog;
  assert.ok(log.lastIndexOf('thumb') < Math.min(log.indexOf('display'), log.indexOf('tile')), log.join(','));
});

const facePhoto = (n: number): NewShot => ({ ...photo(n), faceSource: new Blob([new Uint8Array(100)], { type: 'image/jpeg' }) });

test('🧊 the Event Hub (a sender, no camera) never runs the face pass — the shot still sends', async () => {
  let faces = 0;
  const { u, server, settle } = harness(
    {
      faceVectors: async () => {
        faces += 1;
        return { vectors: [[0.1]], subjectCenter: null };
      },
    },
    { camera: false },
  );
  await u.addShot(facePhoto(1));
  server.st.online = true;
  await settle();
  assert.equal(faces, 0, 'the face reader ran on a page with no camera');
  assert.equal(u.pending(), 0);
  assert.equal(server.st.rowsCreated, 1, 'the shot was held back for a face pass that cannot run here');
});

test('🧊 the face pass waits while a shot is being taken, and runs once the camera is quiet', async () => {
  let faces = 0;
  const { u, server, advance, runTimers } = harness(
    {
      faceVectors: async () => {
        faces += 1;
        return { vectors: [[0.1]], subjectCenter: null };
      },
    },
    { timers: true },
  );
  const release = u.shutterBusy(); // a press still being developed
  await u.addShot(facePhoto(1));
  server.st.online = true;
  advance(5_000); // past the prepare's own defer, still shooting
  u.wake();
  await runTimers();
  assert.equal(faces, 0, 'the face pass ran while a shot was being taken');
  release();
  advance(1_000); // quiet
  await runTimers();
  assert.equal(faces, 1, 'the face pass never ran once the camera went quiet');
});

test('🧊 a camera that never goes quiet costs the tag, never the shot', async () => {
  let faces = 0;
  const { u, server, advance, runTimers } = harness(
    {
      faceVectors: async () => {
        faces += 1;
        return { vectors: [[0.1]], subjectCenter: null };
      },
    },
    { timers: true },
  );
  u.shutterBusy(); // never released
  await u.addShot(facePhoto(1));
  server.st.online = true;
  for (let i = 0; i < 20; i++) {
    advance(1_000);
    u.wake();
    await runTimers();
  }
  assert.equal(faces, 0);
  assert.equal(server.st.rowsCreated, 1, 'the shot waited for a face pass past its budget');
});

// ── the challenge a shot plays (28 Dec 2026) ────────────────────────────────

test('🏆 a challenge played with no signal travels with its shot: the Event Hub sends it after the camera is gone', async () => {
  const mission = 'a2a2a2a2-0000-4000-8000-00000000000a';
  const cam = harness();
  cam.server.st.online = false;
  await cam.u.addShot({ ...photo(1), missionId: mission });
  await cam.u.addShot(photo(2));
  assert.equal(cam.u.pending(), 2);
  // The camera page is gone; only the hub's sender is there, reading the phone's queue.
  const bodies: Record<string, unknown>[] = [];
  const hub = harness({}, { camera: false, store: cam.store, sees: (b) => bodies.push(b) });
  hub.server.st.online = true;
  await hub.u.load();
  assert.equal(hub.u.pending(), 2);
  await hub.settle();
  assert.equal(hub.u.pending(), 0);
  const records = new Map(bodies.filter((b) => b.op === 'record').map((b) => [b.client_capture_id, b.mission_id]));
  assert.deepEqual([records.get(CCID(1)), records.get(CCID(2))], [mission, undefined]);
  // Only the record names it: signing and the later pieces are the same calls as before.
  assert.ok(bodies.filter((b) => b.op !== 'record').every((b) => !('mission_id' in b)));
});

test('🏆 only the guest camera’s shots carry a challenge (a seat’s are prompts)', () => {
  const shot = { id: CCID(1), eventId: 'ev-1', media: 'photo', capturedAtMs: 1, missionId: 'm' } as unknown as QueuedShot;
  assert.equal(recordBody({ ...shot, lane: 'guest' }).mission_id, 'm');
  assert.equal('mission_id' in recordBody({ ...shot, lane: 'seat' }), false);
  assert.equal('mission_id' in recordBody({ ...shot, lane: 'vendor' }), false);
});
