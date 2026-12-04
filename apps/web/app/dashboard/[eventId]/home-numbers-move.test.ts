/**
 * home-numbers-move.test.ts — Home's counting numbers MOVE when their inputs
 * do (Root map part 2, slice 5; owner DECISION_LOG 2026-10-02 "THE ROOT MAP
 * ALSO CATCHES A NUMBER THAT LOOKS LIVE BUT IS TYPED IN": "if we say 190 days
 * to go on the screen, but all along the 190 days was hardcoded…").
 *
 * 🔑 THE REAL CHAIN, RENDERED. Home's first screen gets "days to go" from
 * `homeFacts({ eventDate, guests, money })` (lib/home-facts.ts — `daysUntil` →
 * `glanceDays`, `computeGuestStats` → `glanceCount`, `glanceMoney`) →
 * `<HomeFirstScreen days coming noReply money>` (page.tsx). This test runs those exact functions and renders the
 * exact component, for two "today"s and two guest lists, and reads the number
 * back out of the HTML — `assertOutputMoves` (lib/ugat/output-moves.ts) fails
 * if it stayed put. A source check pins page.tsx to the same chain, so the
 * test cannot drift into testing functions the page stopped calling.
 *
 * 🪤 `globalThis.React` before the dynamic imports, and the `server-only`
 * shim — see app/pay/[reference]/_components/one-stage-at-a-time.test.ts.
 *
 * RE-AIMED 1 Dec 2026 (owner, *"Approve it"* on the simpler event dashboard — drawing
 * `prototypes/event_dashboard_simpler_2026-12-01/` T1, answers 1 · 2): Today states its numbers on ONE line — days
 * left · guests coming · amount to pay (`eventTodayNumbers`) — each through `Count` (`home-count` · `home-coming` ·
 * `home-to-pay`). The same chain, the same rule: each must MOVE with its input, and a read that did not happen is SAID
 * ("Couldn't read …"), never 0 / ₱0. No-reply and Paid left Today with the board (Guests and Budget state them).
 */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertOutputMoves, numberBeside } from '@/lib/ugat/output-moves';
import { stripComments } from '@/lib/strip-comments';

(globalThis as unknown as { React: unknown }).React = React;

type CjsModuleCtor = {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
  _cache: Record<string, unknown>;
  new (id: string): { filename: string; loaded: boolean; exports: unknown; paths: string[] };
};
const nodeRequire = createRequire(import.meta.url);
const CjsModule = (nodeRequire('node:module') as { Module: CjsModuleCtor }).Module;
const STUB = join(process.cwd(), '__server_only_stub_home_numbers__.js');
{
  const stub = new CjsModule(STUB);
  stub.filename = STUB;
  stub.loaded = true;
  stub.exports = {};
  stub.paths = [];
  CjsModule._cache[STUB] = stub;
  const original = CjsModule._resolveFilename;
  CjsModule._resolveFilename = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return STUB;
    return original.call(this, request, ...rest);
  };
}

const HERE = dirname(fileURLToPath(import.meta.url));

async function paint(f: {
  facts: Awaited<ReturnType<typeof factsFor>>;
  roster?: { yes: number; none: number; toInvite: number; no: number; total: number } | null;
  money?: { paid: number; owing: number } | null | 'hidden';
}): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { HomeFirstScreen } = await import('./_components/home-first-screen');
  const { composeHomeControl } = await import('./_components/home-control-faces');
  const next = { kind: 'plan', title: 'Plan', body: 'Next', action: 'See all' } as const;
  // The page's own chain: homeFacts → composeHomeControl → HomeFirstScreen (page.tsx `homeControl`).
  const control = composeHomeControl({
    eventId: 'evt-1',
    next,
    days: f.facts.days,
    daysN: f.facts.figures.days ?? null,
    eventDate: null,
    venueName: null,
    needs: { guestList: true, suppliers: true },
    roster: f.roster === undefined ? { yes: 0, none: 0, toInvite: 0, no: 0, total: 0 } : f.roster,
    money: f.money === undefined ? 'hidden' : f.money,
    ledger: { allOk: true, lines: [] },
    hub: null,
    suppliers: null,
    checklist: null,
  });
  return renderToStaticMarkup(
    React.createElement(HomeFirstScreen, { eventId: 'evt-1', cover: { eyebrow: 'Wedding', name: 'A & B' }, next, control, services: [] } as never),
  );
}


