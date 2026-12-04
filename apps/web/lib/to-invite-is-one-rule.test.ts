/**
 * to-invite-is-one-rule.test.ts — "TO INVITE" IS ONE NUMBER, EVERYWHERE.
 *
 * Owner 2026-10-08, verbatim: *"no. declined guests don't get an invitation"*.
 * Before it, the Guests list said "N to invite" by one rule (`isToInvite`: no
 * invitation sent · has not declined · not a celebrant) while Guests › Setup's
 * "Send to N", the send run's queue and Home's "Send N invitations" counted
 * every non-couple guest with nothing sent — so a guest who had already said
 * no was queued for an invitation, and the same screen could print two numbers.
 *
 * What this holds, on ONE roster that carries every guest the rules could
 * disagree about (a declined guest nothing was sent to, the celebrant, a
 * request, a guest who passed away), by RUNNING each surface's own function
 * and DRAWING the two that print the number:
 *
 *   List     `rosterStats().toInvite`            (the counts line and its door)
 *   Pick who `rosterSearchMatches('to invite')`  (`/guests?select=to-invite`)
 *   (Setup's "Send to N" — gone with the ⚙'s Invitations row, R4 slice 11)
 *   Run      `sendRunGuests()` → "Not sent yet (N)" and "1 of N" (drawn: the real run)
 *   Home     `homeGuestsRead().unsent` → "Send N invitations"
 *
 * 💬 2026-10-29 (owner, live, on his own event — the run walked him to *Kat Arroyo · Attending* under "105 more to
 * invite"): a guest who has ANSWERED (attending, maybe, can't come) is not "to invite" either, stamped or not — `ben`
 * (maybe) and `cora` (said yes in person) used to be counted and queued; now every surface leaves them out.
 *
 * …and that a refused read is `null` / said so — never 0; and that the run
 * steps over a guest who declined after it opened, and takes back one whose
 * reply changed.
 *
 * SABOTAGE (each seen red): drop the declined line from `mayBeInvited` ·
 * `toInviteCount` counts its own way · `homeGuestsRead` counts its own way ·
 * `sendRunGuests` keeps the declined · the run page filters inline · Setup's
 * panel counts inline · the run counts off its snapshot · a refused read is 0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { REQUEST_ENTRY_SOURCE, guestDisplayName, guestNameAsGiven, type GuestRow } from '@/lib/guests';
import {
  hasReplied,
  isToInvite,
  rosterSearchMatches,
  rosterStats,
  runArrivals,
  runStanding,
  sendRunGuests,
  toInviteCount,
  type RosterFacts,
} from '@/lib/guest-roster-view';
import { homeGuestsRead, pickHomeNext } from '@/lib/home-first-screen';
import { renderSetup } from '@/app/dashboard/[eventId]/_components/guest-setup/render-setup';

const WEB = join(__dirname, '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const SENT = '2026-10-01T00:00:00Z';

const g = (id: string, over: Partial<GuestRow> = {}): GuestRow =>
  ({
    guest_id: id,
    first_name: id,
    last_name: 'Test',
    role: 'guest',
    extra_roles: [],
    side: 'bride',
    rsvp_status: 'pending',
    entry_source: 'host',
    passed_away: false,
    invitation_sent_at: null,
    plus_one_count: 0,
    ...over,
  }) as unknown as GuestRow;

/** Every guest the rules could disagree about. */
const ROSTER: GuestRow[] = [
  g('bride', { role: 'bride', rsvp_status: 'attending' }),
  g('groom', { role: 'groom' }),
  g('celebrant', { role: 'celebrant' as GuestRow['role'] }),
  g('ana'), // nothing sent, no answer → to invite
  g('hal'), // nothing sent, no answer → to invite
  g('ivy'), // nothing sent, no answer → to invite
  g('ben', { rsvp_status: 'maybe' }), // 💬 nothing sent, answered "maybe" → NOT to invite (owner 2026-10-29)
  g('cora', { rsvp_status: 'attending' }), // 💬 said yes in person, nothing sent → NOT to invite (owner 2026-10-29)
  g('dan', { rsvp_status: 'declined' }), // 🔑 said no, nothing sent → NEVER to invite
  g('ella', { invitation_sent_at: SENT }), // sent, silent
  g('fe', { invitation_sent_at: SENT, rsvp_status: 'declined' }), // sent, then declined
  g('gil', { invitation_sent_at: SENT, rsvp_status: 'attending' }),
  g('req', { entry_source: REQUEST_ENTRY_SOURCE }), // a request: on the page, in no count
  g('late', { passed_away: true }),
  // 🪑 Ana's +1 with no name yet rides on Ana's invitation — never "Send to TBA" (owner 2026-10-27).
  g('seat', { first_name: 'TBA', last_name: '+1', plus_one_of_guest_id: 'ana', plus_one_name_confirmed_at: null } as Partial<GuestRow>),
];
/** The owner's rule, spelled out by hand — the oracle every surface is held to. */
const TO_INVITE = ['ana', 'hal', 'ivy'];
/** Who may hold an invitation at all (sent or not, answered or not): the run's "Everyone". */
const MAY_BE_INVITED = ['ana', 'hal', 'ivy', 'ben', 'cora', 'ella', 'gil'];
const FACTS: RosterFacts = { hasSides: true, groupsOf: () => [], tableOf: () => null };
const ids = (rows: readonly { guest_id: string }[]) => rows.map((r) => r.guest_id);

