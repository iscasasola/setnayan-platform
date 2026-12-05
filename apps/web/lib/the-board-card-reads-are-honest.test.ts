/**
 * the-board-card-reads-are-honest.test.ts
 *
 * ⚖ Owner-approved 2026-09-24 (collection template): the private strip on each
 * Planning card says what needs you — and **unknown ≠ zero**. The reads that
 * feed it used to turn a refused query into zeros in two places: the helpers
 * (`data ?? []` after an unread `error`, a `catch {}` that kept the zero-seeded
 * map) and the launcher (`.catch(() => new Map())`). A card then said nothing
 * needed you, off a read that never completed — this codebase's signature
 * defect (`apps/web/app/vendor-dashboard/reads-are-honest.test.ts`).
 *
 * Executed against a fake client whose queries RESOLVE with `{ error }` — the
 * way supabase actually fails — because a `.catch()` never sees that shape.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readChecklistItems } from './checklist';
import {
  fetchEventDecisionCounts,
  fetchEventUnreadCounts,
  readEventDecisionCounts,
  readEventUnreadCounts,
} from './event-decisions';
import { stripComments } from './strip-comments';

type Result = { data: unknown; error: unknown };

/** A chainable query that resolves to `result` whatever is chained on it. */
function query(result: Result) {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'in', 'order', 'is', 'not']) q[m] = () => q;
  q.then = (ok: (r: Result) => unknown, bad?: (e: unknown) => unknown) =>
    Promise.resolve(result).then(ok, bad);
  return q;
}

function client(tables: Record<string, Result>, rpc: Result = { data: [], error: null }) {
  return {
    from: (t: string) => query(tables[t] ?? { data: [], error: null }),
    rpc: () => Promise.resolve(rpc),
  } as never;
}

const REFUSED = { data: null, error: { code: '42501', message: 'permission denied' } };

test('checklist: a refused read is null — an empty checklist is []', async () => {
  assert.equal(await readChecklistItems(client({ event_checklist_items: REFUSED }), 'e1'), null);
  assert.deepEqual(
    await readChecklistItems(client({ event_checklist_items: { data: [], error: null } }), 'e1'),
    [],
  );
  // (The page-rendering `fetchChecklistItems` wrapper that turned a refusal into `[]` is gone: the Checklist merged into
  // Planning Stage on 2026-11-01 and every caller reads through the one list — `the-plan-is-one-list.test.ts`.)
});

test('decisions: EITHER refused query makes the whole answer unknown', async () => {
  const ok = { data: [{ event_id: 'e1' }], error: null };
  assert.equal(await readEventDecisionCounts(client({ orders: REFUSED, vendor_proposals: ok }), ['e1']), null);
  assert.equal(await readEventDecisionCounts(client({ orders: ok, vendor_proposals: REFUSED }), ['e1']), null);
  const both = await readEventDecisionCounts(client({ orders: ok, vendor_proposals: ok }), ['e1', 'e2']);
  assert.deepEqual(both && Object.fromEntries(both), {
    e1: { pay: 1, approve: 1 },
    e2: { pay: 0, approve: 0 },
  });
  // The wrapper still degrades for its other caller, and still counts what DID read.
  const wrapped = await fetchEventDecisionCounts(client({ orders: REFUSED, vendor_proposals: ok }), ['e1']);
  assert.deepEqual(Object.fromEntries(wrapped), { e1: { pay: 0, approve: 1 } });
});

test('unread: a refused RPC is null, never an empty map', async () => {
  assert.equal(await readEventUnreadCounts(client({}, REFUSED)), null);
  const ok = await readEventUnreadCounts(client({}, { data: [{ event_id: 'e1', unread_count: 2 }], error: null }));
  assert.deepEqual(ok && Object.fromEntries(ok), { e1: 2 });
  assert.equal((await fetchEventUnreadCounts(client({}, REFUSED))).size, 0);
});

test('the board reads the honest ones, and turns null into "couldn’t load" on the card', () => {
  // ⚖ RE-AIMED 2 Dec 2026 (simpler My Home). The board's cards, their progress ring and their decision strip are
  // retired (map card: one number, "N need you"). The rule kept for the Yours list: unknown ≠ zero. Home does not
  // re-count what needs you with a zero-seeding read; until the event's own Today count has a shared reader, the row's
  // figure is NOT MEASURED and travels as null, which the row does not draw (never a 0).
  const here = dirname(fileURLToPath(import.meta.url));
  const src = stripComments(readFileSync(join(here, '../app/(hub)/dashboard/page.tsx'), 'utf8'));
  assert.doesNotMatch(
    src,
    /fetchEventDecisionCounts|fetchEventUnreadCounts|fetchChecklistItems/,
    'Home went back to a read that turns a refusal into zeros',
  );
  assert.match(src, /needYou: (null|[a-zA-Z]+\.get\(e\.event_id\) \?\? null),/, 'a Yours row’s "need you" is no longer null-when-unread');
  assert.doesNotMatch(src, /needYou: 0\b|needYou: [^,\n]*\?\? 0\b/, 'a Yours row says nothing needs you off a read that never completed');
});
