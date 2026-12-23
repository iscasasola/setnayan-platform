/**
 * ACTIONS THAT WRITE WITH THE SERVICE ROLE ASK WHO YOU ARE FIRST (2026-12-23). No row policy stands behind these
 * writes, so the check in the action is the only one. Two halves: the rule itself, run for real, and the wiring — the
 * question is asked BEFORE the first service-role write in every action listed.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { mayChangeClient } from './vendor-role';
import { stripComments } from './strip-comments';

const SHOP = 'shop';
const MINE = 'event-mine';

/** One seat (or none), one owned-shop answer, and the events that booked a card this person holds. */
function client(seat: { role: string; duty: string } | null, opts: { owns?: boolean; events?: string[]; rpcError?: boolean } = {}) {
  const read = (table: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      is: () => q,
      maybeSingle: async () => ({ data: table === 'vendor_profiles' && opts.owns ? { vendor_profile_id: SHOP } : null, error: null }),
      then: (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: table === 'vendor_team_members' && seat ? [{ ...seat, branch_id: null }] : [], error: null }).then(ok),
    };
    return q;
  };
  return {
    from: read,
    rpc: async (name: string) => {
      assert.equal(name, 'agent_customer_event_ids');
      return opts.rpcError ? { data: null, error: { message: 'refused' } } : { data: opts.events ?? [], error: null };
    },
  } as unknown as SupabaseClient;
}
const may = (c: SupabaseClient, event = MINE) => mayChangeClient(c, 'user', SHOP, event);

test('a Shop Manager and a founder with no seat reach every client', async () => {
  assert.equal(await may(client({ role: 'admin', duty: 'shop_manager' })), true);
  assert.equal(await may(client(null, { owns: true })), true);
});

test('an Account or Branch Manager reaches the events that booked their card — and no other', async () => {
  for (const duty of ['account_manager', 'branch_manager']) {
    const c = client({ role: 'agent', duty }, { events: [MINE] });
    assert.equal(await may(c), true, duty);
    assert.equal(await may(c, 'event-of-somebody-else'), false, duty);
  }
});

test('a Helper, Marketing, Event Crew and a stranger change nothing — even on an event in the list', async () => {
  for (const duty of ['helper', 'marketing', 'event_crew']) {
    assert.equal(await may(client({ role: 'viewer', duty }, { events: [MINE] })), false, duty);
  }
  assert.equal(await may(client(null, { events: [MINE] })), false);
});

test('a refused read is a no', async () => {
  assert.equal(await may(client({ role: 'agent', duty: 'account_manager' }, { events: [MINE], rpcError: true })), false);
});

/** The body of one exported (or local) async function, comments gone. */
function body(file: string, name: string): string {
  const src = stripComments(readFileSync(join(import.meta.dirname, '..', file), 'utf8'));
  const at = src.indexOf(`async function ${name}(`);
  assert.ok(at >= 0, `${name} is gone from ${file} — point this test at its new home`);
  const end = src.indexOf('\n}\n', at);
  return src.slice(at, end);
}

const ASKS: ReadonlyArray<readonly [file: string, fn: string, asks: string, before: string]> = [
  ['app/vendor-dashboard/contracts/actions.ts', 'uploadVendorContract', 'await mayChangeClient(', 'r2Upload('],
  ['app/vendor-dashboard/contracts/actions.ts', 'publishContractToCouple', 'await mayChangeClient(', '.update('],
  ['app/vendor-dashboard/contracts/actions.ts', 'cancelContract', 'await mayChangeClient(', '.update('],
  ['app/vendor-dashboard/clients/[eventId]/actions.ts', 'vendorMarkServiceComplete', 'await mayChangeClient(', 'createAdminClient()'],
  ['app/vendor-dashboard/messages/[threadId]/pax-actions.ts', 'resolve', 'await mayChangeClient(', 'resolveLivePax('],
  ['app/vendor-dashboard/services/actions.ts', 'commitVendorService', "dutyMay(standing?.duty, 'shop_page')", "'save_vendor_service'"],
  ['app/dashboard/[eventId]/actions.ts', 'setPlanningMode', 'await requireHostMembershipOrThrow(eventId)', 'createAdminClient()'],
  ['app/dashboard/[eventId]/date-selection/actions.ts', 'setCeremonyTypeFromFlow', 'await getHostUserId(eventId)', 'createAdminClient()'],
  ['app/dashboard/[eventId]/studio/patiktok/actions.ts', 'matchPatiktokFace', 'await viewerHostsThisEvent(input.eventId)', 'createAdminClient()'],
];

test('every one of them asks before it writes', () => {
  for (const [file, fn, asks, before] of ASKS) {
    const b = body(file, fn);
    const asked = b.indexOf(asks);
    const wrote = b.indexOf(before);
    assert.ok(asked > 0, `${fn} no longer asks (${asks})`);
    assert.ok(wrote > asked, `${fn} reaches ${before} before it asks`);
  }
});

test('Marketing saves a card’s words and photos on its OWN session, never through the service-role save', () => {
  const b = body('app/vendor-dashboard/services/actions.ts', 'commitVendorService');
  assert.match(b, /if \(wordsAndPhotosOnly && isCreate\) return back\(/);
  assert.match(b, /= wordsAndPhotosOnly\s*\? await saveCardWordsAndPhotos\(\s*supabase,/);
  assert.match(b, /if \(cardId && !wordsAndPhotosOnly\) \{/);
  const save = body('app/vendor-dashboard/services/actions.ts', 'saveCardWordsAndPhotos');
  assert.doesNotMatch(save, /createAdminClient/);
});
