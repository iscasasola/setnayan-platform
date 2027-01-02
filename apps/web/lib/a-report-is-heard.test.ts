/**
 * 🚩 A PROBLEM THE HOSTS REPORT IS HEARD BY THE SHOP. The owner, every live Shop Manager and whoever holds the client are told
 * once each (the owner by email too), and it is a line on their Today until it is settled or they press "Got it". What the hosts
 * wrote stays between them and Setnayan, and the form says so before they send it. It is with
 * Setnayan at once, and a report nobody settled is moved up after 7 days; the clock never settles one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { reportAbout, reportMovesUpWords, reportSettledWords } from './force-majeure';
import { givenTodayRows } from './given-clients-today';
import { isTodayNeed } from './supplier-today-v2';
import { todayNeedOf } from './supplier-today';
import { deskDisposition } from './vendor-desk-disposition';
import type { WhatsNewCard } from './vendor-overview';
import { readOpenReports } from './vendor-overview-desk-reads';

const file = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
const NOW = Date.parse('2026-12-30T04:00:00Z');

test('after 7 days a report is moved up: no word says it settles itself', () => {
  const at = (iso: string | null) => reportMovesUpWords(iso, new Date(NOW));
  assert.equal(at('2027-01-06T02:00:00Z'), 'With Setnayan · moved up in 6d 22h if not settled');
  assert.equal(at('2026-12-30T09:00:00Z'), 'With Setnayan · moved up in 5h if not settled');
  assert.equal(at('2026-12-30T04:00:20Z'), 'With Setnayan · moved up in 1m if not settled');
  assert.equal(at('2026-12-29T04:00:00Z'), 'With Setnayan · moved up');
  assert.equal(at(null), null);
  assert.equal(reportMovesUpWords('2027-01-06T02:00:00Z', new Date(NOW), true), 'Escalates in 6d 22h', 'Setnayan’s own desk reads the hosts’ words');
  for (const f of ['app/admin/force-majeure/page.tsx', 'app/dashboard/[eventId]/disputes/_components/dispute-parts.tsx', 'lib/help-admin.ts', 'lib/force-majeure.ts']) {
    assert.doesNotMatch(file(f), /auto-resol(ves|ved|ution)|Auto-resolve/, f);
  }
});

const PEOPLE = [
  { vendor_team_member_id: 'm1', user_id: 'manager', role: 'admin' },
  { vendor_team_member_id: 'm2', user_id: 'both', role: 'admin' },
  { vendor_team_member_id: 'm3', user_id: 'holder', role: 'agent' },
  { vendor_team_member_id: 'm4', user_id: 'other-agent', role: 'agent' },
  { vendor_team_member_id: 'm5', user_id: 'helper', role: 'viewer' },
];
function db(handler: string | null) {
  const answer = (table: string) => {
    let rows: Array<Record<string, unknown>> =
      table === 'vendor_profiles' ? [{ user_id: 'owner' }] : table === 'vendor_team_members' ? PEOPLE : table === 'events' ? [{ display_name: 'Bea & Sam' }] : [{ covering_member_id: null, handled_by_member_id: handler }];
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'limit', 'order']) q[m] = () => q;
    q.in = (c: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[c]))), q);
    q.maybeSingle = async () => ({ data: rows[0] ?? null, error: null });
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok);
    return q;
  };
  return { from: answer, rpc: async () => ({ data: ['owner', 'manager', 'both', 'holder'], error: null }) };
}

test('the owner, the Shop Managers and the holder are told once each, only the owner by email too, without what was written', async () => {
  const sent: Array<Record<string, unknown>> = [];
  let handler: string | null = 'm3';
  const need = createRequire(import.meta.url);
  const Mod = need('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only') return {};
    if (/supabase\/admin$/.test(request)) return { createAdminClient: () => db(handler) };
    if (/notification-emit$/.test(request)) return { emitNotification: async (n: Record<string, unknown>) => void sent.push(n) };
    return load.call(this, request, ...rest);
  };
  try {
    const { tellShopOfReport } = need('./shop-notice.server') as typeof import('./shop-notice.server');
    await tellShopOfReport({ vendorProfileId: 'shop1', eventId: 'e1', about: 'Supplier cancellation', except: 'host' });
    assert.deepEqual(sent.map((n) => n.userId).sort(), ['both', 'holder', 'manager', 'owner'], 'somebody was missed, told twice, or told without a reason');
    assert.ok(sent.every((n) => n.type === 'dispute_filed'));
    const inAppOnly = (id: string) => sent.find((n) => n.userId === id)!.inAppOnly === true;
    assert.equal(inAppOnly('owner'), false, 'the owner lost the email about a report');
    assert.deepEqual(['manager', 'both', 'holder'].filter((id) => !inAppOnly(id)), [], 'a report was emailed to somebody new');
    assert.equal(sent[0]!.title, 'Bea & Sam reported a problem');
    assert.match(String(sent[0]!.body), /^Supplier cancellation\. They sent it to Setnayan/);
    // With a Shop Manager on the client, no Account Manager hears of it; somebody who sent it themselves is not told.
    sent.length = 0;
    handler = 'm2';
    await tellShopOfReport({ vendorProfileId: 'shop1', eventId: 'e1', about: null, except: 'owner' });
    assert.deepEqual(sent.map((n) => n.userId).sort(), ['both', 'manager']);
    assert.ok(sent.every((n) => n.inAppOnly === true));
    assert.match(String(sent[0]!.body), /^They sent it to Setnayan/);
    // Settled: the same people hear the outcome and the note the hosts read, in the app alone.
    const { tellShopReportSettled } = need('./shop-notice.server') as typeof import('./shop-notice.server');
    sent.length = 0;
    handler = 'm3';
    await tellShopReportSettled({ vendorProfileId: 'shop1', eventId: 'e1', outcome: 'Dismissed', note: ' Nothing was cancelled. ' });
    assert.deepEqual(sent.map((n) => n.userId).sort(), ['both', 'holder', 'manager', 'owner']);
    assert.ok(sent.every((n) => n.inAppOnly === true && n.type === 'dispute_resolved'));
    assert.equal(sent[0]!.title, 'Bea & Sam: the reported problem is settled');
    assert.equal(sent[0]!.body, 'Setnayan’s answer: Dismissed. Nothing was cancelled.');
    // About the delivery: the same people, nobody by email, and the same people once more when the hosts say it is sorted.
    const { tellShopItIsSorted } = need('./shop-notice.server') as typeof import('./shop-notice.server');
    for (const [tell, type] of [
      [() => tellShopOfReport({ vendorProfileId: 'shop1', eventId: 'e1', about: 'They say you didn’t come', except: 'host', theyReadIt: true }), 'dispute_filed'],
      [() => tellShopItIsSorted({ vendorProfileId: 'shop1', eventId: 'e1', except: 'host' }), 'completion_accepted'],
    ] as const) {
      sent.length = 0;
      await tell();
      assert.deepEqual(sent.map((n) => n.userId).sort(), ['both', 'holder', 'manager', 'owner']);
      assert.ok(sent.every((n) => n.inAppOnly === true && n.type === type));
    }
  } finally {
    Mod._load = load;
  }
  const action = file('app/dashboard/[eventId]/disputes/actions.ts');
  const call = /await tellShopOfReport\(\{([^}]*)\}\)/.exec(action);
  assert.ok(call, 'a report tells nobody in the shop');
  assert.doesNotMatch(call![1]!, /description|evidence/);
});

test('the desk’s note is read by both sides, and says so above the box', () => {
  assert.equal(reportSettledWords({ eventName: 'Bea & Sam', outcome: 'Resolved', note: null }).body, 'Setnayan’s answer: Resolved.');
  const desk = file('app/admin/force-majeure/[flagId]/page.tsx');
  const says = desk.indexOf('{REPORT_NOTE_IS_READ_BY}');
  assert.ok(says > 0 && says < desk.indexOf('name="resolution_notes"'), 'whoever writes the note is not told who reads it');
  const settle = file('app/admin/force-majeure/actions.ts');
  const couple = settle.indexOf('body:\n          notes ??');
  const shop = /await tellShopReportSettled\(\{([^}]*)\}\)/.exec(settle);
  assert.ok(couple > 0 && shop && /note: notes,/.test(shop[1]!), 'the two sides read different words');
});

test('the hosts read who is told before they send it', () => {
  const form = file('app/dashboard/[eventId]/disputes/_components/dispute-parts.tsx');
  const who = form.indexOf('data-report-who-is-told');
  assert.ok(who > 0 && who < form.lastIndexOf('Send report'), 'the form does not say who is told');
  assert.match(form, /is told that you reported a problem\s+and its kind, not what you wrote/);
});

const card = (over: object = {}) =>
  ({ kind: 'report', id: 'rpt-1', eventId: 'e1', eventName: 'Bea & Sam', about: 'Supplier cancellation', createdAt: '2026-12-30T03:00:00Z', threadHref: '/vendor-dashboard/clients/e1?tab=chat', ...over }) as WhatsNewCard;

test('an open report is a line on Today, for the owner and for whoever holds the client; the shop is not asked for an answer', () => {
  const need = todayNeedOf(card(), NOW);
  assert.deepEqual([need.label, need.line], ['They reported a problem', 'Bea & Sam · Supplier cancellation · Setnayan is looking']);
  assert.deepEqual(need.target, { to: 'given', href: '/vendor-dashboard/clients/e1?tab=chat' });
  assert.equal(todayNeedOf(card({ about: reportAbout('other') }), NOW).line, 'Bea & Sam · Setnayan is looking');
  assert.equal(isTodayNeed(need, 'report'), true);
  assert.equal(deskDisposition(card()), 'news');
  const given = (events: string[]) => givenTodayRows({ cards: [card()], given: new Set(events), noCallTime: [], dayWords: () => null, now: NOW }).length;
  assert.deepEqual([given(['e1']), given(['another'])], [1, 0]);
  const screen = file('app/vendor-dashboard/_components/today-v2.tsx');
  assert.match(screen, /case 'report':[\s\S]{0,300}?label="Got it"/, 'a report can never be put away');
});

test('the shop’s read asks for its own open reports, and never for what was written', async () => {
  let asked = '';
  const filters: string[] = [];
  const q: Record<string, unknown> = {};
  q.select = (c: string) => ((asked = c), q);
  for (const m of ['eq', 'is', 'order']) q[m] = (...a: unknown[]) => (filters.push(`${m} ${a.slice(0, 2).join(' ')}`), q);
  q.range = async () => ({ data: [{ flag_id: 'f1', event_id: 'e1', flag_type: 'other', created_at: 'x' }], error: null, count: 1 });
  const read = await readOpenReports({ from: () => q } as unknown as SupabaseClient, 'shop1');
  assert.deepEqual([read.rows.length, read.complete], [1, true]);
  assert.doesNotMatch(asked, /description|evidence|notes|couple_user_id|\*/);
  assert.ok(filters.includes('eq booking.marketplace_vendor_id shop1') && filters.includes('is resolved_at '), filters.join(' · '));
});

