/**
 * 🔑 ONE "NO REPLY", EVERYWHERE — INVITED GUESTS WHO HAVE NOT REPLIED (owner 2026-12-02, verbatim: *"yes, invited guests
 * only everywhere"* — DECISION_LOG 2026-12-02, superseding 2026-10-07's "every guest who has not yet answered").
 *
 * "No reply" is `awaitsReply` (lib/guest-roster-view.ts), reached through the ONE filter key `'none'`. A guest still to
 * invite is "to invite" and is never counted, filtered, searched or labelled as "no reply".
 *
 *   1. Executed: the filter, the counts line, every typed "no reply" word, and a typed line that is a filter all leave
 *      exactly `awaitsReply`'s rows — never a guest still to invite, the couple, a request or the passed-away.
 *   2. No second definition can be written: the old `hasNotAnswered` is gone, the building block `unanswered` is not
 *      exported, `ReplyFilter` has exactly one no-reply key, and no source file anywhere counts `rsvp_status ===
 *      'pending'` rows beside "no reply" words.
 *   3. Every "No reply" surface reads the one count: Home's tile (`homeFacts`, no `stats.pending` fallback), the Event
 *      Hub's "still quiet", the receded dashboard's bar, summary and chase line, the /activity feed, the share sheet.
 *
 *   4. The SUPPLIER's view of the couple's guests (`lib/their-event.ts` "N no reply", `their-event-parts.tsx` "No reply",
 *      the client page's Headcount card) reads `pax.pending` from the database brief `get_vendor_event_brief`; the
 *      NEWEST migration that defines the brief counts `pending` as invited (`invitation_sent_at IS NOT NULL`) and not
 *      answered, never the couple — `awaitsReply` in SQL (owner 2026-12-02: "add it after the dashboard is live").
 *      Executed against the replayed schema in tests/db/supplier-no-reply-is-invited-only.db.test.ts.

 * Mutation-checked when written: making `'none'` read the old "every unanswered guest" again turns test 1 red, and
 * putting `stats.pending` back as Home's fallback turns test 3 red, and dropping the brief's `invitation_sent_at`
 * filter turns test 4 red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  awaitsReply,
  isToInvite,
  replyFilterMatches,
  rosterSearchMatches,
  rosterStats,
  typedLineIsAFilter,
  type RosterFacts,
} from '@/lib/guest-roster-view';
import { REQUEST_ENTRY_SOURCE, type GuestRow } from '@/lib/guests';
import { stripComments } from '@/lib/strip-comments';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

let n = 0;
const g = (over: Partial<GuestRow>): GuestRow =>
  ({
    guest_id: `g${(n += 1)}`,
    first_name: `Guest${n}`,
    last_name: 'Test',
    role: 'guest',
    side: 'bride',
    rsvp_status: 'pending',
    entry_source: 'host',
    passed_away: false,
    invitation_sent_at: '2026-11-01T00:00:00Z',
    plus_one_count: 0,
    custom_tags: [],
    ...over,
  }) as unknown as GuestRow;

/** Every shape that could split "no reply" in two. */
const ROWS: GuestRow[] = [
  g({ role: 'bride', rsvp_status: 'attending' }),
  g({ role: 'groom', rsvp_status: 'pending' }), // the couple are never asked
  g({ rsvp_status: 'pending' }), // invited, silent — NO REPLY
  g({ rsvp_status: 'pending' }), // invited, silent — NO REPLY
  g({ rsvp_status: 'pending', invitation_sent_at: null }), // never invited — TO INVITE, not no reply
  g({ rsvp_status: 'pending', invitation_sent_at: '  ' }), // a blank stamp is not a send — TO INVITE
  g({ rsvp_status: 'attending', invitation_sent_at: null }), // answered without a stamp
  g({ rsvp_status: 'declined' }),
  g({ rsvp_status: 'maybe' }),
  g({ rsvp_status: 'pending', entry_source: REQUEST_ENTRY_SOURCE }), // a request: in no count
  g({ rsvp_status: 'pending', passed_away: true }), // in no count
];
const FACTS: RosterFacts = { hasSides: true, groupsOf: () => [], tableOf: () => null };
const ids = (rows: readonly GuestRow[]) => rows.map((r) => r.guest_id);