const guest = (rsvp_status: string) => ({ rsvp_status, plus_one_count: 0, entry_source: 'host', passed_away: false });

/** The facts Home states, through the ONE function the page calls. */
async function factsFor(over: {
  date?: string | null;
  precision?: string | null;
  guests?: Array<ReturnType<typeof guest>>;
  measured?: boolean;
  money?: { paid: number; owing: number } | null | 'hidden';
}) {
  const { homeFacts } = await import('@/lib/home-facts');
  const { computeGuestStats } = await import('@/lib/guests');
  const { rosterStats } = await import('@/lib/guest-roster-view');
  // The page hands Home the list's own counts (`rosterStats`) — the same call here, never a second count.
  const roster = rosterStats((over.guests ?? []) as never);
  return homeFacts({
    eventDate: over.date ?? null,
    precision: over.precision ?? 'day',
    timezone: 'Asia/Manila',
    guests: { stats: computeGuestStats((over.guests ?? []) as never), measured: over.measured ?? true, noReply: roster.none, coming: roster.yes },
    money: over.money === undefined ? 'hidden' : over.money,
  });
}

test('page.tsx feeds the first screen — and the dashboard — through the ONE chain this test runs', () => {
  // Home = the page + the event's one Today reader (`lib/event-today-read.server.ts`), which composes these.
  const src =
    stripComments(readFileSync(join(HERE, 'page.tsx'), 'utf8')) +
    stripComments(readFileSync(join(HERE, '..', '..', '..', 'lib', 'event-today-read.server.ts'), 'utf8'));
  assert.match(src, /facts\s*=\s*homeFacts\(\{[\s\S]{0,400}?eventDate:\s*\(?event\.event_date/, 'the facts come from homeFacts(event.event_date …)');
  // The control row is composed from those facts (`composeHomeControl`, the chain this test runs) and handed over.
  assert.match(src, /composeHomeControl\(\{[\s\S]{0,200}?days: facts\.days,\s*daysN: facts\.figures\.days \?\? null,/);
  assert.match(src, /roster: guestsMeasured \? homeRoster : null,/, 'the guests reach Home from the Guests summary’s own counts');
  assert.match(src, /money: moneyNow,/);
  assert.match(src, /control=\{homeControl\}/);
  // …and nothing else on the page works those numbers out a second time.
  assert.doesNotMatch(src, /\bdaysUntil\(/, 'the page must not run its own countdown');
  assert.doesNotMatch(src, /\bcomputeGuestStats\(/, 'the page must not recount the guests');
  assert.doesNotMatch(src, /\bresolveEventMoney\(/, 'the page must not resolve the money a second time');
  // The dashboard is HANDED the same numbers (three mounts), never re-deriving them.
  // (Two mounts since the What's next mount went, owner-approved 2026-10-24.)
  const mounts = (src.match(/<EventDashboard/g) ?? []).length;
  assert.equal((src.match(/daysOut=\{facts\.daysOut\}/g) ?? []).length, mounts, 'every EventDashboard mount gets the same daysOut');
  assert.equal((src.match(/guestStats=\{facts\.guestStats\}/g) ?? []).length, mounts, 'every EventDashboard mount gets the same guest counts');
});

test('the dashboard no longer works the first screen\'s numbers out itself', () => {
  const src = stripComments(readFileSync(join(HERE, '_components/event-dashboard.tsx'), 'utf8'));
  assert.doesNotMatch(src, /\bdaysUntil\(/, 'daysUntil lives in lib/home-facts.ts');
  assert.doesNotMatch(src, /\bcomputeGuestStats\(/, 'the guest counts are handed down');
  assert.doesNotMatch(src, /\bresolveEventMoney\(/, 'the money is handed down');
  assert.doesNotMatch(src, /\bfetchGuestsByEvent\(/, 'a second read of the same guest list is gone');
});

test('days to go moves when today moves — and when the date does', async () => {
  const render = async (i: { today: string; date: string }) => {
    mock.timers.enable({ apis: ['Date'], now: new Date(`${i.today}T04:00:00Z`) });
    try {
      const f = await factsFor({ date: i.date });
      return await paint({ facts: f });
    } finally {
      mock.timers.reset();
    }
  };
  const read = (html: string) => html.match(/data-count="home-count"[^>]*>([^<]*)</)?.[1] ?? null;
  await assertOutputMoves({
    what: 'Home · days to go, two todays',
    render,
    read,
    inputs: [
      { today: '2026-10-02', date: '2027-04-20' },
      { today: '2026-10-03', date: '2027-04-20' },
    ],
    // 12:00 Manila → whole days of REAL time left (the countdown's rule, one-countdown-rule.test.ts).
    expect: ['199', '198'],
  });
  await assertOutputMoves({
    what: 'Home · days to go, two events',
    render,
    read,
    inputs: [
      { today: '2026-10-02', date: '2026-12-01' },
      { today: '2026-10-02', date: '2027-04-20' },
    ],
    expect: ['59', '199'],
  });
});

test('a date that is only a month or a year counts down to nothing', async () => {
  const month = await factsFor({ date: '2027-04-01', precision: 'month' });
  assert.equal(month.daysOut, null);
  assert.equal(month.days.value, '—');
});

test('coming moves when the guest list does', async () => {
  const render = async (gs: Array<ReturnType<typeof guest>>) => {
    const f = await factsFor({ guests: gs });
    const { rosterStats } = await import('@/lib/guest-roster-view');
    return paint({ facts: f, roster: rosterStats(gs as never) });
  };
  const small = [guest('attending'), guest('pending'), guest('declined')];
  const big = [...small, guest('attending'), guest('attending'), guest('pending')];
  // The Guests widget's counted figures — the board card's `Count` ids, the ONE copy at every width since 23 Nov 2026
  // (owner, v5 drawing in the website look; the phone's tile that shared the bare ids is retired).
  const counted = (id: string) => (h: string) => h.match(new RegExp(`data-count="${id}"[^>]*>([^<]*)<`))?.[1] ?? null;
  await assertOutputMoves({ what: 'Today · coming', render, read: counted('home-coming'), inputs: [small, big], expect: ['1', '3'] });
});

test('a guest read that did not happen prints "Couldn’t read", never 0 coming', async () => {
  const f = await factsFor({ guests: [], measured: false });
  const html = await paint({ facts: f, roster: null });
  assert.doesNotMatch(html, /data-count="home-coming"/, 'no "coming" number is drawn from a read that did not happen');
  const coming = html.slice(html.indexOf('data-home-card-number="coming"'), html.indexOf('</a>', html.indexOf('data-home-card-number="coming"')));
  // (3 Dec 2026: the panel says it as its fact — "Couldn’t read" over "guests".)
  assert.match(coming.replace(/<[^>]+>/g, ' '), /Couldn’t read\s+guests/);
  assert.doesNotMatch(coming, />0</);
});

test('"to pay" moves when the money does — and is SAID when it was not read', async () => {
  const render = async (m: { paid: number; owing: number } | null) => {
    const f = await factsFor({ money: m });
    return paint({ facts: f, money: m });
  };
  const toPay = (html: string) => html.match(/data-count="home-to-pay"[^>]*>([^<]+)</)?.[1] ?? null;
  const a = await render({ paid: 12_000, owing: 3_000 });
  const b = await render({ paid: 20_000, owing: 500 });
  assert.notEqual(toPay(a), toPay(b), '"to pay" did not move with the money');
  assert.match(toPay(a) ?? '', /3,000/);
  assert.match(toPay(b) ?? '', /500/);
  const unread = await render(null);
  assert.equal(toPay(unread), null, 'an unread budget prints no figure at all');
  assert.match(unread, /Couldn’t read the budget/, 'an unread budget is SAID (H3), never hidden like "not shared"');
  assert.doesNotMatch(unread, /₱0/, 'never ₱0');
  const hidden = await paint({ facts: await factsFor({ money: 'hidden' }), money: 'hidden' });
  assert.equal(toPay(hidden), null, 'a viewer the budget is not shared with gets no "to pay" at all');
  assert.doesNotMatch(hidden, /data-home-card-number="pay"/, 'a budget not shared still draws "to pay"');
});

test('the helper refuses a number that did not move', async () => {
  await assert.rejects(
    assertOutputMoves({ what: 'typed in', render: () => '<p>190</p><p>days to go</p>', read: (h) => numberBeside(h, /days to go/), inputs: [1, 2] }),
    /did not/,
  );
});
