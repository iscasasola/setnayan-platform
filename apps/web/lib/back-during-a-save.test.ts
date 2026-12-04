/**
 * back-during-a-save.test.ts — the app-wide guard (lib/back-during-a-save.ts): a Back that lands while a Next server
 * action is out reads the page again once every action has answered; nothing else does.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { isServerActionCall, watchBackDuringASave } from '@/lib/back-during-a-save';

function fakeWin() {
  const pending: Array<{ resolve: (r: Response) => void; reject: (e: unknown) => void }> = [];
  let pop: (() => void) | null = null;
  const win = {
    fetch: ((_: unknown, __?: RequestInit) => new Promise<Response>((resolve, reject) => pending.push({ resolve, reject }))) as typeof fetch,
    addEventListener: (_: 'popstate', fn: () => void) => void (pop = fn),
    removeEventListener: () => void (pop = null),
  };
  return { win, pending, back: () => pop?.() };
}
const action = { method: 'POST', headers: { 'Next-Action': 'abc' } };
const tick = () => new Promise((r) => setTimeout(r, 0));

test('a server action is told by its next-action header, any shape', () => {
  assert.equal(isServerActionCall({ headers: { 'next-action': 'x' } }), true);
  assert.equal(isServerActionCall({ headers: new Headers({ 'Next-Action': 'x' }) }), true);
  assert.equal(isServerActionCall({ headers: [['NEXT-ACTION', 'x']] }), true);
  assert.equal(isServerActionCall({ headers: { accept: 'text/x-component' } }), false);
  assert.equal(isServerActionCall(undefined), false);
});

test('a Back while an action is out → one refresh, after the LAST action answers', async () => {
  const { win, pending, back } = fakeWin();
  let refreshed = 0;
  const off = watchBackDuringASave(win, () => (refreshed += 1));
  const a = win.fetch('/x', action);
  const b = win.fetch('/x', action);
  back();
  pending[0]!.resolve(new Response('one'));
  await a;
  await tick();
  assert.equal(refreshed, 0, 'one action still out');
  pending[1]!.resolve(new Response('two'));
  await b;
  await tick();
  assert.equal(refreshed, 1);
  off();
});

test('no Back, a Back with nothing out, or a plain fetch → no refresh; a failed action still settles', async () => {
  const { win, pending, back } = fakeWin();
  let refreshed = 0;
  const off = watchBackDuringASave(win, () => (refreshed += 1));
  back(); // nothing out
  const plain = win.fetch('/api', { method: 'GET' });
  back(); // only a plain fetch out
  pending[0]!.resolve(new Response('ok'));
  await plain;
  const quiet = win.fetch('/x', action);
  pending[1]!.resolve(new Response('ok'));
  await quiet;
  await tick();
  assert.equal(refreshed, 0);
  const failing = win.fetch('/x', action);
  back();
  pending[2]!.reject(new Error('offline'));
  await assert.rejects(failing);
  await tick();
  assert.equal(refreshed, 1, 'a failed action that a Back landed on still reads the page again');
  off();
});

test('installed twice it wraps once; uninstall puts fetch back', () => {
  const { win } = fakeWin();
  const before = win.fetch;
  const off1 = watchBackDuringASave(win, () => {});
  const wrapped = win.fetch;
  const off2 = watchBackDuringASave(win, () => {});
  assert.equal(win.fetch, wrapped);
  off2();
  off1();
  assert.equal(win.fetch, before);
});

test('it is mounted once, at the app root (Providers), and the seat plan keeps no copy of its own', () => {
  const web = process.cwd();
  const prov = stripComments(readFileSync(join(web, 'app/providers.tsx'), 'utf8'));
  assert.match(prov, /<BackDuringASave \/>/);
  // The guard loads after the page has drawn: no static import, so nothing is added to any first-load bundle.
  const mount = stripComments(readFileSync(join(web, 'app/_components/back-during-a-save.tsx'), 'utf8'));
  assert.match(mount, /import\('@\/lib\/back-during-a-save'\)/);
  assert.doesNotMatch(mount, /^import .*back-during-a-save/m);
  const ed = stripComments(readFileSync(join(web, 'app/dashboard/[eventId]/seating/_components/seating-editor.tsx'), 'utf8'));
  assert.doesNotMatch(ed, /backDuringWrite|writesOut/);
});
