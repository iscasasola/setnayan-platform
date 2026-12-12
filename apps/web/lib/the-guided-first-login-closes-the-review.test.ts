/**
 * 🧭 THE GUIDED FIRST LOGIN — THE CONTROLLER'S HOLD REVIEW OF #8863 (8 Dec 2026, made at `aa0aa44a9`), point by point.
 * Each test below was run against the code before its fix and seen RED, then GREEN after it.
 *
 *   1 · "Invite <partner> to co-host" clears when the partner REALLY joins — the seat, whatever member type it minted.
 *   2 · Home's first-run rows never race a background write: `event_created` is AWAITED in every commit path.
 *   3 · A guest membership is not "has an event": resume and the generic wizard count host memberships only.
 *   4 · Resume ends with the first-run window.
 *   5 · Red rows (Overdue · Today) sit above the first run's setup rows.
 *   6 · "One quick thing" (never agreed) is read from `terms_accepted_at`.
 *   7 · A new moment in the run starts as "How we met" only when no moment holds that anchor.
 *
 * The reads (1, 3, 4) run against an in-memory table store that filters the way PostgREST does (`eq` · `is` · `in` ·
 * head counts), seeded with the rows production writes — the shapes named in each test.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { firstRunHomeRows, type FirstRunHomeRead } from './first-run-home';
import { buildEventToday, type EventTodayAsk } from './event-today';
import { fixtureControl } from './home-control-fixture';
import { homeToday, homeWaiting } from '@/app/dashboard/[eventId]/_components/home-control-faces';
import { stripComments } from './strip-comments';

{
  const Mod = require('node:module');
  const load = Mod._load;
  Mod._load = function (request: string, ...rest: unknown[]) {
    if (request === 'server-only' || request === 'client-only') return {};
    return load.call(this, request, ...rest);
  };
}

const code = (f: string) => stripComments(readFileSync(join(process.cwd(), f), 'utf8'));

/* ── An in-memory table store with the PostgREST filters these reads use ─────────────────────────────────────── */
type Row = Record<string, unknown>;
function fakeDb(tables: Record<string, Row[]>): SupabaseClient {
  const query = (rows: Row[]) => {
    let out = rows;
    let head = false;
    let single = false;
    const b = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.head) head = true;
        return b;
      },
      eq(k: string, v: unknown) {
        out = out.filter((r) => r[k] === v);
        return b;
      },
      is(k: string, v: unknown) {
        out = out.filter((r) => (r[k] ?? null) === v);
        return b;
      },
      in(k: string, vs: readonly unknown[]) {
        out = out.filter((r) => vs.includes(r[k]));
        return b;
      },
      limit() {
        return b;
      },
      maybeSingle() {
        single = true;
        return b;
      },
      then<T>(res: (v: unknown) => T, rej?: (e: unknown) => T) {
        const v = single
          ? { data: out[0] ?? null, error: null }
          : head
            ? { data: null, count: out.length, error: null }
            : { data: out, count: out.length, error: null };
        return Promise.resolve(v).then(res, rej);
      },
    };
    return b;
  };
  return { from: (t: string) => query(tables[t] ?? []) } as unknown as SupabaseClient;
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-10T08:00:00Z');
const E = 'ev-1';
const ANA = 'user-ana';
const MARCO = 'user-marco';
const T = '2026-12-09T10:00:00Z';

/** A wedding Ana made through the guided run, with Marco (the groom) on the guest list. */
function wedding(extra: { members?: Row[]; seats?: Row[] }): Record<string, Row[]> {
  return {
    first_run_steps: [{ user_id: ANA, event_id: E, step: 'event_created' }],
    users: [{ user_id: ANA, tour_seen_keys: [] }],
    events: [{ event_id: E, love_story: null, ceremony_type_locked_at: null }],
    event_members: [{ event_id: E, user_id: ANA, member_type: 'couple', joined_via: 'created_event' }, ...(extra.members ?? [])],
    // The creator's own seat ("Which one is you?") — written by the wedding commit.
    event_moderators: [{ event_id: E, user_id: ANA, role_subtype: 'bride', accepted_at: T, removed_at: null }, ...(extra.seats ?? [])],
    guests: [
      { event_id: E, first_name: 'Ana', role: 'bride', deleted_at: null },
      { event_id: E, first_name: 'Marco', role: 'groom', deleted_at: null },
    ],
    event_site_drafts: [],
  };
}

async function coHostRow(tables: Record<string, Row[]>): Promise<{ read: FirstRunHomeRead | null; asks: boolean }> {
  const { readFirstRunHome } = await import('./first-run-home.server');
  const db = fakeDb(tables);
  const read = await readFirstRunHome(db, db, { eventId: E, userId: ANA, eventType: 'wedding', viewerMemberType: 'couple' });
  const rows = firstRunHomeRows({ eventId: E, read, pax: null, budgetTargetPhp: null, guide: null });
  return { read, asks: rows.some((r) => r.key === 'setup:co-host') };
}

