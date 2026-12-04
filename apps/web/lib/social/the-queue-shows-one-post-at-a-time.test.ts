/**
 * 📮 THE SOCIAL QUEUE SHOWS ONE POST AT A TIME, AND ITS SWITCH NEVER ENDS ON THE ERROR PAGE (owner 29 Nov 2026:
 * "fix this page to have a better way to view and manage the upcoming posts" → the approved prototype, Option A).
 *
 *   • the page opens on the post that goes out NEXT; ‹ › step through failed posts first, then the queue by slot; the
 *     chips filter the stepping;
 *   • Move… obeys the governor: only real slots, never onto a taken slot except as the explicit swap, never ahead of a
 *     post's gate; a post Facebook holds is taken back from Facebook FIRST, and a refused delete moves nothing;
 *   • the Autopublish switch: the save is the switch — taking posts back runs inside a time budget and never throws,
 *     and the rest of the flush runs after the response (owner hit "Something on our end didn't work" after OFF saved);
 *   • a Graph "does not exist" on a delete counts as withdrawn ONLY when the Page's scheduled posts prove it gone.
 *
 * Fails on main: lib/social/queue-view.ts, movePost, withdrawAllWithin and goneFromFacebook do not exist there, and
 * updatePublishSettings awaits runSocialFlush() before it redirects.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { fakeAdmin, type Answer, type Call } from './lane-s.fixture';
import { goneFromFacebook, movePost, withdrawAllWithin, withdrawFromFacebook, type FbOps } from './fb-queue';
import { moveTargetRefusal } from './governor';
import {
  filterCounts,
  firstInLine,
  freeSlotsFor,
  gridWeeks,
  openingPost,
  stepFrom,
  steppingOrder,
  swapCandidatesFor,
  whenLabel,
  type QueuePost,
} from './queue-view';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

const ph = (s: string) => new Date(`${s}+08:00`);
const now = ph('2026-12-01T09:00:00');

function post(id: string, at: string | null, over: Partial<QueuePost> = {}): QueuePost {
  return {
    post_id: id,
    title: id,
    body: `Body of ${id}`,
    status: 'scheduled',
    scheduled_for: at ? ph(at).toISOString() : null,
    slot: at ? (at.endsWith('08:00:00') ? 'morning' : at.endsWith('14:00:00') ? 'afternoon' : 'evening') : null,
    publish_after: null,
    hold_until: null,
    media: ['https://media.example/a.jpg'],
    error: null,
    source: 'Library',
    ...over,
  };
}

const QUEUE = [
  post('later', '2026-12-02T08:00:00'),
  post('next', '2026-12-01T14:00:00', { media: [] }),
  post('held', '2026-12-01T20:00:00', { status: 'scheduled_on_fb' }),
  post('broke', '2026-11-30T20:00:00', { status: 'failed', error: 'Graph said no' }),
  post('done', '2026-12-01T08:00:00', { status: 'published' }),
];

// ── One post is the page ────────────────────────────────────────────────────

test('the page opens on the post that goes out NEXT — not a failed one, not a published one', () => {
  assert.equal(openingPost(QUEUE, null)?.post_id, 'next');
  assert.equal(firstInLine(QUEUE)?.post_id, 'next');
  // After a save the page opens on the post it was about (`?at=`).
  assert.equal(openingPost(QUEUE, 'held')?.post_id, 'held');
  assert.equal(whenLabel(QUEUE[1]!.scheduled_for), 'Tue 1 Dec · 2:00 PM');
});

test('‹ › step through failed posts first, then the queue by slot; published posts are done and not stepped', () => {
  assert.deepEqual(steppingOrder(QUEUE).map((p) => p.post_id), ['broke', 'next', 'held', 'later']);
  assert.equal(stepFrom(QUEUE, 'next', 1)?.post_id, 'held');
  assert.equal(stepFrom(QUEUE, 'next', -1)?.post_id, 'broke');
  assert.equal(stepFrom(QUEUE, 'later', 1), null, 'the last post has no next');
});

test('the four chips count and filter what ‹ › steps through', () => {
  assert.deepEqual(filterCounts(QUEUE), { queued: 2, held: 1, failed: 1, nophoto: 1 });
  assert.deepEqual(steppingOrder(QUEUE, 'held').map((p) => p.post_id), ['held']);
  assert.deepEqual(steppingOrder(QUEUE, 'nophoto').map((p) => p.post_id), ['next']);
  assert.equal(stepFrom(QUEUE, 'next', 1, 'queued')?.post_id, 'later');
});

test('the 3-week grid: daily slots per day, a free slot only where nothing sits and the slot is still ahead', () => {
  const weeks = gridWeeks(QUEUE, '2026-12-01', now);
  assert.equal(weeks.length, 3);
  const first = weeks[0]!;
  assert.deepEqual(first.rows.map((r) => r.hour), [8, 10, 12, 14, 16, 18, 20]);
  const day1 = (h: number) => first.rows.find((r) => r.hour === h)!.cells[0]!;
  assert.equal(day1(8).post?.post_id, 'done');
  assert.equal(day1(14).post?.post_id, 'next');
  assert.equal(first.rows.find((r) => r.hour === 8)!.cells[1]!.free, false, 'Wed 2 Dec 8 AM holds "later"');
  assert.equal(first.rows.find((r) => r.hour === 14)!.cells[1]!.free, true);
});

test('the surface draws the one-post queue, and keeps the shipped confirm texts on its actions', () => {
  const surface = read('app/admin/studio/_surfaces/social-queue-surface.tsx');
  assert.match(surface, /<SocialQueueOnePost\b/);
  const one = read('app/admin/studio/_surfaces/social-queue-one-post.tsx');
  for (const shipped of [
    'title="Publish this post now?"',
    "This post won't be published and the sweep won't recompose it. You can't undo a pull.",
    'pendingLabel="Retrying…"',
    'Save copy',
  ]) {
    assert.ok(one.includes(shipped), `the one-post queue lost the shipped "${shipped}"`);
  }
  assert.match(one, /title="Turn Autopublish on\?"/, 'turning Autopublish ON asks first');
  assert.match(one, /role="switch"/);
});

// ── Move… obeys the governor ────────────────────────────────────────────────

test('a move goes only to a real, free, future slot past the post\'s gate', () => {
  const taken = [ph('2026-12-02T08:00:00').toISOString()];
  assert.equal(moveTargetRefusal(ph('2026-12-02T14:00:00'), taken, now), null);
  assert.match(moveTargetRefusal(ph('2026-12-02T15:00:00'), taken, now) ?? '', /8:00 AM, 10:00 AM, 12:00 NN, 2:00 PM, 4:00 PM, 6:00 PM or 8:00 PM/);
  assert.equal(moveTargetRefusal(ph('2026-12-02T12:00:00'), taken, now), null, 'the daily 12:00 is a move target');
  assert.match(moveTargetRefusal(ph('2026-12-02T08:00:00'), taken, now) ?? '', /swap/);
  assert.match(moveTargetRefusal(ph('2026-12-01T08:00:00'), taken, now) ?? '', /already opened/);
  assert.match(moveTargetRefusal(ph('2026-12-02T14:00:00'), taken, now, { publish_after: ph('2026-12-03T00:00:00').toISOString() }) ?? '', /gate/);
  // The sheet offers only what the governor allows.
  const gated = post('gated', '2026-12-05T14:00:00', { publish_after: ph('2026-12-04T00:00:00').toISOString() });
  for (const at of freeSlotsFor([...QUEUE, gated], gated, now)) assert.ok(at.getTime() >= ph('2026-12-04T00:00:00').getTime());
  assert.ok(!swapCandidatesFor([...QUEUE, gated], gated, now).some((q) => q.scheduled_for && new Date(q.scheduled_for) < ph('2026-12-04T00:00:00')));
});

type Row = Record<string, unknown> & { post_id: string };
function moveDb(rows: Row[], opts: { taken?: string[]; uniqueClash?: boolean } = {}) {
  return fakeAdmin((call): Answer | undefined => {
    if (call.table !== 'social_posts') return undefined;
    if (call.action === 'select') {
      const id = call.filters.find(([o, k]) => o === 'eq' && k === 'post_id')?.[2];
      if (id) return { data: rows.find((r) => r.post_id === id) ?? null };
      return { data: (opts.taken ?? []).map((t) => ({ scheduled_for: t })) };
    }
    if (call.action === 'update') {
      if (opts.uniqueClash && 'scheduled_for' in (call.payload as object)) return { error: { code: '23505', message: 'duplicate key' } };
      return { data: [{ post_id: 'x' }] };
    }
    return undefined;
  });
}

function fakeFb(over: { remove?: { ok: true } | { ok: false; error: string }; listed?: Awaited<ReturnType<FbOps['listScheduled']>> } = {}) {
  const log: string[] = [];
  const ops: FbOps = {
    schedule: async () => ({ ok: true, externalId: 'fb_new' }),
    remove: async (id) => {
      log.push(`remove ${id}`);
      return over.remove ?? { ok: true };
    },
    editMessage: async () => ({ ok: true }),
    isPublished: async () => ({ ok: true, published: false }),
    comment: async () => ({ ok: true, commentId: 'c' }),
    listScheduled: async () => {
      log.push('list');
      return over.listed ?? { ok: true, posts: [], complete: true };
    },
  };
  return { ops, log };
}
const updates = (calls: Call[]) => calls.filter((c) => c.action === 'update').map((c) => c.payload as Record<string, unknown>);

const queued = (id: string, at: string, over: Record<string, unknown> = {}): Row => ({
  post_id: id,
  title: id,
  body: `Body of ${id}`,
  status: 'scheduled',
  facebook_post_id: null,
  platform_results: {},
  scheduled_for: ph(at).toISOString(),
  slot: 'morning',
  publish_after: null,
  hold_until: null,
  ...over,
});

test('Move to a free slot: written as the slot\'s instant and kind; a post Facebook holds is taken back FIRST', async () => {
  const { admin, calls } = moveDb([queued('a', '2026-12-02T08:00:00', { status: 'scheduled_on_fb', facebook_post_id: 'fb_a' })]);
  const fb = fakeFb();
  const res = await movePost(admin, 'a', { kind: 'slot', at: ph('2026-12-03T20:00:00') }, fb.ops, now);
  assert.deepEqual(res, { ok: true });
  assert.deepEqual(fb.log, ['remove fb_a']);
  const [back, moved] = updates(calls);
  assert.equal(back?.status, 'scheduled', 'taken back to our queue — the normal flush hands it over again');
  assert.equal(back?.facebook_post_id, null);
  assert.equal(moved?.scheduled_for, ph('2026-12-03T20:00:00').toISOString());
  assert.equal(moved?.slot, 'evening');
});

test('Move: a refused Facebook delete moves nothing; a taken or off-slot target is refused before anything changes', async () => {
  const refused = moveDb([queued('a', '2026-12-02T08:00:00', { status: 'scheduled_on_fb', facebook_post_id: 'fb_a' })]);
  const r1 = await movePost(refused.admin, 'a', { kind: 'slot', at: ph('2026-12-03T20:00:00') }, fakeFb({ remove: { ok: false, error: 'Permissions error' } }).ops, now);
  assert.equal(r1.ok, false);
  assert.equal(updates(refused.calls).length, 0);

  const taken = moveDb([queued('a', '2026-12-02T08:00:00')], { taken: [ph('2026-12-03T20:00:00').toISOString()] });
  const fb = fakeFb();
  const r2 = await movePost(taken.admin, 'a', { kind: 'slot', at: ph('2026-12-03T20:00:00') }, fb.ops, now);
  assert.match(!r2.ok ? r2.error : '', /swap/);
  assert.equal(updates(taken.calls).length, 0);

  const odd = moveDb([queued('a', '2026-12-02T08:00:00')]);
  assert.equal((await movePost(odd.admin, 'a', { kind: 'slot', at: ph('2026-12-03T19:00:00') }, fb.ops, now)).ok, false);
  assert.equal(updates(odd.calls).length, 0);

  const race = moveDb([queued('a', '2026-12-02T08:00:00')], { uniqueClash: true });
  const r3 = await movePost(race.admin, 'a', { kind: 'slot', at: ph('2026-12-03T20:00:00') }, fb.ops, now);
  assert.match(!r3.ok ? r3.error : '', /took that slot/);
});

test('Swap: the two posts trade instants and kinds — the first steps off its slot so the one-per-slot index holds', async () => {
  const { admin, calls } = moveDb([
    queued('a', '2026-12-02T08:00:00'),
    queued('b', '2026-12-04T20:00:00', { slot: 'evening', status: 'scheduled_on_fb', facebook_post_id: 'fb_b' }),
  ]);
  const fb = fakeFb();
  assert.deepEqual(await movePost(admin, 'a', { kind: 'swap', withPostId: 'b' }, fb.ops, now), { ok: true });
  assert.deepEqual(fb.log, ['remove fb_b']);
  const ups = updates(calls);
  assert.equal(ups[0]?.status, 'scheduled', 'b is taken back from Facebook first');
  assert.deepEqual(ups[1], { slot: null, updated_at: ups[1]?.updated_at });
  assert.equal(ups[2]?.scheduled_for, ph('2026-12-02T08:00:00').toISOString());
  assert.equal(ups[2]?.slot, 'morning');
  assert.equal(ups[3]?.scheduled_for, ph('2026-12-04T20:00:00').toISOString());
  assert.equal(ups[3]?.slot, 'evening');

  // Never ahead of a gate: b may not go out before Dec 3, so it cannot take a's Dec 2 slot.
  const gated = moveDb([queued('a', '2026-12-02T08:00:00'), queued('b', '2026-12-04T20:00:00', { publish_after: ph('2026-12-03T00:00:00').toISOString() })]);
  const r = await movePost(gated.admin, 'a', { kind: 'swap', withPostId: 'b' }, fakeFb().ops, now);
  assert.match(!r.ok ? r.error : '', /gate/);
  assert.equal(updates(gated.calls).length, 0);
});

// ── The switch never ends on the error page ─────────────────────────────────

test('the switch: the save is the switch — no flush awaited before the redirect; take-backs are budgeted', () => {
  const actions = read('app/admin/social-queue/actions.ts');
  const start = actions.indexOf('export async function updatePublishSettings');
  const body = actions.slice(start, actions.indexOf('\n}\n', start));
  assert.doesNotMatch(body, /await runSocialFlush\(/, 'a slow or refused Facebook would turn a saved switch into the error page');
  assert.match(body, /after\(\(\) => runSocialFlush\(\)/);
  assert.match(body, /withdrawAllWithin\([^;]*budgetMs/);
  assert.match(body, /try \{[\s\S]*withdrawAllWithin[\s\S]*\} catch/);
  assert.match(body, /okRedirect\('settings_saved'/);
});

test('taking posts back never throws, stops at its budget, and names what it could not take back', async () => {
  const rows = [
    { post_id: 'a', title: 'A', body: 'A', facebook_post_id: 'fb_a', platform_results: {}, scheduled_for: ph('2026-12-02T08:00:00').toISOString() },
    { post_id: 'b', title: 'B', body: 'B', facebook_post_id: 'fb_b', platform_results: {}, scheduled_for: ph('2026-12-02T20:00:00').toISOString() },
  ];
  const { admin } = fakeAdmin((call) => (call.action === 'select' ? { data: rows } : { data: [] }));
  const throwing: FbOps = { ...fakeFb().ops, remove: async () => { throw new Error('socket hang up'); } };
  const res = await withdrawAllWithin(admin, now, throwing);
  assert.equal(res.withdrawn, 0);
  assert.deepEqual(res.left.map((l) => [l.post_id, l.title]), [['a', 'A'], ['b', 'B']]);

  let t = 0;
  const slow = await withdrawAllWithin(fakeAdmin((call) => (call.action === 'select' ? { data: rows } : { data: [] })).admin, now, fakeFb().ops, {
    budgetMs: 15,
    clock: () => (t += 10),
  });
  assert.equal(slow.withdrawn, 1);
  assert.match(slow.left[0]?.error ?? '', /next flush/);
});

test('a delete Graph refuses as "does not exist" counts as withdrawn only when the Page proves the post gone', async () => {
  const missing = 'Unsupported delete request. Object with ID \'fb_a\' does not exist, cannot be loaded due to missing permissions, or does not support this operation';
  const row = { post_id: 'a', facebook_post_id: 'fb_a', platform_results: {}, scheduled_for: ph('2026-12-02T08:00:00').toISOString(), body: 'Hello there' };

  const gone = fakeAdmin(() => ({ data: [] }));
  assert.deepEqual(await withdrawFromFacebook(gone.admin, row, fakeFb({ remove: { ok: false, error: missing } }).ops, 'scheduled', now), { ok: true });
  assert.equal(updates(gone.calls)[0]?.status, 'scheduled');

  // Still listed on the Page (a missing PERMISSION reads the same) → not withdrawn, nothing changes.
  const listed = { ok: true as const, complete: true, posts: [{ id: 'fb_a', message: 'Hello there', scheduledAt: 1 }] };
  assert.equal(await goneFromFacebook(row, missing, fakeFb({ listed }).ops, now), false);
  // An incomplete read proves nothing.
  assert.equal(await goneFromFacebook(row, missing, fakeFb({ listed: { ok: true, posts: [], complete: false } }).ops, now), false);
  // Any other refusal is not "gone".
  assert.equal(await goneFromFacebook(row, 'Permissions error', fakeFb().ops, now), false);
  // A slot already past may have gone out — never assumed gone.
  assert.equal(await goneFromFacebook({ ...row, scheduled_for: ph('2026-12-01T08:00:00').toISOString() }, missing, fakeFb().ops, now), false);
});
