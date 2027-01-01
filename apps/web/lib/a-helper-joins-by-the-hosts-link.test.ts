/** The link a helper joins by: who may take it, who may make and read it, and what both sides are told. The database's own test is tests/db. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { stripComments } from './strip-comments';
import { helperLinkAnswer, isHelperLinkSeat, linkUntilWords } from './helper-link';
import { areasOpenLine, buildPeopleWithAccess, helperCells, seatJoinsLine, type SeatInput } from './people-with-access';
import { DELEGATE_AREA_DOES } from './delegate-areas';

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

test('the press: hosts only, one write while the seat waits, and the link that runs is kept', () => {
  const src = read('app/dashboard/[eventId]/guests/[guestId]/access-actions.ts');
  const action = src.slice(src.indexOf('export async function setGuestAccess'));
  assert.ok(action.indexOf("eq('member_type', 'couple')") > 0 && action.indexOf("eq('member_type', 'couple')") < action.indexOf('makeHelperLink('), 'a host is asked first');
  const make = src.slice(src.indexOf('async function makeHelperLink'));
  assert.ok(make.indexOf("return 'made'") < make.indexOf('generateInvitationToken()'), 'a running link is kept');
  const write = make.slice(make.indexOf('.update({'), make.indexOf("select('moderator_id')"));
  for (const must of ['invitation_token:', 'invitation_sent_at:', 'invitation_expires_at:', "eq('role_subtype'", "is('user_id', null)", "is('removed_at', null)", "is('invitation_token', null)"]) assert.ok(write.includes(must), must);
  assert.doesNotMatch(action.slice(0, action.indexOf('async function makeHelperLink')), /invitation_token/, 'the answer carries no link');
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

test('Budget says what it shows', () => {
  assert.equal(DELEGATE_AREA_DOES.budget, 'Each supplier’s price, what’s paid and what’s still to pay, while Suppliers is open to them too. They can look, never change it.');
});
