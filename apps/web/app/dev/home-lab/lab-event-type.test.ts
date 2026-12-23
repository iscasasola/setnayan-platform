/**
 * 🎂 THE LABS' `?type=` IS FED TO THE REAL RULES — and a wedding is left alone.
 *
 * `lab-event-type.ts` hands the labs an event row of another type. What a lab then draws must be what the app's own
 * functions say for that row (the cover's words, the starting needs, the plan tasks, no wedding setup rows, no Love
 * Story), never a word swapped on a wedding fixture — and with no `type` the lab must stay exactly as it was.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMakerNavigatorData } from '@/app/dashboard/[eventId]/website/editor/_components/maker-navigator-data';
import { checklistDefForEventType, GENERIC_EVENT_CHECKLIST_DEF } from '@/lib/checklist-event-type-defs';
import { DEFAULT_PRESET_BY_TYPE } from '@/lib/event-needs';
import { firstRunHomeRows } from '@/lib/first-run-home';
import { homeCoverWords } from '@/lib/home-cover-words';
import { resolveWeddingOnlyParts } from '@/lib/wedding-only-parts';
import { labRows } from '../maker-lab/lab-draft';
import { labNavigatorInput } from '../maker-lab/lab-navigator';
import { LAB_EVENT_TYPES, labTypeNeeds, labTypeTodo, labTypedEvent } from './lab-event-type';

const NOW = new Date('2026-12-23T04:00:00Z');

test('no type, a wedding, or a type the lab does not know: no typed event — the lab is as it was', () => {
  for (const v of [undefined, '', 'wedding', 'not_a_type']) assert.equal(labTypedEvent(v), null);
});

test('the event is named the way the guided run names it', () => {
  assert.equal(labTypedEvent('christening', { name: 'Mateo', now: NOW })!.displayName, 'Mateo’s Christening');
  assert.equal(labTypedEvent('gender_reveal', { name: 'Bea', now: NOW })!.displayName, 'Bea’s Gender Reveal');
  assert.equal(labTypedEvent('debut', { name: 'Sofia', now: NOW })!.displayName, 'Sofia’s Debut');
  assert.equal(labTypedEvent('wake', { name: 'Lolo Ben', now: NOW })!.displayName, 'Lolo Ben’s Wake');
  assert.equal(labTypedEvent('birthday', { name: 'Nena', age: '7', now: NOW })!.displayName, 'Nena turns 7');
  assert.equal(labTypedEvent('birthday', { name: 'Nena', now: NOW })!.displayName, 'Nena’s birthday');
  assert.equal(labTypedEvent('corporate', { title: 'Team Building 2027', now: NOW })!.displayName, 'Team Building 2027');
});

test('every type: the cover, the needs and the plan tasks are the app’s own for that type', () => {
  for (const type of LAB_EVENT_TYPES) {
    const e = labTypedEvent(type, { now: NOW })!;
    const cover = homeCoverWords({ event_type: e.type, event_date: e.eventDate, display_name: e.displayName });
    assert.ok(cover.eyebrow.startsWith(e.label), `${type}: the eyebrow leads with the type`);
    assert.doesNotMatch(`${cover.eyebrow} ${cover.name}`, /wedding/i, `${type}: no wedding word on the cover`);
    assert.equal(e.preset, DEFAULT_PRESET_BY_TYPE[type], `${type}: its own starting preset`);
    assert.equal(labTypeNeeds(e).guestList, e.preset === 'list' || e.preset === 'full', `${type}: a guest list only where the preset has one`);

    const template = (checklistDefForEventType(type) ?? GENERIC_EVENT_CHECKLIST_DEF).template;
    const todo = labTypeTodo(e, NOW);
    assert.equal(todo.total, template.length, `${type}: every task of its own template`);
    assert.equal(todo.done, 0, `${type}: a new event has ticked nothing`);
    const titles = new Set(template.map((t) => t.title));
    for (const n of todo.next) assert.ok(titles.has(n.title), `${type}: "${n.title}" is from its own template`);

    // The guided first login's rows: `readFirstRunHome` answers null for any event that is not a wedding.
    assert.deepEqual(firstRunHomeRows({ eventId: 'lab', read: null, pax: null, budgetTargetPhp: null, guide: null }), []);
    assert.equal(resolveWeddingOnlyParts(e.profile).love_story, false, `${type}: no Love Story`);
  }
});

test('a birthday and a wake are open events; a wake is solemn', () => {
  assert.equal(labTypedEvent('birthday', { now: NOW })!.preset, 'open');
  assert.equal(labTypedEvent('wake', { now: NOW })!.preset, 'open');
  assert.equal(labTypedEvent('wake', { now: NOW })!.profile.terminology.register, 'solemn');
  assert.equal(labTypedEvent('birthday', { now: NOW })!.profile.terminology.organizerNoun, 'celebrant');
});

test('the Maker lab: the Story page is the wedding’s; a typed event has none', () => {
  const rows = labRows();
  assert.equal(buildMakerNavigatorData({ postEvent: null, ...labNavigatorInput(rows) }).hasStory, true);
  const e = labTypedEvent('christening', { now: NOW })!;
  const nav = buildMakerNavigatorData({ postEvent: null, ...labNavigatorInput(rows, e) });
  assert.equal(nav.hasStory, false);
  assert.equal(labNavigatorInput(rows, labTypedEvent('wake', { now: NOW })).plan.solemn, true);
});

test('the labs hand the typed event to the real functions', () => {
  const home = readFileSync(new URL('./page.lab.tsx', import.meta.url), 'utf8');
  assert.match(home, /homeCoverWords\(\{ event_type: T\.type, event_date: T\.eventDate, display_name: T\.displayName \}\)/);
  assert.match(home, /noun: eventNoun\(T\.type\)/);
  assert.match(home, /checklist: T \? labTypeTodo\(T\) : labTodoFacts\(\)/);
  assert.match(home, /firstRunHomeRows\(\{ eventId: E, read: null,/);
  assert.match(home, /labEventSettingsRows\(E, q\.asked === '1', T\)/);
});
