/** The link a helper joins by: who may take it, who may make and read it, and what both sides are told. The database's own test is tests/db. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { stripComments } from './strip-comments';
import { writeHelperLink } from './write-helper-link';
import { helperLinkAnswer, isHelperLinkSeat, linkUntilWords } from './helper-link';
import { areasOpenLine, buildPeopleWithAccess, helperCells, seatJoinsLine, type SeatInput } from './people-with-access';
import { DELEGATE_AREA_DOES } from './delegate-areas';
import { COUPLE_SUPPLIER_NOTICES } from './couple-supplier-notices';
import { PUSH_LEVEL } from './push-levels';

const read = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));
const ask = (over: Partial<Parameters<typeof helperLinkAnswer>[0]> = {}) =>
  helperLinkAnswer({ seatGuestId: 'joy', own: null, savedTo: null, userId: 'u', inABookedShop: false, ...over });

test('who may take it, as the database decides it', () => {
  assert.equal(ask(), 'open');
  assert.equal(ask({ own: { member_type: 'guest', guest_id: 'joy' }, savedTo: 'u' }), 'open');
  assert.equal(ask({ savedTo: 'somebody' }), 'someone_else');
  assert.equal(ask({ own: { member_type: 'guest', guest_id: 'ben' } }), 'someone_else');
  for (const member_type of ['couple', 'coordinator', 'vendor']) assert.equal(ask({ own: { member_type, guest_id: null }, savedTo: 'somebody' }), 'already');
  assert.equal(ask({ inABookedShop: true }), 'already');
});

test('only a limited helper picked from the guest list has such a link', () => {
  assert.equal(isHelperLinkSeat({ guest_id: 'joy', role_subtype: 'viewer' }), true);
  assert.equal(isHelperLinkSeat({ guest_id: 'joy', role_subtype: 'co_host' }), false);
  assert.equal(isHelperLinkSeat({ guest_id: null, role_subtype: 'viewer' }), false);
  assert.equal(isHelperLinkSeat({ guest_id: null, role_subtype: 'wedding_planner_external' }), false);
});

const perms = (areas: Record<string, string | null>, hosts_off: string[] = []) => ({ edit_all: false, checkout: false, invite_hosts: false, remove_hosts: false, areas, hosts_off }) as never;
test('what it opens is read from the seat’s own parts', () => {
  const line = areasOpenLine(helperCells(perms({ guest_list: 'edit', seat_plan: null, schedule: 'view', vendors: 'view', budget: 'view' }, ['invitations', 'mood_board'])), 'You');
  assert.equal(line, 'You can see: Guests, Schedule, Suppliers, Budget. You can change: Guests.');
});

const seat = (over: Partial<SeatInput> = {}): SeatInput => ({
  moderatorId: 'm', userId: null, guestId: 'joy', roleSubtype: 'viewer', displayLabel: null, invitationEmail: null, invitationToken: null, invitationExpiresAt: null, permissions: perms({ guest_list: 'view' }), ...over,
});
const rowOf = (s: SeatInput) =>
  buildPeopleWithAccess({
    hosts: [], seats: [s], seatGuests: new Map([['joy', { guestId: 'joy', name: 'Joy', firstName: 'Joy', role: 'guest', reply: 'pending' }]]), userNames: new Map(), userAccounts: new Map([['u', 'Ana, ana@x.test']]),
    suppliers: [], window: { eventDate: '2027-08-14', eventEndDate: null, precision: 'day' }, viewerUserId: 'host', now: new Date('2027-01-01T00:00:00Z'),
  })[0]!;

test('the hosts’ row: a link while the seat waits, and the account once somebody joined', () => {
  const link = { href: 'https://x/host/accept/t', until: 'Jan 8' };
  assert.deepEqual(rowOf(seat({ link })).link, link);
  assert.equal(rowOf(seat()).link, null, 'none runs: the hosts can make one');
  assert.equal(rowOf(seat({ roleSubtype: 'co_host' })).link, undefined);
  const joined = rowOf(seat({ userId: 'u', link }));
  assert.equal(joined.link, undefined);
  assert.equal(joined.joinedAs, 'Ana, ana@x.test');
  assert.equal(seatJoinsLine(rowOf(seat())), 'Joy gets in with a link you send them, or once they say yes to your invitation and save it to their account, after your Invitation goes out.');
  assert.doesNotMatch(seatJoinsLine(rowOf(seat({ roleSubtype: 'co_host' })))!, /link/);
  assert.equal(linkUntilWords('2027-01-07T17:00:00Z'), 'Jan 8', 'the day in Manila');
});

/** A table that keeps its rows and answers the filters it is asked with. */
type Row = Record<string, string | null>;
function table(rows: Row[], onWrite: () => void = () => {}) {
  const query = (patch: Row | null) => {
    const wants: [string, string | null][] = [];
    const hit = () => rows.filter((r) => wants.every(([k, v]) => r[k] === v));
    const q = {
      eq: (k: string, v: string) => (wants.push([k, v]), q),
      is: (k: string, v: null) => (wants.push([k, v]), q),
      maybeSingle: async () => ({ data: hit()[0] ? { ...hit()[0] } : null, error: null }),
      select: async () => {
        onWrite();
        const got = hit();
        for (const r of got) Object.assign(r, patch);
        return { data: got.map((r) => ({ ...r })), error: null };
      },
    };
    return q;
  };
  return { from: () => ({ select: () => query(null), update: (patch: Row) => query(patch) }) } as never;
}
let made = 0;
const newToken = () => `link-${++made}`;
const waiting = (over: Row = {}): Row => ({
  moderator_id: 'm', event_id: 'e', guest_id: 'joy', role_subtype: 'viewer', user_id: null, removed_at: null, accepted_at: null, permissions_json: '{"areas":{}}',
  invitation_token: null, invitation_sent_at: null, invitation_expires_at: null, updated_at: 'then', ...over,
});

