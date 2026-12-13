/**
 * THE SUPPLIER PHONE APP LANDS WHERE IT SAYS — audit of #6229, 2026-10-02.
 *
 * Four defects on the live supplier app, each guarded here by a check that can
 * fail (every one was sabotaged once — see the PR body).
 *
 *  1 · WRONG LANDINGS. More's Messages / Earnings & payday rows, Today's
 *      "owed to you" tile and the Payday / Send-quote / Send-contract Next
 *      buttons linked the old redirect stubs, which reloaded My Customers at the
 *      TOP (the roster). They now name their own fold through the anchors module
 *      (`customers/anchors.ts`) — and so do the stubs, for every old link, email
 *      and notification that still hits them.
 *  2 · "RUN THE DAY" WAS MISSING BEFORE 8 AM MANILA. `todayManila()` was the
 *      SERVER's midnight (UTC). Between 00:00 and 08:00 in Manila an event that
 *      very morning read as tomorrow.
 *  3 · WORDING. A booking ask is "Agree to this booking" / "Agree" (approved
 *      prototype), not "Answer" / "wants to book you".
 *  4 · "VENDOR" IN VISIBLE COPY. The supplier's words are "supplier"; and the
 *      Today page still said "Accept to see who they are" and headed every
 *      inquiry "New customer", though anonymisation was retired 2026-09-08.
 *
 * 🪤 `globalThis.React` before the DYNAMIC import — tsconfig sets
 * `"jsx": "preserve"`, so components compile to bare `React.createElement`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';
import { legacyRedirectTarget } from '@/lib/legacy-redirects';
import {
  CUSTOMER_LANDINGS,
  customerLandingHref,
  SUPPLIER_CHATS_HREF,
  type CustomerLanding,
} from './customers/anchors';
import { customersSegmentOf } from './customers/segments';

(globalThis as unknown as { React: unknown }).React = React;
{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const WEB = join(import.meta.dirname, '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));
const LANDINGS = Object.keys(CUSTOMER_LANDINGS) as CustomerLanding[];
// `messages` left 2026-11-06: `/vendor-dashboard/messages` is the supplier's Chats page now, not a stub.
const STUBS = ['payday', 'proposals', 'contracts'] as const;
/** The bare stub paths — a link that is exactly one of these drops you on the roster. */
const BARE_STUB = /^\/vendor-dashboard\/(payday|proposals|contracts)$/;

// ── 1 · LANDINGS ───────────────────────────────────────────────────────────

