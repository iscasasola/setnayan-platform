/**
 * Auto-completion mapping: structural signals → satisfied checklist tasks.
 * Deterministic; the load-bearing guard is the last test — every key the
 * reconcile can flip must be a real template key, a wedding's or another event's (catches typos that
 * would silently never auto-complete).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOSTS_OWN_ROLES_FILTER } from './hosts-own-names';

import {
  computeSatisfiedChecklistKeys,
  AUTO_COMPLETABLE_KEYS,
  bookedCategoriesOf,
  scheduleHasOwnBlocks,
  type ChecklistSignals,
} from './checklist-autocomplete';
import { CHECKLIST_TEMPLATE, doneOneByOne, readChecklistItems } from './checklist';
import { withEmbeddedPayments } from './booked-by-payment';
import { boardIsTheCouples, themeSeedPalette } from './mood-board-palette-set';
import { EVENT_TYPE_CHECKLIST_DEFS, GENERIC_EVENT_CHECKLIST_DEF } from './checklist-event-type-defs';

function signals(p: Partial<ChecklistSignals>): ChecklistSignals {
  return {
    confirmedCategories: new Set(),
    budgetSet: false,
    guestEstimateSet: false,
    hasGuests: false,
    guestListFinal: false,
    seatingStarted: false,
    scheduleStarted: false,
    ownLookSaved: false,
    placeWritten: false,
    monogramSet: false,
    marriageLicenseReceived: false,
    psaReceived: false,
    dateStatusLocked: false,
    datesNamed: false,
    ...p,
  };
}

test('a confirmed caterer satisfies book_caterer and nothing unrelated', () => {
  const s = computeSatisfiedChecklistKeys(signals({ confirmedCategories: new Set(['catering']) }));
  assert.ok(s.has('book_caterer'));
  assert.ok(!s.has('book_photo'));
  assert.ok(!s.has('book_florist'));
});

test('a confirmed venue satisfies both venue tasks', () => {
  const s = computeSatisfiedChecklistKeys(signals({ confirmedCategories: new Set(['venue']) }));
  assert.ok(s.has('book_venue'));
  assert.ok(s.has('shortlist_venues'));
});

test('photographer OR videographer satisfies book_photo', () => {
  assert.ok(
    computeSatisfiedChecklistKeys(
      signals({ confirmedCategories: new Set(['photographer']) }),
    ).has('book_photo'),
  );
  assert.ok(
    computeSatisfiedChecklistKeys(
      signals({ confirmedCategories: new Set(['videographer']) }),
    ).has('book_photo'),
  );
});

test('a CONSIDERING vendor does not count — only confirmed categories are passed in', () => {
  // The reconcile only ever puts confirmed-status categories in the set, so an
  // empty set (no confirmed bookings) satisfies no booking task.
  assert.equal(
    computeSatisfiedChecklistKeys(signals({ confirmedCategories: new Set() })).size,
    0,
  );
});

test('first-party milestone signals map to their tasks', () => {
  assert.ok(computeSatisfiedChecklistKeys(signals({ budgetSet: true })).has('set_budget'));
  assert.ok(computeSatisfiedChecklistKeys(signals({ seatingStarted: true })).has('seating'));
  assert.ok(computeSatisfiedChecklistKeys(signals({ scheduleStarted: true })).has('schedule'));
  assert.ok(computeSatisfiedChecklistKeys(signals({ monogramSet: true })).has('monogram'));
  assert.ok(
    computeSatisfiedChecklistKeys(signals({ marriageLicenseReceived: true })).has(
      'marriage_license',
    ),
  );
  assert.ok(computeSatisfiedChecklistKeys(signals({ psaReceived: true })).has('psa_cenomar'));

  const look = computeSatisfiedChecklistKeys(signals({ ownLookSaved: true }));
  assert.deepEqual([...look].sort(), ['bday_theme', 'debut_theme', 'lock_theme']);
  assert.ok(!AUTO_COMPLETABLE_KEYS.has('mood_board'), '"Finalize your mood board" is the hosts’ own word');

  const guests = computeSatisfiedChecklistKeys(signals({ hasGuests: true, guestEstimateSet: true }));
  assert.ok(guests.has('draft_guest_list') && guests.has('guest_estimate'));
  assert.ok(!guests.has('guest_list'), 'a list with a name on it is not a finalized list');
  assert.ok(computeSatisfiedChecklistKeys(signals({ guestListFinal: true })).has('guest_list'));
  assert.ok(computeSatisfiedChecklistKeys(signals({ datesNamed: true })).has('shortlist_dates'));
});

test('reception music is band/DJ only — a ceremony quartet/choir does NOT count', () => {
  // band_dj satisfies reception music…
  assert.ok(
    computeSatisfiedChecklistKeys(
      signals({ confirmedCategories: new Set(['band_dj']) }),
    ).has('book_reception_music'),
  );
  // …but a ceremony-only string quartet or choir must not (that's book_ceremony_music,
  // which is intentionally left manual).
  const quartet = computeSatisfiedChecklistKeys(
    signals({ confirmedCategories: new Set(['string_quartet']) }),
  );
  assert.ok(!quartet.has('book_reception_music'));
  assert.ok(!quartet.has('book_ceremony_music'));
  assert.ok(
    !computeSatisfiedChecklistKeys(
      signals({ confirmedCategories: new Set(['choir']) }),
    ).has('book_reception_music'),
  );
});

test('no signals → nothing satisfied (never auto-checks blindly)', () => {
  assert.equal(computeSatisfiedChecklistKeys(signals({})).size, 0);
});

/** Every task of every event that is not a wedding. */
const OTHER_TASKS = [...Object.values(EVENT_TYPE_CHECKLIST_DEFS), GENERIC_EVENT_CHECKLIST_DEF].flatMap((d) => d.template);

