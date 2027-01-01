/**
 * WHOEVER ASKS TO JOIN IS LET IN FIRST. A request "counts for nothing until kept" (`REQUEST_ENTRY_SOURCE`, lib/guests.ts):
 * before a host's action gives somebody something, it asks whether they are on the list — in the action, not only in the
 * picker — and a check that failed changes nothing. Accept, Link, Decline and Undo are the doors for a request.
 *
 * Executed: `letInFirstRefusal` (lib/let-in-first.server.ts), `declinedWithNoSeat` (lib/seat-lock.server.ts) and
 * `passIsOnTheList` (lib/guest-session.ts), over a small table. Read: every action that must ask.
 */
import { stripComments } from './strip-comments';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
let refused = false;
let reads = 0;

function from(table: string) {
  let rows = [...(db[table] ?? [])];
  reads += 1;
  const answer = () => (refused ? { data: null, error: { message: 'refused' } } : { data: rows, error: null });
  const q = {
    select: () => q,
    eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), q),
    in: (c: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[c]))), q),
    is: (c: string, v: unknown) => ((rows = rows.filter((r) => (r[c] ?? null) === v)), q),
    maybeSingle: async () => (refused ? answer() : { data: rows[0] ?? null, error: null }),
    then: (ok: (v: unknown) => unknown) => ok(answer()),
  };
  return q;
}
{
  const Mod = require('node:module');
  const load = Mod._load;
  const stubs: Record<string, unknown> = { 'server-only': {}, '@/lib/supabase/admin': { createAdminClient: () => ({ from }) } };
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request in stubs ? stubs[request] : load.call(this, request, ...rest);
  };
}

const EVENT = 'event-1';
beforeEach(() => {
  refused = false;
  reads = 0;
  db.guests = [
    { guest_id: 'on', event_id: EVENT, entry_source: 'host_seeded', rsvp_status: 'pending', qr_token: 'tok-on', deleted_at: null },
    { guest_id: 'no', event_id: EVENT, entry_source: 'host_seeded', rsvp_status: 'declined', qr_token: 'tok-no', deleted_at: null },
    { guest_id: 'asks', event_id: EVENT, first_name: 'Ana', last_name: 'Lab', entry_source: 'self_added_unlisted', rsvp_status: 'attending', qr_token: 'tok-asks', deleted_at: null },
  ];
  db.event_seat_assignments = [];
});
const refusal = async (ids: (string | null)[], thing?: string) => (await import('./let-in-first.server')).letInFirstRefusal({ from } as never, EVENT, ids, thing);

test('1 · somebody on the list passes; somebody still asking is refused in plain words', async () => {
  assert.equal(await refusal(['on']), null);
  assert.equal(await refusal(['asks'], 'give them access'), 'Let them in first, then give them access.');
  assert.equal(await refusal(['asks']), 'They are still asking to join. Let them in first.');
  assert.match((await refusal(['on', 'asks', 'no']))!, /^Ana Lab is still asking to join\. Let them in first/);
  assert.equal(await refusal([null]), null);
  assert.equal(await refusal([]), null);
});

test('2 · let in, they pass at once; a check that failed changes nothing and never says "still asking"', async () => {
  db.guests![2]!.entry_source = 'host_seeded';
  assert.equal(await refusal(['asks']), null);
  refused = true;
  assert.match((await refusal(['on']))!, /couldn’t check the guest list/);
});

test('3 · a pick of many: the others go on, and whoever still asks is named', async () => {
  const pick = async (ids: string[]) => (await import('./let-in-first.server')).whoStillAsks({ from } as never, EVENT, ids);
  assert.deepEqual(await pick(['on', 'asks', 'no']), { ok: true, may: ['on', 'no'], asking: [{ id: 'asks', name: 'Ana Lab' }] });
  refused = true;
  assert.equal((await pick(['on'])).ok, false);
  const { leftOutWords } = await import('./let-in-first');
  assert.equal(leftOutWords([]), '');
  assert.equal(leftOutWords(['Ana Lab']), 'Ana Lab is still asking to join. Let them in first.');
  assert.equal(leftOutWords(['Ana', 'Ben', 'Caz']), '3 people are still asking to join. Let them in first.');
  const long = leftOutWords(['Maria Concepcion Macapagal-Dela Cruz']);
  assert.equal(long, 'Maria Concepcion Ma… is still asking to join. Let them in first.', 'the name is cut, never the advice');
});

test('4 · a long pick is asked to its end', async () => {
  const many = Array.from({ length: 450 }, (_, i) => `g${i}`);
  db.guests = many.map((guest_id) => ({ guest_id, event_id: EVENT, entry_source: 'host_seeded' }));
  assert.equal(await refusal(many), null);
  assert.equal(reads, 3);
  db.guests[449]!.entry_source = 'self_added_unlisted';
  assert.match((await refusal(many))!, /still asking/);
});

