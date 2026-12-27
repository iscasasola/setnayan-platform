/**
 * 🗂 EVERY PHOTO GOES TO THE COUPLE'S DRIVE, ONCE (27 Dec 2026). One request gives at most 1,000 rows and says nothing about
 * the rest. A release reads both cameras' lists and the list of files already copied to their end; when it cannot tell
 * what is copied already, it sends nothing. The stand-in database caps every request at 1,000 rows, as the real one does.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const need = createRequire(import.meta.url);
type Row = Record<string, unknown>;
const CAP = 1000;
let db: Record<string, Row[]> = {};
let refuse: (table: string, verb: string, asked: number) => boolean = () => false;
let afterPage: (table: string, asked: number) => void = () => {};
let asked: Record<string, number> = {};
let made = 0;
let inDrive: string[] = [];
let told: Array<{ title: string; body: string }> = [];
let beforeCopy: (key: string) => void = () => {};

function from(table: string) {
  const preds: Array<(r: Row) => boolean> = [];
  let verb = 'select';
  let patch: unknown = null;
  let limit = Infinity;
  let head = false;
  let by: string | null = null;
  let counted = false;
  const run = () => {
    const n = (asked[`${table} ${verb}`] = (asked[`${table} ${verb}`] ?? 0) + 1);
    if (refuse(table, verb, n)) return { data: null, error: { message: 'refused' }, count: null };
    if (verb === 'insert' || verb === 'upsert') {
      const rows = (Array.isArray(patch) ? patch : [patch]) as Row[];
      const same = (r: Row) => (db[table] ??= []).find((x) => verb === 'upsert' && x.source_table === r.source_table && x.source_photo_id === r.source_photo_id);
      for (const r of rows) {
        const old = same(r);
        if (old) Object.assign(old, r);
        else (db[table] ??= []).push({ job_id: 'job', artifact_id: `a-${++made}`, uploaded_files: 0, failed_files: 0, uploaded_bytes: 0, drive_file_id: null, ...r });
      }
      return { data: [{ job_id: 'job' }], error: null, count: null };
    }
    let hit = (db[table] ?? []).filter((r) => preds.every((p) => p(r)));
    if (verb === 'update') for (const r of hit) Object.assign(r, patch);
    if (by) hit = [...hit].sort((a, b) => (String(a[by!]) < String(b[by!]) ? -1 : 1));
    const answer = { data: head ? [] : hit.slice(0, Math.min(limit, CAP)).map((r) => ({ ...r })), error: null, count: counted ? hit.length : null };
    if (counted) afterPage(table, n);
    return answer;
  };
  const q: Record<string, unknown> = {};
  q.select = (_: string, o?: { count?: string; head?: boolean }) => ((counted = o?.count === 'exact'), (head = o?.head === true), q);
  q.lt = (c: string, v: number) => (preds.push((r) => Number(r[c]) < v), q);
  q.gte = (c: string, v: number) => (preds.push((r) => Number(r[c]) >= v), q);
  q.in = (c: string, v: unknown[]) => (preds.push((r) => v.includes(r[c])), q);
  for (const v of ['insert', 'upsert', 'update']) q[v] = (p: unknown) => ((verb = v), (patch = p), q);
  q.eq = (c: string, v: unknown) => (preds.push((r) => r[c] === v), q);
  q.is = (c: string, v: unknown) => (preds.push((r) => (r[c] ?? null) === v), q);
  q.not = (c: string, _: string, v: unknown) => (preds.push((r) => (r[c] ?? null) !== v), q);
  q.gt = (c: string, v: string) => (preds.push((r) => String(r[c]) > v), q);
  q.order = (c: string) => ((by = c), q);
  q.limit = (n: number) => ((limit = n), q);
  q.single = q.maybeSingle = async () => {
    const a = run();
    return { ...a, data: a.data?.[0] ?? null };
  };
  q.then = (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(run()).then(ok, bad);
  return q;
}
{
  const Mod = need('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('lib/supabase/admin')) return { createAdminClient: () => ({ from }) };
    if (request.endsWith('lib/drive-upload')) return { readR2Object: async (k: string) => (beforeCopy(k), Buffer.from('x')), uploadFileToDrive: async (f: { fileName: string }) => (inDrive.push(f.fileName), `drive-${f.fileName}`) };
    if (request.endsWith('lib/oauth-token-vault')) return { openStoredToken: (t: string) => t, upgradeLegacyTokens: async () => {} };
    if (request.endsWith('lib/notification-emit')) return { emitNotification: async (n: { title: string; body: string }) => void told.push(n) };
    if (request.endsWith('lib/papic-drive')) return {};
    return load.call(this, request, ...rest);
  };
}
const { enqueueRelease, filesLeftOut, processBatchForEvent } = need('./photo-delivery-release') as typeof import('./photo-delivery-release');

const id = (i: number) => `p-${String(i).padStart(5, '0')}`;
const photo = (i: number, over: Row = {}): Row => ({ photo_id: id(i), event_id: 'ev', moderation_state: 'clean', hidden_at: null, r2_object_key: `seat/${id(i)}`, size_bytes: 1, thumb_r2_key: null, ...over });
const capture = (i: number, over: Row = {}): Row => ({ capture_id: id(i), event_id: 'ev', moderation_state: 'clean', hidden_at: null, r2_object_key: `guest/${id(i)}`, orig_bytes: 1, thumb_r2_key: null, tile_r2_key: null, ...over });
const copied = (i: number, over: Row = {}): Row => ({ artifact_id: id(i), event_id: 'ev', r2_object_key: `seat/${id(i)}`, drive_file_id: `drive-${i}`, ...over });
const arrivedRow = (i: number): Row => ({ artifact_id: id(i), event_id: 'ev', source_table: 'papic_photos', source_photo_id: id(i), r2_object_key: `seat/${id(i)}`, drive_file_id: `drive-${i}`, attempt_count: 0 });
const many = (n: number, make: (i: number) => Row) => Array.from({ length: n }, (_, i) => make(i));
const release = () => enqueueRelease({ eventId: 'ev', userId: 'u' });
const sent = () => (db.photo_delivery_artifacts ?? []).map((r) => r.r2_object_key as string);
beforeEach(() => {
  asked = {};
  inDrive = [];
  told = [];
  beforeCopy = () => {};
  refuse = () => false;
  afterPage = () => {};
  db = { events: [{ event_id: 'ev', photo_delivery_status: 'connected', photo_delivery_folder_id: 'f' }], papic_photos: many(1001, photo), papic_guest_captures: many(1001, capture), drive_copy_artifacts: [] };
});

test('1,001 photos of each camera: every one is sent, once', async () => {
  assert.deepEqual(await release(), { ok: true, jobId: 'job', totalFiles: 2002, alreadyComplete: false });
  assert.equal(new Set(sent()).size, 2002);
  assert.equal(sent().length, 2002);
});

test('1,001 files already in the Drive: none is sent a second time', async () => {
  db.drive_copy_artifacts = many(1001, copied);
  const r = await release();
  assert.ok(r.ok && r.totalFiles === 1001);
  assert.ok(sent().every((k) => k.startsWith('guest/')));
});

test('a list that is not whole sends nothing and writes no release', async () => {
  db.drive_copy_artifacts = many(1001, copied);
  for (const table of ['papic_photos', 'papic_guest_captures', 'drive_copy_artifacts', 'photo_delivery_artifacts']) {
    db.photo_delivery_artifacts = table === 'photo_delivery_artifacts' ? many(1001, (i) => arrivedRow(i)) : [];
    const before = sent().length;
    for (const page of [1, 2]) {
      asked = {};
      refuse = (t, v, n) => t === table && v === 'select' && n === page;
      assert.deepEqual(await release(), { ok: false, reason: `${table}_query:refused` });
      assert.deepEqual([sent().length, db.photo_delivery_jobs ?? []], [before, []]);
    }
  }
});

test('files copied while the list is read push no other one out of sight', async () => {
  db.drive_copy_artifacts = many(1001, (i) => copied(i + 10));
  afterPage = (table, n) => {
    if (table === 'drive_copy_artifacts' && n === 1) db.drive_copy_artifacts!.push(...many(5, (i) => copied(i)));
    if (table === 'papic_guest_captures' && n === 1) db.papic_guest_captures!.splice(0, 5);
  };
  const r = await release();
  assert.ok(r.ok);
  const seat = sent().filter((k) => k.startsWith('seat/'));
  assert.deepEqual(seat, many(10, (i) => ({ k: `seat/${id(i)}` })).map((x) => x.k), 'a file already in the Drive was sent again');
  assert.equal(sent().length - seat.length, 1001);
});

test('still never sent: held back, taken back, not arrived yet', async () => {
  db.papic_photos = [photo(0, { moderation_state: 'pending' }), photo(1, { hidden_at: 'x' }), photo(2, { thumb_r2_key: `seat/${id(2)}` }), photo(3)];
  db.papic_guest_captures = [capture(0, { r2_object_key: null })];
  await release();
  assert.deepEqual(sent(), [`seat/${id(3)}`]);
});

test('the list was only partly written down: that release is closed, not left running', async () => {
  refuse = (t, v, n) => t === 'photo_delivery_artifacts' && v === 'upsert' && n === 3;
  const r = await release();
  assert.equal(r.ok, false);
  assert.equal(db.photo_delivery_jobs![0]!.status, 'failed');
  assert.equal(db.events![0]!.photo_delivery_status, 'connected');
});

/** Three photos of one camera, one of the other; the release written down, the Drive connected. */
async function pressed() {
  db.papic_photos = many(3, photo);
  db.papic_guest_captures = [capture(7)];
  db.oauth_grants = [{ event_id: 'ev', provider: 'drive', access_token: 't', refresh_token: 't', access_token_expires_at: new Date(Date.now() + 9e6).toISOString(), revoked_at: null }];
  db.event_members = [{ event_id: 'ev', user_id: 'u', member_type: 'couple' }];
  assert.ok((await release()).ok);
}
const run = () => processBatchForEvent({ eventId: 'ev', batchSize: 6 });

