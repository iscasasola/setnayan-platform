import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { SIGN_OUT_WAITS_MS, changesWaitQuestion, signOutPressed } from './account-sign-out-press';
import { supplierChangesWaiting } from './offline/waiting-here';
import { stripComments } from './strip-comments';

const never = async () => assert.fail('nothing on the phone is looked at before our server answered');

test('no answer at all: it needs internet, and nothing is sent', async () => {
  assert.equal(await signOutPressed({ answers: async () => false, waiting: never }), 'needs');
});

test('a slow line is given its time, longer than any answer of ours is listened for', async () => {
  let asked = 0;
  assert.equal(await signOutPressed({ answers: async (ms) => ((asked = ms), true), waiting: async () => 0 }), 'go');
  assert.equal(asked, SIGN_OUT_WAITS_MS);
  const latest = /LATEST_MS = ([\d_]+)/.exec(readFileSync(join(process.cwd(), 'lib/signal-back.ts'), 'utf8'))?.[1]?.replace(/_/g, '');
  assert.ok(latest && asked >= Number(latest), 'the press gives up before a slow line has answered');
});

test('work still waiting is said first; a phone that cannot tell never holds a sign-out up', async () => {
  assert.deepEqual(await signOutPressed({ answers: async () => true, waiting: async () => 3 }), { waiting: 3 });
  assert.equal(await signOutPressed({ answers: async () => true, waiting: async () => Promise.reject(new Error('no')) }), 'go');
  assert.match(changesWaitQuestion(1).title, /^1 change has/);
  assert.match(changesWaitQuestion(3).title, /^3 changes have/);
  assert.match(changesWaitQuestion(3).body, /lost if you sign out now/);
});

/** The least of IndexedDB this look needs. */
function phone(stores: Record<string, number> | null) {
  const seen = { aborted: false, closed: false };
  const idb = {
    open: () => {
      const req = {} as Record<string, unknown> & { onsuccess?: () => void; onerror?: () => void; onupgradeneeded?: () => void };
      queueMicrotask(() => {
        if (stores === null) {
          req.transaction = { abort: () => (seen.aborted = true) };
          req.onupgradeneeded?.();
          return req.onerror?.();
        }
        req.result = {
          objectStoreNames: { contains: (n: string) => n in stores },
          close: () => (seen.closed = true),
          transaction: (n: string) => ({
            objectStore: () => ({
              count: () => {
                const c = { result: stores[n] } as { result?: number; onsuccess?: () => void };
                queueMicrotask(() => c.onsuccess?.());
                return c;
              },
            }),
          }),
        };
        req.onsuccess?.();
      });
      return req;
    },
  };
  return { idb: idb as unknown as IDBFactory, seen };
}

test('the look counts the supplier’s own queue and creates nothing', async () => {
  const some = phone({ supplier_queue: 2, papic: 9 });
  assert.equal(await supplierChangesWaiting(some.idb), 2);
  assert.equal(some.seen.closed, true);
  assert.equal(await supplierChangesWaiting(phone({ papic: 9 }).idb), 0);
  const none = phone(null);
  assert.equal(await supplierChangesWaiting(none.idb), 0);
  assert.equal(none.seen.aborted, true, 'the look left an empty database behind');
  assert.equal(await supplierChangesWaiting(undefined), 0);
});

test('every account sign-out button asks first', () => {
  const root = process.cwd();
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx$/.test(name)) {
        for (const form of stripComments(readFileSync(p, 'utf8')).match(/<form[^>]*action=(?:"\/auth\/(?:accounts\/)?sign-out|\{signOutAll|\{\w*[rR]outes[\w.]*signOut)[^>]*>/g) ?? []) {
          found.push(relative(root, p));
          assert.match(form, /onSubmit=\{signOut(?:All)?\.onSubmit\}/, `${relative(root, p)}: ${form}`);
          assert.match(form, /method="post"/);
        }
      }
    }
  };
  walk(join(root, 'app'));
  assert.deepEqual(found.sort(), ['app/_components/account-switcher/account-switcher.tsx', 'app/_components/account-switcher/account-switcher.tsx', 'app/_components/frontdoor/front-door-shell.tsx']);
});

test('nothing goes by before the answer: the form is held, and only the answer sends it', () => {
  const src = stripComments(readFileSync(join(process.cwd(), 'app/_components/account-sign-out.tsx'), 'utf8'));
  const press = src.slice(src.indexOf('const onSubmit ='), src.indexOf('const ask ='));
  assert.ok(press.indexOf('e.preventDefault()') > -1 && press.indexOf('e.preventDefault()') < press.indexOf('signOutPressed('));
  assert.equal((press.match(/send\(form\)/g) ?? []).length, 1);
  assert.match(press, /if \(press === 'go'\) return send\(form\)/);
});