test('5 · a chair: somebody asking takes none, somebody who declined keeps only the one they hold', async () => {
  const none = async () => [...(await (await import('./seat-lock.server')).declinedWithNoSeat({ from } as never, EVENT, ['on', 'no', 'asks']))].sort();
  assert.deepEqual(await none(), ['asks', 'no']);
  db.event_seat_assignments = [{ event_id: EVENT, guest_id: 'no' }, { event_id: EVENT, guest_id: 'asks' }];
  assert.deepEqual(await none(), ['asks']);
});

test('6 · a pass asked for again and again: the list is asked once a minute, and a failed read is never a yes', async (t) => {
  const s = await import('./guest-session');
  s.forgetRecentGuestSessionChecksForTest();
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  assert.equal(await s.passIsOnTheList('on', 'tok-on'), 'yes');
  assert.equal(await s.passIsOnTheList('on', 'tok-on'), 'yes');
  assert.equal(reads, 1, 'every ask read the list again');
  // Removed: the last answer stands for the rest of the minute, then no.
  db.guests![0]!.deleted_at = 'now';
  assert.equal(await s.passIsOnTheList('on', 'tok-on'), 'yes');
  t.mock.timers.tick(s.PASS_POLL_MS + 1);
  assert.equal(await s.passIsOnTheList('on', 'tok-on'), 'no');
  db.guests![0]!.deleted_at = null;
  assert.equal(await s.passIsOnTheList('on', 'tok-on'), 'yes', 'a no was remembered');
  refused = true;
  assert.equal(await s.passIsOnTheList('on', 'tok-on'), 'yes', 'the last answer stands inside the minute');
  t.mock.timers.tick(s.PASS_POLL_MS + 1);
  assert.equal(await s.passIsOnTheList('on', 'tok-on'), 'unread');
  refused = false;
  assert.equal(await s.passIsOnTheList('asks', 'tok-asks'), 'no');
  assert.equal(await s.passIsOnTheList('on', 'an old token'), 'no');
});

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const D = 'app/dashboard/[eventId]/';
const MUST_ASK: Record<string, string[]> = {
  [`${D}guests/inline-actions.ts`]: ['setGuestSide', 'setGuestRsvp', 'restoreGuestRsvpAndSeat', 'resetGuestToFresh', 'restoreGuestFresh', 'setGuestPlusOneCount', 'addGuestToGroup'],
  [`${D}guests/groups-actions.ts`]: ['bulkApplyRoleAndGroup', 'createGuestGroup'],
  [`${D}guests/march-actions.ts`]: ['joinEntourageLine', 'swapEntouragePlaces', 'setMarchWalking'],
  [`${D}guests/march-group-step.ts`]: ['regroupWalker'],
  [`${D}guests/proxy-actions.ts`]: ['setGuestProxy'],
  [`${D}guests/quick-add-actions.ts`]: ['addRoleToGuest', 'setGuestPrimaryRole'],
  [`${D}guests/title-gender-actions.ts`]: ['setGuestTitleGender'],
  [`${D}guests/souvenirs/actions.ts`]: ['markSouvenirReceived'],
  [`${D}guests/[guestId]/access-actions.ts`]: ['setGuestAccess', 'makeHelperLink'],
  [`${D}guests/[guestId]/actions.ts`]: ['inviteGuestByEmailAction', 'updateGuest', 'releaseGuestClaim'],
  [`${D}invitation/actions.ts`]: ['reissueGuestToken', 'writeGuestInvitationSent'],
  [`${D}alaala/assignments/actions.ts`]: ['createAssignment'],
  [`${D}memories/photo-tag-actions.ts`]: ['memoriesPhotoTags'],
  [`${D}studio/papic/actions.ts`]: ['setGuestAllotment'],
  [`${D}seating/actions.ts`]: ['setGuestSeatingPriority'],
  'lib/schedule-chapters.server.ts': ['runMomentOp'],
  'app/_actions/change-request-actions.ts': ['changeRequestAction'],
};

