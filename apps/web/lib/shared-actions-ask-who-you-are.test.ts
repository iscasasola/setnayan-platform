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
import { dayReach, mayChangeClient, mayOnProfile } from './vendor-role';
import { dutyMay, isVendorDuty } from './vendor-duties';
import { stripComments } from './strip-comments';

const SHOP = 'shop';
const MINE = 'event-mine';

/**
 * One seat (or none), one owned-shop answer, and the events given to this person. The two database answers are played
 * as the database gives them: `client_is_open_to_me` says yes to EVERY active seat that is not an agent.
 */
function client(seat: { role: string; duty: string } | null, opts: { owns?: boolean; events?: string[]; rpcError?: boolean } = {}) {
  const read = (table: string) => {
    const q = {
      select: () => q,
      eq: () => q,
      is: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: table === 'vendor_profiles' && opts.owns ? { vendor_profile_id: SHOP } : null, error: null }),
      then: (ok: (v: unknown) => unknown) =>
        Promise.resolve({ data: table === 'vendor_team_members' && seat ? [{ ...seat, branch_id: null }] : [], error: null }).then(ok),
    };
    return q;
  };
  const events = opts.events ?? [];
  return {
    from: read,
    rpc: async (name: string, args: { p_vendor_profile_id: string; p_event_id?: string }) => {
      assert.equal(args.p_vendor_profile_id, SHOP, 'asked about another shop');
      if (opts.rpcError) return { data: null, error: { message: 'refused' } };
      if (name === 'clients_given_to_me') return { data: events, error: null };
      assert.equal(name, 'client_is_open_to_me');
      return { data: opts.owns === true || (seat !== null && (seat.role !== 'agent' || events.includes(args.p_event_id!))), error: null };
    },
  } as unknown as SupabaseClient;
}
const may = (c: SupabaseClient, event = MINE) => mayChangeClient(c, 'user', SHOP, event);

test('a Shop Manager and a founder with no seat reach every client', async () => {
  assert.equal(await may(client({ role: 'admin', duty: 'shop_manager' })), true);
  assert.equal(await may(client(null, { owns: true })), true);
});

