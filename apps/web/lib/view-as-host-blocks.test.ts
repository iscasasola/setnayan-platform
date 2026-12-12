/**
 * View as host, step 2: while viewing, nothing is saved, sent, paid or
 * downloaded as the host. One rule, asked first in middleware.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { VIEW_AS_HOST_FILE_ROUTES, viewAsHostRefuses } from './view-as-host';

const EVENT = '11111111-1111-4111-8111-111111111111';
const refuses = (method: string, path: string, hasCookie = true) => viewAsHostRefuses({ hasCookie, method, path });

test('without the cookie nothing is refused', () => {
  assert.equal(refuses('POST', `/dashboard/${EVENT}/guests`, false), false);
  assert.equal(refuses('GET', `/dashboard/${EVENT}/guests/export`, false), false);
});

test('while viewing, every save on a host page or route is refused', () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'post']) {
    assert.equal(refuses(method, `/dashboard/${EVENT}/guests`), true, `${method} on a host page`);
  }
  assert.equal(refuses('POST', '/api/papic/upload'), true, 'an API write');
  assert.equal(refuses('POST', '/dashboard'), true, 'the account pages');
  assert.equal(refuses('POST', '/checkout/pay'), true, 'paying');
});

test('while viewing, looking is allowed and the admin console keeps working', () => {
  assert.equal(refuses('GET', `/dashboard/${EVENT}/guests`), false);
  assert.equal(refuses('HEAD', `/dashboard/${EVENT}`), false);
  assert.equal(refuses('POST', `/admin/events/${EVENT}`), false, 'the admin’s own console never runs as the host');
  assert.equal(refuses('POST', '/api/admin/anything'), false);
  assert.equal(refuses('POST', '/auth/signout'), false, 'signing out is never blocked');
  assert.equal(refuses('POST', '/administrator'), true, 'a look-alike prefix is not the console');
});

test('while viewing, no host file leaves, even as a GET', () => {
  for (const r of VIEW_AS_HOST_FILE_ROUTES) {
    assert.equal(refuses('GET', `/dashboard/${EVENT}/${r}`), true, r);
    assert.equal(refuses('GET', `/dashboard/${EVENT}/${r}/?x=1`), true, `${r} with a query`);
  }
});

test('every route.ts under the host dashboard is on the file list', () => {
  const root = join(process.cwd(), 'app/dashboard/[eventId]');
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (name === 'route.ts' || name === 'route.tsx') found.push(relative(root, dir).split('\\').join('/'));
    }
  };
  walk(root);
  const segments = found.map((f) => f.replace(/\([^)]*\)\//g, '')).sort();
  const missing = segments.filter((s) => !(VIEW_AS_HOST_FILE_ROUTES as readonly string[]).includes(s));
  assert.deepEqual(missing, [], 'a new host file route must be refused while viewing: add it to VIEW_AS_HOST_FILE_ROUTES');
  assert.ok(segments.length > 0, 'the walk found the routes');
});

test('the block runs first in the routing, right behind the sign-in gate', () => {
  const src = readFileSync(join(process.cwd(), 'middleware.ts'), 'utf8');
  const start = src.indexOf('async function middlewareCore(');
  const block = src.indexOf('viewAsHostRefuses(', start);
  const firstOther = src.indexOf('const { pathname, search } = request.nextUrl', start);
  assert.ok(start >= 0 && block > start && block < firstOther, 'the read-only check comes first');
  assert.ok(src.includes('request.cookies.has(VIEW_AS_HOST_COOKIE)'));
});
