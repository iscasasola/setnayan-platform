/**
 * 🔔 A WAY TO GIVE CHANGES; THE EVENT'S OTHER HOSTS HEAR IT (1 Jan 2027).
 *
 * Run (from apps/web): npx tsx --test lib/the-hosts-hear-of-a-changed-way-to-give.test.ts
 */
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { egiftChangedBody, egiftStampLine } from './egift-changed';
import { stripComments } from './strip-comments';

type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
let sent: Row[] = [];
let down: string[] = [];
const db = {
  from(table: string) {
    let rows = tables[table] ?? [];
    let single = false;
    let patch: Row | null = null;
    const q: Row = {};
    for (const m of ['select', 'limit', 'order']) q[m] = () => q;
    q.update = (v: Row) => ((patch = v), q);
    q.eq = (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q);
    q.in = (k: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[k]))), q);
    q.gte = (k: string, v: string) => ((rows = rows.filter((r) => String(r[k]) >= v)), q);
    q.maybeSingle = () => ((single = true), q);
    q.then = (ok: (v: unknown) => unknown) => {
      if (down.includes(table)) return Promise.resolve({ data: null, error: { message: 'down' } }).then(ok);
      if (patch) for (const r of rows) Object.assign(r, patch);
      return Promise.resolve({ data: single ? (rows[0] ?? null) : rows, error: null }).then(ok);
    };
    return q;
  },
};
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('/supabase/admin')) return { createAdminClient: () => db };
    if (request.endsWith('/notification-emit'))
      return {
        emitNotification: async (n: Row) => {
          sent.push(n);
          (tables.notifications ??= []).push({ notification_id: `n${sent.length}`, user_id: n.userId, event_id: n.eventId, type: n.type, title: n.title, body: n.body, related_url: n.relatedUrl, read_at: null, created_at: new Date().toISOString() });
        },
      };
    return load.call(this, request, ...rest);
  };
}
const { readEgiftStampLines, tellHostsOfWaysToGive } = require('./egift-changed.server') as typeof import('./egift-changed.server');

const now = () => new Date().toISOString();
const stamp = (by: string, at = now()) => (tables.event_egift_method_stamps = [{ egift_method_id: 'm', added_by_user_id: 'ana', added_at: '2026-12-01T01:00:00Z', changed_by_user_id: by, changed_at: at }]);
beforeEach(() => {
  sent = [];
  down = [];
  tables = {
    event_members: [
      { event_id: 'e', user_id: 'ana', member_type: 'couple' },
      { event_id: 'e', user_id: 'ben', member_type: 'couple' },
      { event_id: 'e', user_id: 'cora', member_type: 'coordinator' },
      { event_id: 'other', user_id: 'dan', member_type: 'couple' },
    ],
    users: [
      { user_id: 'ana', display_name: 'Ana Reyes' },
      { user_id: 'cora', display_name: null, first_name: 'Cora', last_name: 'Lim' },
    ],
  };
});

test('the words name the person, and never an account', () => {
  assert.equal(egiftChangedBody('changed', 'Cora Lim'), 'Cora Lim changed where guests can send gifts. Please check it.');
  assert.equal(egiftChangedBody('removed', null), 'Someone removed a way to send gifts.');
});

test('a coordinator’s change reaches both hosts; a host’s own reaches the other; in the app only', async () => {
  stamp('cora');
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'cora', methodId: 'm' });
  assert.deepEqual(sent.map((n) => n.userId), ['ana', 'ben']);
  for (const n of sent) {
    assert.equal(n.title, 'Your e-gift accounts changed');
    assert.equal(n.body, 'Cora Lim changed where guests can send gifts. Please check it.');
    assert.deepEqual([n.inAppOnly, n.silent], [true, true]);
    assert.match(String(n.relatedUrl), /^\/dashboard\/e\/pabuya\?changed_by=/);
    assert.ok(!String(n.relatedUrl).includes('cora'), 'the link names nobody');
  }
  sent = [];
  tables.notifications = [];
  stamp('ana');
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'ana', methodId: 'm' });
  assert.deepEqual(sent.map((n) => n.userId), ['ben']);
});

test('the same values saved again tell nobody; an unread stamp still tells', async () => {
  stamp('ana', '2026-12-02T01:00:00Z');
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'cora', methodId: 'm' });
  assert.equal(sent.length, 0);
  down = ['event_egift_method_stamps'];
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'cora', methodId: 'm' });
  assert.equal(sent.length, 2);
});

test('one person’s saves within the half hour are one notice, unread again, and a removal stays said', async () => {
  stamp('cora');
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'cora', methodId: 'm' });
  tables.notifications!.forEach((n) => (n.read_at = now()));
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'cora', methodId: 'm', removed: true });
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'cora', methodId: 'm' });
  assert.equal(tables.notifications!.length, 2, 'one for each host');
  for (const n of tables.notifications!) {
    assert.equal(n.read_at, null);
    assert.equal(n.body, 'Cora Lim changed and removed ways to send gifts. Please check them.');
  }
  stamp('ana');
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'ana', methodId: 'm' });
  assert.equal(tables.notifications!.length, 3, 'another person’s change is its own notice');
  tables.notifications!.forEach((n) => (n.created_at = '2026-12-01T00:00:00Z'));
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'ana', methodId: 'm' });
  assert.equal(tables.notifications!.length, 4, 'after the half hour it is a new one');
});

test('nothing breaks the save: a failed read is no throw', async () => {
  down = ['event_members', 'users', 'notifications', 'event_egift_method_stamps'];
  await tellHostsOfWaysToGive({ eventId: 'e', by: 'cora', methodId: 'm' });
  assert.equal(sent.length, 0);
  assert.deepEqual(await readEgiftStampLines(['m']), {});
});

test('the line under a method: who and when; an addition nobody changed says Added', async () => {
  stamp('cora', '2027-01-01T01:05:00Z');
  const lines = await readEgiftStampLines(['m']);
  assert.match(lines.m!, /^Changed by Cora Lim · Fri, .*Jan.* 9:05/);
  assert.match(egiftStampLine({ added_by_user_id: 'x', added_at: '2027-01-01T01:05:00Z', changed_by_user_id: null, changed_at: null }, () => null)!, /^Added · /);
  assert.equal(egiftStampLine(null, () => null), null);
});

test('every save that lands says it after the answer; the order says nothing', () => {
  const src = stripComments(readFileSync(join(__dirname, '../app/dashboard/[eventId]/pabuya/actions.ts'), 'utf8'));
  const part = (from: string, to: string) => src.slice(src.indexOf(`export async function ${from}(`), src.indexOf(`export async function ${to}(`));
  const calls = (s: string) => (s.match(/after\(\(\) => tellHostsOfWaysToGive\(/g) ?? []).length;
  assert.deepEqual([calls(part('saveEgiftMethod', 'deleteEgiftMethod')), calls(part('deleteEgiftMethod', 'setEgiftMethodEnabled')), calls(part('setEgiftMethodEnabled', 'moveEgiftMethod')), calls(part('moveEgiftMethod', 'savePabuyaMessage'))], [2, 1, 1, 0]);
  const removal = part('deleteEgiftMethod', 'setEgiftMethodEnabled');
  assert.ok(removal.indexOf('removed.length === 0') < removal.indexOf('tellHostsOfWaysToGive('), 'only after the row is really gone');
});