test('7 · every action that gives somebody something asks first, before its first write', () => {
  for (const [file, names] of Object.entries(MUST_ASK)) {
    const src = stripComments(read(file));
    for (const name of names) {
      const at = src.search(new RegExp(`function ${name}\\(`));
      assert.ok(at >= 0, `${file} › ${name} is gone`);
      const body = src.slice(at, src.indexOf('\n}\n', at));
      const asks = body.search(/letInFirstRefusal\(|whoStillAsks\(/);
      assert.ok(asks > 0, `${file} › ${name} gives without asking`);
      // These two have other jobs above (propose, withdraw; the remove of a tag): their ask is read, not its place.
      if (name === 'changeRequestAction' || name === 'memoriesPhotoTags') continue;
      const write = body.search(/\.(update|insert|upsert|rpc)\(/);
      assert.ok(write < 0 || asks < write, `${file} › ${name} writes before it asks`);
    }
  }
  const sponsors = read(`${D}sponsors/actions.ts`);
  for (const name of ['updateSponsor', 'sendInvitation', 'markResponse']) {
    const at = sponsors.indexOf(`function ${name}(`);
    assert.ok(sponsors.slice(at, sponsors.indexOf('\n}\n', at)).includes('await onTheListAlready('), name);
  }
  const seats = read(`${D}seating/actions.ts`);
  for (const name of ['createTable', 'assignGuest', 'assignGroup', 'acceptAutoArrange', 'undoAutoArrange', 'undoVenueLayoutBack']) {
    const at = seats.indexOf(`function ${name}(`);
    assert.ok(seats.slice(at, seats.indexOf('\n}\n', at)).includes('declinedWithNoSeat('), name);
  }
});

test('8 · each action says its own words: what to do first, and then what', () => {
  const D = 'app/dashboard/[eventId]/';
  /** null = the plain sentence: an undo, a pair of people, or an answer about somebody else's press. */
  const SAYS: Record<string, string | null> = {
    [`${D}guests/inline-actions.ts › setGuestSide`]: 'set their side',
    [`${D}guests/inline-actions.ts › resetGuestToFresh`]: 'start their invitation again',
    [`${D}guests/inline-actions.ts › restoreGuestFresh`]: null,
    [`${D}guests/inline-actions.ts › setGuestPlusOneCount`]: 'set who they bring',
    [`${D}guests/inline-actions.ts › addGuestToGroup`]: 'add them to a group',
    [`${D}guests/march-group-step.ts › regroupWalker`]: 'move them in the march',
    [`${D}guests/march-actions.ts › joinEntourageLine`]: null,
    [`${D}guests/march-actions.ts › swapEntouragePlaces`]: null,
    [`${D}guests/march-actions.ts › setMarchWalking`]: 'say whether they walk',
    [`${D}guests/proxy-actions.ts › setGuestProxy`]: null,
    [`${D}guests/quick-add-actions.ts › addRoleToGuest`]: 'give them a role',
    [`${D}guests/quick-add-actions.ts › setGuestPrimaryRole`]: null,
    [`${D}guests/title-gender-actions.ts › setGuestTitleGender`]: 'change their details',
    [`${D}guests/souvenirs/actions.ts › markSouvenirReceived`]: 'mark their souvenir',
    [`${D}guests/[guestId]/access-actions.ts › setGuestAccess`]: 'give them access',
    [`${D}guests/[guestId]/access-actions.ts › makeHelperLink`]: 'send them a link',
    [`${D}guests/[guestId]/actions.ts › inviteGuestByEmailAction`]: 'send them the link',
    [`${D}guests/[guestId]/actions.ts › updateGuest`]: 'change their details',
    [`${D}guests/[guestId]/actions.ts › releaseGuestClaim`]: null,
    [`${D}invitation/actions.ts › reissueGuestToken`]: 'give them a new code',
    [`${D}invitation/actions.ts › writeGuestInvitationSent`]: 'mark their invitation as sent',
    [`${D}seating/actions.ts › setGuestSeatingPriority`]: 'set where they sit',
    [`${D}sponsors/actions.ts › onTheListAlready`]: null,
    [`${D}alaala/assignments/actions.ts › createAssignment`]: 'give them this',
    [`${D}memories/photo-tag-actions.ts › memoriesPhotoTags`]: 'tag them',
    ['app/_actions/change-request-actions.ts › changeRequestAction']: null,
    ['lib/schedule-chapters.server.ts › runMomentOp']: 'give them a part',
  };
  const said: Record<string, string | null> = {};
  for (const file of new Set(Object.keys(SAYS).map((k) => k.split(' › ')[0]!))) {
    let name = '';
    for (const line of stripComments(read(file)).split('\n')) {
      name = /^(?:export )?(?:async )?function (\w+)/.exec(line)?.[1] ?? name;
      if (/[^.]letInFirstRefusal\(/.test(line)) said[`${file} › ${name}`] = /\], '([^']+)'\)/.exec(line)?.[1] ?? null;
    }
  }
  assert.deepEqual(said, SAYS);
});

test('9 · a pick of many hands back who was left out, on every way it can end well', () => {
  const D = 'app/dashboard/[eventId]/';
  for (const [file, name, ending, says] of [
    ['guests/inline-actions.ts', 'setGuestRsvp', /return \{ ok: true, changed[^;]*;/g, 'leftOut ? { leftOut }'],
    ['studio/papic/actions.ts', 'setGuestAllotment', /return \{ ok: true, set[^;]*;/g, 'leftOut: picked.asking'],
    ['guests/groups-actions.ts', 'bulkApplyRoleAndGroup', /backToList\(eventId, \{\n(?:(?!\n    \}\))[\s\S])*bulk_sided:[\s\S]*?\n    \}\)/g, 'leftOutParam(picked.asking)'],
    ['guests/groups-actions.ts', 'createGuestGroup', /backToList\(eventId, \{\n(?:(?!\n    \}\))[\s\S])*group_created:[\s\S]*?\n    \}\)/g, 'leftOutParam(picked.asking)'],
    ['memories/photo-tag-actions.ts', 'manyPhotos', /return \{ ok: true, state: null, bulk: \{ state, done[^;]*;/g, '{ leftOut }'],
  ] as const) {
    const src = stripComments(read(D + file));
    const at = src.search(new RegExp(`function (${name})\\(`));
    assert.ok(at >= 0, `${file} › ${name} is gone`);
    const next = src.slice(at + 10).search(/\n(export )?(async )?function /);
    const ends = src.slice(at, next < 0 ? undefined : at + 10 + next).match(ending) ?? [];
    assert.ok(ends.length > 0, `${file} › ${name}: no good ending found`);
    for (const e of ends) assert.ok(e.includes(says), `${file} › ${name} ends without saying who was left out: ${e}`);
  }
});

test('10 · a camera refused is said in words on every surface that sets one', () => {
  for (const file of ['lib/papic-guest-camera.ts', 'app/dashboard/[eventId]/studio/papic/_lib/papic-in-place.ts', 'app/dashboard/[eventId]/studio/papic/_components/papic-outcome-banners.tsx']) {
    const src = read(file);
    for (const code of ['still_asking', 'list_unread']) assert.match(src, new RegExp(code), `${file} has no words for ${code}`);
  }
});

test('11 · the pickers and the reminder leave out whoever still asks', () => {
  for (const file of [
    'lib/people-with-access.server.ts',
    'lib/change-requests.server.ts',
    'lib/guest-reminder-emails.ts',
    `${D}memories/photo-tag-actions.ts`,
    `${D}studio/papic/_components/guest-allotments-choice.tsx`,
  ]) {
    assert.match(read(file), /!someoneStillAsks\(\[g\]\)/, file);
    assert.match(read(file), /entry_source/, file);
  }
});

test('8 · a save of many counts whom it reached, and names whoever still asks', async () => {
  const { savedForWords } = await import('./let-in-first');
  const asks = 'Ana Lab is still asking to join. Let them in first.';
  assert.equal(savedForWords(3, [], 'Groom’s side'), '3 guests · Groom’s side');
  assert.equal(savedForWords(3, ['Ana Lab'], 'Groom’s side'), `2 guests · Groom’s side. ${asks}`);
  assert.equal(savedForWords(3, ['Ana Lab'], 'Table 1', '1 not coming or not placed were left as they were.'), `1 not coming or not placed were left as they were. ${asks}`);
  assert.equal(savedForWords(1, ['Ana Lab'], 'Table 1'), asks);
});

test('8 · the list hears whom a save left out: side and group, a new group, a table', async () => {
  const { inPlaceAnswer } = await import('./save-in-place');
  const words = { within: ['/list'], leftOut: (q: URLSearchParams) => (q.get('left_out') ?? '').split(',').filter(Boolean) };
  assert.deepEqual(inPlaceAnswer('/list?bulk_sided=2&left_out=a,b', words), { ok: true, leftOut: ['a', 'b'] });
  assert.deepEqual(inPlaceAnswer('/list?bulk_sided=2', words), { ok: true });
  const read = (f: string) => stripComments(readFileSync(join(__dirname, '..', f), 'utf8'));
  assert.match(read('app/_actions/stay-registry/guests.ts'), /leftOut: \(q\) => \(q\.get\('left_out'\)/);
  assert.equal((read('app/dashboard/[eventId]/guests/groups-actions.ts').match(/\.\.\.leftOutParam\(/g) ?? []).length, 3);
  assert.equal((read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx').match(/savedForWords\(/g) ?? []).length, 2);
});

test('a phone without an e-mail is not told whom it is signed in as', () => {
  for (const page of ['app/papic/claim/[token]/page.tsx', 'app/panood/cam/[token]/page.tsx']) {
    assert.match(readFileSync(join(process.cwd(), page), 'utf8'), /const showSignedInAs = Boolean\(user\?\.email && !isPlaceholderEmail\(user\.email\)\);/, page);
  }
});