test('a co-host’s, a removed and a joined seat keep their row as it is and get no link', async () => {
  for (const over of [{ role_subtype: 'co_host' }, { removed_at: 'then' }, { user_id: 'u', accepted_at: 'then' }] as Row[]) {
    const row = waiting(over);
    const before = JSON.stringify(row);
    assert.equal(await writeHelperLink(table([row]), 'e', 'joy', newToken), 'not_waiting');
    assert.equal(JSON.stringify(row), before);
  }
  // Raised on another screen between the read and the write: the write finds no such seat.
  const row = waiting();
  assert.equal(await writeHelperLink(table([row], () => (row.role_subtype = 'co_host')), 'e', 'joy', newToken), 'not_waiting');
  assert.equal(row.invitation_token, null);
});

test('a waiting helper’s seat gets a link, its day and its last day, and nothing else changes; a running link is kept', async () => {
  const row = waiting();
  assert.equal(await writeHelperLink(table([row]), 'e', 'joy', newToken), 'made');
  const { invitation_token, invitation_sent_at, invitation_expires_at, updated_at, ...rest } = row;
  const { invitation_token: _t, invitation_sent_at: _s, invitation_expires_at: _e, updated_at: _u, ...was } = waiting();
  assert.deepEqual(rest, was);
  assert.ok(invitation_token && updated_at);
  assert.equal(Date.parse(invitation_expires_at!) - Date.parse(invitation_sent_at!), 7 * 86_400_000);
  const kept = JSON.stringify(row);
  assert.equal(await writeHelperLink(table([row]), 'e', 'joy', newToken), 'made');
  assert.equal(JSON.stringify(row), kept);
  row.invitation_expires_at = new Date(Date.now() - 1000).toISOString();
  await writeHelperLink(table([row]), 'e', 'joy', newToken);
  assert.notEqual(row.invitation_token, invitation_token, 'a new one once the old has run out');
});

test('two hosts at once: the second keeps the first one’s link', async () => {
  const row = waiting();
  assert.equal(await writeHelperLink(table([row], () => (row.invitation_token = 'first')), 'e', 'joy', newToken), 'made');
  assert.equal(row.invitation_token, 'first');
});

test('the press is the hosts’ only, writes no pick and answers without the link', () => {
  const src = read('app/dashboard/[eventId]/guests/[guestId]/access-actions.ts');
  const press = src.slice(src.indexOf('export async function makeHelperLink'), src.indexOf('async function guestIsCreator'));
  const write = press.indexOf('writeHelperLink(');
  for (const must of ['limitedHelperRefusal(', 'signedInHost(', 'letInFirstRefusal(', 'guestForAccess(']) assert.ok(press.indexOf(must) > 0 && press.indexOf(must) < write, must);
  assert.match(src.slice(src.indexOf('async function signedInHost'), src.indexOf('async function guestForAccess')), /eq\('member_type', 'couple'\)/);
  assert.doesNotMatch(press, /\.update\(|\.insert\(|setGuestAccess|invitation_token/);
});

test('the link reaches nobody but the hosts: not the notice, and not a helper’s own page', () => {
  const server = read('lib/helper-link.server.ts');
  assert.doesNotMatch(server, /token/i);
  assert.match(server, /type: 'cohost_added'/);
  const page = read('app/dashboard/[eventId]/details/page.tsx');
  assert.match(page, /loadPeopleWithAccess/);
  assert.match(read('app/dashboard/[eventId]/details/_components/people-with-access.tsx'), /readOnly \? null : <HelperLink/);
});

test('declining asks who it is, as accepting does', () => {
  const src = read('app/host/accept/[token]/actions.ts');
  const decline = src.slice(src.indexOf('export async function declineHostInvite'));
  const ends = decline.indexOf('.update({');
  for (const must of ['isHelperLinkSeat(invite)', 'error=sign_in_first', "answer !== 'open'"]) assert.ok(decline.indexOf(must) > 0 && decline.indexOf(must) < ends, must);
  assert.match(read('app/host/accept/[token]/page.tsx'), /Sign in first\. Nothing has changed\./);
});

test('a no is told to every host once, in the app, with the name on their list', () => {
  const src = read('app/host/accept/[token]/actions.ts');
  const decline = src.slice(src.indexOf('export async function declineHostInvite'));
  // Only the press that ended the waiting row tells: the update asks its row back.
  assert.match(decline, /\.eq\('invitation_token', token as string\)\s*\.select\('moderator_id'\);[\s\S]*if \(ended\?\.length\) \{\s*await tellTheHostsSomebodySaidNo\(admin, invite\)/);
  const tell = read('lib/helper-link.server.ts');
  const fn = tell.slice(tell.indexOf('export async function tellTheHostsSomebodySaidNo'));
  assert.match(fn, /said no to helping/);
  assert.match(fn, /type: 'vendor_invite_declined'/);
  assert.equal(COUPLE_SUPPLIER_NOTICES.vendor_invite_declined.reach, 'app_only');
  assert.equal(PUSH_LEVEL.vendor_invite_declined, 'low');
});

test('Budget says what it shows', () => {
  assert.equal(DELEGATE_AREA_DOES.budget, 'Each supplier’s price, what’s paid and what’s still to pay, while Suppliers is open to them too. They can look, never change it.');
});
