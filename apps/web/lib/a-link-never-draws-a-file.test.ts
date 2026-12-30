/**
 * 🔗 GUARD — A LINK ON SCREEN NEVER FETCHES A FILE (sweep, 30 Dec 2026). `<Link>` asks for its page as soon as it is on
 * screen. When the address is a `route.ts` (a PDF, a zip, a sign-out) that runs the whole route for nobody: the recap
 * page had the keepsake magazine drawn on every visit. Such a link is a plain `<a>`, or carries `prefetch={false}`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const APP = join(__dirname, '..', 'app');
const files: string[] = [];
(function walk(dir: string) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) walk(join(dir, e.name));
    else files.push(join(dir, e.name));
  }
})(APP);

const routes = files
  .filter((f) => /\/route\.tsx?$/.test(f))
  .map((f) => `/${relative(APP, join(f, '..'))}`.replace(/\/\([^)]*\)/g, ''))
  .map((r) => new RegExp(`^${r.split('/').map((s) => (s.startsWith('[') ? '[^/]+' : s.replace(/[.*+?^${}()|\\]/g, '\\$&'))).join('/')}$`));

/** The `<Link>`s in one file that would run a route handler by being seen. */
function eager(src: string): string[] {
  return [...src.matchAll(/<Link\b([\s\S]*?)>/g)].flatMap((m) => {
    const tag = m[1] ?? '';
    const href = /href=(?:"([^"]+)"|\{`([^`]+)`\})/.exec(tag);
    const to = (href?.[1] ?? href?.[2] ?? '').replace(/\$\{[^}]*\}/g, 'x').split(/[?#]/)[0] ?? '';
    return to.startsWith('/') && !tag.includes('prefetch={false}') && routes.some((r) => r.test(to)) ? [to] : [];
  });
}

test('the check can see one', () => {
  assert.ok(routes.length > 50);
  assert.deepEqual(eager('<Link href={`/dashboard/${eventId}/studio/papic/magazine`} className="x">'), ['/dashboard/x/studio/papic/magazine']);
  assert.deepEqual(eager('<Link prefetch={false} href={`/dashboard/${eventId}/studio/papic/magazine`}>'), []);
});

test('no link on any screen runs a route by being seen', () => {
  const found = files.filter((f) => f.endsWith('.tsx') && !f.includes('.test.')).flatMap((f) => eager(readFileSync(f, 'utf8')).map((to) => `${relative(APP, f)} → ${to}`));
  assert.deepEqual(found, [], 'use a plain <a>, or prefetch={false}');
});
