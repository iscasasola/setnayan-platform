/**
 * View as host, step 4: starting it from the event's record, and the bar while it runs.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  VIEW_AS_HOST_REASONS,
  VIEW_AS_HOST_ROUTE,
  cleanViewAsHostReason,
  viewAsHostIntent,
  viewAsHostRefuses,
  viewAsHostSameOrigin,
} from './view-as-host';

const WEB = join(__dirname, '..');
const read = (rel: string) => readFileSync(join(WEB, rel), 'utf8');

test('a reason is one of the tapped ones, never free text', () => {
  assert.equal(cleanViewAsHostReason(VIEW_AS_HOST_REASONS[0]), 'Host asked for help');
  assert.equal(cleanViewAsHostReason('just looking'), null);
  assert.equal(cleanViewAsHostReason(null), null);
  assert.equal(VIEW_AS_HOST_REASONS[0], 'Host asked for help', 'the drawing’s default comes first');
});

test('only start and end are intents', () => {
  assert.equal(viewAsHostIntent('start'), 'start');
  assert.equal(viewAsHostIntent('end'), 'end');
  assert.equal(viewAsHostIntent('START'), null);
  assert.equal(viewAsHostIntent(undefined), null);
});

test('a post is taken only from this site, and a missing Origin is refused', () => {
  assert.equal(viewAsHostSameOrigin('https://setnayan.com', 'setnayan.com'), true);
  assert.equal(viewAsHostSameOrigin('https://evil.example', 'setnayan.com'), false);
  assert.equal(viewAsHostSameOrigin(null, 'setnayan.com'), false);
  assert.equal(viewAsHostSameOrigin('not a url', 'setnayan.com'), false);
});

test('End reaches the route while viewing: the save block lets /api/admin through', () => {
  assert.equal(viewAsHostRefuses({ hasCookie: true, method: 'POST', path: VIEW_AS_HOST_ROUTE }), false);
  assert.ok(VIEW_AS_HOST_ROUTE.startsWith('/api/admin/'));
});

test('the route: origin first, start gated and reasoned, end always lets go, cookies shaped right', () => {
  const src = read('app/api/admin/view-as-host/route.ts');
  const post = src.slice(src.indexOf('export async function POST'));
  assert.ok(post.indexOf('viewAsHostSameOrigin') < post.indexOf('req.formData()'), 'origin is checked before the body is read');
  const end = post.slice(post.indexOf("if (intent === 'end')"), post.indexOf("if (intent !== 'start')"));
  assert.ok(!end.includes('requireAdmin') && !end.includes('adminCanRefusal'), 'End needs only the cookie');
  assert.ok(end.includes('clearBoth('), 'End clears both cookies');
  assert.ok(post.indexOf('adminCanRefusal(VIEW_AS_HOST_AREA, VIEW_AS_HOST_LEVEL)') < post.indexOf('startViewAsHost('), 'gated before anything opens');
  assert.ok(post.indexOf('cleanViewAsHostReason') < post.indexOf('startViewAsHost('), 'a reason before anything opens');
  assert.ok(post.indexOf("endViewAsHost(held, 'pressed_end')", post.indexOf('cleanViewAsHostReason')) < post.indexOf('startViewAsHost('), 'a held session is closed before a new one starts');
  assert.match(post, /res\.cookies\.set\(VIEW_AS_HOST_COOKIE, started\.sealed, \{ \.\.\.base, httpOnly: true \}\)/, 'the sealed grant is never readable by script');
  assert.match(post, /res\.cookies\.set\(VIEW_AS_HOST_MARK_COOKIE, viewAsHostMarkValue\(started\.grant\), \{ \.\.\.base, httpOnly: false \}\)/, 'the marker holds only the event id and the deadline');
  assert.match(post, /maxAge: VIEW_AS_HOST_COOKIE_MAX_AGE_S/, 'both cookies outlive the grant, so its end is seen (step 5)');
});

test('start and end each leave an admin_audit_log row', () => {
  const src = read('lib/view-as-host.server.ts');
  const start = src.slice(src.indexOf('export async function startViewAsHost'), src.indexOf('export async function endViewAsHost'));
  assert.ok(start.includes('action: VIEW_AS_HOST_STARTED') && start.includes('reason: input.reason'));
  const end = src.slice(src.indexOf('export async function endViewAsHost'));
  assert.ok(end.includes('revokeViewAsHostGrant(grant)') && end.includes('action: VIEW_AS_HOST_ENDED'));
});

test('the record offers View as host only when there is a host to view as, and posts to the route', () => {
  const src = read('app/admin/events/[eventId]/page.tsx');
  const block = src.slice(src.indexOf('id="view-as"') - 200, src.indexOf('label="View as host"'));
  assert.ok(block.includes('hosts && hosts.length > 0'), 'no button that cannot work');
  assert.ok(block.includes('action={VIEW_AS_HOST_ROUTE}'));
  assert.ok(block.includes('VIEW_AS_HOST_REASONS.map') && block.includes('defaultChecked={i === 0}'), 'tapped, first picked');
  assert.ok(block.includes('<input type="hidden" name="intent" value="start" />'));
});

test('the bar sits above every page of the event while viewing, with End posting to the route', () => {
  const layout = read('app/dashboard/[eventId]/layout.tsx');
  assert.ok(layout.includes('const viewAsGrant = await viewAsHostGrantNow();'));
  const from = layout.indexOf('const viewAsGrant');
  const bar0 = layout.indexOf('<ViewAsHostBar', from);
  assert.ok(bar0 > from && bar0 < layout.indexOf('<AppRailShell\n', from), 'drawn in the returned tree, before the shell');
  const bar = read('app/dashboard/[eventId]/_components/view-as-host-bar.tsx');
  assert.ok(bar.includes('action={VIEW_AS_HOST_ROUTE} method="post"'));
  assert.ok(bar.includes('name="intent" value="end"'));
  assert.ok(bar.includes('read-only'));
});
