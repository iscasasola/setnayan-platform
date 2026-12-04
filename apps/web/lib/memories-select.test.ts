/**
 * lib/memories-select.test.ts — 📸 who gets which button on the select bar, and how many each takes (owner 3 Dec 2026,
 * the drawing's "Who gets which button" table). A button is drawn only for a person who already has it on ONE photo;
 * the Library wall has Save and nothing else (answer 3).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { MemoriesItem } from './event-memories';
import type { WallItem } from './alaala-wall';
import { bulkSaveSource, memoriesBarKeys, memoriesBulkPlan, memoriesLeftLine, photoRefsOf, wallBulkPlan, type BulkWho } from './memories-select';

const photo = (id: string, over: Partial<MemoriesItem> = {}): MemoriesItem =>
  ({
    id,
    url: `/t/${id}.jpg`,
    kind: 'photo',
    memSource: 'papic',
    look: 'ok',
    table: 'papic_photos',
    challengeId: null,
    hubUse: null,
    saveUrl: `/save/${id}`,
    downloadUrl: null,
    ...over,
  }) as MemoriesItem;

const host: BulkWho = { host: true, canTag: true, chapterList: [], supplierName: (id) => (id === 'v1' ? 'Lumière Studio' : null) };
const coordinator: BulkWho = { ...host, host: false };
const guest: BulkWho = { host: false, canTag: false, chapterList: [], supplierName: () => null };

const CH = [{ id: 'c1', label: 'Bridesmaids', who: 'chapter', listed: true, mayAdd: true, isIn: true, photos: 0 }] as unknown as BulkWho['chapterList'];

test('the bar: hosts get all five, the coordinator Save · Tag · Chapter, a chapter’s person Save · Chapter, anyone else Save', () => {
  assert.deepEqual(memoriesBarKeys({ ...host, chapterList: CH }), ['save', 'tag', 'chapter', 'hide', 'delete']);
  assert.deepEqual(memoriesBarKeys({ ...coordinator, chapterList: CH }), ['save', 'tag', 'chapter']);
  assert.deepEqual(memoriesBarKeys({ ...guest, chapterList: CH }), ['save', 'chapter']);
  assert.deepEqual(memoriesBarKeys(guest), ['save']);
  assert.deepEqual(memoriesBarKeys(host), ['save', 'tag', 'hide', 'delete'], 'no chapter to add to: no Chapter button that takes nothing');
});

test('Save hands over the ORIGINAL (saveUrl / downloadUrl), never the tile copy, and never a held photo', () => {
  assert.equal(bulkSaveSource(photo('a'), host)?.url, '/save/a');
  assert.equal(bulkSaveSource(photo('h', { look: 'hidden' }), host), null);
  assert.equal(bulkSaveSource(photo('hub', { memSource: 'hub', table: 'hub', downloadUrl: '/hub/file' }), host)?.url, '/hub/file');
  assert.equal(bulkSaveSource(photo('c', { kind: 'clip', downloadUrl: '/clip/orig' }), guest)?.url, '/clip/orig');
  assert.equal(bulkSaveSource(photo('a'), guest), null, 'the save route answers the hosts only');
});

test('a host picking 8: each button counts what it changes, one line says why', () => {
  const picked = [
    ...['1', '2', '3', '4', '5', '6'].map((id) => photo(id)),
    photo('hub', { memSource: 'hub', table: 'hub', downloadUrl: '/hub/file' }),
    photo('sup', { memSource: 'suppliers', table: 'vendor_papic_captures', vendorProfileId: 'v1', saveUrl: '/save/sup' } as Partial<MemoriesItem>),
  ];
  const plan = memoriesBulkPlan(picked, host);
  const n = Object.fromEntries(plan.actions.map((a) => [a.key, a.can.length]));
  assert.equal(n.save, 8);
  assert.equal(n.tag, 6);
  assert.equal(n.hide, 6);
  assert.equal(n.delete, 6);
  assert.equal(plan.why, '2 can only be saved: 1 Event Hub file, 1 from Lumière Studio.');
  assert.equal(memoriesLeftLine(picked, plan.actions.find((a) => a.key === 'delete')!.can, host, 'stay'), '2 stay: 1 Event Hub file, 1 from Lumière Studio.');
});

test('Hide takes a shown or reported Papic photo only; a hidden one is skipped and says so', () => {
  const picked = [photo('1'), photo('2', { look: 'reported' }), photo('3', { look: 'hidden' })];
  const hide = memoriesBulkPlan(picked, host).actions.find((a) => a.key === 'hide')!;
  assert.deepEqual(hide.can.map((p) => p.id), ['1', '2']);
});

test('a tag or chapter names Papic shots only', () => {
  const refs = photoRefsOf([photo('1'), photo('g', { table: 'papic_guest_captures' }), photo('hub', { memSource: 'hub', table: 'hub' })]);
  assert.deepEqual(refs, [
    { table: 'papic_photos', photoId: '1' },
    { table: 'papic_guest_captures', photoId: 'g' },
  ]);
});

const wall = (key: string, over: Partial<WallItem> = {}): WallItem => ({
  key,
  url: `/w/${key}.jpg`,
  isClip: false,
  capturedAt: null,
  eventId: 'e1',
  eventName: 'Bea & Marco',
  role: 'couple',
  withMe: false,
  ...over,
});

test('the Library wall: Save and nothing else, whoever picks', () => {
  const plan = wallBulkPlan([wall('papic_photos:1'), wall('papic_guest_captures:2', { role: 'guest' }), wall('papic_photos:3', { isClip: true })]);
  assert.deepEqual(plan.actions.map((a) => a.key), ['save']);
  assert.equal(plan.actions[0]!.can.length, 2);
  assert.match(plan.why ?? '', /^1 clip is saved from its event’s Memories\.$/);
});
