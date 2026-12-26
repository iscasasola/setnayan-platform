/**
 * THE STORY'S DESK, FOR SOMEBODY WHO ONLY LOOKS: the photos and videos part opens it, names come with their own parts,
 * and it draws no button that decides anything. Work on the story stays with the hosts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Module from 'node:module';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import type { DeskItem } from '@/lib/story-desk';

(globalThis as { React?: unknown }).React = React;
type Load = (request: string, ...rest: unknown[]) => unknown;
const loader = Module as unknown as { _load: Load };
const load = loader._load;
loader._load = function (this: unknown, request: string, ...rest: unknown[]) {
  if (request === 'server-only') return {};
  if (/desk-actions$/.test(request)) return { decideDeskItem: async () => ({ ok: true }), editDeskItem: async () => ({ ok: true }) };
  return load.call(this, request, ...rest);
} as Load;

const HERE = import.meta.dirname;
const code = (p: string) => stripComments(readFileSync(join(HERE, p), 'utf8'));

const item = (id: string, over: Partial<DeskItem>): DeskItem =>
  ({
    source: 'kwento', id, status: 'pending', arrivedAt: '2026-12-01T00:00:00Z', landsIn: 'What they said', lane: 'guest', title: 'A wish',
    body: 'Long life!', authorKind: 'guest', byline: null, flag: 'Not named', editable: true, heldBack: null, set: null, ...over,
  }) as DeskItem;
const items = [item('1', {}), item('2', { status: 'accepted' })];

test('a reader sees the cards and where each stands, and nothing to press but the filters', async () => {
  const { TheDesk } = await import('./_components/the-desk');
  const draw = (readOnly: boolean) =>
    renderToStaticMarkup(createElement(TheDesk, { eventId: 'e', items, unreadable: ['x'], lettersDark: false, readOnly }));
  const seen = draw(true);
  assert.equal(seen.match(/<button/g)?.length, 4);
  assert.match(seen, /Long life!/);
  assert.match(seen, /Not decided yet/);
  assert.match(seen, /In the story/);
  assert.doesNotMatch(seen, />Accept<|>Reject<|>Edit<|undo|waiting on you|Keep it, change it|decided for you/);
  assert.match(draw(false), /Accept[\s\S]*Reject/);
});

test('the page asks who may look before it reads anything of the story, and works only for a host', () => {
  const page = code('page.tsx');
  const at = (s: string) => {
    const i = page.indexOf(s);
    assert.ok(i > 0, `${s} is gone`);
    return i;
  };
  const order = ['await storyDoor(eventId)', "if (door === 'closed')", 'storyGate({', 'if (!door.host)', 'loadDesk(eventId, door)', ".from('event_editorial')", 'await loadDesk(eventId)', 'loadMakeItYours(eventId)'].map(at);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // What a guest withdrew, or the screen held back, is not handed to a reader at all.
  assert.match(page, /items=\{seen\.items\.filter\(\(i\) => i\.heldBack === null\)\}/);
  const who = code('_lib/host-authority.ts');
  assert.match(who, /standingOnEvent\(createAdminClient\(\), userId, eventId\)\) === 'host' \? userId : null/);
  assert.match(who, /\['photos', 'guest_list', 'vendors'\]/);
});

test('names come with their own part', () => {
  const desk = code('_lib/load-desk.ts');
  assert.match(desk, /if \(show\.guestNames\) try \{[\s\S]*?\.from\('guests'\)/);
  assert.match(desk, /if \(evIds\.length && show\.supplierNames\) \{[\s\S]*?\.from\('event_vendors'\)/);
});

test('the conflict preview answers with suppliers, so it asks the Suppliers part first', () => {
  const actions = code('../actions.ts');
  const body = actions.slice(actions.indexOf('export async function previewPersonalizationConflicts'));
  const ask = body.indexOf("opensThePart(createClient, eventId, await standingOnEvent(admin, user.id, eventId), 'vendors')");
  assert.ok(ask > 0 && ask < body.indexOf(".from('events')") && ask < body.indexOf(".from('event_vendors')"));
});