test('its state again, just before the copy: taken back, held back, refused, deleted or gone from its file stays out; the couple reads the counts', async () => {
  const changes: Array<[string, () => void]> = [
    ['taken back', () => void (db.papic_photos![1]!.hidden_at = 'x')],
    ['held back', () => void (db.papic_photos![1]!.moderation_state = 'consent_withheld')],
    ['refused', () => void (db.papic_photos![1]!.moderation_state = 'nsfw_blocked')],
    ['deleted', () => void db.papic_photos!.splice(1, 1)],
    ['only its small copy left', () => void (db.papic_photos![1]!.thumb_r2_key = `seat/${id(1)}`)],
  ];
  for (const [what, change] of changes) {
    db = { events: [{ event_id: 'ev', photo_delivery_status: 'connected', photo_delivery_folder_id: 'f' }], drive_copy_artifacts: [] };
    inDrive = [];
    told = [];
    await pressed();
    change();
    assert.equal((await run()).status, 'complete', what);
    assert.deepEqual(inDrive.sort(), [id(0), id(2), id(7)], what);
    assert.equal(await filesLeftOut({ from } as never, 'job'), 1, what);
    assert.match(told[0]!.body, /^3 of 4 photos uploaded to .*1 was left out\./, what);
    assert.doesNotMatch(told[0]!.body, /taken|held|blocked|hidden|guest/i, what);
  }
});