/** The ones only the host can tick: nothing the app holds says they are done, or the task asks for two things. */
const BY_HAND = new Set([
  'debut_court', 'debut_gown', 'debut_cotillion', 'debut_program',
  'bday_favors',
  'christ_parish', 'christ_godparents', 'christ_application', 'christ_seminar', 'christ_reception', 'christ_outfit',
  'corp_objective', 'corp_av', 'corp_program', 'corp_giveaways', 'corp_tech_run',
  'tourn_format', 'tourn_registration', 'tourn_officials', 'tourn_medic', 'tourn_awards', 'tourn_fixtures', 'tourn_close_reg',
  'gr_mechanic', 'gr_keeper', 'gr_reveal_order',
  'travel_destination', 'travel_docs', 'travel_transport', 'travel_insurance', 'travel_itinerary', 'travel_activities', 'travel_pack',
  'celeb_purpose', 'celeb_program',
  'date_where', 'date_book', 'date_when', 'date_extras',
  'hang_where', 'hang_who', 'hang_when', 'hang_split',
  'fun_documents', 'fun_schedule', 'fun_notify', 'fun_resting_place', 'fun_service', 'fun_transport', 'fun_memorial_cards',
]);

test('a debut with its list drafted and locked, caterer and band booked ticks those tasks — and no other', () => {
  const s = computeSatisfiedChecklistKeys(signals({ confirmedCategories: new Set(['catering', 'band_dj']), hasGuests: true, guestListFinal: true }));
  const debut = EVENT_TYPE_CHECKLIST_DEFS.debut!.template.map((t) => t.key).filter((k) => s.has(k));
  assert.deepEqual(debut, ['debut_guest_list', 'debut_catering', 'debut_final_headcount']);
  assert.ok(s.has('bday_entertainment'), 'a booked band is a birthday’s entertainment');
  assert.ok(!computeSatisfiedChecklistKeys(signals({ confirmedCategories: new Set(['choir', 'religious_venue']) })).has('bday_entertainment'));
  assert.ok(!computeSatisfiedChecklistKeys(signals({ confirmedCategories: new Set(['religious_venue']) })).has('debut_venue'));
});

