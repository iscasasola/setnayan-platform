/**
 * suppliers-opens-fast.test.ts — the Suppliers tab does not make a phone wait
 * for things it is not showing, or for reads that could have run together.
 *
 * Owner, live on maria-and-jose at 375 px (2026-10-05): Suppliers sat on
 * "Opening your suppliers" for ~6 s. Measured on prod the same day:
 *
 *   · SERVER — the page's payload took 1.3–2.2 s (Guests ~0.9 s, Home ~1.0 s).
 *     After its gates it waited on ~25 database trips one after another,
 *     most of which need nothing from each other.
 *   · PHONE — everything the phone was NOT showing was drawn, shipped and
 *     hydrated anyway (342 KB of the page's 365 KB of markup).
 *
 * Re-pointed 2026-12-03 at Find | My list (owner, DECISION_LOG 2026-12-03 "OWNER APPROVED"): the store and its cart
 * are drawn together (side by side from 1024, one at a time on a phone); Builds only when it is opened.
 *
 * Re-pointed 2026-10-08 at the one-screen shell (Find · Build · Booked, one
 * body — corpus `SUPPLIERS_HANDOFF_2026-10-07_fable.md` PR1). The rule is the
 * same one, restated for three bodies:
 *
 *   (1) EXECUTED: the first paint draws ONE body — the one asked for — with
 *       the pinned line and control above it; the other two are not drawn;
 *   (2) a body is drawn in the SAME commit that opens it (so a caller that
 *       scrolls to a row of it finds a laid-out element), then stays mounted
 *       — hidden, never unmounted — so its state survives and nothing is
 *       drawn twice;
 *   (3) the page's independent reads are STARTED together, right after the
 *       gates, and none of them is awaited on its own line any more.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import type { BudgetBuildTab } from '@/lib/budget-build';

(globalThis as unknown as { React: unknown }).React = React;

const DIR = join(process.cwd(), 'app', 'dashboard', '[eventId]', 'vendors');
const code = (...p: string[]) => stripComments(readFileSync(join(DIR, ...p), 'utf8'));

const PROBES = ['find', 'list'] as const;

async function paint(
  initialTab?: BudgetBuildTab,
  tally = { filled: 2, total: 5, knownPhp: 1_056_000, unpriced: 0 },
  extra: { listCount?: number; waitsLine?: string | null } = {},
): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { ServicesTakeover } = await import('./_components/services-takeover');
  return renderToStaticMarkup(
    React.createElement(ServicesTakeover, {
      eventId: 'e1',
      ...(initialTab ? { initialTab } : {}),
      tally,
      ...extra,
      factsSlot: React.createElement('b', { 'data-facts-probe': '' }, 'Fri, Dec 18, 2026'),
      findSlot: React.createElement('i', { 'data-find-probe': '' }),
      listSlot: React.createElement('i', { 'data-list-probe': '' }),
    }),
  );
}

/** Which probes a paint drew. */
const drew = (html: string) => PROBES.filter((p) => new RegExp(`data-${p}-probe=""`).test(html));
/** The pinned row's words and marks. */
const stickOf = (h: string) => h.slice(h.lastIndexOf('<', h.indexOf('data-suppliers-stick=""')), h.indexOf('data-suppliers-body='));

