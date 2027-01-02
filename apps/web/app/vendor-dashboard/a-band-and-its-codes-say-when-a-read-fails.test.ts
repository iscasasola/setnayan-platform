/**
 * A list that could not be read is never an empty one (walk round 17, 2 Jan 2027): the band's song desk, a booked
 * code's form and scan page, the fit page and the contracts list each said "none yet" over a refused read.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from '@/lib/strip-comments';
import { fetchVendorContracts, readVendorContracts } from '@/lib/contracts';

const src = (p: string) => stripComments(readFileSync(resolve(import.meta.dirname, '..', p), 'utf8')).replace(/\s+/g, ' ');
const LIVE = 'vendor-dashboard/on-the-day/live/[eventId]/_components/song-desk';

/** A database that answers one thing to every read. */
const answers = (r: { data: unknown; error: unknown }) => {
  const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(r).then(ok) };
  for (const k of ['from', 'select', 'eq', 'order']) q[k] = () => q;
  return q as unknown as SupabaseClient;
};

test('a refused contracts read is null, and an empty one is an empty list', async () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    assert.equal(await readVendorContracts(answers({ data: null, error: { message: 'refused' } }), 'vp'), null);
    assert.deepEqual(await fetchVendorContracts(answers({ data: null, error: { message: 'refused' } }), 'vp'), []);
  } finally {
    console.error = quiet;
  }
  assert.deepEqual(await readVendorContracts(answers({ data: [], error: null }), 'vp'), []);
  assert.match(src('vendor-dashboard/contracts/surface.tsx'), /read === null \? \( <ReadFailedNote/);
});

test('the guests’ song requests: a refusal is said in place of "Nothing asked yet"', () => {
  const actions = src('vendor-dashboard/on-the-day/actions.ts');
  const body = actions.slice(actions.indexOf('function fetchActSongRequests('), actions.indexOf('function decideActSongRequest('));
  assert.match(body, /if \(!gate\.ok\) return \{ rows: \[\], said: gate\.error \}/);
  assert.match(body, /if \(error \|\| !data\) return \{ rows: \[\], said: '[^']+' \}/);
  assert.match(src(`${LIVE}/song-desk.tsx`), /unread=\{guestRequests\.said\}/);
  assert.match(src(`${LIVE}/requests-inbox.tsx`), /\{unread \? \(.*\) : pending\.length === 0/);
});

test('the sets: unread is said before "Add your first set", and an empty repertoire is not "every song"', () => {
  assert.match(src(`${LIVE}/song-desk.tsx`), /setData\.failed \|\| repertoireRead\.failed \? \( <ReadFailedNote/);
  assert.match(src(`${LIVE}/sets-panel.tsx`), /repertoire\.length === 0 \? '[^']+' : 'Every song you play is already in this set\.'/);
});

test('the two pages a code opens never tell a host with events to make one', () => {
  for (const p of ['vendor/lock/[token]/page.tsx', 'vendor/fit/[ref]/page.tsx']) {
    const s = src(p);
    assert.doesNotMatch(s, /listHostEvents/, p);
    assert.ok(s.indexOf('hostEvents === null') > 0 && s.indexOf('hostEvents === null') < s.indexOf('hostEvents.length === 0'), p);
  }
});

test('a booked code: the date is named by its own event, and an unread contracts list holds the code back', () => {
  assert.doesNotMatch(src('vendor/lock/[token]/page.tsx'), /title="Wedding date"/);
  const form = src('vendor-dashboard/invite/_components/locked-qr-generator.tsx');
  assert.match(form, /!contractsUnread && \(contracts\.length === 0/);
  assert.match(src('vendor-dashboard/invite/actions.ts'), /if \(countError\) fail\('issue'\); if \(\(count \?\? 0\) > 0\) fail\('contract'\)/);
});
