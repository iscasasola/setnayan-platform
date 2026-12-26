/**
 * THE DATE PAGE SPEAKS TO THE EVENT IT IS FOR (coordinator, 26 Dec 2026).
 *
 * "Set your date" asked a birthday which rite it would follow, congratulated a wake, and gave every date reasons written
 * for a marriage. The event type's profile now decides. A wedding keeps every word it had; only its step count, which
 * said "Step 1 of 4" and then "Step 5 of 5", is the same total on every step.
 */
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GENERIC_PROFILE, WAKE_PROFILE, WEDDING_PROFILE } from './event-type-profile';
import { datePageOpening, datePageVoice, holidayNote, plainDateReasons, plainDateSuggestions } from './date-page-voice';
import { suggestMeaningfulDates, type MeaningfulDate } from './auspicious-date';
import { stripComments } from './strip-comments';

const D = join(process.cwd(), 'app/dashboard/[eventId]/date-selection');
const src = (f: string) => stripComments(readFileSync(join(D, f), 'utf8'));
const TODAY = '2026-12-26'; // a Saturday
const lola: MeaningfulDate = { date: '1950-05-06', kind: 'birthday', note: 'Lola' };
const WEDDING_WORDS = /wed|marri|bride|love|vow|beaut|bless|forever|ceremon/i;

test('the profile decides the voice and the opening', () => {
  const organised = { ...GENERIC_PROFILE, terminology: { ...GENERIC_PROFILE.terminology, hostNoun: 'organizer' } };
  assert.deepEqual([WEDDING_PROFILE, GENERIC_PROFILE, organised, WAKE_PROFILE].map((p) => [datePageVoice(p), datePageOpening(p)]), [
    ['wedding', "Congratulations. Let's start with your date."],
    ['plain', "Congratulations. Let's start with your date."],
    ['plain', "Let's start with your date."],
    ['solemn', 'Choose the date.'],
  ]);
});