test('1 · "Invite <partner> to co-host" clears when the partner really joins, whatever member type the accept minted', async () => {
  // Before anyone joins: the row asks, by name.
  const before = await coHostRow(wedding({}));
  assert.equal(before.read?.ok, true, 'the fixture did not read — the test proves nothing');
  assert.equal(before.asks, true);

  // The shape `/host/accept/[token]` and the first `sync_delegate_membership` wrote: the seat is claimed, the
  // membership is `coordinator`. The old two-couple-rows count never cleared on this.
  const viaAccept = await coHostRow(
    wedding({
      members: [{ event_id: E, user_id: MARCO, member_type: 'coordinator', joined_via: 'invited' }],
      seats: [{ event_id: E, user_id: MARCO, role_subtype: 'co_host', accepted_at: T, removed_at: null }],
    }),
  );
  assert.equal(viaAccept.asks, false, 'Marco took his co-host seat and Home still asks Ana to invite him');

  // Today's trigger (20271251336140): a full co-host seat mints a `couple` membership. Also clears.
  const viaGuestList = await coHostRow(
    wedding({
      members: [{ event_id: E, user_id: MARCO, member_type: 'couple', joined_via: 'invited' }],
      seats: [{ event_id: E, user_id: MARCO, role_subtype: 'groom', accepted_at: T, removed_at: null }],
    }),
  );
  assert.equal(viaGuestList.asks, false);

  // Not joined yet: a seat waiting for its guest has `accepted_at` stamped by DEFAULT now() but no account in it.
  const waiting = await coHostRow(wedding({ seats: [{ event_id: E, user_id: null, role_subtype: 'co_host', accepted_at: T, removed_at: null }] }));
  assert.equal(waiting.asks, true, 'a seat nobody has taken cleared the row');

  // Removed, or only a limited helper / hired planner: not the co-host this row invites.
  const removed = await coHostRow(wedding({ seats: [{ event_id: E, user_id: MARCO, role_subtype: 'co_host', accepted_at: T, removed_at: T }] }));
  assert.equal(removed.asks, true, 'a removed co-host cleared the row');
  const helper = await coHostRow(
    wedding({
      members: [{ event_id: E, user_id: MARCO, member_type: 'coordinator', joined_via: 'invited' }],
      seats: [{ event_id: E, user_id: MARCO, role_subtype: 'viewer', accepted_at: T, removed_at: null }],
    }),
  );
  assert.equal(helper.asks, true, 'a limited helper is not the co-host the row invites');
});

