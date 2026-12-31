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

const live = (solemn: boolean) => ({ events: {}, widgets: [], eventType: solemn ? 'wake' : 'wedding', solemn }) as unknown as HubLiveState;
const march = { kind: 'march', value: [{}, {}, {}] } as unknown as HubDraftItem;
const style = { kind: 'fixed-style', scene: 'entourage', value: 'lines' } as unknown as HubDraftItem;
const headings = { kind: 'event', column: 'role_names', value: {} } as unknown as HubDraftItem;

test('a wake’s change notes name the section "The pallbearers"', () => {
  assert.equal(hubDraftChangePlace(march, live(true)).place, 'The pallbearers');
  assert.equal(hubDraftChangePlace(style, live(true)).place, 'The pallbearers');
  assert.deepEqual(hubDraftChangePlace(headings, live(true)), { place: 'The pallbearers', what: 'Section headings' });
});

test('every other event keeps "Wedding March"', () => {
  assert.equal(hubDraftChangePlace(march, live(false)).place, 'Wedding March');
  assert.equal(hubDraftChangePlace(style, live(false)).place, 'Wedding March');
  assert.deepEqual(hubDraftChangePlace(headings, live(false)), { place: 'Wedding March', what: 'Section headings' });
  assert.equal(entourageNotePlace({}, 'Wedding March'), 'Wedding March', 'absent = not solemn');
});

test('the held list (a refused Apply) names it too', () => {
  const none = () => 'A section';
  assert.equal(hubDraftItemLabel(march, none, true), 'The pallbearers');
  assert.equal(hubDraftItemLabel(style, none, true), 'The pallbearers · its style');
  assert.equal(hubDraftItemLabel(march, none), 'Wedding March');
  assert.equal(hubDraftItemLabel(style, none), 'The entourage · its style');
});

test('the live read carries the register, and the Pro sheet and Apply pass it on', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');
  assert.match(read('lib/hub-draft-store.ts'), /solemn: typeof liveType === 'string' \? \(await eventWordsFor\(liveType\)\)\.solemn : false,/);
  assert.match(read('lib/hub-pro-effects.ts'), /item\.scene === 'entourage' \? entourageNotePlace\(live,/);
  assert.match(read('app/dashboard/[eventId]/website/hub-draft-actions.ts'), /hubDraftItemLabel\(item, label, live\.solemn === true\)/);
});