test('(1) the first paint is Find and My list — the store and its cart (D1 puts them side by side) — under the one switch', async () => {
  // Owner 3 Dec 2026 (DECISION_LOG 2026-12-03 "OWNER APPROVED", drawing `suppliers_simplest_2026-12-02` S1 · D1).
  const html = await paint();
  assert.deepEqual(drew(html), ['find', 'list'], 'the first paint is not Find and My list');
  assert.match(html, /data-suppliers-mode="find"/);
  assert.equal((html.match(/data-suppliers-body="/g) ?? []).length, 2, 'more than Find and My list in the first paint');
  // On a phone only the open one shows: the other is hidden below 1024 (`max-lg:hidden`), never unmounted.
  assert.match(html, /data-suppliers-body="list"[^>]*class="max-lg:hidden"/, 'My list shows under Find on a phone');
  // The date · place line is above the pinned row; the pinned row is the ONE switch, Find | My list.
  const top = html.slice(0, html.indexOf('data-suppliers-stick=""'));
  assert.match(top, /data-facts-probe=""/, 'the date · place line is missing above the switch');
  const stick = stickOf(html);
  assert.match(stick, /data-pill-selector="suppliers-switch"/, 'the switch is not the pinned row');
  assert.deepEqual([...stick.matchAll(/data-seg="(\w+)"/g)].map((m) => m[1]), ['find', 'list'], 'the switch is not Find | My list');
  assert.match(stick, /aria-pressed="true"[^>]*data-seg="find"/, 'the switch does not say Find is open');
  assert.doesNotMatch(stick.replace(/<[^>]*>/g, ' '), /vendor|Picks|Shortlist|Book\b/i);
  // The landing rule reaches the paint as CSS, not as escaped text.
  assert.ok(html.includes('[id^="slfold-"]'), 'the landing CSS was escaped on its way out — the selector would match nothing');
  // The Build tab is gone (drawing S11 · S12, 3 Dec 2026): there is no third body and no way-back row.
  assert.doesNotMatch(html, /data-suppliers-body="build"|data-sup-back=|data-sup-where=/, 'a Build body or its way back is drawn again');
});

test('(1) a count of nothing is not drawn — never "0" on the switch, never "Build 0/0"', async () => {
  for (const initialTab of ['shortlist', 'budget'] as const) {
    const html = await paint(initialTab, { filled: 0, total: 0, knownPhp: 0, unpriced: 0 }, { listCount: 0 });
    assert.doesNotMatch(html, /data-list-count=|data-seg-count=|data-sup-row-count-of=/, `${initialTab}: a count of nothing is drawn`);
    const words = stickOf(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    assert.doesNotMatch(words, /\b0 \/ 0\b|\b0 booked\b|\b0\b/, `${initialTab}: a zero is drawn`);
  }
  // A list with people in it says how many, on the switch (S1 · "My list 3").
  assert.match(stickOf(await paint(undefined, undefined, { listCount: 3 })), /data-list-count="">3</);
});

test('(1) a deep link paints ITS body in the first render', async () => {
  // `?tab=build` / `?tab=compare` — the old Build doors (the finished-event summary, the lock door) — land on My
  // list, where the saved builds now are (Sets ▾).
  for (const old of ['build', 'compare'] as const) {
    const html = await paint(old);
    assert.match(html, /data-suppliers-mode="list"/, `?tab=${old} does not land on My list`);
    assert.deepEqual(drew(html), ['find', 'list']);
  }
  // `?tab=budget` — the booked suppliers and their payments — is My list (its Booked row).
  const list = await paint('budget');
  assert.match(list, /data-suppliers-mode="list"/);
  assert.deepEqual(drew(list), ['find', 'list']);
  assert.match(list, /data-suppliers-body="find"[^>]*class="max-lg:hidden"/, 'Find shows over My list on a phone');
  // `?tab=shortlist&open=<tile>` — a checklist deep link — is Find.
  assert.match(await paint('shortlist'), /data-suppliers-mode="find"/);
});

test('(2) both bodies are drawn from the first paint and only hidden below 1024 — a switch never unmounts one', () => {
  const src = code('_components', 'services-takeover.tsx');
  for (const m of ['find', 'list']) {
    assert.match(
      src,
      new RegExp(`<div data-suppliers-body="${m}" className=\\{mode === '${m}' \\? '' : 'max-lg:hidden'\\}>`),
      `the ${m} body is gated or unmounted instead of hidden`,
    );
  }
  assert.doesNotMatch(src, /data-suppliers-body="build"/, 'a Build body is drawn again');
  // Opening commits NOW: a caller that scrolls to a row of the body it just asked for finds it on screen.
  const goTo = src.slice(src.indexOf('const goToSection'), src.indexOf('}, []);', src.indexOf('const goToSection')));
  assert.match(goTo, /flushSync\(\(\) => \{\s*setMode\(nextMode\);/);
});

test('(3) the page starts its independent reads together, after the gates', () => {
  const page = code('page.tsx');
  const body = page.slice(page.indexOf('export default async function VendorsPage('));
  const start = body.indexOf('const paywallRead = startRead(');
  assert.ok(start > -1, 'the started-reads block is gone');
  for (const gate of ['isDelegateWithoutArea(', 'if (!vendorsRead.measured)']) {
    const at = body.indexOf(gate);
    assert.ok(at > -1 && at < start, `the reads must start AFTER the gate \`${gate}\``);
  }
  // The review sweep is housekeeping, not a gate: it runs AFTER the response (2026-10-20), never
  // awaited in front of the screen — and still runs on every view (it is the no-cron sweep).
  assert.match(body, /after\(\(\) => sweepRipeReviewRequests\(eventId, user\.id\)\);/, 'the review sweep no longer runs after the response');
  assert.doesNotMatch(body, /await sweepRipeReviewRequests\(/, 'the review sweep is awaited in front of the Suppliers screen again');
  const block = body.slice(start, body.indexOf('let pendingLockProposals'));
  assert.ok(block.length > 0, 'the started-reads block lost its end anchor');
  for (const read of [
    'resolveSetnayanAiPaywallEnabled()',
    'isStoreShellRequest()',
    'getTaxonomy()',
    'fetchPlanGroupScope(supabase)',
    ".from('event_build_picks')",
    ".from('event_bench_arrangement')",
    'resolveAllocationInputs(supabase, eventId)',
    'resolveLivePax(supabase, eventId)',
    'readUnreadChatCountsByThread(supabase, user.id)',
    ".from('budget_builds')",
    ".from('event_category_decisions')",
    'readDepositSteps()',
    'readReviewStatus()',
    'readExcludedTiles()',
  ]) {
    assert.ok(block.includes(read), `${read} is no longer started with the others`);
  }
  // …and nothing awaits one of them on its own line again.
  for (const serial of [
    /await resolveSetnayanAiPaywallEnabled\(/,
    /await isStoreShellRequest\(/,
    /await getTaxonomy\(/,
    /await fetchPlanGroupScope\(/,
    /await resolveAllocationInputs\(/,
    /await resolveLivePax\(/,
    /await getEventPreferences\(/, // retired with the bench (3 Dec 2026) — never awaited alone if it returns
    /await readUnreadChatCountsByThread\(/,
    /await fetchActiveCategoryMarketPool\(/,
    /await supabase\s*\.from\('(event_build_picks|event_bench_arrangement|budget_builds)'\)/,
    /= await \(async \(\): Promise<Map<string, (DepositStep|VendorReviewStatus)>> =>/,
  ]) {
    assert.doesNotMatch(body, serial, `a read is awaited on its own line again: ${serial}`);
  }
  // The market pool starts the moment its one input exists.
  assert.match(body, /const marketPoolRead = startRead\(\s*fetchActiveCategoryMarketPool\(vendorRows/);
});
