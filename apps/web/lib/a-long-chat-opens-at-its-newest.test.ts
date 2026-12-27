/**
 * a-long-chat-opens-at-its-newest.test.ts — a chat of any length opens at its newest messages, the earlier ones come a
 * page at a time, and a chat of up to 1,000 messages is still one request. The reads are EXECUTED.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CHAT_PAGE, fetchMessages, fetchMessagesMasked, withEarlier, withFreshPage, type ChatMessageRow } from './chat';

const at = (i: number) => new Date(Date.UTC(2027, 0, 1) + i * 1000).toISOString();
const chat = (n: number) => Array.from({ length: n }, (_, i) => ({ message_id: `m${i}`, created_at: at(i), body: `line ${i}` }) as unknown as ChatMessageRow);

/** At most 1,000 rows an answer, whatever was asked for. */
function server(all: ChatMessageRow[]) {
  const asked: string[] = [];
  const query = (what: string) => {
    let up = false;
    let rows = all;
    let max = 1000;
    const q: Record<string, unknown> = {
      select: () => q,
      eq: () => q,
      lte: (_: string, v: string) => ((rows = rows.filter((m) => m.created_at <= v)), q),
      order: (_: string, o: { ascending: boolean }) => ((up = o.ascending), q),
      limit: (n: number) => ((max = Math.min(n, 1000)), q),
      then: (ok: (v: unknown) => unknown) => {
        asked.push(what);
        return Promise.resolve({ data: (up ? rows : [...rows].reverse()).slice(0, max), error: null }).then(ok);
      },
    };
    return q;
  };
  return { db: { from: query, rpc: query } as unknown as SupabaseClient, asked };
}
const ids = (rows: ChatMessageRow[]) => rows.map((m) => m.message_id);

for (const [name, read] of [['the chat', fetchMessages], ['the chat with hidden amounts', fetchMessagesMasked]] as const) {
  test(`${name}: up to 1,000 messages are one request, oldest first`, async () => {
    for (const n of [0, 1, 300, 1000]) {
      const s = server(chat(n));
      assert.deepEqual(ids(await read(s.db, 't')), ids(chat(n)));
      assert.equal(s.asked.length, 1);
    }
  });

  test(`${name}: 2,500 messages open at the newest, and the earlier pages bring every one of them once`, async () => {
    const all = chat(2500);
    const s = server(all);
    let shown = await read(s.db, 't');
    assert.equal(shown.at(-1)!.message_id, 'm2499', 'the newest is there');
    assert.equal(shown.length, CHAT_PAGE);
    for (let pages = 0; pages < 5; pages += 1) {
      const page = await read(s.db, 't', shown[0]!.created_at);
      shown = withEarlier(page, shown);
      if (page.length < CHAT_PAGE) break;
    }
    assert.deepEqual(ids(shown), ids(all));
  });
}

test('messages of one moment on both sides of a page are not lost', async () => {
  const all = chat(1005).map((m, i) => (i >= 2 && i <= 8 ? { ...m, created_at: at(2) } : m));
  const s = server(all);
  const shown = await fetchMessages(s.db, 't');
  assert.deepEqual(ids(withEarlier(await fetchMessages(s.db, 't', shown[0]!.created_at), shown)).sort(), ids(all).sort());
});

test('a fresh read keeps the earlier messages that were opened, and drops a message that went', () => {
  const all = chat(1500);
  const next = (n: string, i: number) => ({ message_id: n, created_at: at(i) }) as unknown as ChatMessageRow;
  assert.deepEqual(ids(withFreshPage(all, [...all.slice(501), next('new', 1500)])), [...ids(all), 'new']);
  const one = [...all.slice(501).filter((m) => m.message_id !== 'm900'), next('new', 1500), next('n2', 1501)];
  assert.equal(one.length, CHAT_PAGE);
  assert.ok(!ids(withFreshPage(all, one)).includes('m900'));
  assert.deepEqual(ids(withFreshPage(chat(10), chat(9))), ids(chat(9)), 'a short chat is the read itself, as before');
});

test('the stream: the door is drawn only when a page came full, and the earlier ones are not news', () => {
  const src = readFileSync(join(process.cwd(), 'app/_components/chat-message-stream.tsx'), 'utf8');
  assert.match(src, /initialMessages\.length >= CHAT_PAGE \? 'more' : 'none'/);
  assert.match(src, /setEarlier\(page\.length >= CHAT_PAGE \? 'more' : 'none'\)/);
  const fn = src.slice(src.indexOf('const showEarlier'), src.indexOf('useLayoutEffect(() => {'));
  assert.ok(fn.includes('knownIdsRef.current?.add') && fn.indexOf('knownIdsRef.current?.add') < fn.indexOf('setMessages('));
  assert.doesNotMatch(src, /setMessages\(fresh\)/, 'a fresh read wipes the earlier messages again');
});