test('2 · `event_created` is written BEFORE the commit answers, in every commit path (Home reads it next)', () => {
  const commits = [
    'app/onboarding/wedding/actions.ts',
    'app/onboarding/_shared/commit-event.ts',
    'app/onboarding/simple/actions.ts',
    'app/dashboard/(account)/create-event/actions.ts',
  ];
  for (const f of commits) {
    const src = code(f);
    assert.match(src, /await recordFirstRunStepNow\(user, \{ step: 'event_created'/, `${f} does not await the event_created step`);
    assert.doesNotMatch(src, /recordFirstRunStepAfter\([^)]*'event_created'/, `${f} still writes event_created after the response`);
  }
  // The awaited writer still never fails the commit.
  const writer = code('lib/first-run-steps.server.ts');
  assert.match(writer, /export async function recordFirstRunStepNow\(/);
  assert.match(writer, /async function writeOnServiceRole[\s\S]*?catch \(caught\)[\s\S]*?return false;/, 'the awaited writer can throw into the commit');
});

test('2b · recordFirstRunStepNow resolves false — never throws — with no service key or no account', async () => {
  const { recordFirstRunStepNow } = await import('./first-run-steps.server');
  assert.equal(await recordFirstRunStepNow(null, { step: 'event_created' }), false);
  const env = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY };
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    assert.equal(await recordFirstRunStepNow({ id: ANA, created_at: new Date().toISOString() }, { step: 'event_created', eventId: E }), false);
  } finally {
    if (env.key !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = env.key;
  }
});

test('3 · a guest membership is not "has an event": resume still picks up, the generic wizard still runs', async () => {
  const { readFirstRunResume } = await import('./first-run-resume.server');
  const fresh = new Date(NOW - 2 * DAY).toISOString();
  const tables = (members: Row[]) => ({ first_run_steps: [{ user_id: ANA, step: 'you_card_done', detail: null }], event_members: members });
  const none = await readFirstRunResume(fakeDb(tables([])), { id: ANA, created_at: fresh }, NOW);
  assert.equal(none?.step, 2, 'the fixture did not resume — the test proves nothing');
  // Ana RSVP'd to a friend's wedding before she made her own: a guest row.
  const guest = await readFirstRunResume(fakeDb(tables([{ event_id: 'friends', user_id: ANA, member_type: 'guest' }])), { id: ANA, created_at: fresh }, NOW);
  assert.equal(guest?.step, 2, 'a guest row stopped the run from resuming');
  const host = await readFirstRunResume(fakeDb(tables([{ event_id: E, user_id: ANA, member_type: 'couple' }])), { id: ANA, created_at: fresh }, NOW);
  assert.equal(host, null, 'an account that hosts an event was sent back into the run');

  const wizard = code('app/onboarding/[type]/page.tsx');
  assert.match(wizard, /from\('event_members'\)\s*\.select\('event_id', \{ count: 'exact', head: true \}\)\s*\.eq\('user_id', user\.id\)\s*\.in\('member_type', \[\.\.\.HOST_MEMBER_TYPES\]\)/, 'the generic wizard counts a guest row as an event');
});

test('4 · resume ends with the first-run window', async () => {
  const { readFirstRunResume } = await import('./first-run-resume.server');
  const { FIRST_RUN_WINDOW_DAYS } = await import('./first-run-steps');
  const tables = { first_run_steps: [{ user_id: ANA, step: 'signed_up', detail: null }], event_members: [] };
  const inside = await readFirstRunResume(fakeDb(tables), { id: ANA, created_at: new Date(NOW - DAY).toISOString() }, NOW);
  assert.equal(inside?.step, 1, 'the fixture did not resume — the test proves nothing');
  const long = await readFirstRunResume(fakeDb(tables), { id: ANA, created_at: new Date(NOW - (FIRST_RUN_WINDOW_DAYS + 30) * DAY).toISOString() }, NOW);
  assert.equal(long, null, 'an account that left its first run months ago was sent back into it');
  const unknown = await readFirstRunResume(fakeDb(tables), { id: ANA, created_at: null }, NOW);
  assert.equal(unknown, null, 'an unreadable account date is not a first run');
  for (const door of ['app/login/actions.ts', 'app/auth/callback/route.ts']) {
    assert.match(code(door), /firstRunResumeLanding\(supabase, \{ id: userId, created_at: [^}]+\}, (?:destination|landing)\)/, `${door} does not pass the account's date`);
  }
});

test('5 · red rows (Overdue · Today) sit above the first run’s setup rows', () => {
  const read: FirstRunHomeRead = { ok: true, runOn: true, loveStoryKept: false, ceremonyLocked: false, partnerJoined: false, partnerName: 'Marco' };
  const firstRun = firstRunHomeRows({ eventId: 'e1', read, pax: null, budgetTargetPhp: null, guide: null });
  const red: EventTodayAsk = { key: 'ask:date-change', title: 'Answer the date change', line: 'Overdue', icon: 'cal', href: '/x', urgency: { level: 'red', word: 'Overdue' } };
  const amber: EventTodayAsk = { key: 'ask:mood', title: 'Look at the Mood Board', line: 'Soon', icon: 'image', href: '/y', urgency: { level: 'amber', word: 'Soon' } };
  const c = fixtureControl('e1');
  const today = buildEventToday({ control: c, today: homeToday(c.next, c.guests, homeWaiting(c)), asks: [amber, red], putOffs: [], todayIso: '2026-11-20', firstRun });
  const keys = today.list.map((r) => r.key);
  const firstSetup = keys.indexOf('setup:love-story');
  assert.ok(firstSetup >= 0 && keys.includes('ask:date-change') && keys.includes('ask:mood'), 'the rows vanished — the test proves nothing');
  const reds = today.list.filter((r) => r.urgency?.level === 'red').map((r) => keys.indexOf(r.key));
  assert.ok(reds.every((i) => i < firstSetup), `a red row sits under the setup rows: ${keys.join(' · ')}`);
  assert.ok(keys.indexOf('ask:mood') > firstSetup + firstRun.length - 1, 'an amber row jumped above the first run’s rows');
  assert.equal(keys[reds.length], 'setup:love-story', 'the Love Story row is not first under the red rows');
});

test('6 · "One quick thing" (never agreed) is read from terms_accepted_at', async () => {
  const { neverAgreedToTerms } = await import('./terms-agreement');
  assert.equal(neverAgreedToTerms({ terms_accepted_at: null }), true);
  assert.equal(neverAgreedToTerms({ terms_accepted_at: '2026-06-30T00:00:00Z' }), false);
  assert.equal(neverAgreedToTerms({}), false, 'a column that was not read is not a "never"');
  assert.equal(neverAgreedToTerms(null), false);
  const layout = code('app/dashboard/layout.tsx');
  assert.match(layout, /neverAgreed=\{neverAgreedToTerms\(profile\)\}/);
  assert.doesNotMatch(layout, /neverAgreed=\{!profile\?\.terms_version\}/);
  assert.match(code('lib/user-row.ts'), /USER_ROW_CARRIES =\s*'[^']*\bterms_accepted_at\b[^']*'/, 'the shared user read does not carry terms_accepted_at');
});

test('7 · a new moment in the run starts as "How we met" only when no moment holds it', async () => {
  const { runNewMomentAnchor } = await import('./first-run-path');
  assert.equal(runNewMomentAnchor([]), 'met');
  assert.equal(runNewMomentAnchor([{ anchor: 'together' }]), 'met');
  assert.equal(runNewMomentAnchor([{ anchor: 'met' }]), '', 'a second "How we met" would take the anchor off the first');
  const sheet = code('app/dashboard/[eventId]/website/our-story/_components/moment-sheet.tsx');
  assert.match(sheet, /run && !moment \? runNewMomentAnchor\(moments\) : ''/);
  assert.doesNotMatch(sheet, /run && !moment \? 'met'/);
});
