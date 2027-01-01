/**
 * A save on a page that rises over another, answered with a redirect, must draw the whole page it names — or the screen
 * waits for good (`lib/after-a-save-moves.ts`). Sabotage: drop the call in middleware.ts → (3) red; keep `next-url` on
 * the marked request → (1) red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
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

test('(1b) a save that refreshed something is left to Next, which reads the page underneath again and keeps the place', () => {
  // `x-next-revalidated-tags`: what the save refreshed, sent along by Next (empty when nothing was).
  const page = (tags: string) => {
    const h = new Headers({ [AFTER_A_SAVE_HEADER]: '1', 'next-url': '/vendor-dashboard', 'x-next-revalidated-tags': tags });
    markTheMoveAfterASave('GET', h);
    assert.equal(h.get(AFTER_A_SAVE_HEADER), null);
    return h.get('next-url');
  };
  assert.equal(page('_N_T_/vendor-dashboard/clients/x'), '/vendor-dashboard', 'an answer in the chat jumps the page to its top');
  assert.equal(page(''), null);
});

test('(2) every other request passes with the headers it came with', () => {
  const others: [string, string, Record<string, string>][] = [
    ['a tap that opens a page on top', 'GET', { rsc: '1', 'next-url': '/vendor-dashboard/services' }],
    ['a page opened on top reads itself again', 'GET', { rsc: '1', 'next-url': '/vendor-dashboard/services/x' }],
    ['a page fetched ahead', 'GET', { rsc: '1', 'next-router-prefetch': '1', 'next-url': '/vendor-dashboard/services' }],
    ['a plain move', 'GET', { rsc: '1' }],
    ['a page loaded by its address', 'GET', { accept: 'text/html' }],
    ['a guest opens an invitation', 'GET', { accept: 'text/html', cookie: 'sn_guest=x' }],
    ['a save on a page that stands on its own, a guest’s reply too', 'POST', { 'next-action': 'abc', cookie: 'sn_guest=x' }],
    ['a plain form post', 'POST', { 'next-url': '/x' }],
  ];
  for (const [what, method, sent] of others) {
    const h = new Headers(sent);
    markTheMoveAfterASave(method, h);
    assert.deepEqual([...h.entries()].sort(), [...new Headers(sent).entries()].sort(), what);
  }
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
  assert.match(fn, /forwardedHeaders\.set\(_constants\.NEXT_CACHE_REVALIDATED_TAGS_HEADER, workStore\.pendingRevalidatedTags\.join\(','\)\)/);
  const reducer = createRequire(join(WEB, 'package.json')).resolve('next/dist/client/components/router-reducer/reducers/server-action-reducer.js');
  assert.match(readFileSync(reducer, 'utf8'), /if \(actionRevalidated\) \{\s*await \(0, \w+\.refreshInactiveParallelSegments\)/, 'Next no longer reads the page underneath again after a save that refreshed something');
});

test('(4b) the browser sends `next-url` with a save only from a page opened on top', () => {
  const next = createRequire(join(WEB, 'package.json')).resolve('next/dist/client/components/router-reducer/reducers/server-action-reducer.js');
  assert.match(readFileSync(next, 'utf8'), /const nextUrl = state\.nextUrl && \(0, _\w+\.hasInterceptionRouteInCurrentTree\)\(state\.tree\) \? state\.nextUrl : null;/);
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
  assert.match(route, /if \(steps && at\.startsWith\(`\$\{steps\}\/`\) && markEntryForOpenLayer\(\)\) topRef\.current\?\.scrollIntoView\(\{ block: 'start' \}\);/);
});

/**
 * Refusals that still MOVE the person (`redirect('…?error=…')`), in every file of saves a page opened on top can reach.
 * They show their sentence (the page comes back whole), but what was typed is gone. The list only gets shorter: a new
 * save there answers `{ status: 'error', message }` and its form says it (`NotThroughForm`).
 *
 * Read through on 1 Jan 2027, save by save with its callers: none of these loses what somebody typed. Most are sent through
 * a stay form (`app/_actions/stay-registry`), which says the redirect's words under the form, and redirect only on a phone
 * without JavaScript. The rest are a step on (create an event, claim a seat, buy), drafts saved as they are typed (page colours, special
 * message), presses with nothing typed (the Requests page, delete a card), or the card maker's own fallback form.
 */
const STILL_MOVE: Record<string, number> = {
  'app/dashboard/(account)/create-event/actions.ts': 2,
  'app/dashboard/(account)/profile/actions.ts': 7,
  'app/dashboard/[eventId]/disputes/actions.ts': 1,
  'app/dashboard/[eventId]/guests/[guestId]/actions.ts': 1,
  'app/dashboard/[eventId]/guests/claims/actions.ts': 1,
  'app/dashboard/[eventId]/sponsors/actions.ts': 1,
  'app/dashboard/[eventId]/website/colors/actions.ts': 2,
  'app/dashboard/[eventId]/website/special-message/actions.ts': 1,
  'app/papic/actions.ts': 2,
  'app/vendor-dashboard/clients/[eventId]/actions.ts': 3,
  'app/vendor-dashboard/creators/actions.ts': 1,
  'app/vendor-dashboard/services/actions.ts': 25,
  'app/vendor-dashboard/services/addon-actions.ts': 1,
  'app/vendor-dashboard/services/coverage-actions.ts': 1,
  'app/vendor-dashboard/services/refinement-actions.ts': 6,
  'app/vendor-dashboard/subscription/actions.ts': 1,
  'app/vendor-dashboard/team/actions.ts': 11,
};

test('(8) a save on a page opened on top answers its refusal; the ones that still move only get fewer', () => {
  const resolve = (from: string, to: string) => {
    const base = to.startsWith('@/') ? to.slice(2) : to.startsWith('.') ? join(dirname(from), to) : null;
    if (!base) return null;
    return ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((x) => base + x).find((f) => /\.tsx?$/.test(f) && existsSync(join(WEB, f))) ?? null;
  };
  const queue = readdirSync(join(WEB, 'app'), { recursive: true, encoding: 'utf8' })
    .map((p) => `app/${p}`)
    .filter((p) => /\/@\w+\/.*\(\.+\).*\/(page|layout)\.tsx$/.test(p));
  assert.ok(queue.length > 20);
  const seen = new Set(queue);
  const found: Record<string, number> = {};
  while (queue.length > 0) {
    const file = queue.pop()!;
    const raw = readFileSync(join(WEB, file), 'utf8');
    if (raw.includes('use server') && /^\s*['"]use server['"]/.test(stripComments(raw))) {
      const code = stripComments(raw);
      const n = /\bredirect\(/.test(code) ? (code.match(/[?&`'"]error=|=error\b/g) ?? []).length : 0;
      if (n > 0) found[file] = n;
      continue;
    }
    for (const m of raw.matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)) {
      const to = resolve(file, m[1]!);
      if (to && !seen.has(to)) {
        seen.add(to);
        queue.push(to);
      }
    }
  }
  assert.ok(seen.size > 1000, 'the walk through the imports no longer reaches the pages');
  for (const [file, n] of Object.entries(found)) {
    assert.ok(n <= (STILL_MOVE[file] ?? 0), `${file}: ${n} refusals move the person, ${STILL_MOVE[file] ?? 0} stood. Answer { status: 'error', message } instead.`);
  }
  for (const [file, n] of Object.entries(STILL_MOVE)) assert.equal(found[file] ?? 0, n, `${file}: fewer now, lower its number`);
});
