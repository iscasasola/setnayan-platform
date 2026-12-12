/**
 * View as host, step 6: BOTH HOSTS ARE TOLD BY EMAIL, NOW (owner ruling 26, 2026-12-11).
 *
 * The sheet promises it to the admin, so the promise and the send are held together: the sheet line may not stay if
 * the send goes, and the send must reach every host (not only the one whose session is opened), by email, with the
 * reason the admin tapped.
 *
 * SABOTAGE (each seen red, restored): drop the after() call in the route · add .limit(1) to the host read · change
 * the type to 'help_ticket_replied' · put 'security_alert' in MARKETING_GATED_EMAIL_TYPES · drop `Reason:` from the copy.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { VIEW_AS_HOST_MINUTES, VIEW_AS_HOST_REASONS, viewAsHostHostNotice } from './view-as-host';

const WEB = join(__dirname, '..');
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

function setMembers(src: string, name: string): string[] {
  const start = src.indexOf(`const ${name}`);
  assert.ok(start > -1, `${name} moved — this guard is blind`);
  const open = src.indexOf('new Set([', start);
  const close = src.indexOf(']);', open);
  return [...src.slice(open, close).matchAll(/'([a-z_0-9]+)'/g)].map((m) => m[1]!);
}

test('the notice says why, what the admin cannot do, when it ends, and when it started (Manila time)', () => {
  const at = Date.UTC(2026, 11, 12, 2, 5); // 10:05 in Manila
  const n = viewAsHostHostNotice({ reason: VIEW_AS_HOST_REASONS[0], minutes: VIEW_AS_HOST_MINUTES, atMs: at });
  assert.equal(n.title, 'A Setnayan admin is viewing your event');
  assert.match(n.body, /Reason: Host asked for help\./);
  assert.match(n.body, /Nothing can be changed, sent or paid\./);
  assert.match(n.body, new RegExp(`within ${VIEW_AS_HOST_MINUTES} minutes`));
  assert.match(n.body, /December 12, 2026/);
  assert.match(n.body, /10:05/);
  assert.match(n.body, /\(Philippine time\)/);
});

test('every host is told, as security_alert, which emails everyone', () => {
  const server = code('lib/view-as-host.server.ts');
  const fn = server.slice(server.indexOf('export async function tellHostsViewAsHostStarted'));
  const body = fn.slice(0, fn.indexOf('\n}\n'));
  assert.match(body, /\.from\('event_members'\)[\s\S]*\.eq\('member_type', 'couple'\)/);
  assert.doesNotMatch(body, /\.limit\(/, 'only one host would be told');
  assert.match(body, /hostIds\.map\(/);
  assert.match(body, /type: 'security_alert'/);

  const emit = code('lib/notification-emit.ts');
  assert.ok(setMembers(emit, 'EMAIL_ENABLED_TYPES').includes('security_alert'), 'security_alert no longer emails');
  assert.ok(
    !setMembers(emit, 'MARKETING_GATED_EMAIL_TYPES').includes('security_alert'),
    'security_alert would email only hosts who opted into marketing',
  );
});

test('the route tells the hosts after a start succeeds, and after the response', () => {
  const route = code('app/api/admin/view-as-host/route.ts');
  const ok = route.indexOf('if (!started.ok) return');
  const tell = route.indexOf('after(() => tellHostsViewAsHostStarted({ eventId, reason, atMs: startedAt }))');
  const sets = route.indexOf('res.cookies.set(VIEW_AS_HOST_COOKIE');
  assert.ok(ok > -1 && tell > ok, 'hosts are told before the start is known to have worked, or not at all');
  assert.ok(sets > tell, 'the tell moved below the cookies — check it still runs on every successful start');
  assert.match(route, /import \{ NextResponse, after, type NextRequest \} from 'next\/server'/);
});

test('the sheet promises the email only while the route sends it', () => {
  const page = code('app/admin/events/[eventId]/page.tsx');
  const route = code('app/api/admin/view-as-host/route.ts');
  assert.match(page, /<li>Both hosts are told by email, now\.<\/li>/);
  assert.match(route, /tellHostsViewAsHostStarted\(/);
});
