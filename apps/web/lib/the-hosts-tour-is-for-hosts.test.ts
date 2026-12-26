/**
 * 🔦 THE HOSTS' FIRST-RUN TOUR STARTS FOR HOSTS. Its first run says "Your first event is made" and goes on to the hosts'
 * own Love Story, so a helper on somebody else's event does not meet it. Nothing is marked as seen for them: it runs
 * when they make an event of their own. "Show me around" is everyone's. The question is asked only while the tour is
 * unseen, and a read that did not come back starts nothing.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Spotlight } from '@/app/_components/spotlight';
import { hostsAnEvent } from './hosts-an-event';
import { stripComments } from './strip-comments';

// The test runner compiles JSX to `React.createElement`.
(globalThis as unknown as { React: unknown }).React = React;

type Seat = { user_id: string; member_type: string };
/** `event_members` as this person reads it, and how often it was asked. */
function people(seats: Seat[], fails = false) {
  const asked = { times: 0 };
  const chain = (rows: Seat[]): unknown => ({
    select: () => chain(rows),
    eq: (k: keyof Seat, v: string) => chain(rows.filter((r) => r[k] === v)),
    limit: async (n: number) => ((asked.times += 1), fails ? { data: null, error: { message: 'no' } } : { data: rows.slice(0, n), error: null }),
  });
  return { asked, db: { from: () => chain(seats) } as unknown as SupabaseClient };
}
type Mount = { props: { seen: boolean; waits: boolean; replay: boolean } } | null;
const tour = async (seats: Seat[], seenKeys: string[] = [], fails = false) => {
  const { asked, db } = people(seats, fails);
  const el = (await Spotlight({ tourKey: 'host_spotlight_v1', seenKeys, replay: true, mayStart: () => hostsAnEvent(db, 'me') })) as unknown as Mount;
  assert.ok(el, '"Show me around" lost the tour');
  assert.equal(el.props.replay, true);
  return { starts: !el.props.seen && !el.props.waits, seen: el.props.seen, asked: asked.times };
};
const HOST = { user_id: 'me', member_type: 'couple' };
const HELPER = { user_id: 'me', member_type: 'coordinator' };
const OTHER = { user_id: 'them', member_type: 'couple' };

test('a host meets it', async () => {
  assert.deepEqual(await tour([HOST]), { starts: true, seen: false, asked: 1 });
});

test('a helper does not, and it is not marked as seen', async () => {
  assert.deepEqual(await tour([HELPER, OTHER]), { starts: false, seen: false, asked: 1 });
});

test('a helper who also hosts an event meets it', async () => {
  assert.deepEqual(await tour([HELPER, HOST]), { starts: true, seen: false, asked: 1 });
});

test('once seen it does not start again, and nobody is asked', async () => {
  assert.deepEqual(await tour([HOST], ['host_spotlight_v1']), { starts: false, seen: true, asked: 0 });
});

test('a read that did not come back starts nothing', async () => {
  assert.deepEqual(await tour([HOST], [], true), { starts: false, seen: false, asked: 1 });
});

test('the layout asks it, and the mount holds the first run on it alone', () => {
  const code = (f: string) => stripComments(readFileSync(join(process.cwd(), f), 'utf8'));
  assert.match(code('app/dashboard/layout.tsx'), /tourKey="host_spotlight_v1".*mayStart=\{\(\) => hostsAnEvent\(supabase, user\.id\)\}/);
  const mount = code('app/_components/spotlight-mount.tsx');
  assert.match(mount, /else if \(!seen && !waits && /);
  assert.equal(mount.match(/\bwaits\b/g)?.length, 4, 'waits is read somewhere else in the mount: "Show me around" must not ask it');
});

test('"Show me around" on My events, Memories and People plays that page’s own tour, first tour seen or not', () => {
  for (const [file, key] of [
    ['app/(hub)/dashboard/page.tsx', 'customer_account_bar_v2'],
    ['app/dashboard/(account)/library/_components/memories-segment.tsx', 'customer_library_v1'],
    ['app/dashboard/(account)/people/_components/people-segment.tsx', 'customer_people_v3'],
  ] as const) {
    const page = readFileSync(join(process.cwd(), file), 'utf8');
    assert.match(page, new RegExp(`<Spotlight tourKey="${key}" after="host_spotlight_v1" replay="page" />`), `${file}: the tile has nothing to play there`);
  }
  const door = readFileSync(join(process.cwd(), 'app/_components/spotlight.tsx'), 'utf8');
  assert.match(door, /if \(early && replay !== 'page'\) return null;/);
  assert.match(door, /const waits = early \|\|/, 'a page’s tour starts on its own before its turn');
});
