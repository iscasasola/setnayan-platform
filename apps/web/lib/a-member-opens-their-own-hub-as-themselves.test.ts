/**
 * a-member-opens-their-own-hub-as-themselves.test.ts — LIVE FAULT (owner 2026-12-01, "fix it").
 *
 * A signed-in guest on the list (`event_members.member_type='guest'` with a live `guest_id`) tapped "Event Hub" on
 * the "You're invited" row of their Home, inside the iPhone app. `openEventHub` opened SFSafariViewController — a
 * separate browser with its OWN cookies — so the hub could not see the session and showed them the stranger's page.
 * The server already recognised them (Path C in app/[slug]/page.tsx; `resolveGuestViewer` kind 'seat'); the session
 * just never reached it.
 *
 *   1 · `openOwnEventHub`: in the app, a same-origin navigation in the app's OWN view (it carries the session);
 *       never the sheet. On the web, a new tab (it shares cookies). Another origin goes the public way.
 *   2 · Home's Event Hub button (every card there is the viewer's own event) goes through it.
 *   3 · Recognition, both members: a signed-in GUEST with a seat is seen as their own seat; a signed-in HOST is
 *       admitted on a closed event; a signed-in account that is NOT a member still meets the lock screen and is
 *       nobody (never another guest).
 *
 * SABOTAGE (seen red): `openOwnEventHub` delegating straight to `openEventHub` (1 red) · the Home button calling
 * `openEventHub` again (2 red) · `closedEventAdmits` dropping `isSeatHolder` (3 red).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { openOwnEventHub, type OpenEventHubWindow } from '@/lib/open-external';
import { resolveGuestViewer } from '@/lib/guest-one-path';
import { closedEventAdmits } from '@/lib/closed-event-admission';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = resolve(HERE, '..');

function fakeWindow(native: boolean) {
  const assigned: string[] = [];
  const opened: string[][] = [];
  const sheet: string[] = [];
  const win: OpenEventHubWindow = {
    Capacitor: native
      ? {
          isNativePlatform: () => true,
          isPluginAvailable: () => true,
          Plugins: { Browser: { open: ({ url }) => void sheet.push(url) } },
        }
      : undefined,
    location: { href: 'https://www.setnayan.com/dashboard', assign: (u) => void assigned.push(u) },
    open: (...a: string[]) => {
      opened.push(a);
      return null;
    },
  };
  return { win, assigned, opened, sheet };
}

test('1 · in the app, your own hub opens in the app’s own view (the session rides along), never the sheet', () => {
  const app = fakeWindow(true);
  assert.equal(openOwnEventHub('/ana-miguel?tab=me', app.win), 'same-view');
  assert.deepEqual(app.assigned, ['/ana-miguel?tab=me']);
  assert.deepEqual(app.sheet, [], 'the in-app browser sheet has no session — a member arrives as nobody there');

  const full = fakeWindow(true);
  assert.equal(openOwnEventHub('https://www.setnayan.com/ana-miguel', full.win), 'same-view');
  assert.deepEqual(full.assigned, ['/ana-miguel']);

  // Another origin has none of this session: it goes the public way (the sheet), never this view.
  const other = fakeWindow(true);
  assert.equal(openOwnEventHub('https://example.com/ana-miguel', other.win), 'in-app-browser');
  assert.deepEqual(other.assigned, []);

  // The web: a new tab, no opener — a tab shares the browser's cookies, so it was already recognised.
  const web = fakeWindow(false);
  assert.equal(openOwnEventHub('/ana-miguel', web.win), 'new-tab');
  assert.deepEqual(web.opened, [['https://www.setnayan.com/ana-miguel', '_blank', 'noopener']]);
  assert.deepEqual(web.assigned, [], 'the web left Home');
});

// RE-AIMED (simpler My Home, owner-approved 2 Dec 2026): the Unihome v5 "Event Hub" button left Home with its card.
// An invited row is now the hub's own link, opened IN THE SAME VIEW — in the app that is the app's view, which carries
// the session (the 1 Dec live fault was the session-less in-app browser sheet, `openEventHub`).
test('2 · Home’s invited row opens the hub in the same view, never the session-less sheet', () => {
  const src = stripComments(
    readFileSync(resolve(WEB, 'app', 'dashboard', '(launcher)', '_components', 'unihome.tsx'), 'utf8'),
  );
  assert.match(src, /<a href=\{card\.hubUrl\}[^>]*data-yours-hub-row=""/, 'anti-vacuity: the invited row is not the hub link');
  assert.doesNotMatch(src, /openEventHub\(|target="_blank"/, 'the Home row reaches the session-less sheet or leaves the view');
});

test('3 · a signed-in guest member and a host are recognised; a non-member is not', () => {
  const eventId = 'cc47d373-04ba-43cc-b8c9-b45813c182e8';
  // Signed-in GUEST, no pass cookie (the app's view): their own seat, as themselves.
  const guest = resolveGuestViewer({ eventId, cookie: null, seat: { guestId: 'g-own', qrToken: 't-own' } });
  assert.equal(guest.kind, 'seat');
  assert.equal(guest.kind === 'seat' && guest.session.guest_id, 'g-own');
  assert.equal(closedEventAdmits('private', { isSeatHolder: true, holdsGuestPass: false, isSignedInHost: false, isInvitedAccount: false, isBookedSupplier: false }), true);

  // Signed-in HOST on a closed event: admitted.
  assert.equal(closedEventAdmits('private', { isSignedInHost: true, holdsGuestPass: false, isSeatHolder: false, isInvitedAccount: false, isBookedSupplier: false }), true);

  // Signed in, NOT a member: the lock screen, and nobody — never someone else's seat.
  const stranger = resolveGuestViewer({ eventId, cookie: null, seat: null });
  assert.equal(stranger.kind, 'anonymous');
  for (const v of ['private', 'invited_accounts'] as const) {
    assert.equal(closedEventAdmits(v, { holdsGuestPass: false, isSignedInHost: false, isSeatHolder: false, isInvitedAccount: false, isBookedSupplier: false }), false);
  }
  // A pass cookie for ANOTHER event never stands in for this one.
  const elsewhere = resolveGuestViewer({ eventId, cookie: { guest_id: 'g-x', event_id: 'other', qr_token: 't-x' }, seat: null });
  assert.equal(elsewhere.kind, 'anonymous');
});
