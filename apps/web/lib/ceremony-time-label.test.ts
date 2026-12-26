/**
 * ceremony-time-label.test.ts — owner 2026-12-24, "fix the Ceremony time showing for non-weddings".
 * The ceremony-time box follows the event type's own program: shown in the type's words where the program seeds a
 * ceremony, absent where it seeds none.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CEREMONY_TIME_OWN_WORDS, RECEPTION_IN_PROGRAM, ceremonyRowLabel, ceremonyTimeLabel, receptionRowLabel } from './ceremony-time-label';
import { buildRunOfShowSeed } from './schedule-run-of-show';
import { stripComments } from './strip-comments';

test('a wedding (and a row from before event_type) keeps "Ceremony time"', () => {
  assert.equal(ceremonyTimeLabel('wedding', false), 'Ceremony time');
  assert.equal(ceremonyTimeLabel(null, false), 'Ceremony time');
  assert.equal(ceremonyRowLabel('wedding', true), 'Ceremony');
});

test('types whose program has a ceremony get the box in their own words', () => {
  assert.equal(ceremonyTimeLabel('christening', false), 'Baptism time');
  assert.equal(ceremonyTimeLabel('wake', false), 'Funeral service time');
  assert.equal(ceremonyTimeLabel('tournament', false), 'Opening ceremony time');
  assert.equal(ceremonyRowLabel('wake', true), 'Funeral service');
});

test('types with no ceremony in their program get no box', () => {
  for (const t of ['debut', 'birthday', 'gender_reveal', 'corporate', 'graduation', 'reunion', 'travel', 'anniversary', 'gala_night']) {
    assert.equal(ceremonyTimeLabel(t, false), null, `${t} was shown a ceremony time`);
    assert.equal(ceremonyRowLabel(t, false), null, `${t} was shown a Ceremony row`);
  }
});

test('…unless the Schedule has a ceremony the host put there', () => {
  assert.equal(ceremonyTimeLabel('birthday', true), 'Ceremony time');
  assert.equal(ceremonyTimeLabel('anniversary', true), 'Renewal of vows time');
});

test('the own-words list matches the programs: every type listed always seeds a ceremony, every other type does not', () => {
  const seedsCeremony = (t: string) => buildRunOfShowSeed(t, {}, '2027-02-22').some((b) => b.block_type === 'ceremony');
  for (const t of Object.keys(CEREMONY_TIME_OWN_WORDS).filter((k) => k !== 'wedding')) {
    assert.equal(seedsCeremony(t), true, `${t} is listed but its program seeds no ceremony`);
  }
  for (const t of ['debut', 'birthday', 'gender_reveal', 'corporate', 'graduation', 'reunion', 'anniversary', 'celebration']) {
    assert.equal(seedsCeremony(t), false, `${t} seeds a ceremony but gets no box — add it to CEREMONY_TIME_OWN_WORDS`);
  }
});

test('the editor and the Event Details row ask the rule, never a hard-coded "Ceremony"', () => {
  const root = join(__dirname, '..', 'app', 'dashboard', '[eventId]');
  const editor = stripComments(readFileSync(join(root, 'launch', '_components', 'details-your-event.tsx'), 'utf8'));
  assert.doesNotMatch(editor, />\s*Ceremony time\s*</, 'the box label is typed in again');
  assert.match(editor, /ceremonyLabel \? \(\s*<CeremonyTimeEditor/);
  const details = stripComments(readFileSync(join(root, 'details', 'page.tsx'), 'utf8'));
  assert.doesNotMatch(details, /label="Ceremony"/);
  assert.match(details, /ceremonyRowLabel\(/);
});

test('the Reception time row: a wedding and a christening keep it; types with no reception in their program have none', () => {
  assert.equal(receptionRowLabel('wedding', false), 'Reception');
  assert.equal(receptionRowLabel(null, false), 'Reception');
  assert.equal(receptionRowLabel('christening', false), 'Reception');
  for (const t of ['debut', 'birthday', 'gender_reveal', 'corporate', 'wake', 'graduation', 'reunion', 'tournament', 'anniversary']) {
    assert.equal(receptionRowLabel(t, false), null, `${t} was shown a Reception row`);
  }
  assert.equal(receptionRowLabel('birthday', true), 'Reception', 'a reception the host scheduled lost its row');
});

test('the reception list matches the programs', () => {
  const seedsReception = (t: string) => buildRunOfShowSeed(t, {}, '2027-02-22').some((b) => b.block_type === 'reception');
  for (const t of RECEPTION_IN_PROGRAM.filter((k) => k !== 'wedding')) assert.equal(seedsReception(t), true, `${t} is listed but seeds no reception`);
  for (const t of ['debut', 'birthday', 'gender_reveal', 'corporate', 'wake', 'graduation', 'reunion', 'tournament', 'anniversary', 'celebration']) {
    assert.equal(seedsReception(t), false, `${t} seeds a reception — add it to RECEPTION_IN_PROGRAM`);
  }
});

test('Event Details: the reception time row asks the rule, and a one-venue type gets ONE "Venue" row', () => {
  const details = stripComments(readFileSync(join(__dirname, '..', 'app', 'dashboard', '[eventId]', 'details', 'page.tsx'), 'utf8'));
  assert.match(details, /receptionRowLabel\(/);
  assert.doesNotMatch(details, /row="reception-time" label="Reception"/);
  assert.match(details, /words\.twoPeople \? \(/, 'the venue rows no longer follow the type like Event settings does');
  assert.match(details, /label="Venue"/);
});