test('taken back while another one is being copied: the next one is asked about in its own turn', async () => {
  await pressed();
  beforeCopy = (k) => {
    if (k === `seat/${id(0)}`) db.papic_guest_captures![0]!.hidden_at = 'x';
  };
  await run();
  assert.deepEqual(inDrive.sort(), [id(0), id(1), id(2)]);
});

test('its state could not be read: not sent, not failed, not left out; the next run sends it', async () => {
  await pressed();
  refuse = (t, v) => t === 'papic_photos' && v === 'select';
  assert.equal((await run()).status, 'idle');
  assert.ok(!inDrive.some((f) => f !== id(7)));
  assert.equal(await filesLeftOut({ from } as never, 'job'), 0);
  assert.ok(db.photo_delivery_artifacts!.every((a) => a.attempt_count === 0));
  assert.notEqual(db.photo_delivery_jobs![0]!.status, 'complete');
  refuse = () => false;
  assert.equal((await run()).status, 'complete');
  assert.deepEqual(inDrive.sort(), [id(0), id(1), id(2), id(7)]);
});

test('back again, or failed before: a new release sends it', async () => {
  await pressed();
  db.papic_photos![1]!.hidden_at = 'x';
  await run();
  db.papic_photos![1]!.hidden_at = null;
  const failed = db.photo_delivery_artifacts!.find((a) => a.source_photo_id === id(2))!;
  Object.assign(failed, { drive_file_id: null, attempt_count: 5, last_error_text: 'x' });
  inDrive = [];
  db.photo_delivery_jobs = [];
  assert.ok((await release()).ok);
  assert.equal((await run()).status, 'complete');
  assert.deepEqual(inDrive.sort(), [id(1), id(2)]);
});

test('what an earlier release sent is no part of the next one, also past 1,000', async () => {
  db.photo_delivery_artifacts = many(1001, arrivedRow);
  assert.deepEqual(await release(), { ok: true, jobId: 'job', totalFiles: 1001, alreadyComplete: false });
  db = { events: db.events!, papic_photos: many(3, photo), papic_guest_captures: [], drive_copy_artifacts: [], photo_delivery_artifacts: many(3, arrivedRow) };
  db.events![0]!.photo_delivery_status = 'complete';
  assert.deepEqual(await release(), { ok: true, jobId: 'job', totalFiles: 0, alreadyComplete: true });
});

test('one file that never arrives is one file, not five; then a retry sends it and says 1 of 1', async () => {
  await pressed();
  let down = true;
  beforeCopy = (k) => {
    if (k === `seat/${id(0)}`) db.papic_photos![2]!.hidden_at = 'x';
    if (down && k === `seat/${id(1)}`) throw new Error('no answer');
  };
  for (let i = 0; i < 9 && (await run()).status === 'running'; i++);
  assert.deepEqual([db.events![0]!.photo_delivery_status, db.events![0]!.photo_delivery_failed_count, db.photo_delivery_jobs![0]!.failed_files], ['failed', 1, 1]);
  assert.match(told[0]!.body, /^1 photo couldn’t be uploaded .*1 was left out\./);
  down = false;
  db.photo_delivery_jobs = [];
  const again = await release();
  assert.ok(again.ok && again.totalFiles === 1);
  assert.equal((await run()).status, 'complete');
  assert.match(told[1]!.body, /^1 of 1 photo uploaded/);
  assert.equal(db.events![0]!.photo_delivery_failed_count, 0);
});