/** The run page's own mapping (`send/page.tsx`): what `SendRun` is handed. */
const asRunGuests = (rows: readonly GuestRow[]) =>
  rows.map((r) => ({
    guestId: r.guest_id,
    formalName: guestNameAsGiven(r),
    firstName: r.first_name,
    fullName: guestDisplayName(r),
    inviteUrl: `https://setnayan.com/a-and-b/i/${r.guest_id}`,
    sentAt: r.invitation_sent_at,
    replied: hasReplied(r),
  }));

/* The run imports the shipped server actions, whose modules import `server-only`
   (render-setup.ts, imported above, already stubs it for this process). */
const ROUTER = { push() {}, replace() {}, refresh() {}, prefetch() {}, back() {}, forward() {} };
async function renderRun(rows: readonly GuestRow[], opts: { measured?: boolean; picked?: string[] } = {}): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { AppRouterContext } = await import('next/dist/shared/lib/app-router-context.shared-runtime');
  const { ToastProvider } = await import('@/app/_components/toast/toast-provider');
  const { SendRun } = await import('@/app/dashboard/[eventId]/guests/send/_components/send-run');
  return renderToStaticMarkup(
    React.createElement(
      AppRouterContext.Provider,
      { value: ROUTER as never },
      React.createElement(
        ToastProvider,
        null,
        React.createElement(SendRun, {
          eventId: 'e1',
          guests: asRunGuests(sendRunGuests(rows, opts.picked ?? [])),
          measured: opts.measured ?? true,
          facts: { hostsName: 'A & B', eventWord: 'wedding' },
          template: null,
        }),
      ),
    ),
  );
}
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the oracle is the owner\'s rule: nothing sent · has not answered · never the couple, the celebrant, a request or the late', () => {
  assert.deepEqual(ids(ROSTER.filter((r) => isToInvite(r))), TO_INVITE);
  assert.equal(isToInvite(ROSTER.find((r) => r.guest_id === 'dan')!), false, 'a guest who declined is still "to invite"');
  assert.equal(isToInvite(ROSTER.find((r) => r.guest_id === 'cora')!), false, 'a guest who said yes is still "to invite"');
  assert.equal(isToInvite(ROSTER.find((r) => r.guest_id === 'ben')!), false, 'a guest who answered maybe is still "to invite"');
});

test('List · Pick who · Setup · the run · Home — one number, and the declined guest in none of them (executed)', () => {
  const n = TO_INVITE.length;
  // List — the counts line and its door.
  assert.equal(rosterStats(ROSTER).toInvite, n, 'the List counts "to invite" its own way');
  // Pick who — `/guests?select=to-invite` seeds the search with "to invite".
  assert.deepEqual(ids(ROSTER.filter((r) => rosterSearchMatches('to invite', r, FACTS))), TO_INVITE, '"Pick who" selects by another rule');
  // Setup — "Send to N".
  assert.equal(toInviteCount(ROSTER, true), n, 'Setup\'s "Send to N" is not the List\'s N');
  // The run — who it holds, and who it opens with.
  const run = sendRunGuests(ROSTER);
  assert.deepEqual(ids(run), MAY_BE_INVITED, 'the run holds someone who may not be invited (or lost someone who may)');
  assert.deepEqual(ids(run.filter((r) => !r.invitation_sent_at && !hasReplied(r))), TO_INVITE, 'the run opens with a different queue than the List\'s "to invite"');
  assert.ok(!ids(run).includes('dan') && !ids(run).includes('fe'), 'a declined guest is queued for an invitation');
  // "Invite N" from the List (`?ids=`): the ticked only, in tick order — and a ticked guest who declined is still left out.
  assert.deepEqual(ids(sendRunGuests(ROSTER, ['cora', 'dan', 'ana'])), ['cora', 'ana']);
  // Home — "Send N invitations".
  const home = homeGuestsRead(ROSTER, true);
  assert.equal(home?.unsent, n, 'Home counts the people to invite its own way');
  assert.equal(
    pickHomeNext({ guide: null, hasDate: true, guests: home, noun: 'wedding', papicReady: false, aiOffer: false }).title,
    `Send ${n} invitations`,
  );
});

