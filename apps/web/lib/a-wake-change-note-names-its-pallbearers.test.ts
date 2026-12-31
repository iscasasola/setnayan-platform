/**
 * 🕯 Owner 31 Dec 2026: "Rename it in the change notes too." The Maker calls the entourage section "Wedding March",
 * so its drafted moves, section headings and style read "Wedding March · …" in the Apply sheet, the change history,
 * the Pro sheet and the held list. At a wake (the solemn register) they read "The pallbearers · …".
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { entourageNotePlace, hubDraftChangePlace } from './hub-draft-change-lines';
import { hubDraftItemLabel, type HubDraftItem, type HubLiveState } from './hub-draft';
import { marchWord } from './entourage-word';
import { wholeMarchLabel } from './schedule-chapters';

const live = (solemn: boolean, eventType = solemn ? 'wake' : 'wedding') => ({ events: {}, widgets: [], eventType, solemn }) as unknown as HubLiveState;
const march = { kind: 'march', value: [{}, {}, {}] } as unknown as HubDraftItem;
const style = { kind: 'fixed-style', scene: 'entourage', value: 'lines' } as unknown as HubDraftItem;
const headings = { kind: 'event', column: 'role_names', value: {} } as unknown as HubDraftItem;

test('a wake’s change notes name the section "The pallbearers"', () => {
  assert.equal(hubDraftChangePlace(march, live(true)).place, 'The pallbearers');
  assert.equal(hubDraftChangePlace(style, live(true)).place, 'The pallbearers');
  assert.deepEqual(hubDraftChangePlace(headings, live(true)), { place: 'The pallbearers', what: 'Section headings' });
});

test('a wedding keeps "Wedding March"', () => {
  assert.equal(hubDraftChangePlace(march, live(false)).place, 'Wedding March');
  assert.equal(hubDraftChangePlace(style, live(false)).place, 'Wedding March');
  assert.deepEqual(hubDraftChangePlace(headings, live(false)), { place: 'Wedding March', what: 'Section headings' });
  assert.equal(entourageNotePlace({}), 'Wedding March', 'absent type = a wedding’s, as the rest of the Apply sheet reads it');
});

/* 🚶 Owner 31 Dec 2026: "Match the entourage march name on debuts too." */
test('a debut or a birthday reads "The entourage march", as Guests › March names it', () => {
  for (const t of ['debut', 'birthday', 'christening', 'corporate']) {
    assert.equal(hubDraftChangePlace(march, live(false, t)).place, 'The entourage march', t);
    assert.equal(hubDraftChangePlace(style, live(false, t)).place, 'The entourage march', t);
    assert.deepEqual(hubDraftChangePlace(headings, live(false, t)), { place: 'The entourage march', what: 'Section headings' }, t);
    assert.equal(hubDraftItemLabel(march, () => 'A section', { eventType: t }), 'The entourage march', t);
  }
});

test('the notes’ march name is the one Guests › March gives (`wholeMarchLabel`), for every non-solemn type', () => {
  for (const t of [null, 'wedding', 'debut', 'birthday', 'christening', 'gender_reveal', 'anniversary', 'corporate']) {
    assert.equal(marchWord(t, false), wholeMarchLabel(t), String(t));
  }
  assert.equal(marchWord('wake', true), 'The pallbearers');
});

test('the held list (a refused Apply) names it too', () => {
  const none = () => 'A section';
  assert.equal(hubDraftItemLabel(march, none, { solemn: true, eventType: 'wake' }), 'The pallbearers');
  assert.equal(hubDraftItemLabel(style, none, { solemn: true, eventType: 'wake' }), 'The pallbearers · its style');
  assert.equal(hubDraftItemLabel(march, none), 'Wedding March');
  assert.equal(hubDraftItemLabel(style, none), 'The entourage · its style');
});

test('the live read carries the register, and the Pro sheet and Apply pass it on', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
  assert.match(read('lib/hub-draft-store.ts'), /solemn: typeof liveType === 'string' \? \(await eventWordsFor\(liveType\)\)\.solemn : false,/);
  assert.match(read('lib/hub-pro-effects.ts'), /item\.scene === 'entourage' \? entourageNotePlace\(live\)/);
  assert.match(read('app/dashboard/[eventId]/website/hub-draft-actions.ts'), /hubDraftItemLabel\(item, label, \{ solemn: live\.solemn === true, eventType: live\.eventType \?\? null \}\)/);
});
