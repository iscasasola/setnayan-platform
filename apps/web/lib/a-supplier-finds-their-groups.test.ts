/**
 * A host puts a supplier in a group chat. The notice of a line used to be the only way in; the group stands on top of
 * the shop's Chats now, for everybody of the shop who is in it, and only the groups they are in (30 Dec 2026).
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import Module from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const refused = { data: null, error: { message: 'refused' } };
let answers: Record<string, unknown>;
const load = (Module as unknown as { _load: (...a: unknown[]) => unknown })._load;
(Module as unknown as { _load: (...a: unknown[]) => unknown })._load = function (this: unknown, name: unknown, ...rest: unknown[]) {
  if (name === 'server-only') return {};
  if (name === '@/lib/supabase/server')
    return {
      createClient: async () => ({
        rpc: async (fn: string, args?: Record<string, string>) => answers[args ? `${fn}:${Object.values(args)[0]}` : fn] ?? { data: [], error: null },
        from: () => ({ select: () => ({ in: async () => answers.threads ?? { data: [], error: null } }) }),
      }),
    };
  return load.call(this, name, ...rest);
};
const ok = (data: unknown) => ({ data, error: null });
const head = (id: string, event: string, kind: string, inside = true) => ok([{ thread_id: id, event_id: event, my_kind: kind, is_member: inside }]);
const row = (id: string, at: string, unread = false) => ({ thread_id: id, group_kind: 'made', group_name: `Group ${id}`, group_key: null, made_by_name: 'Ana', member_count: 3, left_at: null, last_body: 'See you there', last_at: at, last_sender_name: 'Ana', last_is_private: false, unread });

// `cache` keeps one answer per request; here every test asks afresh.
const react = load.call(null, 'react') as { cache?: unknown };
react.cache = (f: unknown) => f;
(globalThis as { React?: unknown }).React = react;
// eslint-disable-next-line @typescript-eslint/no-require-imports -- after the stand-ins above
const { readMyShopGroups } = require('./my-shop-groups.server') as typeof import('./my-shop-groups.server');

beforeEach(() => {
  answers = {
    current_thread_ids: ok(['client', 'crew', 'wedding', 'left', 'older']),
    threads: ok([{ thread_id: 'client' }]),
    'chat_group_head:crew': head('crew', 'e1', 'supplier'),
    'chat_group_head:older': head('older', 'e2', 'supplier'),
    'chat_group_head:wedding': head('wedding', 'mine', 'host'),
    'chat_group_head:left': head('left', 'e1', 'supplier', false),
    'chat_group_list:e1': ok([row('crew', '2028-03-02T00:00:00Z', true), row('left', '2028-03-03T00:00:00Z')]),
    'chat_group_list:e2': ok([row('older', '2028-03-01T00:00:00Z')]),
  };
});

test('only the groups they are in as a supplier, the newest first', async () => {
  assert.deepEqual((await readMyShopGroups())?.map((g) => [g.thread_id, g.unread]), [['crew', true], ['older', false]]);
});

test('no group is an empty answer; a read that failed is not', async () => {
  answers.current_thread_ids = ok(['client']);
  assert.deepEqual(await readMyShopGroups(), []);
  for (const broken of ['current_thread_ids', 'threads', 'chat_group_head:crew', 'chat_group_list:e2']) {
    answers = { ...answers, current_thread_ids: ok(['client', 'crew', 'older']), 'chat_group_head:crew': head('crew', 'e1', 'supplier'), threads: ok([{ thread_id: 'client' }]), 'chat_group_list:e2': ok([row('older', '2028-03-01T00:00:00Z')]) };
    answers[broken] = refused;
    assert.equal(await readMyShopGroups(), null, broken);
  }
});

test('the groups stand above the clients, with no heading when there is none, and a failed read leaves the clients', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { GroupsList } = require('../app/dashboard/[eventId]/messages/_components/event-groups') as typeof import('../app/dashboard/[eventId]/messages/_components/event-groups');
  const html = renderToStaticMarkup(createElement(GroupsList, { rows: [row('crew', '2028-03-02T00:00:00Z', true)] as never, newGroup: null, under: 'Clients' }));
  assert.match(html, />Groups<[\s\S]*Group crew[\s\S]*aria-label="Unread"[\s\S]*>Clients</);
  const failed = renderToStaticMarkup(createElement(GroupsList, { rows: null, newGroup: null, under: 'Clients' }));
  assert.match(failed, /this does not mean you have none/);
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  assert.match(read('app/vendor-dashboard/messages/_components/supplier-chats.tsx'), /\{groups\?\.length === 0 \? null : <GroupsList rows=\{groups\} newGroup=\{null\} under="Clients" \/>\}/);
  assert.match(read('app/vendor-dashboard/messages/page.tsx'), /readMyShopGroups\(\)\.catch\(\(\) => null\)\]\);/);
});
