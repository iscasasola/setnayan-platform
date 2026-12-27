/**
 * guests-read-is-honest.test.ts — the couple's half of "reads are honest".
 *
 * ── The defect ─────────────────────────────────────────────────────────────
 * `fetchGuestsByEvent` carries a five-pass hotfix header ending in the rule
 * "empty page > error page": any refused read — RLS denial, auth expiry, a
 * statement timeout on the wide 40-column select, schema drift — is logged and
 * turned into `[]`. That much is right; crashing a couple's dashboard is worse.
 *
 * It stopped one step short. The page then STATES the absence:
 *
 *   masthead ......... "0 guests"
 *   roster ........... "No guests yet. Start by adding the couple's first invite."
 *   confirmations .... "0 of 0 responded · 0%"
 *
 * to a couple with 180 names and 120 replies, three weeks out — in output
 * BYTE-IDENTICAL to a genuinely new event, so they cannot tell which they are
 * looking at. The supplier's side of this was closed on 2026-08-18
 * (vendor-dashboard/reads-are-honest.test.ts); this is the couple's side, and
 * it follows the same three rules.
 *
 * 🔑 A LOG LINE NEVER CHANGED A PIXEL. The error was already bound and already
 * sent to Sentry. Rule 2 of the precedent is the one that bites: the
 * measurement has to reach the RENDER, or nothing the person sees improves.
 *
 * 🛡 Behaviour is tested against a stubbed client (not just the source), and
 * every source assertion is mutation-checked by occurrence count.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchGuestsByEventMeasured, fetchGuestsByEvent } from '@/lib/guests';
import { stripComments } from '@/lib/strip-comments';

/** Minimal thenable query builder — every chained filter returns itself. */
function stubClient(result: { data: unknown; error: unknown }): SupabaseClient {
  const builder: Record<string, unknown> = {};
  for (const m of ['from', 'select', 'eq', 'neq', 'is', 'order', 'not', 'in', 'limit', 'range']) {
    builder[m] = () => builder;
  }
  builder.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve({ ...result, count: Array.isArray(result.data) ? result.data.length : null }).then(resolve);
  return builder as unknown as SupabaseClient;
}

const ROW = {
  guest_id: 'g1',
  first_name: 'Ana',
  last_name: 'Reyes',
  role: 'guest',
  rsvp_status: 'attending',
};

test('a REFUSED read reports measured:false — not an empty guest list', async () => {
  const refused = stubClient({
    data: null,
    // The shape PostgREST returns for a phantom column / stale enum: it
    // RESOLVES with an error rather than throwing, which is the whole reason
    // this defect is invisible.
    error: { message: 'column guests.nope does not exist', code: '42703' },
  });
  const got = await fetchGuestsByEventMeasured(refused, 'e1');
  assert.equal(got.measured, false, 'a refusal must be reported, not swallowed');
  assert.deepEqual(got.rows, [], 'rows are unknown, and unknown renders as none');
});

test('a SUCCESSFUL empty read reports measured:true — genuinely no guests', async () => {
  const empty = stubClient({ data: [], error: null });
  const got = await fetchGuestsByEventMeasured(empty, 'e1');
  assert.equal(got.measured, true, 'a real empty list is a fact, and may be stated');
  assert.deepEqual(got.rows, []);
});

test('the two cases are DISTINGUISHABLE — which is the entire point', async () => {
  const refused = await fetchGuestsByEventMeasured(
    stubClient({ data: null, error: { message: 'permission denied', code: '42501' } }),
    'e1',
  );
  const genuine = await fetchGuestsByEventMeasured(stubClient({ data: [], error: null }), 'e1');
  assert.deepEqual(refused.rows, genuine.rows, 'the rows really are identical…');
  assert.notEqual(refused.measured, genuine.measured, '…so the flag is the only thing that can tell them apart');
});

test('rows still arrive, and the couple is still marked attending', async () => {
  const ok = stubClient({ data: [{ ...ROW, role: 'bride', rsvp_status: 'pending' }], error: null });
  const got = await fetchGuestsByEventMeasured(ok, 'e1');
  assert.equal(got.measured, true);
  assert.equal(got.rows.length, 1);
  assert.equal(got.rows[0]!.rsvp_status, 'attending', 'coupleAttending still applies');
});

test('the array-only wrapper is the SAME query, not a second one', async () => {
  // If the wrapper ever grows its own copy of the select, the two drift and
  // only one of them gets fixed next time.
  const ok = stubClient({ data: [ROW], error: null });
  const viaWrapper = await fetchGuestsByEvent(ok, 'e1');
  const viaMeasured = await fetchGuestsByEventMeasured(stubClient({ data: [ROW], error: null }), 'e1');
  assert.deepEqual(viaWrapper, viaMeasured.rows);
  const src = stripComments(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'guests.ts'), 'utf8'),
  );
  // NOT "one select in the file" — `fetchGuestById` legitimately runs its own
  // single-row query. What must hold is that the WRAPPER delegates instead of
  // carrying a second copy of the LIST query, which is how two versions of one
  // read start drifting and only one of them gets fixed.
  const wrapper = src.slice(src.indexOf('export async function fetchGuestsByEvent('));
  const body = wrapper.slice(0, wrapper.indexOf('\n}') + 2);
  assert.match(body, /fetchGuestsByEventMeasured\(/, 'the wrapper must delegate');
  assert.doesNotMatch(body, /\.select\(GUEST_FIELDS\)/, 'and must not re-run the list query');
});