test('suggestions start from today, keep to the host’s own dates, and never offer one they avoid', () => {
  const coming = plainDateSuggestions([], TODAY);
  assert.deepEqual(coming.map((s) => s.date), ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30']);
  const withLola = plainDateSuggestions([lola, { date: '2027-01-09', kind: 'avoid', note: null }], TODAY);
  assert.equal(withLola.length, 5);
  assert.ok(withLola.some((s) => s.date === '2027-05-06' && s.reasons[0] === 'The same day as a birthday (Lola)'));
  assert.ok(withLola.some((s) => s.date === '2027-05-08' && s.reasons[0] === '2 days after a birthday (Lola)'), 'the Saturday beside it');
  assert.ok(withLola.every((s) => s.date > TODAY && s.date !== '2027-01-09'));
});

test('a day to avoid is avoided in every year, as a special date and as a Saturday', () => {
  const avoid = (date: string) => ({ date, kind: 'avoid' as const, note: null });
  // The day itself, given with another year; and the Saturday beside it (8 May 2027).
  assert.ok(plainDateSuggestions([lola, avoid('1990-05-06')], TODAY).every((s) => s.date !== '2027-05-06'));
  assert.ok(plainDateSuggestions([lola, avoid('1990-05-08')], TODAY).every((s) => s.date !== '2027-05-08'));
  assert.deepEqual(plainDateSuggestions([avoid('1985-01-09')], TODAY).map((s) => s.date), ['2027-01-02', '2027-01-16', '2027-01-23', '2027-01-30', '2027-02-06']);
});

test('a wedding’s suggestions avoid a day in every year too', () => {
  mock.timers.enable({ apis: ['Date'], now: new Date(`${TODAY}T04:00:00Z`) });
  try {
    const days = (...meaningful: MeaningfulDate[]) => suggestMeaningfulDates(meaningful, 'catholic', 2027).map((s) => s.date);
    const avoid = (date: string): MeaningfulDate => ({ date, kind: 'avoid', note: null });
    // The first Saturdays of May: 1 May 2027 and 6 May 2028.
    assert.ok(days().includes('2027-05-01') && days().includes('2028-05-06'));
    assert.ok(!days(avoid('1990-05-01')).includes('2027-05-01'));
    assert.ok(!days(avoid('1990-05-06')).includes('2028-05-06'));
    assert.ok(days(avoid('1990-05-06')).includes('2027-05-01'), 'another day of that month is still offered');
    // A special date on the day they avoid is not offered either, and the list is still full.
    assert.ok(days(lola).includes('2027-05-06'));
    assert.ok(!days(lola, avoid('2001-05-06')).some((d) => d.endsWith('-05-06')));
    assert.equal(days(avoid('1990-05-01'), avoid('1990-05-06')).length, 5);
  } finally {
    mock.timers.reset();
  }
});

test('every writer that locks a date asks whether this event keeps wedding reasons', () => {
  for (const f of ['app/dashboard/[eventId]/date-selection/actions.ts', 'app/dashboard/[eventId]/vendors/actions.ts', 'app/dashboard/[eventId]/wizard-actions.ts', 'lib/date-narrowing.server.ts']) {
    const code = stripComments(readFileSync(join(process.cwd(), f), 'utf8'));
    assert.ok(code.includes('auspicious_reasons: reasons'), `${f}: the write moved`);
    assert.match(code, /const reasons = !\(await keepsDateReasons\(eventId(Raw)?\)\) \? \[\] : computeAuspiciousReasons\(/, f);
    assert.equal(code.match(/computeAuspiciousReasons\(/g)!.length, 1, `${f}: reasons worked out twice`);
  }
});

test('a special date that passed this year comes back next year, across the new year too', () => {
  const soon = plainDateSuggestions([{ date: '1990-01-01', kind: 'honor', note: null }], TODAY);
  assert.equal(soon[0]!.date, '2027-01-01');
  assert.equal(plainDateReasons('2026-12-30', [{ date: '1990-01-01', kind: 'honor', note: null }], TODAY)[0], '2 days before a special date');
});

test('a plain reason is a fact about the date: no word of it is a wedding’s', () => {
  for (const key of ['2027-01-02', '2027-05-06', '2027-06-12', '2027-11-01', '2028-02-29'])
    for (const reason of plainDateReasons(key, [lola], TODAY)) assert.doesNotMatch(reason, WEDDING_WORDS, `${key}: ${reason}`);
  assert.deepEqual(plainDateReasons('2027-01-05', [], TODAY), ['10 days from today']);
  assert.match(holidayNote('2027-06-12')!, /^Falls on Independence Day/);
  assert.equal(holidayNote('2027-03-10'), null);
  assert.match(plainDateReasons('2027-01-02', [], TODAY)[0]!, /^New Year's Day is 1 day away/, 'the closest holiday');
});

test('a wedding is asked four questions and any other event one, and every step counts to the same total', () => {
  const flow = src('_components/four-question-flow.tsx');
  assert.match(flow, /const WEDDING_STEPS: readonly Step\[\] = \[1, 2, 3, 4, 'suggestions'\];/);
  assert.match(flow, /const PLAIN_STEPS: readonly Step\[\] = \[3, 'suggestions'\];/);
  assert.match(flow, /const stepLine = `Step \$\{steps\.indexOf\(step\) \+ 1\} of \$\{steps\.length\}`;/);
  assert.doesNotMatch(flow, /Step \d of \d/, 'a step count typed by hand');
});

test('a wedding keeps its words', () => {
  const flow = src('_components/four-question-flow.tsx');
  for (const words of [
    'What tradition will you celebrate?',
    'Indoor, outdoor, or both?',
    'Are there dates close to your heart?',
    "Birthdays, anniversaries, dates you'd love to honor — or quietly avoid. All optional.",
    'Are siblings getting married around the same time?',
    'A few dates that resonate with what you shared',
  ])
    assert.ok(flow.includes(words), words);
  assert.match(flow, /voice === 'wedding'\s*\? suggestMeaningfulDates\(meaningfulDates, ceremonyType, undefined, chineseTradition\)/);
  const picker = src('_components/date-picker.tsx');
  for (const words of ['Wedding date', 'a beautiful day to be wed', 'Why this date works', 'what makes the date you pick beautiful', 'wedding dates live ahead of us'])
    assert.match(picker, new RegExp(`voice === 'wedding'\\s*\\?[^:]*${words}`), words);
  const page = src('page.tsx');
  for (const words of ['Pick from the calendar and see what makes your date beautiful.', 'Help me pick a meaningful one', 'Four soft questions about what matters to you, then five date suggestions that resonate.'])
    assert.match(page, new RegExp(`voice === 'wedding'\\s*\\? '${words}'`), words);
});

test('a solemn event is given the calendar and no suggestions, by any address', () => {
  const page = src('page.tsx');
  assert.match(page, /if \(path === 'direct' \|\| \(path === 'guided' && voice === 'solemn'\)\) \{/);
  assert.match(page, /\{voice === 'solemn' \? null : \(\s*<PathCard\s*href=\{`\$\{backToChooserHref\}\?path=guided`\}/);
  assert.match(page, /if \(voice === 'solemn'\) return \{ meaningful: \[\], why: \[\] \};/);
});
