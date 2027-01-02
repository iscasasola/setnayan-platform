/**
 * THE SUPPLIER INVITE FUNNEL — the 13 Dec 2026 walk (build-sessions/supplier-growth/README.md).
 *
 * A couple adds a supplier by hand and sends them their link; the supplier opens it, makes a free account (or signs
 * in), and the couple approves. Each test below holds one friction point the walk found, fixed:
 *
 *   1 · a link past its 90 days is never handed out again — the writer closes it and makes a fresh one;
 *   2 · the couple checking their own link does not stamp "They opened your link", and meets "this is your link";
 *   3 · the record card says where the link stands (the one sentence builder), and a joined supplier is not an error;
 *   4 · the landing SHOWS what is free and who invited them (no ⓘ to find it), with no price and no fee line;
 *   5 · every dead end has a way on: the joined supplier signs in, a closed link can still open a free shop;
 *   6 · security is not loosened: the couple's own account never reaches the supplier's slides, the finish still
 *       refuses a couple's account, and approval still gates the event.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from './strip-comments';
import { ownLinkWords, sendWord, supplierInviteStatus } from './supplier-invite-status';
import { CLAIM_FREE_HEAD, claimFreePerks, claimInvitedByLine } from './supplier-onboarding';

{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}
const invites = require('./vendor-invites') as typeof import('./vendor-invites');

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

// ── A tiny Supabase stand-in: every call is recorded; each (table, op) answers from a queue ─────────────────────────
type Call = { table: string; op: string; patch?: unknown; filters: Array<[string, unknown]> };
function stub(answers: Record<string, Array<{ data: unknown; error: unknown }>>) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const call: Call = { table, op: 'select', filters: [] };
    const answer = () => {
      calls.push(call);
      const q = answers[`${table}.${call.op}`] ?? [];
      return q.length > 0 ? q.shift()! : { data: null, error: null };
    };
    const b: Record<string, unknown> = {};
    const chain = () => b;
    Object.assign(b, {
      select: () => chain(),
      update: (patch: unknown) => ((call.op = 'update'), (call.patch = patch), chain()),
      insert: (patch: unknown) => ((call.op = 'insert'), (call.patch = patch), chain()),
      eq: (k: string, v: unknown) => (call.filters.push([k, v]), chain()),
      is: (k: string, v: unknown) => (call.filters.push([k, v]), chain()),
      ilike: () => chain(),
      order: () => chain(),
      limit: () => chain(),
      maybeSingle: async () => answer(),
      single: async () => answer(),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve(answer()).then(res, rej),
    });
    return b;
  };
  return { client: { from } as unknown as SupabaseClient, calls };
}

const ROW = {
  invite_id: 'inv-1',
  public_id: 'S89INV-0000000001',
  vendor_id: 'ev-1',
  invited_by_user_id: 'couple-1',
  email: null,
  business_name: "Tita Baby's Catering",
  service_category: 'catering',
  claim_token: 'tok-old',
  status: 'pending',
  source: 'auto_share_link',
  sent_at: '2026-01-01T00:00:00Z',
  expires_at: '2026-04-01T00:00:00Z',
  claimed_by_user_id: null,
  claimed_vendor_profile_id: null,
  claimed_at: null,
  declined_at: null,
  revoked_at: null,
  first_opened_at: null,
};
const ARGS = { eventVendorId: 'ev-1', invitedByUserId: 'couple-1', businessName: "Tita Baby's Catering", serviceCategory: 'catering' };

test('1 · a live link past its days is closed and a fresh one is made — the couple never shares a dead link', async () => {
  const fresh = { ...ROW, invite_id: 'inv-2', claim_token: 'tok-new', expires_at: '2099-01-01T00:00:00Z' };
  const { client, calls } = stub({
    'vendor_invites.select': [{ data: ROW, error: null }, { data: [], error: null }],
    'vendor_invites.update': [{ data: null, error: null }],
    'vendor_invites.insert': [{ data: fresh, error: null }],
  });
  const got = await invites.ensureAutoShareInvite(client, ARGS);
  assert.equal(got?.claim_token, 'tok-new', 'the stale link was handed out again');
  const close = calls.find((c) => c.op === 'update');
  assert.deepEqual(close?.patch, { status: 'expired' });
  assert.deepEqual(close?.filters, [['invite_id', 'inv-1'], ['status', 'pending']], 'the close is not limited to that one live link');
  assert.ok(calls.findIndex((c) => c.op === 'update') < calls.findIndex((c) => c.op === 'insert'), 'made a new link before closing the old one');
});

test('1 · a live link inside its days is returned as it is — no write', async () => {
  const live = { ...ROW, expires_at: '2099-01-01T00:00:00Z' };
  const { client, calls } = stub({ 'vendor_invites.select': [{ data: live, error: null }] });
  const got = await invites.ensureAutoShareInvite(client, ARGS);
  assert.equal(got?.claim_token, 'tok-old');
  assert.equal(calls.filter((c) => c.op !== 'select').length, 0);
});

test('1 · a refused close makes no second link (the live-unique index would refuse it anyway)', async () => {
  const { client, calls } = stub({
    'vendor_invites.select': [{ data: ROW, error: null }],
    'vendor_invites.update': [{ data: null, error: { message: 'denied' } }],
  });
  assert.equal(await invites.ensureAutoShareInvite(client, ARGS), null);
  assert.equal(calls.filter((c) => c.op === 'insert').length, 0);
});

test('1 · a joined supplier still gets no second link (claimed waits for the couple\'s Approve)', async () => {
  const { client, calls } = stub({
    'vendor_invites.select': [{ data: null, error: null }, { data: [{ invite_id: 'inv-1' }], error: null }],
  });
  assert.equal(await invites.ensureAutoShareInvite(client, ARGS), null);
  assert.equal(calls.filter((c) => c.op === 'insert').length, 0);
});

test('1 · isPastExpiry: only a readable date that has passed', () => {
  const now = Date.parse('2026-12-13T00:00:00Z');
  assert.equal(invites.isPastExpiry('2026-12-12T00:00:00Z', now), true);
  assert.equal(invites.isPastExpiry('2026-12-14T00:00:00Z', now), false);
  assert.equal(invites.isPastExpiry(null, now), false);
  assert.equal(invites.isPastExpiry('not a date', now), false);
});

// ── 2 · the host side opening its own link ──────────────────────────────────────────────────────────────────────────
const LIVE = { ...ROW, expires_at: '2099-01-01T00:00:00Z' };
const PARENT = { vendor_id: 'ev-1', event_id: 'event-1', vendor_name: "Tita Baby's Catering", contact_email: null, contact_phone: null, category: 'catering', manual_vendor_id: null };
const EVENT = { event_id: 'event-1', event_date: '2026-12-18', event_date_precision: 'day', display_name: 'Ana & Paolo', bride_name: null, groom_name: null };

function landingStub(member: unknown[]) {
  return stub({
    'vendor_invites.select': [{ data: LIVE, error: null }],
    'event_vendors.select': [{ data: PARENT, error: null }],
    'events.select': [{ data: EVENT, error: null }],
    'event_members.select': [{ data: member, error: null }],
  });
}

test('2 · the couple who made the link opening it stamps no "opened" — and the page knows it is theirs', async () => {
  const { client, calls } = landingStub([]);
  const data = await invites.fetchClaimLandingByToken(client, 'tok-old', { viewerUserId: 'couple-1' });
  assert.equal(data?.viewerIsHost, true);
  assert.equal(calls.filter((c) => c.op === 'update').length, 0, 'the couple checking their own link marked it opened');
});

test('2 · a couple member of the event (the partner) is the host side too', async () => {
  const { client, calls } = landingStub([{ user_id: 'partner-1' }]);
  const data = await invites.fetchClaimLandingByToken(client, 'tok-old', { viewerUserId: 'partner-1' });
  assert.equal(data?.viewerIsHost, true);
  assert.deepEqual(calls.find((c) => c.table === 'event_members')?.filters, [['event_id', 'event-1'], ['user_id', 'partner-1'], ['member_type', 'couple']]);
  assert.equal(calls.filter((c) => c.op === 'update').length, 0);
});

test('2 · the supplier opening it (signed out, or anyone else) still stamps "opened" once', async () => {
  for (const viewer of [null, 'stranger-1']) {
    const { client, calls } = landingStub([]);
    const data = await invites.fetchClaimLandingByToken(client, 'tok-old', { viewerUserId: viewer });
    assert.equal(data?.viewerIsHost, false);
    const stamp = calls.find((c) => c.op === 'update');
    assert.ok(stamp && 'first_opened_at' in (stamp.patch as object), `${viewer ?? 'signed out'}: the open was not stamped`);
  }
});

test('2 · the claim page and the door both pass the viewer; the host meets "this is your link", never the slides', () => {
  const page = read('app/vendor/claim/[token]/page.tsx');
  assert.match(page, /fetchClaimLandingByToken\(admin, token, \{ viewerUserId: viewer\?\.id \?\? null \}\)/);
  const own = page.indexOf('if (data.viewerIsHost && isCoupleMadeInvite(invite.source) && event)');
  assert.ok(own > 0 && own < page.indexOf("if (invite.status === 'claimed')"), 'the own-link card is not decided before the dead ends');
  assert.ok(own < page.indexOf("if (invite.source === 'auto_share_link')"), 'the own-link card is not decided before the supplier door');
  assert.match(page, /routes\.dashboard\.accessRequests\(event\.event_id\)/);
  const door = read('lib/claim-door.server.ts');
  assert.match(door, /if \(data\.viewerIsHost\) return \{ open: false \};/);
});

test('2 · the own-link words, by where the link stands', () => {
  assert.equal(ownLinkWords('pending', 'Tita Baby').title, 'This is the link you made for Tita Baby.');
  assert.match(ownLinkWords('pending', 'Tita Baby').sub, /free supplier account joined to your event/);
  assert.match(ownLinkWords('pending', 'Tita Baby').sub, /Opening it yourself does not use it\./);
  assert.equal(ownLinkWords('claimed', 'Tita Baby').button, 'Review and approve');
  assert.match(ownLinkWords('expired', 'Tita Baby').title, /is closed/);
  assert.equal(ownLinkWords('pending', '  ').title, 'This is the link you made for your supplier.');
});

// ── 3 · the record card says where the link stands ─────────────────────────────────────────────────────────────────
test('3 · the link writer answers its status through the one sentence builder, and "joined" is not an error', () => {
  const act = read('app/dashboard/[eventId]/vendors/actions.ts');
  const writer = act.slice(act.indexOf('export async function createManualVendorInvite('), act.indexOf('export type MarketplaceVendorSuggestion'));
  assert.match(writer, /const status = supplierInviteStatus\(/, 'the writer grew its own status words');
  assert.match(writer, /openedAt: invite\.first_opened_at \?\? null/);
  assert.match(writer, /if \(latest\?\.status === 'claimed'\) \{[\s\S]{0,500}if \(standing === 'waiting'\) return \{ ok: false, joined: true, waits: true,/);
  assert.match(writer, /return \{ ok: true, url, qrSvg: await renderUrlQrSvg\(url\), status \};/);
});

test('3 · the record card draws the status line (no fixed "Not joined yet") and a joined state with Access requests', () => {
  const panel = read('app/dashboard/[eventId]/_components/supplier-connect-panel.tsx');
  assert.match(panel, /invite\.status\?\.line \?\? 'Not joined yet'/);
  assert.doesNotMatch(panel, /\{copied \? 'Link copied' : 'Not joined yet'\}/, 'the head says "Not joined yet" whatever the link says');
  const modal = read('app/dashboard/[eventId]/_components/new-manual-vendor-modal.tsx');
  assert.match(modal, /: r\.joined\s*\? \{ kind: 'joined', line: r\.error, waits: r\.waits === true \}/);
  assert.match(modal, /data-record-link="joined"[\s\S]{0,400}href=\{routes\.dashboard\.accessRequests\(eventId\)\}/);
});

test('3 · the sentences the card can say (the My list row\'s own)', () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  const base = { status: 'pending' as const, sentAt: '2026-12-13T08:00:00Z', expiresAt: '2027-03-13T00:00:00Z' };
  assert.equal(supplierInviteStatus({ ...base, openedAt: null }, now)?.line, 'Link made today · not opened yet');
  assert.equal(supplierInviteStatus({ ...base, openedAt: '2026-12-13T09:00:00Z' }, now)?.line, 'They opened your link · not joined yet');
});

test('3 · the record card\'s send is the guest card\'s Send — not a second icon identical to Download', () => {
  const btn = read('app/dashboard/[eventId]/_components/supplier-share-button.tsx');
  assert.match(btn, /icon=\{Send\}/);
  assert.match(btn, /`Send \$\{vendorName\} their invite`/);
});

// ── 4 · the landing says what is free and who invited them ─────────────────────────────────────────────────────────
test('4 · the landing shows the free lines and who invited them — no ⓘ to find them', () => {
  const door = read('app/open-shop/_components/claim-door.tsx');
  const invite = door.slice(door.indexOf("if (view === 'invite') {"), door.indexOf("} else if (view === 'details') {"));
  assert.match(invite, /claimInvitedByLine\(record\.inviterName\)/);
  assert.match(invite, /claimFreePerks\(team \? null : record\.inviterName\)\.map/);
  assert.doesNotMatch(invite, /ariaLabel="What you get"/, 'the free lines went back behind an ⓘ');
  assert.equal(CLAIM_FREE_HEAD, 'Free for you');
  assert.equal(claimInvitedByLine('Ana & Paolo'), 'Ana & Paolo invited you to join their event on Setnayan.');
  const perks = claimFreePerks('Ana & Paolo');
  assert.equal(perks.length, 4);
  assert.ok(perks.includes('Chat with Ana & Paolo in-app'));
  // Honest copy: no price, no fee, no commission line, no "forever" promise (docs/brand.md).
  for (const line of [...perks, ...claimFreePerks(null), CLAIM_FREE_HEAD]) {
    assert.doesNotMatch(line, /₱|\d|commission|fee|forever|for life|always/i, `"${line}" promises a price or a fee`);
  }
});

// ── 5 · every dead end has a way on ────────────────────────────────────────────────────────────────────────────────
test('5 · a used link: the supplier who joined goes to their console, anyone else can sign in or reach us', () => {
  const page = read('app/vendor/claim/[token]/page.tsx');
  const used = page.slice(page.indexOf("if (invite.status === 'claimed') {"), page.indexOf("if (invite.status === 'expired') {"));
  assert.match(used, /if \(viewer && invite\.claimed_by_user_id === viewer\.id\) redirect\(routes\.vendorDashboard\.index\(\)\);/);
  assert.match(used, /\bhelp\b[\s\S]*\bsignIn\b/);
  const parts = read('app/vendor/claim/[token]/_components/claim-parts.tsx');
  assert.match(parts, /routes\.login\(\)\}\?next=\$\{encodeURIComponent\(routes\.vendorDashboard\.index\(\)\)\}&as=vendor/);
});

test('5 · an expired or declined link can still open a free shop — which joins them to no event', () => {
  const page = read('app/vendor/claim/[token]/page.tsx');
  const expired = page.slice(page.indexOf("if (invite.status === 'expired') {"), page.indexOf("if (invite.status === 'revoked') {"));
  const declined = page.slice(page.indexOf("if (invite.status === 'declined') {"), page.indexOf("if (invite.source === 'auto_share_link') {"));
  for (const part of [expired, declined]) assert.match(part, /\bopenShop\b/);
  const parts = read('app/vendor/claim/[token]/_components/claim-parts.tsx');
  assert.match(parts, /href=\{doorOpenShopHref\('supplier'\)\}/, 'the open-shop door carries the claim token (it must not)');
});

// ── 6 · security is not loosened ───────────────────────────────────────────────────────────────────────────────────
test('6 · the finish still refuses a couple account before any write, and approval still gates the event', () => {
  const act = read('app/open-shop/claim-actions.ts');
  assert.match(act, /const verdict = await readClaimAccountVerdict\(admin, user\.id, 'app\/open-shop\/claim-actions\.ts'\);\s*if \(!verdict\.ok\)/);
  const fin = read('app/vendor/claim/[token]/finalize/page.tsx');
  assert.match(fin, /const verdict = await readClaimAccountVerdict\(admin, user\.id, 'vendor\/claim\/finalize'\);/);
  // The host check only ever CLOSES the door (open: false) — it never opens one.
  const door = read('lib/claim-door.server.ts');
  assert.doesNotMatch(door, /viewerIsHost\)[^;]*open: true/);
});

// ── 7 · every unclaimed state can send again (owner 13 Dec: "there is no way for me to send again") ──────────────
test('7 · the record card says Send again for every link already out, in words', () => {
  for (const key of ['sent', 'opened', 'declined', 'expired'] as const) assert.equal(sendWord(key), 'Send again', key);
  assert.equal(sendWord(undefined), 'Send invite');
  assert.equal(sendWord(null), 'Send invite');
  const panel = read('app/dashboard/[eventId]/_components/supplier-connect-panel.tsx');
  const top = panel.slice(panel.indexOf('function ConnectTop('));
  // A worded press, not a third bare icon beside Download and Copy.
  assert.match(top, /<SupplierShareButton[^>]*label=\{sendWord\(invite\.status\?\.key\)\}/);
  assert.doesNotMatch(top, /<SupplierShareButton[^>]*\biconOnly\b/);
  // The same live link: the Share asks the one writer, which renews only a link past its days.
  const btn = read('app/dashboard/[eventId]/_components/supplier-share-button.tsx');
  assert.match(btn, /createManualVendorInvite\(\{ eventId, vendorId, withShare: true \}\)/);
});
