/**
 * A save on a page that rises over another, answered with a redirect, must draw the whole page it names — or the screen
 * waits for good (`lib/after-a-save-moves.ts`). Sabotage: drop the call in middleware.ts → (3) red; keep `next-url` on
 * the marked request → (1) red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { AFTER_A_SAVE_HEADER, markTheMoveAfterASave } from './after-a-save-moves';
import { stripComments } from './strip-comments';

const WEB = join(__dirname, '..');
const read = (p: string) => stripComments(readFileSync(join(WEB, p), 'utf8'));

test('(1) the page drawn inside a save’s answer is asked for whole; the save itself keeps where it was pressed', () => {
  const save = new Headers({ 'next-action': 'abc', 'next-url': '/vendor-dashboard' });
  markTheMoveAfterASave('POST', save);
  assert.equal(save.get('next-url'), '/vendor-dashboard', 'the save lost the page it was pressed on: Next would look for it on another page');
  assert.equal(save.get(AFTER_A_SAVE_HEADER), '1');
  // Next hands the save's headers on, without the action's own (`createRedirectRenderResult`).
  const page = new Headers(save);
  page.delete('next-action');
  markTheMoveAfterASave('GET', page);
  assert.equal(page.get('next-url'), null, 'the page comes back as the risen one with nothing under it');
  assert.equal(page.get(AFTER_A_SAVE_HEADER), null);
});

test('(2) a tap that opens a risen page still rises, and a plain form post is not a save of ours', () => {
  const tap = new Headers({ rsc: '1', 'next-url': '/vendor-dashboard/services' });
  markTheMoveAfterASave('GET', tap);
  assert.equal(tap.get('next-url'), '/vendor-dashboard/services');
  const post = new Headers({ 'next-url': '/x' });
  markTheMoveAfterASave('POST', post);
  assert.equal(post.get(AFTER_A_SAVE_HEADER), null);
});

test('(3) every request passes it before any page is chosen', () => {
  const src = read('middleware.ts');
  const body = src.slice(src.indexOf('export async function middleware('), src.indexOf('async function middlewareCore('));
  const at = body.indexOf('markTheMoveAfterASave(request.method, request.headers)');
  assert.ok(at > 0 && at < body.indexOf('sessionFirst(request, middlewareCore)'));
});

test('(4) Next still builds that request the way this stands on', () => {
  const next = createRequire(join(WEB, 'package.json')).resolve('next/dist/server/app-render/action-handler.js');
  const src = readFileSync(next, 'utf8');
  const fn = src.slice(src.indexOf('async function createRedirectRenderResult('));
  assert.match(fn, /const forwardedHeaders = getForwardedHeaders\(req, res\);/, 'the page is asked for without the save’s headers: the mark no longer travels');
  assert.match(fn, /forwardedHeaders\.delete\(_approuterheaders\.NEXT_ROUTER_STATE_TREE_HEADER\)/, 'read lib/after-a-save-moves.ts again: Next may no longer need it');
  assert.match(fn, /forwardedHeaders\.delete\(_approuterheaders\.ACTION_HEADER\)/);
});

test('(5) a refused service card is ANSWERED: no refusal moves the open maker to another address', () => {
  const src = read('app/vendor-dashboard/services/actions.ts');
  const at = src.indexOf('export async function commitVendorService(');
  const end = src.indexOf('\nexport ', at + 10);
  const body = src.slice(at, end);
  assert.match(body, /const back = \(message: string\) => \(\{ status: 'error' as const, message \}\);/);
  const written = body.indexOf("createAdminClient().rpc('save_vendor_card'");
  assert.ok(written > 0);
  assert.doesNotMatch(body.slice(0, written), /redirect\([^)]*error=/, 'a refusal before the card is written leaves the maker, and what was typed with it');
  assert.ok((body.match(/return back\(/g) ?? []).length > 25, 'anti-vacuity');
  // Both makers post through the form that says such an answer by its button and keeps what was typed.
  for (const f of ['canvas-maker.tsx', 'service-wizard.tsx']) {
    assert.match(read(`app/vendor-dashboard/services/_components/${f}`), /<NotThroughForm[\s\S]{0,200}?action=\{commitVendorService\}/, f);
  }
  const form = read('app/vendor-dashboard/_components/not-through-form.tsx');
  assert.match(form, /keepWhatWasTyped\(own\.current\);\s*setRefused\(words\);/);
});

test('(6) there are risen pages to hold this for', () => {
  const slots = readdirSync(join(WEB, 'app'), { recursive: true, encoding: 'utf8' }).filter((p) => /@\w+\/.*\(\.+\).*page\.tsx$/.test(p));
  assert.ok(slots.length > 10, String(slots.length));
});

test('(7) a risen screen that holds several addresses says so: a sheet closed on its second page leaves the screen up', () => {
  const app = join(WEB, 'app');
  const all = readdirSync(app, { recursive: true, encoding: 'utf8' });
  const several = all.filter((p) => {
    if (!/@\w+\/.*layout\.tsx$/.test(p)) return false;
    const dir = p.slice(0, -'layout.tsx'.length);
    return all.filter((q) => q.startsWith(dir) && q.endsWith('page.tsx')).length > 1;
  });
  const risen = several.filter((p) => /<RiseRoute\b/.test(read(`app/${p}`)));
  assert.ok(risen.some((p) => p.includes('services/new/')), 'the card maker is no longer one screen over two pages: read this again');
  for (const p of risen) {
    const folder = p.replace(/@\w+\/\(\.\)/, '').replace(/\/layout\.tsx$/, '');
    assert.ok(read(`app/${p}`).includes(`steps="/${folder}"`), `${p}: give RiseRoute steps="/${folder}"`);
  }
  const route = read('app/_components/rise/rise-route.tsx');
  assert.match(route, /if \(steps && at\.startsWith\(`\$\{steps\}\/`\)\) markEntryForOpenLayer\(\);/);
});