test('1 · the filter, the counts line and every typed "no reply" word are awaitsReply — never a guest still to invite', () => {
  const one = ROWS.filter((r) => awaitsReply(r));
  assert.equal(one.length, 2, 'the fixture no longer holds exactly the two invited, silent guests');
  assert.ok(one.every((r) => r.invitation_sent_at && String(r.invitation_sent_at).trim()), '"no reply" holds a guest never invited');
  assert.ok(ROWS.some((r) => isToInvite(r)), 'the fixture has nobody still to invite — the split is untested');

  assert.deepEqual(ids(ROWS.filter((r) => replyFilterMatches(r, 'none'))), ids(one), 'the No reply filter is a second definition');
  assert.equal(rosterStats(ROWS).none, one.length, 'the counts line counts "no reply" its own way');
  for (const word of ['no reply', 'pending', 'not replied', 'no answer', 'waiting', 'awaiting']) {
    assert.deepEqual(ids(ROWS.filter((r) => rosterSearchMatches(word, r, FACTS))), ids(one), `the typed "${word}" is a second definition`);
    assert.ok(typedLineIsAFilter(word, FACTS), `"${word}" is no longer read as a filter`);
  }
  for (const r of ROWS) {
    if (isToInvite(r)) assert.equal(replyFilterMatches(r, 'none'), false, `${r.guest_id} is "to invite" AND "no reply"`);
  }
});

test('2 · no second "no reply" definition can be written', () => {
  const LIB = read('lib/guest-roster-view.ts');
  assert.doesNotMatch(LIB, /export\s+function\s+unanswered\b/, 'the building block is exported — a caller can count "no reply" with it');
  assert.match(LIB, /export function awaitsReply\([^]*?return unanswered\(g\) && !isToInvite\(g\);/, '"no reply" is no longer "not answered, not still to invite"');
  assert.match(LIB, /return f === 'none' \? awaitsReply\(g\) : g\.rsvp_status === f;/, "the 'none' filter does not read awaitsReply");
  assert.match(LIB, /none: guests\.filter\(\(g\) => replyFilterMatches\(g, 'none'\)\)\.length,/, 'the counts line does not count the filter');
  assert.match(LIB, /if \(NO_REPLY_WORDS\.includes\(q\)\) return replyFilterMatches\(g, 'none'\);/, 'the typed words do not read the filter');
  // ONE no-reply key: the union, exactly.
  const union = /export type ReplyFilter = ([^;]+);/.exec(LIB)?.[1]?.split('|').map((s) => s.trim().replace(/'/g, '')).sort();
  // 🪑 'noseat' (seat plan 2a, "No seat yet") is a seat door, not a reply: coming guests with no table.
  assert.deepEqual(union, ['attending', 'declined', 'maybe', 'none', 'noseat', 'toinvite'], 'ReplyFilter grew a second no-reply key');

  // Across the whole app: no file defines the old rule again, and none counts raw 'pending' rows beside "no reply" words.
  const COPY = /no reply|not replied|n(?:'|’|&rsquo;)t replied|still to reply|awaiting RSVP|still quiet/i;
  const COUNT = /\.filter\([^;]*?rsvp_status\s*(?:===|!==)\s*'pending'[^;]*?\)\s*\.length/;
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        if (name !== 'node_modules' && !name.startsWith('.')) walk(p);
      } else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) {
        const src = stripComments(readFileSync(p, 'utf8'));
        const rel = relative(WEB, p);
        if (/\bhasNotAnswered\b/.test(src)) offenders.push(`${rel}: the retired "every unanswered guest" rule`);
        if (COPY.test(src) && COUNT.test(src)) offenders.push(`${rel}: counts rsvp_status 'pending' rows beside "no reply" words`);
      }
    }
  };
  for (const root of ['app', 'lib', 'components']) {
    try {
      walk(join(WEB, root));
    } catch {
      /* a root that does not exist holds nothing */
    }
  }
  assert.deepEqual(offenders, [], `a second "no reply" definition:\n  ${offenders.join('\n  ')}`);
});

