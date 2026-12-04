/**
 * Live (Problems list, Dec 2026): `DB WRITE REFUSED · POST rpc/expire_stale_lock_requests` and
 * `rpc/nudge_stale_lock_requests`, 57014 statement timeout, with no lock request pending. Each RPC is an UPDATE on
 * `event_vendors`, whose statement-level trigger refreshes four materialized views even for a zero-row UPDATE. Until
 * that trigger is narrowed (a migration for Ship), the sweep counts pending requests first and sends no UPDATE when
 * there are none; a count that fails says why and sweeps as before.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { stripComments } from './strip-comments';

const src = stripComments(readFileSync(join(process.cwd(), 'lib/lock-request-expiry.ts'), 'utf8'));
const body = src.slice(src.indexOf('export async function runLockRequestExpirySweep'));

test('the sweep counts pending requests before either UPDATE, and stops at zero', () => {
  const count = body.indexOf(".eq('lock_request_state', 'pending')");
  const failed = body.indexOf('if (pending.error)');
  const none = body.indexOf('pending.count === 0');
  const nudge = body.indexOf("rpc('nudge_stale_lock_requests'");
  const expire = body.indexOf("rpc('expire_stale_lock_requests'");
  assert.ok(count > 0 && failed > count && none > failed && nudge > none && expire > nudge, 'count → failed read said → none → nudge → expire');
  assert.match(body.slice(failed, none), /console\.error\(/, 'a failed count must say why');
  assert.match(body.slice(none, nudge), /return \{ nudged, expired \}/);
});