test('the run prints that number (rendered: the real run) — and the Guests ⚙ prints none (R4 slice 11)', async () => {
  const n = TO_INVITE.length;
  // 🗂 R4 slice 11: the ⚙ lost its Invitations row — the List's To invite door and Select › Invite N carry the count.
  assert.doesNotMatch(text(await renderSetup({ getIn: 'list' })), /Send to \d|to invite\./, 'the Guests ⚙ counts who is left to invite again');

  const run = await renderRun(ROSTER);
  // 📨 The run redrawn simple (owner 2026-10-27): "N sent · M more to invite" — M is the List's N — and "Invite k of N"
  // (owner 2026-10-29: the total is who is LEFT, never everyone), so the guests left from the first one are exactly N.
  assert.match(text(run), new RegExp(`\\b${n} more to invite`), 'the run\'s "more to invite" is not the List\'s N');
  const eyebrow = /^ ?Invite (\d+) of (\d+) ?$/.exec(text(run.match(/<p[^>]*data-send-run-position=""[^>]*>[\s\S]*?<\/p>/)?.[0] ?? ''));
  assert.ok(eyebrow, 'the run has no "Invite k of all"');
  assert.equal(Number(eyebrow![2]) - Number(eyebrow![1]) + 1, n, 'the run\'s guests left are not the List\'s N');
  assert.doesNotMatch(text(run), /\bdan\b|\bfe\b/, 'the run names a guest who declined');
  assert.equal(Number(eyebrow![2]), n, '"Invite k of N" counts more than who is left to invite');
  // Everyone invited → the run says so; it never opens on a declined guest instead.
  const done = await renderRun(ROSTER.map((r) => (TO_INVITE.includes(r.guest_id) ? { ...r, invitation_sent_at: SENT } : r)));
  assert.match(text(done), /\b0 more to invite/);
  // ✉ F-W2-25: ben and cora answered with nothing sent — nobody is LEFT to invite, but "has their invite" is not true.
  assert.match(text(done), /Nobody left to invite\./);
  const allSent = await renderRun(ROSTER.map((r) => (r.role === 'bride' || r.role === 'groom' ? r : { ...r, invitation_sent_at: SENT })));
  assert.match(text(allSent), /Everyone has their invite\./);
});

test('a refused read is unknown — never "0 to invite", never "everyone has theirs"', async () => {
  assert.equal(toInviteCount([], false), null, 'Setup reads a refused guest list as a number');
  assert.equal(toInviteCount(ROSTER, false), null);
  assert.equal(homeGuestsRead([], false), null, 'Home reads a refused guest list as a count');
  const run = await renderRun([], { measured: false });
  assert.match(text(run), /We couldn’t load your guest list just now/);
  assert.doesNotMatch(text(run), /Everyone has their invite|\b0 more to invite|Not sent yet \(0\)/, 'the run draws a refused read as all done');
});

test('a +1 with no name rides on their guest’s invitation; named, they are invited like anyone', () => {
  // 'seat' sits in ROSTER and is in none of the numbers above (TO_INVITE / MAY_BE_INVITED leave it out).
  assert.ok(!sendRunGuests(ROSTER).some((r) => r.guest_id === 'seat'), 'the run offers "Send to TBA"');
  const named = ROSTER.map((r) =>
    r.guest_id === 'seat' ? ({ ...r, first_name: 'Nina', last_name: 'Cruz', plus_one_name_confirmed_at: SENT } as GuestRow) : r,
  );
  assert.ok(isToInvite(named.find((r) => r.guest_id === 'seat')!), 'a named +1 is not invited');
  assert.equal(toInviteCount(named, true), TO_INVITE.length + 1);
  // 🔒 A read without the name fields never drops a seat on a guess.
  const { first_name: _drop, ...noName } = ROSTER.find((r) => r.guest_id === 'seat')! as GuestRow & Record<string, unknown>;
  assert.ok(isToInvite(noName as unknown as GuestRow), 'a read without first_name dropped a +1 it could not see');
});