// ── the render layer — precedent rule 2: the flag must reach the screen ────

const PAGE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'app/dashboard/[eventId]/guests/page.tsx',
);
// Comments stripped: this file now carries notes naming the very strings the
// defect used to render, so a raw-source guard would read the explanation of
// the fix as the bug itself.
const page = () => stripComments(readFileSync(PAGE, 'utf8'));
// ⤷ Maker PR 4f (2026-10-07): the meter, the counts line and the head moved
// into ONE client screen (`guests-screen.tsx`). The guard reads the screen
// where the figures are drawn AND asserts the page hands it the measurement —
// a correctly gated screen that nobody hands `measured` would still print zeros.
const SCREEN = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'app/dashboard/[eventId]/guests/_components/guests-screen.tsx',
);
const screen = () => stripComments(readFileSync(SCREEN, 'utf8'));

test('the guests page asks whether the read happened', () => {
  const src = page();
  assert.match(src, /fetchGuestsByEventMeasured\(/, 'must take the measurement');
  assert.doesNotMatch(
    src,
    /fetchGuestsByEvent\(supabase/,
    'the array-only wrapper cannot tell this page whether its empty list is real',
  );
});

test('every claim on the page is gated on that measurement', () => {
  const src = page();
  // 1 · the zero-state sentence AND the summary bar — anchored to each
  //     component separately. A file-level match cannot say WHICH one still
  //     knows: the flag is passed twice, so sabotaging one left the other and
  //     a bare /measured=\{guestsMeasured\}/ stayed green (measured, 2 -> 1).
  const propOf = (tag: string) => {
    const at = src.indexOf('<' + tag);
    assert.notEqual(at, -1, tag + ' must still be rendered');
    return src.slice(at, src.indexOf('/>', at));
  };
  assert.match(propOf('EmptyState'), /measured=\{guestsMeasured\}/, 'the zero-state must know');
  assert.match(propOf('GuestsScreen'), /measured=\{guestsMeasured\}/, 'the Guests screen must know');
  assert.match(src, /We couldn&rsquo;t load your guest list/, 'and must say so');
  // 2 · the headcount (precedent rule 3)
  assert.match(
    src,
    /guestsMeasured \? \(\s*<>\s*<span className="font-mono">\{formatCount\(stats\.total\)\}/,
    'the masthead headcount must be gated',
  );
  // 3 · the counts line, the replied meter and the List segment's number are
  //     drawn only when the read was measured.
  const scr = screen();
  // (🎠 2026-10-27: the counts line + meter became the summary carousel — the ring, the counts, the +1s — and it sits
  //  behind the SAME gate.)
  // (📐 F, 12 Dec 2026: the same headline also stands over the March — "Shown as March ✕" — so the gate names the Plan
  //  alone; `measured` still comes first.)
  assert.match(scr, /\{measured(?: && !makerView| && gview !== 'seats')? \? \(\s*<>\s*<div className=\{`\$\{styles\.summary\}/, 'the summary carousel (counts, ring) is drawn on a refused read');
  // (🎚 2026-10-30: the Guests segment and its number are gone — the ONE top row carries ✓ ✕ ? instead, behind the gate.)
  // (👥 2026-11-20, Guests redesign: the List's counts left the top row for the summary IN WORDS — "34 guests · 32
  //  coming · 0 can't come · 2 no reply" — drawn INSIDE the same measured gate; the Map keeps its ✓ ✕ ? doors, gated.)
  assert.match(scr, /doors=\{\s*measured && gview === 'map'\s*\?/, 'the top row prints reply counts nobody measured');
  // (📐 F: the "Shown as March ✕" chip — words only, no number — sits first inside the same gate, before the summary.)
  assert.match(scr, /\{measured(?: && !makerView| && gview !== 'seats')? \? \(\s*<>\s*<div className=\{`\$\{styles\.summary\}[^>]*>\s*(?:\{\s*\}\s*)*(?:\{gview === 'march' \? \(\s*<p [^>]*data-guests-shown-as="march">[\s\S]{0,600}?<\/p>\s*\) : null\}\s*)?\{summary\}/, 'the worded summary is drawn outside the measured gate');
  assert.doesNotMatch(scr, /gs-seg-guests/, 'a second, ungated guest count is back on a segment');
  // 4 · a refused read shows the page's "couldn't load" state, never sections.
  assert.match(src, /!guestsMeasured \|\| rosterAll\.length === 0 \?/, 'a refused read is not routed to the honest empty state');
  assert.doesNotMatch(scr, /hidden lg:|lg:hidden/, 'a gated figure is hidden at one width');
});

test('the phone draws no second head that could state an unmeasured figure', () => {
  // ⤷ 2026-09-30 (Fix E): the phone-only head was DELETED, not hidden — the
  // gated summary bar is the phone's head too. A second head coming back is a
  // second place a refused read could print a zero.
  const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'app/dashboard/[eventId]/guests/_components');
  assert.ok(!existsSync(join(dir, 'mobile-guest-carousel.tsx')), 'the phone-only head is back');
});
