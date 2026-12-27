/**
 * 🧽 "OFF" SAYS WHAT IS LEFT TO EVERYBODY WHO SEES IT (27 Dec 2026). The rows of face selfies may be read by the couple alone.
 * Today the hosts alone are shown the card; drawn for anybody else, a session that reads no row still never makes it "none".
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import React, { type ReactElement } from 'react';

(globalThis as unknown as { React: unknown }).React = React;
const need = createRequire(import.meta.url);
type Answer = { data: unknown; error: unknown; count: number | null };
const answers = (of: (table: string) => Answer) => ({
  from: (table: string) => {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'maybeSingle']) q[m] = () => q;
    q.then = (go: (a: Answer) => unknown) => Promise.resolve(of(table)).then(go);
    return q;
  },
});
let declined = true;
let eventSeen = true;
let left: number | null = 0;
let counted = 0;
/** The viewer: the event is theirs to see, and the rules give them no selfie row — zero, with no error. */
const viewer = answers((t) => (t === 'events' && eventSeen ? { data: { event_id: 'ev', face_tagging_declined_by_couple: declined }, error: null, count: null } : { data: null, error: null, count: 0 }));
const server = answers(() => (counted++, left === null ? { data: null, error: { message: 'refused' }, count: null } : { data: null, error: null, count: left }));
{
  const Mod = need('node:module') as { _load: (request: string, ...rest: unknown[]) => unknown };
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (request.endsWith('lib/supabase/server')) return { createClient: async () => viewer };
    if (request.endsWith('lib/supabase/admin')) return { createAdminClient: () => server };
    if (request.endsWith('lib/event-entitlement-client.server')) return { eventEntitlementClient: async () => server };
    if (request.endsWith('lib/face-tagging-gate')) return { resolveFaceTagging: async () => ({ available: true }) };
    if (request.endsWith('/face-tagging-actions')) return { setCoupleFaceTaggingDeclined: async () => {} };
    if (request.endsWith('/papic-stay-form')) return { PapicStayForm: (p: { children: unknown }) => p.children };
    return load.call(this, request, ...rest);
  };
}
const { FaceTaggingChoice } = need('../app/dashboard/[eventId]/studio/papic/_components/face-tagging-choice') as typeof import('../app/dashboard/[eventId]/studio/papic/_components/face-tagging-choice');
const drawn = async (over: { variant?: 'card' | 'row'; subLine?: string }) => {
  const el = await FaceTaggingChoice({ eventId: 'ev', ...over });
  return el ? renderToStaticMarkup(el as ReactElement).replace(/&#x27;|&rsquo;/g, '’') : '';
};
const PLACES = [{ variant: 'card' as const }, { variant: 'row' as const, subLine: 'each guest’s own answer is on their card' }];

test('a viewer who may read no selfie row still reads that some are left', async () => {
  test.mock.method(console, 'error', () => {});
  for (const place of PLACES) {
    left = 1;
    assert.match(await drawn(place), /Some selfies are still being erased/);
    left = null;
    assert.match(await drawn(place), /couldn’t check whether every selfie is erased/);
    left = 0;
    assert.doesNotMatch(await drawn(place), /data-selfies-left/);
  }
});

test('nothing is counted while it is on, nor for somebody the event is not theirs to see', async () => {
  left = 5;
  counted = 0;
  declined = false;
  for (const place of PLACES) assert.doesNotMatch(await drawn(place), /data-selfies-left/);
  declined = true;
  eventSeen = false;
  for (const place of PLACES) assert.equal(await drawn(place), '');
  assert.equal(counted, 0);
  eventSeen = true;
});

test('the pages that erase have the time they need', () => {
  const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
  for (const p of ['app/admin/layout.tsx', 'app/(hub)/page.tsx', 'app/dashboard/[eventId]/memories/page.tsx']) assert.match(read(p), /^export const maxDuration = 300;$/m, p);
  assert.match(read('lib/face-selfie-erase.ts'), /PRESS_BUDGET_MS = 15_000;[\s\S]*SWEEP_BUDGET_MS = 40_000;/);
});