test('an Account or Branch Manager reaches the clients given to them — and no other', async () => {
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

const reach = (c: SupabaseClient, event = MINE) => dayReach(c, 'user', SHOP, event);

test('an event’s day: Event Crew given this event work it, whoever has the client changes it, nobody else', async () => {
  const crew = { role: 'viewer', duty: 'event_crew' };
  assert.equal(await reach(client(crew, { events: [MINE] })), 'day');
  assert.equal(await reach(client(crew, { events: ['another'] })), null, 'crew of another event');
  assert.equal(await reach(client(crew, { events: [MINE], rpcError: true })), null, 'a refused read');
  for (const duty of ['account_manager', 'branch_manager']) {
    assert.equal(await reach(client({ role: 'agent', duty }, { events: [MINE] })), 'change', duty);
    assert.equal(await reach(client({ role: 'agent', duty }, { events: ['another'] })), null, duty);
  }
  assert.equal(await reach(client({ role: 'admin', duty: 'shop_manager' })), 'change');
  assert.equal(await reach(client(null, { owns: true })), 'change');
  for (const duty of ['helper', 'marketing']) {
    assert.equal(await reach(client({ role: 'viewer', duty }, { events: [MINE] })), null, duty);
  }
  assert.equal(await reach(client(null)), null, 'a paused seat, or none');
});

/** The body of one exported (or local) async function, comments gone. */
function body(file: string, name: string): string {
  const src = stripComments(readFileSync(join(import.meta.dirname, '..', file), 'utf8'));
  const at = src.indexOf(`async function ${name}(`);
  assert.ok(at >= 0, `${name} is gone from ${file} — point this test at its new home`);
  const end = src.indexOf('\n}\n', at);
  return src.slice(at, end);
}

const CARD = 'app/vendor-dashboard/clients/[eventId]/actions.ts';
const STORY = 'app/vendor-dashboard/clients/[eventId]/editorial-media/actions.ts';
const DESK = 'app/vendor-dashboard/on-the-day/actions.ts';

/** The questions an action may ask, as it asks them — run below for a Helper and for somebody else's Account Manager. */
const QUESTIONS: Record<string, (c: SupabaseClient, event: string) => Promise<boolean>> = {
  'await mayChangeClient(': (c, event) => mayChangeClient(c, 'user', SHOP, event),
  'await dayReach(': async (c, event) => (await dayReach(c, 'user', SHOP, event)) !== null,
  "'all_clients')": (c) => mayOnProfile(c, 'user', SHOP, 'all_clients'),
  "'money_settings')": (c) => mayOnProfile(c, 'user', SHOP, 'money_settings'),
};

/** Every write with the server's rights that changes a client, an event's day or its files: what it asks, and before what. */
const CLIENT_WRITES: ReadonlyArray<readonly [file: string, fn: string, asks: string, before: string]> = [
  ['app/vendor-dashboard/contracts/actions.ts', 'uploadVendorContract', 'await mayChangeClient(', 'r2Upload('],
  ['app/vendor-dashboard/contracts/actions.ts', 'publishContractToCouple', 'await mayChangeClient(', '.update('],
  ['app/vendor-dashboard/contracts/actions.ts', 'cancelContract', 'await mayChangeClient(', '.update('],
  [CARD, 'vendorMarkServiceComplete', 'await mayChangeClient(', 'createAdminClient()'],
  [CARD, 'vendorAgreeToLock', 'await mayChangeClient(', 'createAdminClient()'],
  [CARD, 'vendorAgreeToLock', 'await mayChangeClient(', 'recordAgreeGifts('],
  [CARD, 'vendorAgreeToLock', 'await mayChangeClient(', 'supabase.rpc('],
  [CARD, 'vendorPostHandover', "'all_clients')", 'uploadPublicAsset('],
  ['app/vendor-dashboard/messages/[threadId]/pax-actions.ts', 'resolve', 'await mayChangeClient(', 'resolveLivePax('],
  ['app/vendor-dashboard/messages/[threadId]/pay-confirm-actions.ts', 'clearVendorPaymentPlan', "'money_settings')", '.update('],
  [STORY, 'submitVendorEditorialMedia', 'await dayReach(', 'callerEventFeeBlocksAction('],
  [STORY, 'submitVendorEditorialMedia', 'await dayReach(', '.insert('],
  [STORY, 'deleteVendorEditorialMedia', 'await dayReach(', 'callerEventFeeBlocksAction('],
  [STORY, 'deleteVendorEditorialMedia', 'await dayReach(', '.delete('],
  [DESK, 'requireSongDeskAct', 'await dayReach(', 'eventFeeBlocksAction('],
  ['app/api/vendor/papic-capture/route.ts', 'POST', 'await dayReach(', 'stageCapturePhase('],
  ['app/api/vendor/papic-capture/route.ts', 'POST', 'await dayReach(', 'runVendorCaptureOp('],
  ['app/api/vendor/drive-copy/route.ts', 'POST', 'await mayChangeClient(', 'copyShopEventToDrive('],
  ['app/api/oauth/drive/start/route.ts', 'startShopDrive', "'all_clients')", '.insert('],
  ['app/api/oauth/drive/callback/route.ts', 'connectShopDrive', "'all_clients')", 'exchangeDriveCodeForToken('],
  ['app/api/oauth/drive/callback/route.ts', 'connectShopDrive', "'all_clients')", 'createAdminClient()'],
  ['app/api/oauth/drive/disconnect/route.ts', 'disconnectShopDrive', "'all_clients')", 'createAdminClient()'],
];

for (const [file, fn, asks, before] of CLIENT_WRITES) {
  test(`${fn} asks before ${before.replace(/\W+$/, '')} — a Helper and another client’s Account Manager are refused`, async () => {
    const b = body(file, fn);
    const asked = b.indexOf(asks);
    assert.ok(asked > 0, `${fn} no longer asks (${asks})`);
    assert.ok(b.indexOf(before) > asked, `${fn} reaches ${before} before it asks`);
    const question = QUESTIONS[asks]!;
    assert.equal(await question(client({ role: 'viewer', duty: 'helper' }, { events: [MINE] }), MINE), false, 'a Helper');
    assert.equal(await question(client({ role: 'viewer', duty: 'marketing' }, { events: [MINE] }), MINE), false, 'Marketing');
    assert.equal(await question(client({ role: 'agent', duty: 'account_manager' }, { events: ['another'] }), MINE), false, 'another client’s Account Manager');
    assert.equal(await question(client({ role: 'admin', duty: 'shop_manager' }), MINE), true, 'a Shop Manager');
  });
}

test('the day’s two song writes go through the asking door, and crew take away only what they added', () => {
  for (const fn of ['setSongRequestsOpen', 'decideActSongRequest']) {
    const b = body(DESK, fn);
    assert.ok(b.indexOf('requireSongDeskAct(eventId, true)') > 0, fn);
    assert.ok(b.indexOf('createAdminClient()') > b.indexOf('requireSongDeskAct(eventId, true)'), fn);
  }
  assert.match(body(STORY, 'deleteVendorEditorialMedia'), /if \(reach === 'day'\) gone = gone\.eq\('created_by', user\.id\);/);
});

test('the way back from Google, Instagram or TikTok belongs to the person who set out, and asks before the code is used', () => {
  const back = body('lib/oauth-way-back.server.ts', 'cameBackAs');
  assert.match(back, /if \(!user\) return \{ ok: false, reason: 'signed_out' \}/);
  assert.match(back, /if \(!startedBy \|\| user\.id !== startedBy\) return \{ ok: false, reason: 'someone_else' \}/);
  const DRIVE = 'app/api/oauth/drive/callback/route.ts';
  for (const [file, fn, asks, uses] of [
    [DRIVE, 'connectShopDrive', "mayOnProfile(back.supabase, back.userId, ctx.shopId, 'all_clients')", 'exchangeDriveCodeForToken('],
    [DRIVE, 'GET', 'hostsThisEvent(back.supabase, back.userId, eventId)', 'exchangeDriveCodeForToken('],
    ['app/api/oauth/photo-delivery/callback/route.ts', 'GET', 'hostsThisEvent(back.supabase, back.userId, eventId)', 'exchangeDriveCodeForToken('],
    ['app/api/vendor/instagram/callback/route.ts', 'GET', ".eq('user_id', back.userId)", 'exchangeInstagramCodeForToken('],
    ['app/api/oauth/youtube/callback/route.ts', 'GET', 'hostsThisEvent(back.supabase, back.userId, eventId)', 'exchangeYoutubeCodeForToken('],
    ['app/api/oauth/youtube/callback/route.ts', 'completePoolChannelConnect', 'await requireAdmin()', 'exchangeYoutubeCodeForToken('],
    ['app/api/tiktok/auth/callback/route.ts', 'GET', 'hostsThisEvent(back.supabase, back.userId, eventId)', 'exchangeCodeForToken('],
  ] as const) {
    const b = body(file, fn);
    const at = ['await cameBackAs(', asks, uses].map((w) => b.indexOf(w));
    assert.ok(at[0]! > 0 && at[1]! > at[0]! && at[2]! > at[1]!, `${file} · ${fn}: ${at.join(' ')}`);
  }
});

test('whoever may not press reads who can: the same question draws the buttons', () => {
  const src = (f: string) => stripComments(readFileSync(join(import.meta.dirname, '..', f), 'utf8'));
  const card = src('app/vendor-dashboard/clients/[eventId]/page.tsx');
  const thread = src('app/vendor-dashboard/messages/[threadId]/page.tsx');
  for (const [name, s, asks] of [
    ['the client’s page', card, 2],
    ['the chat', thread, 3], // the booking ask, the answer line, and the guest-count change
  ] as const) {
    assert.match(s, /const mayAnswer = .*await mayChangeClient\(/, name);
    assert.equal(s.split('mayAnswer={mayAnswer}').length - 1, asks, name);
  }
  for (const action of ['vendorAgreeToLock', 'vendorDeclineLock', 'acceptPaxSurcharge', 'declinePaxSurcharge']) {
    assert.ok(thread.includes(`mayAnswer ? ${action} : undefined`), action);
  }
  const panel = src('app/vendor-dashboard/clients/[eventId]/_components/booking-ask-panel.tsx');
  assert.ok(panel.indexOf('{!mayAnswer ? (') < panel.indexOf('<BlockerAskRow') && panel.indexOf('{!mayAnswer ? (') > 0);
  assert.match(card, /mayHandOver=\{mayBuy\}/);
  const row = src('app/vendor-dashboard/_components/copy-event-to-drive.tsx');
  assert.match(row, /const showSettings = reach === 'manage' &&/);
  assert.equal(row.split("if (reach === 'manage') setSheet('connect')").length - 1, 2);
  assert.match(src('lib/supplier-drive-copy.server.ts'), /mayOnProfile\(supabase, userId, shopId, 'all_clients'\)\) return 'manage'/);
});

test('a photo’s mark and its clean copy: the shop page’s people and an event day’s, not a Helper', () => {
  const b = body('app/_components/photo-mark-actions.ts', 'ownShopFor');
  assert.match(b, /dutyMay\(duty, 'shop_page'\) \|\| dutyMay\(duty, 'event_day'\)/);
  const passes = ['shop_manager', 'branch_manager', 'account_manager', 'marketing', 'event_crew', 'helper'].filter(
    (d) => isVendorDuty(d) && (dutyMay(d, 'shop_page') || dutyMay(d, 'event_day')),
  );
  assert.deepEqual(passes, ['shop_manager', 'branch_manager', 'account_manager', 'marketing', 'event_crew']);
});

const ASKS: ReadonlyArray<readonly [file: string, fn: string, asks: string, before: string]> = [
  ['app/vendor-dashboard/services/actions.ts', 'commitVendorService', "dutyMay(standing?.duty, 'shop_page')", "'save_vendor_service'"],
  ['app/dashboard/[eventId]/actions.ts', 'setPlanningMode', 'await requireActingSeatOrThrow(eventId)', 'createAdminClient()'],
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