test('3 · every "No reply" surface reads the one count', () => {
  // Home's tile: handed `rosterStats().none`; no fallback to `GuestStats.pending` (every unanswered guest, invited or not).
  const HOME = read('lib/home-facts.ts');
  assert.match(HOME, /guests: \{ stats: GuestStats; measured: boolean; noReply: number; coming: number \}/, "Home's no reply is optional again");
  assert.match(HOME, /const noReplyN = guests\.noReply;/, "Home's no reply has a second source");
  assert.doesNotMatch(HOME, /stats\.pending/, 'Home reads GuestStats.pending as "no reply"');
  const PAGE = read('app/dashboard/[eventId]/page.tsx');
  assert.match(PAGE, /noReply: homeRoster\.none/, "Home is not handed the list's own count");
  assert.equal((PAGE.match(/guestReplies=\{\{ noReply: homeRoster\.none, toInvite: homeRoster\.toInvite \}\}/g) ?? []).length, 2, 'a receded dashboard is not handed the one count');

  // The receded dashboard: its bar, summary and chase line read the handed split, never `stats.pending`.
  const DASH = read('app/dashboard/[eventId]/_components/event-dashboard.tsx');
  assert.match(DASH, /rsvpSegments\(stats, guestReplies\)/);
  assert.match(DASH, /rsvpSummary\(stats, guestReplies\)/);
  assert.match(DASH, /pending: guestReplies\.noReply,/, 'the chase line gates on a second count');
  assert.match(DASH, /formatCount\(guestReplies\.noReply\)/, 'the chase line prints a second count');
  assert.doesNotMatch(DASH, /stats\.pending/, 'the dashboard reads GuestStats.pending as "no reply"');
  const SEG = read('lib/rsvp-segments.ts');
  assert.match(SEG, /pending: noReply,/, 'the bar\'s "no reply yet" is not the handed count');
  assert.doesNotMatch(SEG, /stats\.pending/, 'the bar reads GuestStats.pending as "no reply"');

  // The Event Hub's "Still quiet" / "N guests have not replied yet" = invited − replied = `rosterStats().none`.
  const HUB = read('app/dashboard/[eventId]/launch/page.tsx');
  assert.match(HUB, /const hubRoster = rosterStats\(guestRead\.rows\);/);
  assert.match(HUB, /invited: hubReplied \+ hubRoster\.none,/, "the Hub's quiet count is a second definition");

  // The /activity feed's "awaiting RSVP", and the share sheet's check-in count.
  assert.match(read('lib/activity.ts'), /awaitsReply\(facts\) \? 'awaiting RSVP' : isToInvite\(facts\) \? 'to invite'/);
  assert.match(read('app/dashboard/[eventId]/guests/share/route.ts'), /replyFilterMatches\(g, 'none'\)\)\.length/);
  // The Show & sort option and the Map's ? door are the 'none' key.
  assert.match(read('lib/guests-filter.ts'), /\{ key: 'none', label: guestStatusOption\('none'\) \}/);
  assert.match(read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx'), /pinDoor\('none', shownStats\.none,/);
});

test('4 · the supplier\'s "No reply" is the brief\'s pending, and the brief counts invited guests only', () => {
  // The newest migration that (re)defines the brief is the one prod runs — migrations apply in filename order.
  const MIG = join(WEB, '..', '..', 'supabase', 'migrations');
  const defining = readdirSync(MIG)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) => /CREATE OR REPLACE FUNCTION public\.get_vendor_event_brief\(/.test(readFileSync(join(MIG, f), 'utf8')));
  const newest = defining.at(-1);
  assert.ok(newest, 'no migration defines get_vendor_event_brief');
  const sql = readFileSync(join(MIG, newest), 'utf8').replace(/--[^\n]*/g, '');
  const pending = /'pending',\s*COUNT\(\*\) FILTER \(WHERE ([^]*?)\),\s*'declined'/.exec(sql)?.[1] ?? '';
  assert.match(pending, /g\.rsvp_status = 'pending'/, `${newest}: the brief's pending is not the unanswered rows`);
  assert.match(pending, /g\.invitation_sent_at IS NOT NULL/, `${newest}: the brief's "No reply" counts guests never invited`);
  assert.match(pending, /NOT IN \('bride', 'groom', 'celebrant'\)/, `${newest}: the brief's "No reply" counts the couple`);

  // The supplier surfaces that print "No reply" read that one key.
  assert.match(read('lib/their-event.ts'), /\$\{i\.pax\.pending\} no reply/);
  assert.match(read('app/vendor-dashboard/clients/[eventId]/_components/their-event-parts.tsx'), /No reply<\/dt><dd[^>]*>\{formatCount\(pax\.pending\)\}/);
  // The proposal's ceiling is everyone not declined — it must not lean on "No reply" and lose the guests still to invite.
  const MERGE = read('lib/proposal-merge.ts');
  assert.match(MERGE, /guest_count_ceiling: pax\.invited > 0 \? String\(pax\.invited - \(pax\.declined \?\? 0\)\) : null,/);
  assert.doesNotMatch(MERGE, /pax\.pending/, 'the proposal ceiling reads "No reply" as "everyone unanswered"');
});
