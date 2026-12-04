/**
 * 🛂 D7e (Admin › Problems, 29 Nov 2026): the check-in desk's team read (`event_moderators`) was refused for every host.
 *
 * It asked with the USER client for `guest_id`, a column revoked from `authenticated` by migration 20271251336140
 * (co-hosts come from the guest list). It now reads with the service client — and ONLY after the page's two gates
 * (the door-crew membership redirect and the delegate-without-the-guest-list refusal), the way every host door reads
 * seats (lib/people-with-access.server.ts). This test fails if the read moves above a gate or back to the user client.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const PAGE = readFileSync(
  path.join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'guests', 'checkin', 'page.tsx'),
  'utf8',
);

test('the desk reads event_moderators with the service client, never the user client', () => {
  const reads = [...PAGE.matchAll(/(\w+(?:\(\))?)\s*\.from\('event_moderators'\)/g)].map((m) => m[1]);
  assert.ok(reads.length > 0, 'the team read is gone — the Team part has no seats to name');
  for (const r of reads) assert.equal(r, 'createAdminClient()', `event_moderators read through ${r}`);
});

test('the service-client read happens only after the host gate', () => {
  const memberGate = PAGE.indexOf('if (!membership) redirect(');
  const delegateGate = PAGE.indexOf("isDelegateWithoutArea(viewer, 'guest_list')");
  const firstAdmin = PAGE.indexOf('createAdminClient()');
  assert.ok(memberGate > 0, 'the door-crew gate is gone');
  assert.ok(delegateGate > 0, 'the delegate gate is gone');
  assert.ok(firstAdmin > 0, 'no service-client read');
  assert.ok(firstAdmin > memberGate, 'the service client is used before the door-crew gate');
  assert.ok(firstAdmin > delegateGate, 'the service client is used before the delegate gate');
});