test('every other event’s task is either ticked by what was done or named as the host’s own tick', () => {
  for (const t of OTHER_TASKS) {
    assert.notEqual(AUTO_COMPLETABLE_KEYS.has(t.key), BY_HAND.has(t.key), `"${t.key}" (${t.title}) is on neither list, or on both`);
  }
});

test('every auto-completable key is a real template key', () => {
  const templateKeys = new Set([...CHECKLIST_TEMPLATE, ...OTHER_TASKS].map((t) => t.key));
  for (const k of AUTO_COMPLETABLE_KEYS) {
    assert.ok(templateKeys.has(k), `auto-completable key "${k}" is in no event’s template`);
  }
});

test('a new event’s own chapters and the hosts’ own names are nobody’s work', () => {
  const signUp = ['2026-12-29T17:49:02.21Z', '2026-12-29T17:49:02.36Z', '2026-12-29T17:49:03Z'];
  assert.equal(scheduleHasOwnBlocks([]), false);
  assert.equal(scheduleHasOwnBlocks(signUp), false);
  assert.equal(scheduleHasOwnBlocks([...signUp, '2026-12-30T09:00:00Z']), true);
  const reads = readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/checklist-actions.ts'), 'utf8');
  assert.match(reads, /from\('guests'\)[^\n]*\.not\('role', 'in', HOSTS_OWN_ROLES_FILTER\)/);
  assert.equal(HOSTS_OWN_ROLES_FILTER, '(bride,groom,celebrant,host)');
  assert.match(reads, /guestListFinal: ev\.guest_count_locked_at != null/);
});

