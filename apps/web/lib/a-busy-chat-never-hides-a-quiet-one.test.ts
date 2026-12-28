/** Unread: one chat with 700 lines from others and an older, quiet chat with one waiting line. Both are said, on every list. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';

const ME = 'me';
type Line = { thread_id: string; sender_user_id: string | null; body: string; created_at: string };
const at = (s: number) => new Date(Date.UTC(2026, 11, 1, 0, 0, s)).toISOString();
const LINES: Line[] = [
  { thread_id: 'quiet', sender_user_id: 'ana', body: 'Still open?', created_at: at(1) },
  ...Array.from({ length: 700 }, (_, i) => ({ thread_id: 'busy', sender_user_id: 'ben', body: `Line ${i}`, created_at: at(100 + i) })),
  { thread_id: 'mine', sender_user_id: ME, body: 'I wrote last', created_at: at(900) },
  { thread_id: 'system', sender_user_id: null, body: 'A Setnayan line', created_at: at(901) },
];
const THREADS = ['quiet', 'busy', 'mine', 'system'].map((thread_id) => ({ thread_id, event_id: `e-${thread_id}`, inquiry_status: 'accepted', kind: 'supplier', archived_at: null, vendor_first_reply_at: at(0), created_at: at(0) }));

const asked: string[] = [];
/** The database: filters, order, a limit on the whole answer, and a limit PER CHAT on the lines embedded in it. */
function db(o: { reads?: { thread_id: string; last_read_at: string }[]; refuse?: string } = {}): SupabaseClient {
  return {
    rpc: async () => ({ data: [], error: null }),
    from: (table: string) => {
      const q: Record<string, unknown> = {};
      let ids: string[] | null = null;
      let embedded = false;
      let limit = 1000;
      const others = new Set<string>();
      const lines = () => LINES.filter((l) => !(others.has('not-null') && l.sender_user_id === null) && !(others.has('not-me') && (l.sender_user_id === ME || l.sender_user_id === null))).sort((a, b) => b.created_at.localeCompare(a.created_at));
      Object.assign(q, {
        select: (cols: string) => ((embedded = cols.includes('chat_messages')), q),
        in: (_c: string, v: string[]) => ((ids = v), q),
        not: () => (others.add('not-null'), q),
        neq: () => (others.add('not-me'), q),
        limit: (n: number) => ((limit = n), q),
        eq: () => q,
        order: () => q,
        range: () => q,
        then: (ok: (v: unknown) => unknown) => {
          const mine = <T extends { thread_id: string }>(rows: T[]) => rows.filter((r) => !ids || ids.includes(r.thread_id));
          const rows =
            table === 'chat_thread_reads'
              ? mine(o.reads ?? [])
              : table === 'chat_messages'
                ? mine(lines()).slice(0, limit)
                : mine(THREADS).map((t) => (embedded ? { thread_id: t.thread_id, lines: lines().filter((l) => l.thread_id === t.thread_id).slice(0, limit) } : t));
          asked.push(table);
          const refused = o.refuse === table;
          return Promise.resolve(refused ? { data: null, error: { message: 'refused' }, count: null } : { data: rows, error: null, count: null }).then(ok);
        },
      });
      return q;
    },
  } as unknown as SupabaseClient;
}

const Mod = require('node:module');
const load = Mod._load;
Mod._load = function (request: string, ...rest: unknown[]) {
  return request === 'server-only' ? {} : load.call(this, request, ...rest);
};
const quietly = async <T,>(run: () => Promise<T>): Promise<T> => {
  const { error } = console;
  console.error = () => {};
  try {
    return await run();
  } finally {
    console.error = error;
  }
};

test('the Clients page: both chats wait in Unread, each with its newest line', async () => {
  const { readClientsUnread } = await import('../app/vendor-dashboard/customers/clients-unread.server');
  const u = await readClientsUnread(db(), ME, THREADS);
  assert.equal(u.measured, true);
  assert.deepEqual([...u.threads].map(([id, t]) => [id, t.preview]).sort(), [['busy', 'Line 699'], ['quiet', 'Still open?']]);
  const read = await readClientsUnread(db({ reads: [{ thread_id: 'busy', last_read_at: at(5000) }] }), ME, THREADS);
  assert.deepEqual([...read.threads.keys()], ['quiet'], 'the busy chat is read; the quiet one still waits');
});

test('the lists of chats, for the hosts and for a shop, say the same', async () => {
  const { readCoupleUnread } = await import('./couple-inbox');
  const ids = THREADS.map((t) => t.thread_id);
  assert.deepEqual([...(await readCoupleUnread(db(), ME, ids)).threadIds].sort(), ['busy', 'quiet']);
  assert.equal((await quietly(() => readCoupleUnread(db({ refuse: 'chat_threads' }), ME, ids))).measured, false);
});

test('300 chats are three requests for the lines and three for the markers, never one for each chat', async () => {
  const { readCoupleUnread } = await import('./couple-inbox');
  for (const [chats, each] of [[10, 1], [100, 1], [300, 3]] as const) {
    asked.length = 0;
    assert.equal((await readCoupleUnread(db(), ME, Array.from({ length: chats }, (_, i) => `t${i}`))).measured, true);
    assert.deepEqual(asked.filter((t) => t === 'chat_threads').length, each);
    assert.equal(asked.length, each * 2);
  }
});

test('a refused read is not measured', async () => {
  const { readClientsUnread } = await import('../app/vendor-dashboard/customers/clients-unread.server');
  assert.equal((await quietly(() => readClientsUnread(db({ refuse: 'chat_threads' }), ME, THREADS))).measured, false);
});
