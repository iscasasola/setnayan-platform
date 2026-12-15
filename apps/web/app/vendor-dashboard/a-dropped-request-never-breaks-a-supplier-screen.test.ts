/**
 * 📶 A DROPPED REQUEST NEVER BREAKS A SUPPLIER SCREEN (supplier planning screens, 15 Dec 2026 — the follow-up to the
 * Hub's own guard, `on-the-day/a-dropped-request-never-breaks-the-hub.test.ts`).
 *
 * A press that awaits a server action inside a transition with nothing catching a rejection hands a lost request to
 * the page's error boundary: the Files board, a lock switch, a shop card, the Store, a gig, Forms, Spaces, Your page,
 * your domain, or the open-shop logo step swapped for "Something went wrong" over one weak-signal tap. Every such
 * await now catches it (`.catch(notThrough)` / `notThroughWith(…)`) and says it on the component's own refusal line,
 * busy released, optimistic changes put back — never a ✓.
 *
 * Pinned with the shared scan (`lib/transition-await-scan.ts`) over the WHOLE supplier tree and the open-shop wizard.
 * What the scan cannot see (a `<form action>` / `useActionState`) is said in its own header.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { redirect } from 'next/navigation';
import { NOT_THROUGH, notThrough, notThroughWith } from '@/lib/not-through';
import { scanTransitionAwaits } from '@/lib/transition-await-scan';

const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');
const TREES = ['app/vendor-dashboard', 'app/open-shop'];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...walk(rel));
    else if (/\.tsx?$/.test(rel) && !/\.test\.tsx?$/.test(rel)) out.push(rel);
  }
  return out;
}

/** Awaits the scan cannot prove safe but which never reject — each checked by the Hub's own guard. */
const NEVER_REJECTS = new Set([
  'app/vendor-dashboard/on-the-day/_components/requests-inbox.tsx refresh()',
  'app/vendor-dashboard/on-the-day/_components/vendor-status-updates.tsx load()',
]);

test('every await inside a transition on a supplier screen or the open-shop wizard is caught', () => {
  const bad: string[] = [];
  let seen = 0;
  for (const tree of TREES) {
    for (const file of walk(tree)) {
      for (const a of scanTransitionAwaits(file, read(file))) {
        seen++;
        if (a.guard || NEVER_REJECTS.has(`${file} ${a.awaited}`)) continue;
        bad.push(`${file}:${a.line} ${a.starter}(…) awaits ${a.awaited}`);
      }
    }
  }
  assert.ok(seen > 60, `the scan found only ${seen} transition awaits — it has gone blind`);
  assert.deepEqual(bad, [], `an unanswered request here replaces the screen with the error page:\n${bad.join('\n')}`);
});

test('a caught press says the lost signal on its refusal line — never a ✓', async () => {
  assert.deepEqual(await Promise.reject(new TypeError('Failed to fetch')).catch(notThrough), { ok: false, error: NOT_THROUGH });
  const other = notThroughWith<{ status: 'error'; message: string }>({ status: 'error', message: NOT_THROUGH });
  assert.deepEqual(await Promise.reject(new TypeError('Failed to fetch')).catch(other), { status: 'error', message: NOT_THROUGH });
});

test('a server action that redirects is NOT swallowed — the catch hands Next its redirect back', () => {
  let thrown: unknown;
  try {
    redirect('/vendor-dashboard/shop');
  } catch (e) {
    thrown = e;
  }
  assert.ok(thrown, 'redirect() did not throw');
  assert.throws(() => notThrough(thrown), (e) => e === thrown);
  assert.throws(() => notThroughWith(null)(thrown), (e) => e === thrown);
});

test('a card answer that never came back never invites a second charge', () => {
  const store = read('app/vendor-dashboard/shop/store/_components/store-client.tsx');
  const card = store.slice(store.indexOf("fd.set('token', tok.paymentTokenId);"), store.indexOf("fd.set('token', tok.paymentTokenId);") + 400);
  assert.match(card, /\.catch\(notThroughWith<StoreActionState>\(\{ status: 'error', message: CARD_NOT_THROUGH \}\)\)/);
  assert.match(store, /const CARD_NOT_THROUGH = '[^']*see if it went through before trying again/);
});

test('the lock switch puts the switch back when its flip never arrived', () => {
  const lock = read('app/vendor-dashboard/clients/[eventId]/_components/lock-switch.tsx');
  assert.match(lock, /eventId\)\.catch\(\(\): LockFlipResult => 'failed'\)/);
  assert.match(lock, /if \(r !== 'ok'\) \{\s*setOn\(!next\);/);
});