test('1a · each landing resolves to an open fold + a fragment the hub really renders', () => {
  const hub = read('app/vendor-dashboard/customers/page.tsx');
  assert.ok(hub.length > 5000, 'read the real hub (an empty read is a green lie)');
  const folds = new Set([...hub.matchAll(/\bkey: '(\w+)',\s*\n\s*label:/g)].map((m) => m[1]));
  // 2026-10-28: Messages is not a fold — the event list IS the messages; its landing is People's own `#customers`.
  assert.ok(!folds.has('messages') && folds.has('proposals') && folds.has('contracts'), `hub folds not as expected: ${[...folds]}`);
  for (const key of LANDINGS) {
    const { fold, anchor } = CUSTOMER_LANDINGS[key];
    const href = customerLandingHref(key);
    assert.match(href, /^\/vendor-dashboard\/customers[?#]/, `${key}: not the hub — ${href}`);
    assert.ok(href.endsWith(anchor), `${key}: ${href} has no fragment ${anchor}`);
    const n = [...hub.matchAll(new RegExp(`\\bid="${anchor.slice(1)}"`, 'g'))].length;
    assert.equal(n, 1, `${key}: the hub must render id="${anchor.slice(1)}" once — found ${n}`);
    if (fold) {
      assert.ok(folds.has(fold), `${key}: "${fold}" is not a fold on the hub`);
      assert.ok(href.includes(`&open=${fold}`), `${key}: ${href} does not open the fold`);
    } else {
      assert.equal(href.includes('open='), false, `${key}: payday is always on the page, not a fold`);
    }
    // S-PR2: Customers is three segments and a fragment never reaches the server — the landing names its segment,
    // and that segment is the one the page draws for it (`customersSegmentOf`).
    const seg = new URL(href, 'https://x').searchParams;
    assert.equal(customersSegmentOf(Object.fromEntries(seg)), CUSTOMER_LANDINGS[key].seg, `${key}: ${href} opens the wrong segment`);
  }
  // The exact targets the owner named. (Messages is not a Customers landing since 2026-11-06 — its own page, 1b.)
  assert.equal((CUSTOMER_LANDINGS as Record<string, unknown>).messages, undefined, 'Messages lands on Customers again');
  assert.equal(customerLandingHref('proposals'), '/vendor-dashboard/customers?seg=money&open=proposals#customer-tools');
  assert.equal(customerLandingHref('contracts'), '/vendor-dashboard/customers?seg=money&open=contracts#customer-tools');
  assert.equal(customerLandingHref('payday'), '/vendor-dashboard/customers?seg=money#payday');
});

test('1b · the envelope lands on Chats, its own full-screen page — never Customers › Events', () => {
  // More left the bar (owner "Yes to all", 2026-10-21 — Today · Customers · Shop · Hub); the top bar's ✉ is the door.
  // 2026-11-06 (owner: "The chat page is a full screen page, correct? Independent of any other menus? Why is it still
  // jumping to customer events"): it opens the supplier's Chats page, which is a real page, not a stub into Customers.
  const layout = readFileSync(join(import.meta.dirname, 'layout.tsx'), 'utf8');
  assert.match(layout, /<UnreadMessagesBadge[\s\S]*?href=\{SUPPLIER_CHATS_HREF\}/, 'the envelope no longer lands on Chats');
  assert.equal(SUPPLIER_CHATS_HREF, '/vendor-dashboard/messages');
  assert.doesNotMatch(read('app/vendor-dashboard/messages/page.tsx'), /\bredirect\(\s*`\/vendor-dashboard\/customers/, 'Chats is a stub into Customers again');
});

/** Today's first screen with ONE Needs-you row aimed at `target` (THE ONE BUILD: rows jump; the Next card is retired). */
async function renderToday(target: unknown): Promise<string> {
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { SupplierTodayFirstScreen, TodayRow, nextHref } = await import('./_components/supplier-today-first-screen');
  // Five tabs (owner 1 Dec 2026): the first screen takes { title, todayIso, rows, outcome } — the rows are the one list.
  const rows = React.createElement(TodayRow, { href: nextHref(target as never), label: 'T', line: 'B', rowIcon: 'file', marker: 'row' });
  return renderToStaticMarkup(React.createElement(SupplierTodayFirstScreen, { title: '1 thing to do', todayIso: '2026-12-01', rows, outcome: null }));
}

const hrefs = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));

test('1c · a Today row’s Send quote / Send contract / Payday door lands on its fold', async () => {
  for (const [to, key] of [['proposals', 'proposals'], ['contracts', 'contracts'], ['payday', 'payday']] as const) {
    const html = await renderToday({ to });
    const row = html.slice(html.indexOf('data-today-row="row"') - 300);
    const first = hrefs(row.slice(row.indexOf('<a')))[0];
    assert.equal(first, customerLandingHref(key), `a row → ${to} lands at ${first}`);
    assert.doesNotMatch(first!, BARE_STUB);
  }
});

test('1d · the "to come in" number lands on payday, in view', async () => {
  // 📊 THE ONE BUILD A4 (v103/v104 "stats jump"): the number is the Money stat, a LINK — to Payday, the same landing.
  const { TODAY_STAT_HREFS } = await import('./_components/today-stats');
  assert.equal(TODAY_STAT_HREFS.money, customerLandingHref('payday'));
  assert.doesNotMatch(TODAY_STAT_HREFS.money, BARE_STUB);
});

test('1e · the redirect stubs name their fold too (old links, emails, notifications)', async () => {
  for (const key of STUBS) {
    let url = '';
    if (key !== 'contracts') {
      // 🔁 S10 (27 Nov walk): /payday is no longer a page — the middleware forwards it (`lib/legacy-redirects.ts`).
      // /proposals followed it into the list in consolidation Phase 3 (8 Dec 2026).
      url = legacyRedirectTarget(`/vendor-dashboard/${key}`) ?? '';
    } else {
      const mod = await import(`./${key}/page`);
      try {
        await mod.default({ searchParams: Promise.resolve({}) });
      } catch (e) {
        // next/navigation's redirect throws; the digest carries the target.
        url = String((e as { digest?: string }).digest ?? '').split(';')[2] ?? '';
      }
    }
    assert.match(url, /^\/vendor-dashboard\/customers\?tab=/, `${key} stub did not redirect to the hub: ${url}`);
    assert.ok(url.endsWith(CUSTOMER_LANDINGS[key].anchor), `${key} stub drops the user at the top of the roster: ${url}`);
    // …and its `?tab=` opens the segment that fragment is drawn in (S-PR2).
    const params = Object.fromEntries(new URL(url, 'https://x').searchParams);
    assert.equal(customersSegmentOf(params), CUSTOMER_LANDINGS[key].seg, `${key} stub opens the wrong segment: ${url}`);
  }
});

test('1f · every redirect stub is still linked or reachable, so none is dead code', () => {
  // A stub stays while an old email, notification or bookmark can still hit it (`build-requote-nudge` writes
  // `/proposals` into an email). 🔗 6 Dec 2026: no LIVE door names a stub any more (routes, the nav registry and
  // notifications land on the fold in one hop), so the stub's own page or the middleware forward is what keeps it.
  for (const key of STUBS) {
    const kept = key !== 'contracts' ? legacyRedirectTarget(`/vendor-dashboard/${key}`) !== null : read(`app/vendor-dashboard/${key}/page.tsx`).includes('redirect(');
    assert.ok(kept, `${key} lost its forward — an old link would land nowhere`);
  }
});

// ── 2 · MANILA'S DAY ───────────────────────────────────────────────────────

test('2 · todayManila is the Manila calendar day, whatever the server clock says', async () => {
  const { todayManila } = await import('@/lib/vendor-overview');
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  // 23:30Z on Oct 3 is 07:30 on Oct 4 in Manila — the case the server's own midnight got wrong.
  assert.equal(ymd(todayManila(new Date('2026-10-03T23:30:00Z'))), '2026-10-04');
  // 15:59Z is still the 3rd in Manila; 16:00Z is the 4th — the boundary is Manila midnight.
  assert.equal(ymd(todayManila(new Date('2026-10-03T15:59:00Z'))), '2026-10-03');
  assert.equal(ymd(todayManila(new Date('2026-10-03T16:00:00Z'))), '2026-10-04');
  // And it is a midnight, so an event dated that day is 0 days away, not -1 / 1.
  const t = todayManila(new Date('2026-10-03T23:30:00Z'));
  assert.equal(Math.round((new Date('2026-10-04T00:00:00').getTime() - t.getTime()) / 86_400_000), 0);
});

test('2b · the old server-clock midnight is gone from vendor-overview', () => {
  assert.doesNotMatch(read('lib/vendor-overview.ts'), /setHours\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)/);
});

// ── 3 · WORDING ────────────────────────────────────────────────────────────

test('3 · a booking ask says "Agree to this booking" with the button "Agree"', async () => {
  const { answerNext } = await import('@/lib/supplier-today');
  const card = { kind: 'lock_request', coupleName: 'Mendoza', eventId: 'e1', eventDate: '2026-11-21' } as never;
  const n = answerNext(card, null, Date.now());
  assert.equal(n.title, 'Agree to this booking');
  assert.equal(n.action, 'Agree');
  assert.match(n.body, /Mendoza/, 'the card must still say whose booking');
  assert.deepEqual(n.target, { to: 'card', eventId: 'e1', tab: 'details' }, 'where it leads is unchanged');
  const roster = read('app/vendor-dashboard/customers/_components/customers-roster.tsx');
  assert.match(roster, /booking_ask'\) return 'Agree'/, 'the roster row button is not "Agree"');
  assert.doesNotMatch(roster, /Wants to book you/);
});

// ── 4 · "VENDOR" IN VISIBLE COPY ───────────────────────────────────────────

/** Prose a person can read: quoted strings with a space + JSX text nodes. Identifiers, routes, keys excluded. */
function visibleProse(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/(['"`])((?:\\.|(?!\1)[^\\\n])*)\1|>([^<>{}\n][^<>{}]*)</g)) {
    const t = (m[2] ?? m[3] ?? '').trim();
    if (/\s/.test(t) && !/[/_]|=/.test(t)) out.push(t);
  }
  return out;
}
const VISIBLE_FILES = [
  'app/vendor-dashboard/page.tsx',
  'app/vendor-dashboard/customers/page.tsx',
  'app/vendor-dashboard/shop/page.tsx',
  'app/vendor-dashboard/on-the-day/page.tsx',
  'lib/supplier-today.ts',
  'app/vendor-dashboard/_components/supplier-today-first-screen.tsx',
  'app/vendor-dashboard/customers/_components/customers-roster.tsx',
];

test('4a · no visible copy on the supplier app’s pages says "vendor"', () => {
  for (const f of VISIBLE_FILES) {
    const src = read(f);
    assert.ok(src.length > 500, `${f}: empty read`);
    const bad = visibleProse(src).filter((t) => /\bvendors?\b/i.test(t));
    assert.deepEqual(bad, [], `${f} says "vendor" to a supplier: ${JSON.stringify(bad)}`);
  }
});

test('4b · the tab titles are the bar’s words (the root template adds · Setnayan)', () => {
  const want: Record<string, string> = {
    'app/vendor-dashboard/page.tsx': 'Today',
    // THE ONE BUILD (8 Nov 2026, spec §9 #12): the tab says Clients — L1 renames the bar's word in its foundation.
    'app/vendor-dashboard/customers/page.tsx': 'Clients',
    'app/vendor-dashboard/shop/page.tsx': 'Shop',
  };
  for (const [f, title] of Object.entries(want)) {
    assert.match(read(f), new RegExp(`metadata = \\{ title: '${title}' \\}`), `${f} title is not "${title}"`);
  }
});

test('4c · Today no longer says "Accept to see who they are"', async () => {
  // The page note is a literal in the (very large, async) Today page, so it is
  // read from its stripped source; the card it sat above is RENDERED below.
  assert.doesNotMatch(read('app/vendor-dashboard/page.tsx'), /Accept to see who they are/);
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { WhatsNewFeed } = await import('./_components/overview-sections');
  const noop = () => {};
  const html = renderToStaticMarkup(
    React.createElement(WhatsNewFeed, {
      cards: [
        {
          kind: 'inquiry',
          id: 'inq-t1',
          threadId: 't1',
          title: 'New inquiry — New customer',
          descriptor: 'Cale & Ice',
          eventDate: '2026-12-20',
          place: null,
          category: 'Photography',
          paxAtInquiry: 120,
          messageExcerpt: null,
          createdAt: '2026-10-01T00:00:00Z',
        },
      ],
      acceptInquiry: noop,
      declineInquiry: noop,
      confirmLock: noop,
      rejectLock: noop,
      agreeLock: noop,
      declineLock: noop,
      agreeDeletion: noop,
      declineDeletion: noop,
      postReviewReply: noop,
      respondMeeting: noop,
      markServiceComplete: noop,
      payoutReadiness: 'unreadable',
      feeForecasts: {},
    } as never),
  );
  assert.match(html, /Cale &amp; Ice/, `the inquiry card did not render the name: ${html.slice(0, 400)}`);
  assert.doesNotMatch(html, /New customer/, 'the inquiry card is headed "New customer" over the real name');
  assert.doesNotMatch(html, /Accept to see who they are/);
});