test('what somebody can’t do is not on their list, and a chat they may not open is not called missing', async () => {
  const need = createRequire(import.meta.url);
  const Mod = need('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    return request === 'server-only' ? {} : load.call(this, request, ...rest);
  };
  try {
    const { doneWithoutPayments } = need('./event-today-done.server') as typeof import('./event-today-done.server');
    const rows = [{ key: 'done:pay:p1', title: 'Record a payment to Rehearsal Catering Co.', line: 'Recorded' }, { key: 'done:task:t1', title: 'Pick a date', line: 'Done' }];
    assert.deepEqual(doneWithoutPayments(rows)!.map((r) => r.key), ['done:task:t1']);
    assert.equal(doneWithoutPayments(null), null, 'an unread list became an empty one');
  } finally {
    Mod._load = load;
  }
  const today = file('lib/event-today-read.server.ts');
  assert.match(today, /payments: !v\.isCouple && v\.delegatePermissions !== null/);
  assert.match(today, /done: raw\.closed\.payments \? doneWithoutPayments\(raw\.done\) : raw\.done/);
  assert.match(file('app/vendor-dashboard/clients/[eventId]/_pages/chat.tsx'), /threadMayBeHidden \? 'No conversation with this client is open to you\./);
  assert.match(file('app/vendor-dashboard/clients/[eventId]/page.tsx'), /threadMayBeHidden: !threadId && !mayBuy/);
});

test('a role that cannot read the shop’s list is told so, never "No disputes"', () => {
  const page = file('app/vendor-dashboard/disputes/page.tsx');
  const gate = page.indexOf('!canManageVendor(role)');
  // Both reads run together since 31 Dec 2026, so each CALL is looked for, not the word before it.
  assert.ok(gate > 0 && gate < page.indexOf('readVendorDisputes<DisputeRow>('), 'the role is asked before the list is read');
  assert.ok(gate < page.indexOf('readOpenReports(createAdminClient()'), 'and before the open reports are counted');
  assert.match(page, /data-disputes-closed/);
});

test('a delivery report Setnayan settles is heard by the shop too, in the words of its own Disputes page', () => {
  const settle = file('app/admin/disputes/actions.ts');
  const shop = /await tellShopReportSettled\(\{([^}]*)\}\)/.exec(settle);
  assert.ok(shop, 'the shop is never told how the report about it was settled');
  assert.match(shop![1]!, /outcome: SHOP_READS\[resolution\],/);
  assert.match(shop![1]!, /note: notes,/, 'the two sides read different words');
  assert.ok(shop!.index > settle.indexOf(".eq('status', 'open')"), 'the shop is told before the report is settled');
  // One outcome, one wording: the notice and the page differ only by the page's "·".
  const own = file('app/vendor-dashboard/disputes/_components/disputes-view.tsx');
  for (const [key, words] of [['resolved_for_vendor', 'Resolved in your favor'], ['resolved_for_couple', 'Resolved for the hosts'], ['withdrawn', 'Withdrawn']] as const) {
    assert.ok(settle.includes(`${key}: '${words}'`), key);
    assert.ok(own.includes(`${key}: '${words.replace('Resolved ', 'Resolved · ')}'`), `the Disputes page words ${key} another way`);
  }
  const desk = file('app/admin/disputes/page.tsx');
  const says = desk.indexOf('{REPORT_NOTE_IS_READ_BY}');
  assert.ok(says > 0 && says < desk.indexOf('name="resolution_notes"'), 'whoever writes the note is not told who reads it');
});
