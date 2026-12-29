/**
 * 📱 A PRESSED "SIGN OUT" IS THIS DEVICE'S (27 Dec 2026). The library's own default ends every session of the account, so
 * each sign-out in the app says its reach.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { stripComments } from './strip-comments';

const ROOT = join(import.meta.dirname, '..');

test('every sign-out says its reach; only a deleted account’s has none, and means everywhere', () => {
  const found: Record<string, string[]> = {};
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name === '.next') continue;
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) {
        for (const m of stripComments(readFileSync(p, 'utf8')).matchAll(/auth\.signOut\(([^)]*)\)/g)) (found[relative(ROOT, p)] ??= []).push((m[1] ?? '').trim());
      }
    }
  };
  walk(join(ROOT, 'app'));
  walk(join(ROOT, 'lib'));
  assert.deepEqual(found, {
    'app/auth/sign-out/route.ts': ["{ scope: 'local' }"], // the press, and the end of "Sign out of all accounts"
    'app/dashboard/layout.tsx': [''], // an account that was deleted
    'app/reset-password/actions.ts': ["{ scope: 'others' }"],
    'app/vendor-dashboard/layout.tsx': [''], // an account that was deleted
    'lib/account-routes.server.ts': ["{ scope: 'local' }"], // the accounts parked on this device
    'lib/account-security-actions.ts': ["{ scope: 'local' }", "{ scope: 'others' }"], // the password check's own session; "Sign out other devices"
    'lib/carry-my-plan.server.ts': ["{ scope: 'local' }"], // the sign-in that was refused, before the plan's own session comes back
  });
  for (const f of ['app/dashboard/layout.tsx', 'app/vendor-dashboard/layout.tsx']) {
    assert.match(readFileSync(join(ROOT, f), 'utf8'), /if \(profile\?\.deleted_at\) \{\s*await supabase\.auth\.signOut\(\);/, f);
  }
});
