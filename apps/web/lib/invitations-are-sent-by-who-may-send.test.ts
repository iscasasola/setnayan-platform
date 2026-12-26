/**
 * SENDING INVITATIONS IS ONE QUESTION (`maySendInvitations`, lib/host-gate.ts) — the one the two "mark sent" actions ask.
 * Every page that hands out all the guests' own links asks it before a link is read, and Home never tells anybody else
 * to send.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { pickHomeNext } from './home-first-screen';
import { composeHomeControl, homeControlTiles } from '@/app/dashboard/[eventId]/_components/home-control-faces';
import { buildEventToday } from './event-today';

const E = 'app/dashboard/[eventId]';
const code = (p: string) => stripComments(readFileSync(join(process.cwd(), p), 'utf8'));

test('the pages with every guest’s link ask before they read one', () => {
  for (const [page, first] of [
    [`${E}/guests/send/page.tsx`, 'fetchGuestsByEventMeasured(supabase, eventId)'],
    [`${E}/invitation/page.tsx`, 'fetchGuestsByEventMeasured(supabase, eventId)'],
    [`${E}/invitation/print/page.tsx`, 'fetchGuestsByEventMeasured(supabase, eventId)'],
  ] as const) {
    const src = code(page);
    const ask = src.search(/await maySendInvitations\(eventId\)\)\) return <InvitationsAreSentBy \/>/);
    assert.ok(ask > 0 && ask < src.indexOf(first), page);
  }
});

test('the files with every guest’s code ask it too', () => {
  const print = code('app/api/hub-print/[piece]/route.ts');
  const get = print.slice(print.indexOf('export async function GET('));
  const ask = get.search(/if \(holdsGuestCodes && !\(await maySendInvitations\(eventId\)\)\) return new NextResponse\(INVITATIONS_SENT_BY, \{ status: 403 \}\)/);
  assert.ok(ask > 0 && ask < get.indexOf('freeSheet(') && ask < get.indexOf('loadGuestPasses('));
  assert.match(get, /holdsGuestCodes = wantsEverything \|\| piece === 'passes' \|\| piece === 'qr-codes' \|\| url\.searchParams\.has\('pass_guest'\)/);
  const zip = code('app/api/guest/pass-card/all/route.ts');
  assert.ok(zip.indexOf('await maySendInvitations(eventId)') > 0 && zip.indexOf('await maySendInvitations(eventId)') < zip.indexOf('eligiblePassCardGuests(admin'));
});

test('it is the question the "mark sent" actions ask', () => {
  assert.match(code('lib/host-gate.ts'), /maySendInvitations\(eventId: string\): Promise<boolean> \{\s*return \(await mayChangePart\(eventId, 'invitations'\)\) && \(await mayLookAtPart\(eventId, 'guest_list'\)\);/);
  const actions = code(`${E}/invitation/actions.ts`);
  for (const name of ['markGuestInvitationSent', 'setGuestInvitationSent']) {
    const body = actions.slice(actions.indexOf(`export async function ${name}`)).slice(0, 700);
    assert.match(body, /await refuseLimitedHelper\(eventId, 'invitations'\)/, name);
  }
});

const guests = { total: 10, unsent: 4 };
const next = (sendsInvites?: boolean) =>
  pickHomeNext({ guide: null, hasDate: true, guests, noun: 'wedding', papicReady: false, aiOffer: false, sendsInvites } as Parameters<typeof pickHomeNext>[0]);
const control = (sendsInvites?: boolean) =>
  composeHomeControl({
    eventId: 'e1',
    next: next(sendsInvites),
    days: { value: '9', label: 'days' },
    daysN: 200,
    eventDate: '2027-08-01',
    venueName: null,
    needs: { guestList: true, suppliers: true },
    roster: { yes: 5, none: 1, toInvite: 4, no: 0, total: 10 },
    money: 'hidden',
    ledger: null,
    hub: null,
    suppliers: null,
    checklist: null,
    sendsInvites,
  } as unknown as Parameters<typeof composeHomeControl>[0]);
const rows = (sendsInvites?: boolean) =>
  JSON.stringify(buildEventToday({ control: control(sendsInvites), today: { target: 'plan', words: '', tail: '', calm: true }, putOffs: null, todayIso: '2027-01-01' } as Parameters<typeof buildEventToday>[0]));

test('Home tells who may send to send; anybody else reads the count, with no button', () => {
  assert.equal(next().kind, 'invite');
  assert.notEqual(next(false).kind, 'invite');
  assert.match(rows(), /guests\/send/);
  assert.doesNotMatch(rows(false), /guests\/send|Send \d|Send the invitations/);
  const face = (s?: boolean) => homeControlTiles(control(s)).tiles.find((t) => t.key === 'guests')?.faces.find((f) => f.id === 'guests-toinvite');
  assert.equal(face()?.action?.href, '/dashboard/e1/guests/send');
  assert.equal(face(false)?.big, '4');
  assert.equal(face(false)?.action ?? null, null);
  assert.equal(face(false)?.href, '/dashboard/e1/guests?q=to+invite');
});
