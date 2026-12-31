/**
 * 📅 ONE PICKED DATE IS THE DATE (owner 2026-10-08). He created a HANGOUT,
 * picked ONE date, and the Home cover showed no date — the generic onboarding
 * wrote `event_date: null` + `date_candidates: [d]`, and Home reads
 * `event_date`. This holds both halves: the WRITE (a single pick for a
 * fixed-date input type lands in `event_date`, day precision) and the READ (an
 * event already stored the old way shows its one date on Home and the Event Hub
 * cover, without a migration).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildGenericEventInsert, type GenericInsertOpts } from './event-insert';
import type { GenericOnboardingPayload } from './types';
import { ANCHOR_BY_TYPE, isFixedDateInputType, withPickedDate } from '../event-anchor';
import { formatEventDate } from '../events';

const OPTS: GenericInsertOpts = {
  slug: 'our-hangout',
  now: '2026-10-08T00:00:00.000Z',
  userId: 'u1',
  isAnonymous: false,
  experienceEnabled: false,
  homeSignalsEnabled: false,
};

function payload(over: Partial<GenericOnboardingPayload>): GenericOnboardingPayload {
  return {
    eventType: 'hangout',
    displayName: 'Saturday hangout',
    region: 'NCR',
    venueLatitude: null,
    venueLongitude: null,
    pax: null,
    budgetBand: null,
    budgetAmountCentavos: null,
    dateMode: 'specific',
    dateCandidates: ['2026-11-14'],
    windowStart: null,
    windowEnd: null,
    moodFeelKey: null,
    experiencePersona: null,
    experienceForWhom: null,
    experienceAxes: {},
    picks: [],
    interestedServices: [],
    refinements: {},
    basicMoodboard: null,
    places: [],
    guidanceOptIn: true,
    sendTopInquiries: false,
    inquiriesPerCategory: 3,
    role: 'host',
    ...over,
  } as GenericOnboardingPayload;
}

test('a single hangout pick writes event_date at day precision, no candidates', () => {
  const row = buildGenericEventInsert(payload({}), OPTS);
  assert.equal(row.event_date, '2026-11-14');
  assert.equal(row.event_date_precision, 'day');
  assert.equal(row.date_candidates, null);
  assert.equal(row.date_mode, 'specific');
});

test('two picks keep the candidate flow (the date-selection lock)', () => {
  const row = buildGenericEventInsert(payload({ dateCandidates: ['2026-11-14', '2026-11-21'] }), OPTS);
  assert.equal(row.event_date, null);
  assert.equal('event_date_precision' in row, false);
  assert.deepEqual(row.date_candidates, ['2026-11-14', '2026-11-21']);
});

// Until 31 Dec 2026 this said a birthday KEEPS its one pick as an option. Its host then read the date everywhere
// (`withPickedDate`) while the shop's side, which reads the stored date, had no day to check.
test('one pick is stored as the date for every type, as it is read; two stay options', () => {
  for (const eventType of Object.keys(ANCHOR_BY_TYPE)) {
    const one = buildGenericEventInsert(payload({ eventType } as Partial<GenericOnboardingPayload>), OPTS);
    assert.equal(one.event_date, '2026-11-14', eventType);
    assert.equal(one.event_date_precision, 'day', eventType);
    assert.equal(one.date_candidates, null, eventType);
    assert.equal(one.event_date, withPickedDate({ event_type: eventType, event_date: null, date_candidates: ['2026-11-14'] }).event_date);
    const two = buildGenericEventInsert(payload({ eventType, dateCandidates: ['2026-11-14', '2026-11-21'] } as Partial<GenericOnboardingPayload>), OPTS);
    assert.equal(two.event_date, null, eventType);
    assert.deepEqual(two.date_candidates, ['2026-11-14', '2026-11-21'], eventType);
  }
});

test('a birthday’s birth date is never written: the picked day is the party’s', () => {
  assert.equal(buildGenericEventInsert(payload({ eventType: 'birthday' }), OPTS).anchor_date, null);
});

test('a wedding is never a fixed-date input type — its date comes from booking a venue', () => {
  assert.equal(isFixedDateInputType('wedding'), false);
  // 💍 …but its ONE picked day is its date when read (owner 14 Nov 2026, DECISION_LOG 16f7e76a, "Yes, save it"; CYC-03:
  // Home said "No date yet" while Suppliers said "1 date · …"). Two or more picks stay options, untouched.
  const old = { event_type: 'wedding', event_date: null, date_candidates: ['2026-11-14'] };
  assert.equal(withPickedDate(old).event_date, '2026-11-14', 'a wedding\'s one picked day is not read as its date');
  const two = { event_type: 'wedding', event_date: null, date_candidates: ['2026-11-14', '2026-11-21'] };
  assert.equal(withPickedDate(two), two, 'two picks are a choice still to make');
  const bday = { event_type: 'birthday', event_date: null, date_candidates: ['2026-12-19'] };
  assert.equal(withPickedDate(bday).event_date, '2026-12-19', 'a birthday\'s one picked day is not its date');
});

test('an unknown type does not ride the fallback anchor into the fix', () => {
  assert.equal(isFixedDateInputType('made_up_type'), false);
  assert.equal(isFixedDateInputType(null), false);
});

test('the fixed-date input types are exactly the authored map entries', () => {
  const fixed = Object.entries(ANCHOR_BY_TYPE)
    .filter(([, a]) => a.kind === 'fixed_date' && a.dateModel === 'input')
    .map(([t]) => t);
  assert.ok(fixed.includes('hangout'));
  for (const t of fixed) assert.equal(isFixedDateInputType(t), true, t);
});

test('an EXISTING hangout stored the old way shows its one date', () => {
  const stored = { event_type: 'hangout', event_date: null, event_date_precision: 'year', date_candidates: ['2026-11-14'] };
  const read = withPickedDate(stored);
  assert.equal(read.event_date, '2026-11-14');
  assert.equal((read as { event_date_precision?: string }).event_date_precision, 'day');
  assert.ok(formatEventDate(read.event_date), 'Home has a label to draw');
  // Two stored candidates stay a choice — no date invented.
  assert.equal(withPickedDate({ ...stored, date_candidates: ['2026-11-14', '2026-11-21'] }).event_date, null);
  // A real date is never overridden.
  assert.equal(withPickedDate({ ...stored, event_date: '2026-12-01' }).event_date, '2026-12-01');
});

test('Home and the Event Hub cover read the event through withPickedDate', () => {
  const root = join(__dirname, '..', '..');
  const home = readFileSync(join(root, 'app/dashboard/[eventId]/page.tsx'), 'utf8');
  assert.match(home, /const event = eventRes\.data \? withPickedDate\(eventRes\.data\) : null;/);
  // Home's row is its own column list, read through the dashboard's one row (2026-10-20) — which must carry it too.
  // …read by the event's one Today reader (`readEventTodayRow`), which My Home's "N need you" reads through too.
  const reader = readFileSync(join(root, 'lib/event-today-read.server.ts'), 'utf8');
  assert.match(home, /const eventRes = await readEventTodayRow\(supabase, eventId\);/);
  assert.match(reader, /HOME_EVENT_COLUMNS =\s*'[^']*\bdate_candidates\b/);
  assert.match(reader, /eventRowOnce\(supabase, eventId, HOME_EVENT_COLUMNS, \(\) =>\s*supabase\.from\('events'\)\.select\(HOME_EVENT_COLUMNS\)/);
  assert.match(reader, /const event = row\.data \? withPickedDate\(/, 'My Home’s count must read the picked date as the date too');
  assert.match(readFileSync(join(root, 'lib/event-row-once.ts'), 'utf8'), /DASHBOARD_ROW_CARRIES = \[[\s\S]*?'date_candidates',[\s\S]*?\] as const;/);
  const shell = readFileSync(join(root, 'app/[slug]/_lib/loaders.ts'), 'utf8');
  assert.match(shell, /return data \? withPickedDate\(data\) : data;/);
  assert.match(shell, /gifts_on, date_candidates'/);
});
