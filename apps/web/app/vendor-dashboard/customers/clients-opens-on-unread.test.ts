/**
 * 🔒 CLIENTS OPENS ON UNREAD (five tabs, owner 1 Dec 2026 — drawing `supplier_five_tabs_2026-12-01` clients-read;
 * brief SUPPLIER_DASHBOARD_SIMPLER_BRIEF §4.2).
 *
 * Every client with a message waiting sits in ONE "Unread" group at the top of Clients, newest message first, with the
 * unread dot and a one-line preview. Once read, the client drops back under its date. No unread, no group. The rule is
 * the nav badge's (`count_unread_message_threads()`), and the Clients tab's number is the group's row count — one count.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { clientsUnreadOf, clientsUnreadCount, previewWords, type UnreadMessageRow } from './clients-unread';

(globalThis as { React?: typeof React }).React = React;
const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = stripComments(readFileSync(join(HERE, 'page.tsx'), 'utf8'));
const SERVER = stripComments(readFileSync(join(HERE, 'clients-unread.server.ts'), 'utf8'));
const ME = 'me';
const msg = (thread_id: string, sender_user_id: string | null, created_at: string, body = 'Hi'): UnreadMessageRow => ({
  thread_id,
  sender_user_id,
  body,
  created_at,
});

test('1 · the rule is the nav badge’s: someone else’s message newer than my read marker (RLS keeps out a private line not for me)', () => {
  const u = clientsUnreadOf(
    ME,
    [
      { thread_id: 'read', last_read_at: '2026-12-01T10:00:00Z' },
      { thread_id: 'new', last_read_at: '2026-12-01T09:00:00Z' },
    ],
    [
      msg('read', 'c1', '2026-12-01T09:30:00Z'),
      msg('new', 'c2', '2026-12-01T09:30:00Z', 'Is 19 Dec\n  still open?'),
      msg('never', 'c3', '2026-11-30T08:00:00Z'),
      msg('mine', ME, '2026-12-01T11:00:00Z'),
      msg('system', null, '2026-12-01T11:00:00Z'),
    ],
  );
  assert.equal(u.measured, true);
  assert.deepEqual([...u.threads.keys()].sort(), ['never', 'new'], 'a read chat, my own line or a system line counts');
  assert.equal(u.threads.get('new')!.preview, 'Is 19 Dec still open?', 'the preview is not one line');
});

test('2 · a chat whose newest message from them is read stays read, even after an older unread one', () => {
  const u = clientsUnreadOf(ME, [{ thread_id: 't', last_read_at: '2026-12-01T10:00:00Z' }], [
    msg('t', 'c', '2026-12-01T09:00:00Z'),
    msg('t', 'c', '2026-12-01T09:59:00Z'),
  ]);
  assert.equal(u.threads.size, 0, 'once read, the client did not drop back to its date');
});

test('3 · the ONE number is the group’s rows; a refused read is null, never 0', () => {
  const u = clientsUnreadOf(ME, [], [msg('a', 'c', '2026-12-01T09:00:00Z'), msg('b', 'c', '2026-12-01T08:00:00Z'), msg('a', 'c', '2026-12-01T07:00:00Z')]);
  assert.equal(clientsUnreadCount(u), 2, 'two messages in one chat counted twice');
  assert.equal(clientsUnreadCount({ measured: false, threads: new Map() }), null);
  assert.equal(previewWords('   '), null);
  // The server read refuses honestly and reads the same tables the RPC reads.
  assert.match(SERVER, /\.from\('chat_thread_reads'\)/);
  assert.match(SERVER, /readNewestLineFromOthers\(supabase, userId, ids\)/);
  assert.match(SERVER, /measured: false/);
});

test('3b · a NEW INQUIRY with no message yet is unread until opened — and the cell still equals the group’s rows', () => {
  const t = (thread_id: string, extra: Partial<{ inquiry_status: string; vendor_first_reply_at: string | null; event_id: string | null }> = {}) => ({
    thread_id,
    event_id: `ev-${thread_id}`,
    inquiry_status: 'pending',
    vendor_first_reply_at: null,
    created_at: '2026-12-01T08:00:00Z',
    ...extra,
  });
  const inquiries = {
    threads: [
      t('fresh'), // pending, no message, never opened → unread
      t('opened'), // opened once → read
      t('answered', { vendor_first_reply_at: '2026-12-01T09:00:00Z' }),
      t('booked'), // its event already booked with this shop
      t('accepted', { inquiry_status: 'accepted' }),
      t('talks'), // also has a message from them → one row, the message's
    ],
    bookedEventIds: new Set(['ev-booked']),
  };
  const u = clientsUnreadOf(ME, [{ thread_id: 'opened', last_read_at: '2026-12-01T08:30:00Z' }], [msg('talks', 'c', '2026-12-01T10:00:00Z', 'Hello')], inquiries);
  assert.deepEqual([...u.threads.keys()].sort(), ['fresh', 'talks'], 'a pending inquiry is missing from Unread, or a handled one stays');
  assert.equal(u.threads.get('fresh')!.preview, null);
  assert.equal(u.threads.get('talks')!.preview, 'Hello');
  assert.equal(clientsUnreadCount(u), 2, 'the cell is not the group’s rows with a pending inquiry in it');
  // The server read asks the badge's own "booked" and hands the shop's threads to the rule.
  assert.match(SERVER, /\.rpc\('current_vendor_booked_event_ids'\)/);
  assert.match(SERVER, /export async function readClientsUnreadForShop\(/);
  assert.match(PAGE, /readClientsUnread\(supabase, user\.id, threads\)/);
});

test('4 · the group draws newest first, the dot and the preview — nothing when nobody waits', async () => {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ClientsUnreadRows } = await import('./_components/clients-unread-rows');
  assert.equal(renderToStaticMarkup(React.createElement(ClientsUnreadRows, { rows: [] })), '', 'an empty Unread group is drawn');
  const html = renderToStaticMarkup(
    React.createElement(ClientsUnreadRows, {
      rows: [
        { threadId: 't1', href: '/a', name: 'Ana & Ben', date: '2026-12-19', line: 'Wedding · Bouquet', status: 'asked', preview: 'Still open?' },
        { threadId: 't2', href: '/b', name: 'Cy', date: null, line: '', status: null, preview: null },
      ],
    }),
  );
  assert.match(html, /data-clients-unread="2"/);
  assert.match(html, />Unread</);
  assert.match(html, /data-clients-unread-preview="">Still open\?/);
  assert.match(html, /data-client-unread-dot=""/, 'a row with no status lost its dot');
  // The page: newest first, the group only on the plain list, and its clients left out of the date groups below.
  assert.match(PAGE, /\.sort\(\(a, b\) => b\[1\]\.at\.localeCompare\(a\[1\]\.at\)\)/, 'the Unread group is not newest first');
  assert.match(PAGE, /<ClientsUnreadRows rows=\{unreadClientRows\} \/>/);
  assert.match(PAGE, /unreadEventIds/, 'an unread client is drawn twice — in Unread and under its date');
});
