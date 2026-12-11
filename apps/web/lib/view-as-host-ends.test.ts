/**
 * View as host, step 5: it ends by itself after the time limit, closes the host's session, and says so.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  VIEW_AS_HOST_COOKIE_MAX_AGE_S,
  VIEW_AS_HOST_MINUTES,
  VIEW_AS_HOST_MS,
  VIEW_AS_HOST_NOTICE,
  VIEW_AS_HOST_TIMED_OUT_PATH,
  parseViewAsHostMark,
  viewAsHostMarkValue,
  viewAsHostTimedOut,
} from './view-as-host';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');
const EVENT = '11111111-1111-4111-8111-111111111111';
const T_END = 1_800_000_000_000;
const mark = viewAsHostMarkValue({ eventId: EVENT, expiresAt: T_END });
const timedOut = (over: Partial<Parameters<typeof viewAsHostTimedOut>[0]> = {}) =>
  viewAsHostTimedOut({ markValue: mark, method: 'GET', path: `/dashboard/${EVENT}/guests`, nowMs: T_END, ...over });

test('the marker carries the event and the deadline, and nothing malformed parses', () => {
  assert.deepEqual(parseViewAsHostMark(mark), { eventId: EVENT, expiresAt: T_END });
  assert.equal(parseViewAsHostMark(EVENT), null, 'an old marker without a deadline is not a deadline');
  assert.equal(parseViewAsHostMark(`${EVENT}.soon`), null);
  assert.equal(parseViewAsHostMark('x.123'), null);
  assert.equal(parseViewAsHostMark(''), null);
});

test('the first page load at or after the deadline is sent to be ended; before it, nothing happens', () => {
  assert.equal(timedOut({ nowMs: T_END - 1 }), false);
  assert.equal(timedOut(), true);
  assert.equal(timedOut({ path: '/admin/events' }), true, 'anywhere — the host session closes as soon as it is seen');
  assert.equal(timedOut({ method: 'POST' }), false, 'a save is the block’s, not this');
  assert.equal(timedOut({ path: VIEW_AS_HOST_TIMED_OUT_PATH }), false, 'never the route itself (no loop)');
  assert.equal(timedOut({ markValue: undefined }), false);
});

test('the cookies outlive the grant, so a deadline passed while the tab was closed is still seen', () => {
  assert.ok(VIEW_AS_HOST_COOKIE_MAX_AGE_S * 1000 > VIEW_AS_HOST_MS);
});

test('middleware asks it right after the save block, and redirects to the timed-out route', () => {
  const src = read('middleware.ts');
  const body = src.slice(src.indexOf('async function middlewareCore('));
  const block = body.indexOf('viewAsHostRefuses(');
  const ends = body.indexOf('viewAsHostTimedOut(');
  assert.ok(block > 0 && ends > block, 'the save block stays first');
  assert.ok(ends < body.indexOf('doorRoute('), 'before any routing');
  assert.ok(body.slice(ends, ends + 500).includes('NextResponse.redirect(new URL(VIEW_AS_HOST_TIMED_OUT_PATH'));
});

test('the timed-out route trusts the sealed grant, not the marker, and closes the host session', () => {
  const src = read('app/api/admin/view-as-host/timed-out/route.ts');
  const get = src.slice(src.indexOf('export async function GET'));
  assert.ok(get.includes('openViewAsHostGrant('), 'decided by the sealed grant');
  const notYet = get.slice(get.indexOf('if (nowMs < grant.expiresAt)'), get.indexOf("endViewAsHost(grant, 'timed_out'"));
  assert.ok(notYet.includes('viewAsHostMarkValue(grant)'), 'a wrong marker is rewritten, so it cannot loop');
  assert.ok(!notYet.includes('endViewAsHost'), 'a viewing with time left is never ended here');
  assert.ok(get.includes("endViewAsHost(grant, 'timed_out', nowMs)"));
  assert.ok(get.includes('?view_as=timed_out'));
  assert.ok(get.includes('clearBoth('));
});

test('the admin is told it ended by itself, in the minutes the rule uses', () => {
  assert.ok(VIEW_AS_HOST_NOTICE.timed_out.includes(`${VIEW_AS_HOST_MINUTES} minutes`));
});

test('the bar leaves at the deadline, on the server’s clock, so an open tab never sits on host pages past it', () => {
  const bar = read('app/dashboard/[eventId]/_components/view-as-host-bar.tsx');
  assert.ok(bar.includes('window.location.assign(VIEW_AS_HOST_TIMED_OUT_PATH)'));
  assert.ok(bar.includes('Math.max(0, msLeft)'));
});
