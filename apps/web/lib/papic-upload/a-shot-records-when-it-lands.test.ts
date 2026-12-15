/**
 * A SHOT RECORDS WHEN IT LANDS — app 1.1, PR 2 (PLAN § 2, § 9.1b).
 *
 * The phone stages a phase (`op: 'stage'`), hands the bytes to the OS, and the shot is recorded when the file is in
 * R2 — by a one-time cookie-less ping (`POST /api/papic/landed`) or by the sweep's job 0. These promises hold it:
 *
 *   1. NO TOKEN, NO STAGE — a stage without `SetnayanBackgroundSend/1` in the user-agent never stages, so it never
 *      records, and no shipped build announces it. ⚠ The user-agent is the client's to set: it keeps today's apps on
 *      the old path, it is NOT a security gate. Promises 5–8 are what hold a stage anyone can make.
 *   2. A TOKEN WORKS ONCE — the claim is an atomic compare-and-set on `token_used_at IS NULL`; a second ping answers
 *      `spent` and records nothing.
 *   3. THE WEB LANE IS UNCHANGED — the web's 5-minute PUT, its sign/record/attach ops, and the client lanes.
 *   4. THE RECORD FUNCTION IS SHARED, NEVER COPIED — today's routes and the landed path call ONE function per lane.
 *   5. ONE CLAIM — the phone's own `record`, the ping and the sweep take the same lease, so one shot is never recorded
 *      (and a seat never charged) twice.
 *   6. THE PASS IS ASKED AGAIN — a guest pass rotated or removed after the stage records nothing.
 *   7. A PHASE ALREADY RECORDED IS MARKED, NEVER A BLOCK — asked before R2, so the phases behind it still land.
 *   8. THE SWEEP ROTATES — rows that never land go to the back, not the front.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import {
  APP_BACKGROUND_PUT_TTL_SECONDS,
  BACKGROUND_SEND_UA_MARKER,
  LAND_PASS_FIELD,
  PENDING_RECORD_HEAD_TIMEOUT_MS,
  PENDING_RECORD_LEASE_MS,
  PENDING_RECORD_MIN_LEASE_LEFT_MS,
  decideLanding,
  hasBackgroundSend,
  landOnePhase,
  landedOpBody,
  landedPassStillCurrent,
  passTokenDigest,
  readLandToken,
  recordOnce,
  stagePayload,
  type HeldClaim,
  type LandOutcome,
  type StagedClaim,
} from '@/lib/papic-upload/background-send';
import { CAPTURE_PUT_TTL_SECONDS } from '@/lib/papic-upload/tiers';
import { claimStagedPhase, readSweepBatch, settleStagedClaim, writeStagedPhase } from '@/lib/papic-upload/staged-claim';

const WEB = process.cwd().endsWith('/apps/web') ? process.cwd() : join(process.cwd(), 'apps', 'web');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

const ROUTES = {
  guest: 'app/api/papic/guest-capture/route.ts',
  vendor: 'app/api/vendor/papic-capture/route.ts',
  seat: 'app/api/papic/seat-capture/route.ts',
} as const;
const LANES = {
  guest: { file: 'lib/papic-upload/guest-lane.server.ts', fn: 'runGuestCaptureOp' },
  vendor: { file: 'lib/papic-upload/vendor-lane.server.ts', fn: 'runVendorCaptureOp' },
  seat: { file: 'lib/papic-upload/seat-lane.server.ts', fn: 'runSeatCaptureOp' },
} as const;
const LANDED = 'lib/papic-upload/landed.server.ts';
const STAGE = 'lib/papic-upload/stage.server.ts';
const CLAIM = 'lib/papic-upload/staged-claim.ts';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(relative(WEB, p));
  }
  return out;
}
const SOURCES = [...walk(join(WEB, 'app')), ...walk(join(WEB, 'lib'))];
const filesMatching = (re: RegExp) => SOURCES.filter((f) => re.test(read(f)));

/** The index of the `}` that closes the block opened at `open`. */
function blockEnd(src: string, open: number): number {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

// ── 1 · NO TOKEN, NO STAGE (not a security gate) ────────────────────────────────────────────────────────────────────────────────

test('1 · only the iOS build announces background send (app 1.1, PR 3); the shared and Android suffix never does', () => {
  const cap = readFileSync(join(WEB, '..', 'mobile', 'capacitor.config.ts'), 'utf8');
  const uas = [...cap.matchAll(/appendUserAgent:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(uas.length >= 2, 'expected the iOS and Android user-agent suffixes in capacitor.config.ts');
  const ios = /\n  ios:\s*\{[\s\S]*?appendUserAgent:\s*'([^']+)'/.exec(cap)?.[1];
  const shared = /\n  appendUserAgent:\s*'([^']+)'/.exec(cap)?.[1];
  assert.ok(ios && shared, 'expected the shared (Android) and the iOS user-agent suffixes');
  assert.equal(hasBackgroundSend(ios), true, `the iOS build (1.1) carries the plugin, so it announces it: ${ios}`);
  for (const ua of uas.filter((u) => u !== ios)) {
    assert.equal(hasBackgroundSend(ua), false, `only iOS has the plugin; this suffix must not announce it: ${ua}`);
  }
  assert.equal(hasBackgroundSend(null), false);
  assert.equal(hasBackgroundSend('Mozilla/5.0 (iPhone) Safari'), false);
  assert.equal(hasBackgroundSend('SetnayanApp SetnayanBackgroundSend/0'), false);
  assert.equal(hasBackgroundSend('xSetnayanBackgroundSend/1'), false);
  assert.equal(hasBackgroundSend(`SetnayanApp ${BACKGROUND_SEND_UA_MARKER}`), true);
});

