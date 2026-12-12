/**
 * View as host, step 1: when the host's session stands in for the admin's.
 * Rulings: DECISION_LOG 2026-12-11 (one event · read-only · 30 minutes · logged ·
 * both hosts told) and mechanism A (owner, 12 Dec 2026).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  VIEW_AS_HOST_MINUTES,
  VIEW_AS_HOST_MS,
  dashboardEventIdOf,
  parseViewAsHostGrant,
  viewAsHostMinutesLeft,
  viewAsHostVerdict,
  type ViewAsHostGrant,
} from './view-as-host';

const EVENT = '11111111-1111-4111-8111-111111111111';
const OTHER_EVENT = '22222222-2222-4222-8222-222222222222';
const T0 = 1_800_000_000_000;
const grant: ViewAsHostGrant = {
  v: 1,
  adminUserId: 'admin-1',
  eventId: EVENT,
  hostUserId: 'host-1',
  startedAt: T0,
  expiresAt: T0 + VIEW_AS_HOST_MS,
  accessToken: 'a',
  refreshToken: 'r',
};
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('the owner’s limit is 30 minutes', () => {
  assert.equal(VIEW_AS_HOST_MINUTES, 30);
  assert.equal(VIEW_AS_HOST_MS, 30 * 60 * 1000);
});

test('only that event’s own dashboard paths belong to it', () => {
  assert.equal(dashboardEventIdOf(`/dashboard/${EVENT}`), EVENT);
  assert.equal(dashboardEventIdOf(`/dashboard/${EVENT}/guests?x=1`), EVENT);
  assert.equal(dashboardEventIdOf('/dashboard'), null);
  assert.equal(dashboardEventIdOf('/dashboard/create-event'), null);
  assert.equal(dashboardEventIdOf(`/admin/events/${EVENT}`), null);
  assert.equal(dashboardEventIdOf(`/dashboard/${EVENT}x`), null);
  assert.equal(dashboardEventIdOf(null), null);
});

test('the swap applies only with all four: grant, in time, same admin, same event', () => {
  const at = (over: Partial<Parameters<typeof viewAsHostVerdict>[0]>) =>
    viewAsHostVerdict({ grant, signedInUserId: 'admin-1', path: `/dashboard/${EVENT}/budget`, nowMs: T0 + 1000, ...over });
  assert.equal(at({}), 'apply');
  assert.equal(at({ grant: null }), 'none');
  assert.equal(at({ nowMs: T0 + VIEW_AS_HOST_MS }), 'expired', 'at the 30th minute it is over');
  assert.equal(at({ signedInUserId: 'admin-2' }), 'other_admin', 'a copied cookie is useless to anyone else');
  assert.equal(at({ signedInUserId: null }), 'other_admin');
  assert.equal(at({ path: `/dashboard/${OTHER_EVENT}` }), 'other_path', 'one event only');
  assert.equal(at({ path: '/dashboard' }), 'other_path', 'not the account pages');
  assert.equal(at({ path: '/admin' }), 'other_path', 'the admin console stays the admin’s');
});

test('a cookie claiming more than 30 minutes, or the wrong shape, is no grant', () => {
  assert.ok(parseViewAsHostGrant(grant));
  assert.equal(parseViewAsHostGrant({ ...grant, expiresAt: T0 + VIEW_AS_HOST_MS + 1 }), null);
  assert.equal(parseViewAsHostGrant({ ...grant, v: 2 }), null);
  assert.equal(parseViewAsHostGrant({ ...grant, eventId: 'not-a-uuid' }), null);
  assert.equal(parseViewAsHostGrant({ ...grant, accessToken: '' }), null);
  assert.equal(parseViewAsHostGrant(null), null);
  assert.equal(parseViewAsHostGrant('x'), null);
});

test('time left counts down in whole minutes and stops at zero', () => {
  assert.equal(viewAsHostMinutesLeft(grant, T0), 30);
  assert.equal(viewAsHostMinutesLeft(grant, T0 + 29 * 60_000 + 1), 1);
  assert.equal(viewAsHostMinutesLeft(grant, T0 + VIEW_AS_HOST_MS + 5), 0);
});

test('createClient keeps the admin’s own client unless the verdict is apply', () => {
  const src = read('lib/supabase/server.ts');
  assert.ok(src.includes("if (!sealed) return mine;"), 'no cookie, no extra work');
  assert.ok(src.includes("if (verdict !== 'apply') return mine;"), 'every other verdict is the admin’s own client');
  assert.ok(src.includes('REQUEST_PATH_HEADER'), 'the path comes from the header middleware always overwrites');
});

test('the host client keeps its cookies in memory, never in the admin’s browser', () => {
  const src = read('lib/view-as-host-session.server.ts');
  const body = src.slice(src.indexOf('export async function hostSessionClient'));
  assert.ok(body.includes('getAll: () => jar'), 'reads only the in-memory jar');
  assert.ok(!body.includes('cookies()') && !body.includes('cookieStore'), 'never touches the request’s cookies');
  assert.ok(body.includes('data.user?.id !== grant.hostUserId'), 'refuses a session that is not the host');
});