test('several ticks in one go are left out of Today; a press and a single tick stay', () => {
  const row = (item_id: string, completed_at: string) => ({ item_id, completed_at });
  const rows = [row('a', '2027-01-01T16:02:03.123456+00:00'), row('b', '2027-01-01T16:02:03.123456+00:00'), row('c', '2027-01-01T16:02:03.123457+00:00'), row('d', '2027-01-01T17:00:00+00:00')];
  assert.deepEqual(doneOneByOne(rows).map((r) => r.item_id), ['c', 'd'], 'a microsecond apart is another tick');
  const reader = readFileSync(join(__dirname, 'checklist.ts'), 'utf8').split('export async function readChecklistDoneSince')[1]!.split('export function')[0]!;
  assert.match(reader, /item_id, title, completed_at/);
  assert.match(reader, /return doneOneByOne\(/);
  assert.doesNotMatch(reader, /\.limit\(|\.range\(/, 'a cut list could hide the other half of a catch-up');
});

test('a tick the hosts took off is not ticked again', () => {
  const actions = readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/checklist-actions.ts'), 'utf8');
  assert.match(actions, /select\('template_key, status, unticked_at'\)/);
  assert.match(actions, /r\.status === 'pending' && r\.unticked_at === null/);
  assert.match(actions, /\.update\(\{ status: 'done' \}\)\n\s+\.eq\('event_id', eventId\)\n\s+\.eq\('status', 'pending'\)\n\s+\.is\('unticked_at', null\)/);
});

test('without the mark’s column nothing is ticked and nothing is added: the list stays as it is', () => {
  const actions = readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/checklist-actions.ts'), 'utf8');
  const seed = actions.slice(actions.indexOf('export async function ensureChecklistSeeded'), actions.indexOf('async function reconcileChecklistCompletion'));
  const read = seed.indexOf("select('template_key, status, unticked_at')");
  const stop = seed.indexOf('if (existingErr) return 0;');
  assert.ok(read > 0 && read < stop, 'a refused read stops here');
  assert.ok(stop < seed.indexOf('.insert(missing)') && stop < seed.indexOf('reconcileChecklistCompletion('), 'before any write');
  // The list itself is read without the new column, so it is drawn either way.
  assert.doesNotMatch(readFileSync(join(__dirname, 'checklist.ts'), 'utf8'), /unticked_at/);
});

test('after a tick Home reads the tasks again, and not the answer it already had', () => {
  const calls: string[] = [];
  const answer = { data: [], error: null };
  const q = { select: () => q, eq: () => q, order: () => q, abortSignal: (s: AbortSignal) => (calls.push(s instanceof AbortSignal ? 'signal' : 'none'), q), then: (ok: (v: unknown) => unknown) => Promise.resolve(answer).then(ok) };
  const client = { from: () => q } as unknown as Parameters<typeof readChecklistItems>[0];
  return readChecklistItems(client, 'e').then(async () => {
    assert.deepEqual(calls, [], 'the first read is shared');
    await readChecklistItems(client, 'e', { fresh: true });
    assert.deepEqual(calls, ['signal'], 'a request with a signal is never answered from memory');
    assert.match(readFileSync(join(__dirname, 'preparation.ts'), 'utf8'), /readChecklistItems\(supabase, eventId, \{ fresh \}\)/);
  });
});

test('a supplier added by hand and paid is booked for the plan too, and a clown is entertainment', () => {
  const row = { vendor_id: 'v', category: 'misc', category_key: 'kids_entertainer', status: 'considering', marketplace_vendor_id: null, manual_vendor_id: 'm' };
  const ticks = (r: Parameters<typeof withEmbeddedPayments>[0][number] & typeof row) => computeSatisfiedChecklistKeys(signals({ confirmedCategories: bookedCategoriesOf(withEmbeddedPayments([r])) }));
  assert.ok(ticks({ ...row, vendor_payments: [{ payment_refused_at: null }] }).has('bday_entertainment'));
  assert.equal(ticks({ ...row, vendor_payments: [] }).size, 0, 'no payment, not booked');
  assert.equal(ticks({ ...row, vendor_payments: [{ payment_refused_at: '2027-01-01' }] }).size, 0, 'a payment the supplier refused books nobody');
  assert.equal(ticks({ ...row, vendor_payments: [{ payment_refused_at: null }], booking_ends: [{ state: 'ended_by_hosts' }] }).size, 0, 'the hosts left them');
  assert.ok(ticks({ ...row, category: 'catering', category_key: 'catering', vendor_payments: [{ payment_refused_at: null }] }).has('bday_catering'));
  assert.equal(ticks({ ...row, category: 'misc', category_key: null as unknown as string, status: 'contracted' }).size, 0);
  const actions = readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/checklist-actions.ts'), 'utf8');
  assert.match(actions, /from\('event_vendors'\)\.select\(`vendor_id, category, category_key, status, marketplace_vendor_id, manual_vendor_id, \$\{BOOKED_BY_PAYMENT_EMBED\}`\)/);
  assert.match(actions, /bookedCategoriesOf\(\n\s+withEmbeddedPayments\(/);
});

test('a written place ticks only the tasks that say "or confirm at home"', () => {
  const orHome = OTHER_TASKS.filter((t) => /or confirm at home/.test(t.title)).map((t) => t.key).sort();
  assert.deepEqual([...computeSatisfiedChecklistKeys(signals({ placeWritten: true }))].sort(), orHome);
  assert.deepEqual(orHome, ['bday_venue', 'gr_venue']);
});

test('the theme task: the hosts’ own colours or theme name, never colours a theme filled in', () => {
  const seed = themeSeedPalette('cyber');
  assert.ok(seed, 'the theme has colours of its own');
  assert.equal(boardIsTheCouples(seed), false);
  assert.equal(boardIsTheCouples({}), false, 'a new event');
  assert.equal(boardIsTheCouples({ reception: ['#3A7BD5', '#FFFFFF', '#B8934A', '#F6F1E7', '#6F665A'], room_dressing: {}, touched_roles: [] }), true);
  const actions = readFileSync(join(__dirname, '..', 'app/dashboard/[eventId]/checklist-actions.ts'), 'utf8');
  assert.match(actions, /ownLookSaved: boardIsTheCouples\(ev\.role_palette\) \|\| Boolean\(ev\.moodboard_theme_name\?\.trim\(\)\)/);
  assert.doesNotMatch(actions, /palette_finalized_at/, 'nothing writes that stamp any more');
});
