/**
 * 🚪 ‹ SETNAYAN AND "LEAVE THIS EVENT" ARE ONLY EVER OFFERED TO WHO THE RULING NAMES, AND THE LEAVE TOUCHES ONLY THE
 * CALLER'S OWN ROWS (owner 3 Dec 2026; DECISION_LOG "A WAY OUT OF THE EVENT HUB, AND "LEAVE THIS EVENT" ON ME").
 *
 * WHAT IS HELD:
 *   (1) The way out shows only when signed in AND a member of this event — a guest with no account sees nothing new.
 *       Its gate reads the session on the server, never on the cached hub, and returns nothing without an account.
 *   (2) Leave is never offered to a host, nor to an account whose own seat is not the one drawn, nor on or after the
 *       day, nor in the Maker's canvas. The page asks the host question from its server-verified capability.
 *   (3) The action cannot touch another user's row: the account comes from the session, the guest id from the
 *       account's OWN seat read — never from the form — and every write is pinned to them. It re-checks host and day.
 *   (4) A fresh, not-no reply un-hides the membership bound to that seat (the invitation link brings them back).
 *   (5) The drawn words, word for word.
 *
 * NOT PROVEN HERE: the writes against a real database (`free_seat_on_decline` freeing the seat is the database's own
 * rule, held by its own tests) — walked in the browser for the PR's screenshots.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  HOME_FROM_THE_HUB,
  eventCalled,
  homeAfterLeaving,
  leaveEventLead,
  leaveIsOffered,
  leftEventLine,
  replyGoesTo,
  wayOutShows,
} from './leave-event';

const web = join(__dirname, '..');
const read = (p: string) => readFileSync(join(web, p), 'utf8');

const DAY = Date.UTC(2026, 11, 18, 0, 0, 0);
const base = { signedIn: true, ownSeat: true, isHost: false, canvas: false, dayOpensMs: DAY, nowMs: DAY - 86_400_000 };

test('(1) the way out shows only to a signed-in member, never in the canvas', () => {
  assert.equal(wayOutShows({ signedIn: true, member: true, canvas: false }), true);
  assert.equal(wayOutShows({ signedIn: false, member: true, canvas: false }), false);
  assert.equal(wayOutShows({ signedIn: true, member: false, canvas: false }), false);
  assert.equal(wayOutShows({ signedIn: true, member: true, canvas: true }), false);
  assert.equal(HOME_FROM_THE_HUB, '/dashboard?hub=1');
});

test('(1) the gate reads the session on the server, never on the cached hub, nothing without an account', () => {
  const gate = read('app/[slug]/_components/hub-way-out-gate.tsx');
  assert.match(gate, /if \(canvas \|\| onTheCachedHub\(\)\) return null;/);
  assert.match(gate, /const user = await getCurrentUser\(\);\s*if \(!user\) return null;/);
  assert.match(gate, /\.eq\('user_id', user\.id\)/);
  const page = read('app/[slug]/page.tsx');
  assert.match(page, /<HubWayOutGate eventId=\{event\.event_id\}/);
  // It is the only new thing on the page for that person: the top-right stays the music slot.
  const bar = read('app/[slug]/_components/guest-hub-bar.tsx');
  assert.match(bar, /<div id=\{TOP_CORNER_SLOT_ID\} className="contents" \/>/);
  assert.doesNotMatch(bar, /HubWayOut/);
});

test('(2) Leave is never offered to a host, another seat, the day itself or after, or the canvas', () => {
  assert.equal(leaveIsOffered(base), true);
  assert.equal(leaveIsOffered({ ...base, isHost: true }), false);
  assert.equal(leaveIsOffered({ ...base, signedIn: false }), false);
  assert.equal(leaveIsOffered({ ...base, ownSeat: false }), false);
  assert.equal(leaveIsOffered({ ...base, canvas: true }), false);
  assert.equal(leaveIsOffered({ ...base, nowMs: DAY }), false);
  assert.equal(leaveIsOffered({ ...base, nowMs: DAY + 3_600_000 }), false);
  // No date yet = no day yet: before it.
  assert.equal(leaveIsOffered({ ...base, dayOpensMs: Number.NaN }), true);
});

test('(2) the page asks the host question from its server-verified capability, for the account’s own seat', () => {
  const page = read('app/[slug]/page.tsx');
  const at = page.indexOf('leaveSlot={');
  assert.ok(at > 0, 'page.tsx hands Me its leave slot');
  const slot = page.slice(at, at + 900);
  assert.match(slot, /isHost: Boolean\(ownerCapability\)/);
  assert.match(slot, /ownSeat: viewerSeat\?\.guestId === guest\.guest_id/);
  assert.match(slot, /signedIn: Boolean\(viewerAccount\?\.id\)/);
});

test('(3) the action cannot touch another user’s row', () => {
  const src = read('lib/account-autosurface-actions.ts');
  const body = src.slice(src.indexOf('async function leaveThisEvent('));
  // The account is the session's; the guest is the account's own seat — the form gives only the event.
  assert.match(src, /const user = await getCurrentUser\(\);\s*if \(!user\) return;/);
  assert.match(src, /leaveThisEvent\(eventId, user\.id\)/);
  assert.match(body, /findGuestSeatForUserMeasured\(eventId, userId\)/);
  assert.match(body, /const guestId = seatRead\.seat\.guestId;/);
  assert.doesNotMatch(body, /formData/);
  // It re-checks host and day on the server.
  assert.match(body, /isSignedInEventHost\(eventId\)/);
  assert.match(body, /leaveIsOffered\(/);
  // Every write is pinned to them.
  assert.match(body, /\.or\(`guest_id\.eq\.\$\{guestId\},plus_one_of_guest_id\.eq\.\$\{guestId\}`\)/);
  const hide = body.slice(body.indexOf(".from('event_members')"));
  assert.match(hide, /\.eq\('user_id', userId\)/);
  assert.match(hide, /\.eq\('guest_id', guestId\)/);
  // A refused read refuses — never a leave on a guess.
  assert.match(body, /if \(!seatRead\.measured \|\| eventRes\.error \|\| !eventRes\.data\)/);
});

test('(4) a fresh reply that is not a no un-hides the membership bound to that seat', () => {
  const src = read('app/[slug]/actions.ts');
  const at = src.indexOf('BACK THROUGH THE INVITATION LINK');
  assert.ok(at > 0);
  const block = src.slice(at, at + 1000);
  assert.match(block, /if \(!replyLocked && status !== 'declined'\)/);
  assert.match(block, /\.update\(\{ hidden_at: null \}\)/);
  assert.match(block, /\.eq\('guest_id', guestId\)/);
});

test('(5) the drawn words', () => {
  const called = eventCalled('Maria & Jose', 'wedding');
  assert.equal(called, 'Maria & Jose’s wedding');
  assert.equal(eventCalled('Paolo’s 30th birthday', 'birthday'), 'Paolo’s 30th birthday');
  assert.equal(leaveEventLead(called), 'You stop being a guest at Maria & Jose’s wedding.');
  assert.equal(replyGoesTo('Maria & Jose', 'wedding'), 'Maria & Jose');
  assert.equal(leftEventLine(called), 'You left Maria & Jose’s wedding.');
  assert.equal(homeAfterLeaving('e1'), '/dashboard?hub=1&left_event=e1');
  const ui = read('app/[slug]/_components/leave-this-event.tsx');
  assert.match(ui, /<span>Leave this event<\/span>/);
  assert.match(ui, /confirmLabel="Leave"/);
  assert.match(ui, /cancelLabel="Not now"/);
  assert.match(ui, /busy=\{pending \? 'Leaving…' : null\}/);
});