test('1 · every route stages only under the user-agent token, and nothing else stages', () => {
  for (const [lane, route] of Object.entries(ROUTES)) {
    const src = read(route);
    const calls = [...src.matchAll(/stageCapturePhase\(/g)];
    assert.equal(calls.length, 1, `${route}: expected exactly one stageCapturePhase( call`);
    const at = calls[0]!.index!;
    const gate = /if \(body\.op === 'stage' && hasBackgroundSend\(req\.headers\.get\('user-agent'\)\)\) \{/.exec(src);
    assert.ok(gate, `${lane}: the stage must be gated by the user-agent token`);
    const open = gate.index + gate[0].length - 1;
    assert.ok(at > open && at < blockEnd(src, open), `${lane}: stageCapturePhase must sit inside the token gate`);
  }
  const stagers = filesMatching(/stageCapturePhase\(/).filter((f) => f !== STAGE);
  assert.deepEqual(stagers.sort(), Object.values(ROUTES).sort(), 'only the three capture routes may stage');
});

test('1 · a lane never knows `stage`: without the token it is an unknown op, as before', () => {
  for (const { file, fn } of Object.values(LANES)) {
    const src = read(file);
    assert.doesNotMatch(src, /case 'stage'/, `${file} must not handle 'stage' itself`);
    assert.match(src, new RegExp(`export async function ${fn}\\(`), `${file}: ${fn} missing`);
  }
});

test('1 · only the claim module writes a pending row (stage calls it); only it, stage and landed touch the table', () => {
  const touch = filesMatching(/from\('papic_pending_records'\)/).sort();
  assert.deepEqual(touch, [CLAIM, LANDED, STAGE].sort());
  const writers = SOURCES.filter((f) =>
    /from\('papic_pending_records'\)\s*\.(insert|upsert)\(/.test(read(f)),
  );
  assert.deepEqual(writers, [CLAIM]);
  assert.match(read(STAGE), /await writeStagedPhase\(admin, \{/, 'the stage writes through writeStagedPhase');
});

// ── 2 · A TOKEN WORKS ONCE ───────────────────────────────────────────────────────────────────────────────────────

/** An in-memory twin of the table's compare-and-set: claim sets used_at only where it was null. */
function fakeStore(tokens: string[]) {
  const rows = new Map(tokens.map((t) => [t, { token: t, usedAt: null as number | null }]));
  let landed = 0;
  const deps = (token: string) => ({
    claim: async () => {
      const r = rows.get(token);
      if (!r || r.usedAt !== null) return null;
      r.usedAt = Date.now();
      return r;
    },
    seen: async () => rows.has(token),
    land: async () => {
      landed += 1;
      return 'recorded' as const;
    },
  });
  return { deps, landedCount: () => landed };
}

test('2 · a landing token records once; the second use is spent and records nothing', async () => {
  const store = fakeStore(['tok-a']);
  assert.equal(await decideLanding(store.deps('tok-a')), 'recorded');
  assert.equal(await decideLanding(store.deps('tok-a')), 'spent');
  assert.equal(await decideLanding(store.deps('tok-a')), 'spent');
  assert.equal(store.landedCount(), 1);
});

test('2 · two pings racing with one token record once', async () => {
  const store = fakeStore(['tok-b']);
  const answers = await Promise.all([decideLanding(store.deps('tok-b')), decideLanding(store.deps('tok-b'))]);
  assert.deepEqual(answers.sort(), ['recorded', 'spent']);
  assert.equal(store.landedCount(), 1);
});

test('2 · an unknown token records nothing; a fault is unavailable, never recorded', async () => {
  const store = fakeStore([]);
  assert.equal(await decideLanding(store.deps('nope')), 'unknown');
  let landed = 0;
  const faulty = await decideLanding({
    claim: async () => 'unavailable' as const,
    seen: async () => true,
    land: async () => {
      landed += 1;
      return 'recorded' as const;
    },
  });
  assert.equal(faulty, 'unavailable');
  assert.equal(landed, 0);
  assert.equal(store.landedCount(), 0);
});

test('2 · the claim is an atomic compare-and-set on token_used_at, keyed by the token hash', () => {
  const src = read(LANDED);
  const claim = /claim:\s*async[\s\S]*?\.maybeSingle\(\)/.exec(src)?.[0] ?? '';
  assert.match(claim, /\.update\(\{\s*token_used_at:/, 'the claim must SET token_used_at');
  assert.match(claim, /\.eq\('land_token_hash', hash\)/, 'the claim must be keyed by the token hash');
  assert.match(claim, /\.is\('token_used_at', null\)/, 'the claim must only take an unused token');
  assert.match(src, /const hash = landTokenHash\(input\.token\)/, 'only the hash of the token is compared');
  assert.equal(readLandToken('a'.repeat(43)), 'a'.repeat(43));
  assert.equal(readLandToken('a'.repeat(42)), null);
  assert.equal(readLandToken("a'; drop table x; --".padEnd(43, 'a')), null);
});

test('2 · the stored token is a hash, never the token', () => {
  const sql = readFileSync(
    join(WEB, '..', '..', 'supabase', 'migrations', '20271382259175_papic_pending_records.sql'),
    'utf8',
  );
  assert.match(sql, /land_token_hash\s+TEXT\s+NOT NULL/i);
  assert.match(sql, /\^\[0-9a-f\]\{64\}\$/, 'the hash column only takes a sha256 hex');
  assert.doesNotMatch(sql, /\bland_token\s+TEXT/i);
  const stage = read(STAGE);
  assert.match(stage, /land_token_hash:\s*landTokenHash\(/);
});

// ── 3 · THE WEB LANE IS UNCHANGED ────────────────────────────────────────────────────────────────────────────────

test('3 · the web PUT still lives 5 minutes; only a stage asks for longer', () => {
  assert.equal(CAPTURE_PUT_TTL_SECONDS, 5 * 60);
  assert.ok(APP_BACKGROUND_PUT_TTL_SECONDS > CAPTURE_PUT_TTL_SECONDS);
  const intents = read('lib/papic-upload-intents.server.ts');
  assert.match(intents, /input\.ttlSeconds \?\? CAPTURE_PUT_TTL_SECONDS/);
  const users = filesMatching(/APP_BACKGROUND_PUT_TTL_SECONDS/).sort();
  assert.deepEqual(
    users,
    ['lib/papic-upload-sweep.ts', 'lib/papic-upload/background-send.ts', STAGE].sort(),
    'the long TTL is handed out only by a stage (and read by the sweep for its forget window)',
  );
  for (const route of Object.values(ROUTES)) {
    assert.doesNotMatch(read(route), /putTtlSeconds/, `${route}: a web call must never pass a TTL`);
  }
});

test('3 · only the phase hand-off stages, and only the app is told where to ping landed', () => {
  // PR 3: the replayer stages a phase only when the native sender is there (papic-sends-in-the-background.test.ts
  // holds that); the web page itself never pings landed: it hands the URL to the app, which pings after the PUT.
  const stagers = filesMatching(/op:\s*'stage'/);
  assert.deepEqual(stagers, ['lib/papic-upload/replayer.ts'], 'only the replayer sends a stage');
  for (const f of ['lib/papic-upload/lanes.ts', 'lib/papic-upload/transport.ts', 'lib/papic-upload/replayer.ts']) {
    assert.doesNotMatch(read(f), /\/api\/papic\/landed/, `${f} must not call /api/papic/landed`);
  }
  const callers = filesMatching(/['"`]\/api\/papic\/landed/);
  assert.deepEqual(callers, ['lib/papic-upload/native-send.ts'], 'only the native hand-off names /api/papic/landed (for the app)');
  assert.doesNotMatch(read('lib/papic-upload/native-send.ts'), /fetch\(/, 'the web page never pings landed itself');
});

test('3 · a route answers every non-stage op through its lane, exactly as before', () => {
  for (const [lane, route] of Object.entries(ROUTES)) {
    const src = read(route);
    const fn = LANES[lane as keyof typeof LANES].fn;
    const calls = [...src.matchAll(new RegExp(`${fn}\\(`, 'g'))];
    assert.ok(calls.length >= 1, `${route}: must call ${fn}`);
    assert.match(src, new RegExp(`return ${fn}\\((session|actor|who), body\\)`), `${route}: the web path passes no options`);
  }
});

// ── 4 · ONE RECORD FUNCTION PER LANE, SHARED, NEVER COPIED ───────────────────────────────────────────────────────

test('4 · the landed path records through the same lane function as the route', () => {
  const landed = read(LANDED);
  for (const [lane, { file, fn }] of Object.entries(LANES)) {
    assert.match(landed, new RegExp(`import \\{[^}]*\\b${fn}\\b[^}]*\\} from '\\./${file.split('/').pop()!.replace('.ts', '')}'`), `${LANDED} must import ${fn}`);
    assert.match(landed, new RegExp(`${fn}\\(`), `${LANDED} must call ${fn} for the ${lane} lane`);
    const definers = filesMatching(new RegExp(`function ${fn}\\(`));
    assert.deepEqual(definers, [file], `${fn} is defined once, in ${file}`);
  }
});

test('4 · each lane’s recorder lives only in its lane module (no copy in a route or the landed path)', () => {
  const guestRpc: string[] = filesMatching(/rpc\('papic_record_guest_capture_and_spend'/);
  // A copy: assert.deepEqual narrows its argument's type, and guestRpc is searched with other paths below.
  assert.deepEqual([...guestRpc], [LANES.guest.file]);
  const vendorInsert = SOURCES.filter((f) => /from\('vendor_papic_captures'\)[\s\S]{0,200}?\.insert\(/.test(read(f)));
  assert.ok(vendorInsert.includes(LANES.vendor.file), 'the vendor insert lives in the vendor lane');
  for (const f of [...Object.values(ROUTES), LANDED, STAGE]) {
    assert.ok(!vendorInsert.includes(f), `${f} must not insert a vendor capture itself`);
    assert.ok(!guestRpc.includes(f), `${f} must not call the guest record RPC itself`);
  }
  const seatRecorders = SOURCES.filter(
    (f) => f.startsWith('app/api/') || f.startsWith('lib/papic-upload/'),
  ).filter((f) => /\brecordSeatCapture\(/.test(read(f)));
  assert.deepEqual(seatRecorders, [LANES.seat.file], 'only the seat lane calls recordSeatCapture among the routes');
});

test('4 · the cookie-less seat claimer is set only by the landed path', () => {
  const setters = filesMatching(/runAsLandedSeatClaimer\(/).filter((f) => f !== 'lib/papic-landed-claimer.server.ts');
  assert.deepEqual(setters, [LANDED]);
  const actions = read('app/papic/actions.ts');
  assert.match(actions, /await seatClaimer\(\)/, 'recordSeatCapture reads its claimer through seatClaimer()');
  const landed = read(LANDED);
  assert.match(landed, /runAsLandedSeatClaimer\([^,]+,\s*\(\)\s*=>\s*runSeatCaptureOp\(/);
});

// ── 5 · ONE CLAIM: the phone, the ping and the sweep never record one shot twice ────────────────────────────────────

/**
 * An in-memory twin of one staged phase and the seat lane's record: `tried_at` / `recorded_at` behave as in
 * claimStagedPhase / settleStagedClaim (a compare-and-set lease), and the lane's record is a check-then-insert with a
 * pause in between — exactly the window `papic_record_seat_capture` leaves (no dedupe, no unique on the key).
 */
const SEAT_T = Date.parse('2026-12-08T08:00:00.000Z');
const seatLeaseAt = (tick: number) => new Date(SEAT_T + tick).toISOString();

function seatShot() {
  const row = { triedAt: null as number | null, recordedAt: null as number | null };
  const photos: string[] = [];
  let clock = 0;
  const tick = () => new Promise<void>((r) => setImmediate(r));
  const claim = async (): Promise<StagedClaim> => {
    await tick();
    if (row.recordedAt !== null) return { kind: 'recorded' };
    if (row.triedAt === null) {
      row.triedAt = ++clock;
      return { kind: 'held', pendingId: 1, leasedAt: seatLeaseAt(row.triedAt) };
    }
    return { kind: 'busy' };
  };
  const settle = async (held: HeldClaim, recorded: boolean) => {
    await tick();
    if (recorded) row.recordedAt = ++clock;
    else if (row.triedAt !== null && seatLeaseAt(row.triedAt) === held.leasedAt) row.triedAt = null;
    return true;
  };
  /** The seat lane's record: "is there a photo?" … then insert (and charge). */
  const laneRecord = async (): Promise<LandOutcome> => {
    const already = photos.length > 0;
    await tick();
    await tick();
    if (!already) photos.push('charged');
    return 'recorded';
  };
  const now = () => SEAT_T + clock;
  return { row, photos, claim, settle, laneRecord, now };
}

test('5 · without a claim, a check-then-insert recorder races itself (the defect this closes)', async () => {
  const shot = seatShot();
  await Promise.all([shot.laneRecord(), shot.laneRecord()]);
  assert.equal(shot.photos.length, 2, 'the twin no longer reproduces the race — the tests below would prove nothing');
});

test('5 · the phone’s record and the landed ping, at the same moment, record a seat shot ONCE', async () => {
  for (let order = 0; order < 2; order++) {
    const shot = seatShot();
    const phone = () =>
      recordOnce<string>({
        claim: shot.claim,
        run: async () => ((await shot.laneRecord()) === 'recorded' ? 'ok' : 'no'),
        recorded: async (a) => a === 'ok',
        settle: shot.settle,
        busy: () => 'record_busy',
        unavailable: () => 'lookup_failed',
      });
    const ping = () =>
      landOnePhase({
        claim: shot.claim,
        onRow: async () => shot.photos.length > 0,
        piecesLanded: async () => true,
        record: shot.laneRecord,
        settle: shot.settle,
        now: shot.now,
      });
    const answers = order === 0 ? await Promise.all([phone(), ping()]) : (await Promise.all([ping(), phone()])).reverse();
    assert.equal(shot.photos.length, 1, `charged ${shot.photos.length} times (order ${order}): ${answers.join(', ')}`);
    assert.notEqual(shot.row.recordedAt, null, 'the phase is marked recorded');
  }
});

test('5 · a phone that finds the claim taken hears busy and runs nothing; its retry hears the lane', async () => {
  const shot = seatShot();
  const first = await shot.claim();
  assert.equal(first.kind, 'held');
  let ran = 0;
  const answer = await recordOnce<string>({
    claim: shot.claim,
    run: async () => {
      ran++;
      return 'ok';
    },
    recorded: async () => true,
    settle: shot.settle,
    busy: () => 'record_busy',
    unavailable: () => 'lookup_failed',
  });
  assert.equal(answer, 'record_busy');
  assert.equal(ran, 0);
});

test('5 · every lane’s record takes the staged claim; only the landed path and the lane itself skip it', () => {
  for (const { file, fn } of Object.values(LANES)) {
    const src = read(file);
    const gate = /if \(body\.op === 'record' && !opts\.stagedClaimHeld\) \{/.exec(src);
    assert.ok(gate, `${file}: a record must take the staged claim unless the caller holds it`);
    const inner = src.slice(gate.index, blockEnd(src, gate.index + gate[0].length - 1));
    assert.match(inner, /return recordUnderStagedClaim\(/, `${file}: the record must run under recordUnderStagedClaim`);
    assert.match(inner, new RegExp(`${fn}\\([\\s\\S]*stagedClaimHeld: true`), `${file}: under the claim it calls itself`);
    const body = src.slice(src.indexOf(`export async function ${fn}(`));
    assert.ok(body.indexOf(gate[0]) > -1, `${file}: the claim must be inside ${fn}`);
  }
  const holders = filesMatching(/stagedClaimHeld: true/).sort();
  assert.deepEqual(holders, [LANDED, ...Object.values(LANES).map((l) => l.file)].sort());
  const landed = read(LANDED);
  for (const fn of ['runGuestCaptureOp', 'runVendorCaptureOp', 'runSeatCaptureOp']) {
    assert.match(landed, new RegExp(`${fn}\\([\\s\\S]{0,200}?stagedClaimHeld: true`), `landed must call ${fn} as the claim holder`);
  }
  assert.match(landed, /landOnePhase\(\{\s*claim: \(\) => claimStagedPhase\(admin, \{ pendingId: row\.pending_id \}\)/);
});

test('5 · only the claim module writes a lease or a recorded mark — by update, insert or upsert', () => {
  // ANY object key `tried_at:` / `recorded_at:` outside the claim module: an update, an upsert (a re-stage once wiped a
  // live lease this way) or an insert. Reads (.is('tried_at', …), .order('tried_at', …)) carry no colon; a type's
  // field (`recorded_at: string | null`) is not a write.
  // Only files that touch Papic's staged rows (`papic_pending_records`) are in scope: Articles keeps a `tried_at` of its
  // own on `article_short_versions` (lib/article-short-version.server.ts), which is no Papic lease.
  const KEY = /\b(tried_at|recorded_at)\s*:(?!\s*string\b)/;
  const leasers = filesMatching(KEY).filter((f) => /papic_pending_records/.test(read(f))).sort();
  assert.deepEqual(leasers, [CLAIM]);
  const claim = read(CLAIM);
  const stageWriteSrc = claim.slice(
    claim.indexOf('export async function writeStagedPhase('),
    claim.indexOf('export async function readSweepBatch('),
  );
  assert.ok(stageWriteSrc.length > 200, 'writeStagedPhase could not be located');
  assert.doesNotMatch(stageWriteSrc, KEY, 'the stage write names the lease or the recorded mark');
  assert.match(claim, /\.update\(\{ tried_at: leasedAt \}\)[\s\S]{0,120}\.is\('recorded_at', null\)[\s\S]{0,40}\.or\(`tried_at\.is\.null,tried_at\.lt\./);
});

// ── 6 · A GUEST'S PASS IS ASKED AGAIN WHEN THE SHOT LANDS ────────────────────────────────────────────────────────

test('6 · a rotated or removed pass records nothing; an unread one waits; the same one records', () => {
  const staged = passTokenDigest('qr-at-stage');
  assert.equal(landedPassStillCurrent(staged, { dbToken: 'qr-at-stage' }), true);
  assert.equal(landedPassStillCurrent(staged, { dbToken: 'qr-rotated' }), false, 'a rotated QR token still recorded');
  assert.equal(landedPassStillCurrent(staged, { dbToken: null }), false, 'a removed guest still recorded');
  assert.equal(landedPassStillCurrent(undefined, { dbToken: 'qr-at-stage' }), false, 'a stage with no digest recorded');
  assert.equal(landedPassStillCurrent('qr-at-stage', { dbToken: 'qr-at-stage' }), false, 'a raw token passed as a digest');
  assert.equal(landedPassStillCurrent(passTokenDigest(''), { dbToken: '' }), false, 'an empty token matched an empty one');
  assert.equal(landedPassStillCurrent(staged, 'failed'), 'unavailable', 'an unread lookup must wait, never pass');
});

test('6 · the phone can never write the digest, and the lane is never handed it', () => {
  const forged = { op: 'stage', phase: 'record', [LAND_PASS_FIELD]: passTokenDigest('mine'), owner_tag: 't' };
  assert.equal(LAND_PASS_FIELD in stagePayload(forged), false, 'stagePayload kept a phone-sent digest');
  const body = landedOpBody({ owner_tag: 't', [LAND_PASS_FIELD]: passTokenDigest('x') }, 'record', []);
  assert.equal(LAND_PASS_FIELD in body, false, 'the lane was handed the digest');
});

test('6 · the guest route hands its pass to the stage; the stage keeps its digest; the landing asks it again', () => {
  assert.match(read(ROUTES.guest), /guestPassToken: session\.qr_token,/);
  const stage = read(STAGE);
  assert.match(stage, /if \(lane === 'guest' && !input\.guestPassToken\) return json\(\{ error: 'no_session' \}, 401\);/);
  assert.match(stage, /payload\[LAND_PASS_FIELD\] = passTokenDigest\(input\.guestPassToken!\)/);
  const landed = read(LANDED);
  const guest = landed.slice(landed.indexOf('async function recordGuestPhase('), landed.indexOf('async function recordVendorPhase('));
  assert.match(guest, /\.select\('guest_id, qr_token'\)/);
  assert.match(guest, /landedPassStillCurrent\(\s*row\.payload\[LAND_PASS_FIELD\]/);
  assert.match(guest, /if \(!pass\) return 'refused';/);
  assert.ok(guest.indexOf('landedPassStillCurrent(') < guest.indexOf('runGuestCaptureOp('), 'the pass is asked before the lane');
});

// ── 7 · A PHASE ALREADY RECORDED IS MARKED, NEVER A BLOCK ────────────────────────────────────────────────────────

const LEASED = Date.parse('2026-12-08T09:00:00.000Z');

function phaseDeps(over: Partial<Parameters<typeof landOnePhase>[0]> = {}) {
  const calls: string[] = [];
  const deps: Parameters<typeof landOnePhase>[0] = {
    claim: async () => ({ kind: 'held', pendingId: 7, leasedAt: new Date(LEASED).toISOString() }),
    now: () => LEASED + 1000,
    onRow: async () => {
      calls.push('onRow');
      return false;
    },
    piecesLanded: async () => {
      calls.push('piecesLanded');
      return true;
    },
    record: async () => {
      calls.push('record');
      return 'recorded';
    },
    settle: async (_h, recorded) => {
      calls.push(recorded ? 'mark' : 'release');
      return true;
    },
    ...over,
  };
  return { deps, calls };
}

test('7 · a phase the phone recorded (staging copy gone) is marked recorded before R2 is asked', async () => {
  const { deps, calls } = phaseDeps({
    onRow: async () => {
      calls.push('onRow');
      return true;
    },
    piecesLanded: async () => {
      calls.push('piecesLanded');
      return false; // the lane's record removed the staging copy
    },
  });
  assert.equal(await landOnePhase(deps), 'recorded');
  assert.deepEqual(calls, ['onRow', 'mark']);
});

test('7 · a failed mark waits, and the next try marks it from the row', async () => {
  let markWorks = false;
  let onRow = false;
  const { deps } = phaseDeps({
    onRow: async () => onRow,
    record: async () => {
      onRow = true; // the lane put it on the row
      return 'recorded';
    },
    settle: async (_h, recorded) => (recorded ? markWorks : true),
  });
  assert.equal(await landOnePhase(deps), 'wait', 'an unmarked phase must not answer recorded');
  markWorks = true;
  // The next try, with the staging copy gone (the lane's record removed it).
  const again = await landOnePhase({ ...deps, piecesLanded: async () => false });
  assert.equal(again, 'recorded', 'the next try must find it on the row, even with the staging copy gone');
});

test('7 · not landed yet gives the lease back; a refusal is the caller’s to hand back; a lease held elsewhere waits', async () => {
  const notYet = phaseDeps({
    piecesLanded: async () => {
      notYet.calls.push('piecesLanded');
      return false;
    },
  });
  assert.equal(await landOnePhase(notYet.deps), 'wait');
  assert.deepEqual(notYet.calls, ['onRow', 'piecesLanded', 'release']);
  const no = phaseDeps({ record: async () => 'refused' });
  assert.equal(await landOnePhase(no.deps), 'refused');
  const busy = phaseDeps({ claim: async () => ({ kind: 'busy' }) });
  assert.equal(await landOnePhase(busy.deps), 'wait');
  assert.deepEqual(busy.calls, []);
  const done = phaseDeps({ claim: async () => ({ kind: 'recorded' }) });
  assert.equal(await landOnePhase(done.deps), 'recorded');
  assert.deepEqual(done.calls, []);
});

test('7 · a HEAD that stalls past the lease records nothing: the lease is given back', async () => {
  let clock = LEASED + 1000;
  const stalled = phaseDeps({
    now: () => clock,
    piecesLanded: async () => {
      stalled.calls.push('piecesLanded');
      clock = LEASED + PENDING_RECORD_LEASE_MS + 5000; // the HEAD hung past the lease
      return true;
    },
  });
  assert.equal(await landOnePhase(stalled.deps), 'wait');
  assert.deepEqual(stalled.calls, ['onRow', 'piecesLanded', 'release'], 'a recorder past its lease called the lane');
});

test('7 · a lease with less than PENDING_RECORD_MIN_LEASE_LEFT_MS left records nothing; with enough, it records', async () => {
  const tight = phaseDeps({ now: () => LEASED + PENDING_RECORD_LEASE_MS - PENDING_RECORD_MIN_LEASE_LEFT_MS + 1 });
  assert.equal(await landOnePhase(tight.deps), 'wait');
  assert.ok(!tight.calls.includes('record'), 'a recorder with under 20 s of lease called the lane');
  const roomy = phaseDeps({ now: () => LEASED + PENDING_RECORD_LEASE_MS - PENDING_RECORD_MIN_LEASE_LEFT_MS });
  assert.equal(await landOnePhase(roomy.deps), 'recorded');
  assert.deepEqual(roomy.calls, ['onRow', 'piecesLanded', 'record', 'mark']);
});

test('7 · every R2 HEAD a landing asks has a hard ceiling', () => {
  const landed = read(LANDED);
  const pieces = landed.slice(landed.indexOf('async function piecesLanded('), landed.indexOf('async function forgetShot('));
  assert.match(pieces, /r2Head\(\{ bucket: BUCKET, key: at, timeoutMs: PENDING_RECORD_HEAD_TIMEOUT_MS \}\)/);
  const r2 = read('lib/r2.ts');
  const head = r2.slice(r2.indexOf('export async function r2Head('), r2.indexOf('export async function r2HeadOutcome('));
  assert.match(head, /abortSignal: AbortSignal\.timeout\(args\.timeoutMs\)/, 'r2Head ignores its timeout');
  assert.ok(PENDING_RECORD_HEAD_TIMEOUT_MS < PENDING_RECORD_MIN_LEASE_LEFT_MS);
});

test('7 · landShot asks the lane’s row before R2, through landOnePhase', () => {
  const landed = read(LANDED);
  const shot = landed.slice(landed.indexOf('async function landShot('), landed.indexOf('function rowHolds('));
  assert.match(shot, /onRow: \(\) => phaseOnRow\(admin, row\)/);
  assert.match(shot, /piecesLanded: \(\) => piecesLanded\(row\)/);
  assert.doesNotMatch(shot, /await piecesLanded\(/, 'landShot asks R2 itself again, ahead of the row');
  assert.match(landed, /export async function seatShotRecorded|seatShotRecorded\(/);
});

// ── 8 · THE SWEEP ROTATES ─────────────────────────────────────────────────────────────────────────────────────────

test('8 · the sweep reads its batch through readSweepBatch (whose order section 9 runs for real)', () => {
  const landed = read(LANDED);
  const sweep = landed.slice(landed.indexOf('export async function landStagedRecords('));
  assert.match(sweep, /await readSweepBatch\(admin, \{/, 'the sweep reads its own batch again');
  assert.doesNotMatch(sweep, /\.order\(/, 'the sweep orders its batch itself, outside the tested reader');
});

// ── 9 · THE CLAIM, RUN FOR REAL against an in-memory twin of papic_pending_records ─────────────────────────────────

type FakeRow = Record<string, unknown>;
const ms = (v: unknown) => Date.parse(String(v));

/** Enough of a PostgREST query builder for lib/papic-upload/staged-claim.ts — every filter it sends, and no more. */
function fakeAdmin(rows: FakeRow[]) {
  let nextId = 1;
  class Query {
    private filters: Array<(r: FakeRow) => boolean> = [];
    private mode: 'select' | 'update' = 'select';
    private patch: FakeRow = {};
    private returning = false;
    private single = false;
    private orders: Array<{ col: string; asc: boolean; nullsFirst: boolean }> = [];
    private lim = Infinity;
    select() {
      if (this.mode === 'update') this.returning = true;
      return this;
    }
    update(patch: FakeRow) {
      this.mode = 'update';
      this.patch = patch;
      return this;
    }
    upsert(row: FakeRow, opts: { onConflict: string }) {
      const keys = opts.onConflict.split(',');
      const hit = rows.find((r) => keys.every((k) => r[k] === row[k]));
      if (hit) Object.assign(hit, row); // ON CONFLICT DO UPDATE SET <exactly the columns sent>
      else rows.push({ pending_id: nextId++, tried_at: null, recorded_at: null, token_used_at: null, ...row });
      return Promise.resolve({ data: null, error: null });
    }
    eq(col: string, v: unknown) {
      this.filters.push((r) => (col.endsWith('_at') ? r[col] != null && ms(r[col]) === ms(v) : r[col] === v));
      return this;
    }
    is(col: string, v: null) {
      this.filters.push((r) => r[col] == v);
      return this;
    }
    lt(col: string, v: string) {
      this.filters.push((r) => r[col] != null && ms(r[col]) < ms(v));
      return this;
    }
    or(expr: string) {
      const parts = expr.split(',').map((p) => {
        const [col, op, ...rest] = p.split('.');
        const v = rest.join('.');
        return (r: FakeRow) => (op === 'is' ? r[col!] == null : r[col!] != null && ms(r[col!]) < ms(v));
      });
      this.filters.push((r) => parts.some((f) => f(r)));
      return this;
    }
    order(col: string, o: { ascending: boolean; nullsFirst?: boolean }) {
      this.orders.push({ col, asc: o.ascending, nullsFirst: !!o.nullsFirst });
      return this;
    }
    limit(n: number) {
      this.lim = n;
      return this;
    }
    maybeSingle() {
      this.single = true;
      return this;
    }
    then<T>(ok: (v: { data: unknown; error: null }) => T) {
      const hit = rows.filter((r) => this.filters.every((f) => f(r)));
      if (this.mode === 'update') {
        for (const r of hit) Object.assign(r, this.patch);
        return Promise.resolve(ok({ data: this.returning ? hit.map((r) => ({ ...r })) : null, error: null }));
      }
      const sorted = [...hit].sort((a, b) => {
        for (const o of this.orders) {
          const x = a[o.col];
          const y = b[o.col];
          if (x == null && y == null) continue;
          if (x == null) return o.nullsFirst ? -1 : 1;
          if (y == null) return o.nullsFirst ? 1 : -1;
          const d = ms(x) - ms(y);
          if (d !== 0) return o.asc ? d : -d;
        }
        return 0;
      });
      const out = sorted.slice(0, this.lim).map((r) => ({ ...r }));
      return Promise.resolve(ok({ data: this.single ? (out[0] ?? null) : out, error: null }));
    }
  }
  return { from: () => new Query() } as unknown as Parameters<typeof claimStagedPhase>[0];
}

const SHOT = { lane: 'seat' as const, ownerId: 'seat-1', clientCaptureId: 'ccid-1', phase: 'record' as const };
const stageWrite = (ccid: string, token: string) => ({
  lane: 'seat' as const,
  event_id: 'ev-1',
  owner_id: 'seat-1',
  actor_user_id: 'u-1',
  client_capture_id: ccid,
  phase: 'record' as const,
  pieces: [],
  payload: {},
  land_token_hash: passTokenDigest(token),
});
const T0 = Date.parse('2026-12-08T10:00:00.000Z');
const MIN = 60_000;

test('9 · a re-stage mid-lease leaves the lease: a second recorder still hears busy', async () => {
  const rows: FakeRow[] = [];
  const admin = fakeAdmin(rows);
  await writeStagedPhase(admin, stageWrite('ccid-1', 'first'), T0);
  const phone = await claimStagedPhase(admin, SHOT, T0 + 1000);
  assert.equal(phone.kind, 'held');
  // The phone re-stages the same phase while its own record holds the lease.
  await writeStagedPhase(admin, stageWrite('ccid-1', 'second'), T0 + 2000);
  const ping = await claimStagedPhase(admin, SHOT, T0 + 3000);
  assert.equal(ping.kind, 'busy', 'a re-stage freed the lease — a second recorder could charge the seat again');
  assert.equal(rows.length, 1);
});

test('9 · a re-stage never reopens a recorded phase', async () => {
  const rows: FakeRow[] = [];
  const admin = fakeAdmin(rows);
  await writeStagedPhase(admin, stageWrite('ccid-1', 'first'), T0);
  const held = await claimStagedPhase(admin, SHOT, T0 + 1000);
  assert.equal(held.kind, 'held');
  assert.equal(await settleStagedClaim(admin, held as HeldClaim, true), true);
  await writeStagedPhase(admin, stageWrite('ccid-1', 'again'), T0 + 10 * MIN);
  assert.equal((await claimStagedPhase(admin, SHOT, T0 + 11 * MIN)).kind, 'recorded');
});

test('9 · a lease given back goes to the BACK of the sweep, behind a phase never tried', async () => {
  const rows: FakeRow[] = [];
  const admin = fakeAdmin(rows);
  await writeStagedPhase(admin, stageWrite('never-lands', 'a'), T0); // the oldest stage
  await writeStagedPhase(admin, stageWrite('landed-later', 'b'), T0 + 30 * MIN);
  const now = T0 + 60 * MIN;
  const tried = await claimStagedPhase(admin, { ...SHOT, clientCaptureId: 'never-lands' }, now - 5 * MIN);
  assert.equal(tried.kind, 'held');
  // Its pieces are not in R2: give back.
  assert.equal(await settleStagedClaim(admin, tried as HeldClaim, false, now - 5 * MIN + 1000), true);
  assert.notEqual(rows[0]!.tried_at, null, 'a give-back cleared the lease to null');
  const { rows: batch } = await readSweepBatch(admin, { nowMs: now, sweepAfterMs: MIN, limit: 1 });
  assert.deepEqual(
    (batch as FakeRow[]).map((r) => r.client_capture_id),
    ['landed-later'],
    'a phase that never lands came back to the front of the queue',
  );
  const { rows: all } = await readSweepBatch(admin, { nowMs: now, sweepAfterMs: MIN, limit: 10 });
  assert.deepEqual((all as FakeRow[]).map((r) => r.client_capture_id), ['landed-later', 'never-lands']);
});

test('9 · a holder whose lease ran out marks nothing; the new holder marks it', async () => {
  const rows: FakeRow[] = [];
  const admin = fakeAdmin(rows);
  await writeStagedPhase(admin, stageWrite('ccid-1', 'first'), T0);
  const slow = await claimStagedPhase(admin, SHOT, T0 + 1000);
  assert.equal(slow.kind, 'held');
  const next = await claimStagedPhase(admin, SHOT, T0 + 1000 + PENDING_RECORD_LEASE_MS + 1);
  assert.equal(next.kind, 'held', 'an expired lease must be takeable');
  assert.equal(await settleStagedClaim(admin, slow as HeldClaim, true), false, 'a stale holder marked the phase');
  assert.equal(rows[0]!.recorded_at, null);
  assert.equal(await settleStagedClaim(admin, next as HeldClaim, true), true);
  assert.notEqual(rows[0]!.recorded_at, null);
});

test('9 · a give-back frees the phase at once: the next ping is not stuck behind it', async () => {
  const rows: FakeRow[] = [];
  const admin = fakeAdmin(rows);
  await writeStagedPhase(admin, stageWrite('ccid-1', 'first'), T0);
  const sweep = await claimStagedPhase(admin, SHOT, T0 + 1000);
  assert.equal(sweep.kind, 'held');
  assert.equal(await settleStagedClaim(admin, sweep as HeldClaim, false, T0 + 2000), true);
  assert.equal((await claimStagedPhase(admin, SHOT, T0 + 3000)).kind, 'held', 'a ping waited out a lease given back');
});

test('9 · a give-back never touches a lease another recorder holds by then', async () => {
  const rows: FakeRow[] = [];
  const admin = fakeAdmin(rows);
  await writeStagedPhase(admin, stageWrite('ccid-1', 'first'), T0);
  const slow = await claimStagedPhase(admin, SHOT, T0 + 1000);
  const later = T0 + 1000 + PENDING_RECORD_LEASE_MS + 1;
  const phone = await claimStagedPhase(admin, SHOT, later);
  assert.equal(phone.kind, 'held');
  await settleStagedClaim(admin, slow as HeldClaim, false, later + 1000);
  assert.equal(rows[0]!.tried_at, (phone as HeldClaim).leasedAt, 'a stale give-back wiped the live lease');
  assert.equal((await claimStagedPhase(admin, SHOT, later + 2000)).kind, 'busy');
});

test('9 · the sweep stalled on a HEAD while the phone took over: the sweep records nothing, the phone’s lease stands', async () => {
  const rows: FakeRow[] = [];
  const admin = fakeAdmin(rows);
  await writeStagedPhase(admin, stageWrite('ccid-1', 'first'), T0);
  let clock = T0 + 1000;
  let phone: StagedClaim | null = null;
  let recordCalls = 0;
  const outcome = await landOnePhase({
    now: () => clock,
    claim: () => claimStagedPhase(admin, SHOT, clock),
    onRow: async () => false,
    piecesLanded: async () => {
      // The HEAD hangs; the lease runs out; the phone's own record takes it.
      clock = T0 + 1000 + PENDING_RECORD_LEASE_MS + 1;
      phone = await claimStagedPhase(admin, SHOT, clock);
      clock += 5000;
      return true;
    },
    record: async () => {
      recordCalls += 1;
      return 'recorded';
    },
    settle: (held, recorded) => settleStagedClaim(admin, held, recorded, clock),
  });
  assert.equal(outcome, 'wait');
  assert.equal(recordCalls, 0, 'the sweep recorded on a lease the phone held — a seat shot charged twice');
  assert.equal((phone as StagedClaim | null)?.kind, 'held');
  assert.equal(rows[0]!.tried_at, (phone as unknown as HeldClaim).leasedAt, 'the sweep’s give-back wiped the phone’s lease');
  assert.equal(rows[0]!.recorded_at, null);
});

test('9 · every route that can hold a lease ends before it runs out', () => {
  for (const route of [...Object.values(ROUTES), 'app/api/papic/landed/route.ts']) {
    const m = /export const maxDuration = (\d+);/.exec(read(route));
    assert.ok(m, `${route}: no maxDuration — a stalled recorder could outlive its lease`);
    assert.ok(Number(m[1]) * 1000 < PENDING_RECORD_LEASE_MS, `${route}: maxDuration ${m[1]}s is not below the lease`);
  }
});