test('declining after the run opened takes a guest out on the next read; changing back brings them in', () => {
  const opened = asRunGuests(sendRunGuests(ROSTER).filter((r) => isToInvite(r))); // ana, hal, ivy
  assert.deepEqual(opened.map((x) => x.guestId), TO_INVITE);

  // hal declines while the couple is on ana. The next read no longer holds hal.
  const afterDecline = ROSTER.map((r) => (r.guest_id === 'hal' ? { ...r, rsvp_status: 'declined' as const } : r));
  assert.equal(toInviteCount(afterDecline, true), 2);
  assert.equal(rosterStats(afterDecline).toInvite, 2);
  const latest = asRunGuests(sendRunGuests(afterDecline));
  assert.ok(!latest.some((x) => x.guestId === 'hal'));
  const onAna = runStanding(opened, latest, 0);
  assert.equal(onAna.current?.guestId, 'ana');
  assert.equal(onAna.upNext?.guestId, 'ivy', 'the run offers a guest who declined as "Next"');
  assert.deepEqual([onAna.position, onAna.total], [1, 2], 'the run still counts a guest who declined');
  // Next from ana lands on ivy — never on hal — and says "2 of 2".
  const next = runStanding(opened, latest, onAna.index + 1);
  assert.equal(next.current?.guestId, 'ivy');
  assert.deepEqual([next.position, next.total], [2, 2]);
  assert.equal(runStanding(opened, latest, next.index + 1).current, null, 'the run does not end');

  // dan (declined before the run opened) changes his reply back: the next read holds him,
  // and he joins the END of a queue that never knew him.
  const afterReturn = afterDecline.map((r) => (r.guest_id === 'dan' ? { ...r, rsvp_status: 'pending' as const } : r));
  assert.equal(toInviteCount(afterReturn, true), 3);
  const latest2 = asRunGuests(sendRunGuests(afterReturn));
  const known = new Set(asRunGuests(sendRunGuests(ROSTER)).map((x) => x.guestId));
  assert.deepEqual(runArrivals(known, latest2, 'unsent').map((x) => x.guestId), ['dan']);
  // …but someone the run already holds, or already sent to, is not "new".
  assert.deepEqual(runArrivals(new Set([...known, 'dan']), latest2, 'unsent'), []);
  // A newcomer is someone still to invite — never one who answered (ben's maybe, cora's yes).
  assert.deepEqual(runArrivals(new Set<string>(), latest2, 'unsent').map((x) => x.guestId), ['ana', 'ivy', 'dan']);
  const grown = runStanding([...opened, ...runArrivals(known, latest2, 'unsent')], latest2, 0);
  assert.deepEqual([grown.position, grown.total], [1, 3]);
});

test('every surface is WIRED to the one rule, and none keeps a count of its own', () => {
  const setup = read('app/dashboard/[eventId]/guests/invite/_components/invite-panel.tsx');
  assert.doesNotMatch(setup, /toInvite/, 'the Guests ⚙ counts who is left to invite again (R4 slice 11)');
  const page = read('app/dashboard/[eventId]/guests/send/page.tsx');
  assert.match(page, /sendRunGuests\(rows, picked\)/, 'the run page does not ask the one rule who it holds');
  const run = read('app/dashboard/[eventId]/guests/send/_components/send-run.tsx');
  assert.match(run, /runStanding\(queue, inRun, at\)/, 'the run counts off its snapshot, not the latest read');
  assert.match(run, /runArrivals\(known\.current, sendable, 'unsent'\)/, 'the run never takes in a guest who came back');
  assert.match(run, /Invite \{formatCount\(position\)\} of \{formatCount\(total\)\}/);
  const home = read('lib/home-first-screen.ts');
  assert.match(home, /unsent: rows\.filter\(\(g\) => isToInvite\(g\)\)\.length/, 'Home does not ask the one rule');
  // Home's picker is composed by the event's one Today reader (the page and My Home's "N need you" both run it).
  assert.match(read('lib/event-today-read.server.ts'), /guests: homeGuestsRead\(guests, guestsMeasured\)/);
  // The List's own "Invite N" and "Pick who" already ask it.
  const screen = read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx');
  assert.match(screen, /\.filter\(\(g\): g is GuestRow => Boolean\(g\) && isToInvite\(g!\)\)/);
  // No surface spells the sent stamp or the couple's roles into a filter of its own.
  for (const [name, src] of [['Setup\'s panel', setup], ['the run page', page], ['Home', home]] as const) {
    assert.doesNotMatch(src, /!\s*\(?\s*g\.invitation_sent_at|\.filter\(\(g\) => g\.role !== 'bride' && g\.role !== 'groom'\)\s*\.filter/, `${name} decides who is to invite by a rule of its own`);
  }
});
