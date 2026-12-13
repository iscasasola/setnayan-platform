/**
 * admin-door-link-only-after-own-reissue.test.ts — the guest's working invitation link is shown to an admin ONLY
 * right after that admin's own reissue (post-merge review of #8982, 12 Dec 2026).
 *
 * The hole: `?saved=guest_qr_reissued&guest=<uuid>` alone used to print the guest's live link to any admin, with no
 * Help & messages scope and no audit row. Now:
 *   1. The reader asks `guest_qr_rotations` for a recent rotation by THIS admin (actor_kind 'admin', actor_user_id,
 *      a time window) before it reads the token; with none it answers 'not_yours'.
 *   2. The page asks the door's gate (Help & messages · basic) before the reader, and passes the signed-in admin.
 *   3. The link block renders only when the reader allowed it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const SERVER = read('lib/admin-guest-door.server.ts');
const PAGE = read('app/admin/events/[eventId]/page.tsx');

function reader(): string {
  const at = SERVER.search(/export async function readGuestInvitationLink\(/);
  assert.ok(at >= 0, 'readGuestInvitationLink not found');
  const rest = SERVER.slice(at + 1);
  const next = rest.search(/\n(?:export )?(?:async )?function /);
  return next < 0 ? SERVER.slice(at) : SERVER.slice(at, at + 1 + next);
}

test('1 · the reader needs a recent rotation by THIS admin before it reads the token', () => {
  const fn = reader();
  assert.match(fn, /readGuestInvitationLink\(\s*eventId: string,\s*guestId: string,\s*actorUserId: string/);
  const rot = fn.indexOf("from('guest_qr_rotations')");
  const tok = fn.indexOf('qr_token');
  assert.ok(rot >= 0, 'the reader no longer checks guest_qr_rotations');
  assert.ok(tok > rot, 'the token is read before the rotation check');
  assert.match(fn, /\.eq\('actor_kind', 'admin'\)/);
  assert.match(fn, /\.eq\('actor_user_id', actorUserId\)/);
  assert.match(fn, /\.gte\('created_at', since\)/);
  assert.match(fn, /if \(!rotation\) return LINK_NOT_YOURS;/);
});

test('2 · the page asks the door gate first and passes the signed-in admin', () => {
  const gate = PAGE.indexOf('adminCanRefusal(DOOR_AREA, DOOR_LEVEL)');
  const call = PAGE.indexOf('readGuestInvitationLink(eventId, reissuedGuestId, adminUserId)');
  assert.ok(gate >= 0, 'the page no longer asks the door gate before showing a link');
  assert.ok(call > gate, 'the link is read before the gate');
  assert.match(PAGE, /reissuedGuestId && doorLinkAllowed \? await readGuestInvitationLink/);
});

test('3 · the link block renders only when the reader allowed it', () => {
  assert.match(PAGE, /\{showReissuedLink \? \(/);
  assert.doesNotMatch(PAGE, /\{reissuedGuestId \? \(\s*<div data-admin-door-new-link/);
});
