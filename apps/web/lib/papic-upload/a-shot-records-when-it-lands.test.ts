/**
 * A SHOT RECORDS WHEN IT LANDS — app 1.1, PR 2 (PLAN § 2, § 9.1b).
 *
 * The phone stages a phase (`op: 'stage'`), hands the bytes to the OS, and the shot is recorded when the file is in
 * R2 — by a one-time cookie-less ping (`POST /api/papic/landed`) or by the sweep's job 0. Four promises hold it:
 *
 *   1. INERT — a stage without `SetnayanBackgroundSend/1` in the user-agent never stages, so it never records. No
 *      shipped build announces it (apps/mobile/capacitor.config.ts).
 *   2. A TOKEN WORKS ONCE — the claim is an atomic compare-and-set on `token_used_at IS NULL`; a second ping answers
 *      `spent` and records nothing.
 *   3. THE WEB LANE IS UNCHANGED — the web's 5-minute PUT, its sign/record/attach ops, and the client lanes.
 *   4. THE RECORD FUNCTION IS SHARED, NEVER COPIED — today's routes and the landed path call ONE function per lane.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { stripComments } from '@/lib/strip-comments';
import {
  APP_BACKGROUND_PUT_TTL_SECONDS,
  BACKGROUND_SEND_UA_MARKER,
  decideLanding,
  hasBackgroundSend,
  readLandToken,
} from '@/lib/papic-upload/background-send';
import { CAPTURE_PUT_TTL_SECONDS } from '@/lib/papic-upload/tiers';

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

// ── 1 · INERT: no token, no stage ────────────────────────────────────────────────────────────────────────────────

test('1 · no shipped build announces background send', () => {
  const cap = readFileSync(join(WEB, '..', 'mobile', 'capacitor.config.ts'), 'utf8');
  const uas = [...cap.matchAll(/appendUserAgent:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(uas.length >= 2, 'expected the iOS and Android user-agent suffixes in capacitor.config.ts');
  for (const ua of uas) assert.equal(hasBackgroundSend(ua), false, `a shipped build announces background send: ${ua}`);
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

test('1 · only stage.server.ts writes a new pending row; only it and landed.server.ts touch the table', () => {
  const touch = filesMatching(/from\('papic_pending_records'\)/).sort();
  assert.deepEqual(touch, [LANDED, STAGE].sort());
  const writers = SOURCES.filter((f) =>
    /from\('papic_pending_records'\)\s*\.(insert|upsert)\(/.test(read(f)),
  );
  assert.deepEqual(writers, [STAGE]);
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

test('3 · the web client never stages and never pings landed', () => {
  for (const f of ['lib/papic-upload/lanes.ts', 'lib/papic-upload/replayer.ts', 'lib/papic-upload/transport.ts']) {
    const src = read(f);
    assert.doesNotMatch(src, /op:\s*'stage'/, `${f} must not send 'stage'`);
    assert.doesNotMatch(src, /\/api\/papic\/landed/, `${f} must not call /api/papic/landed`);
  }
  const callers = filesMatching(/['"`]\/api\/papic\/landed/);
  assert.deepEqual(callers, [], 'nothing in the web app calls /api/papic/landed');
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
