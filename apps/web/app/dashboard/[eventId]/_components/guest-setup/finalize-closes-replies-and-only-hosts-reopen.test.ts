/**
 * finalize-closes-replies-and-only-hosts-reopen.test.ts — owner, 2026-10-07,
 * verbatim: *"finalize means the guestlist is finalized and guests cannot answer
 * anymore. but the host of the event not the supplier and coordinator always
 * have the power to unfinalize it as needed in case they will replace or fill up
 * the guests that still needs to be covered last minute"*.
 *
 *   1 · a finalized list blocks guest replies (the reply door asks the one rule);
 *   2 · Reopen is ALLOWED for a host (`couple` member — the couple and co-hosts)
 *       and REFUSED for a supplier, the coordinator or a helper — on the server,
 *       before anything is written (a hidden button is not a fence);
 *   3 · the confirm never says "cannot be undone"; the locked card offers Unlock.
 *
 * 🛡 Sabotage: let `callerHostsEvent` accept any member (drop the
 * `member_type = 'couple'` filter) → red.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { stripComments } from '@/lib/strip-comments';
import { guestListIsClosed } from '@/lib/guest-list-closed';
import { FINALIZE_SHEET, REOPEN_LABEL, headcountLockedLine, plannedCountLine, LOCK_MOVES_NO_PRICE } from '@/lib/headcount-row';
import { callerHostsEvent, reopenGuestList } from '@/lib/pax';
import { renderSetup } from './render-setup';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..', '..', '..', '..');
const read = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

/** A fake session client over ONE event's members — it honours every `.eq` filter, like PostgREST. */
function membersClient(rows: Array<{ event_id: string; user_id: string; member_type: string }>): SupabaseClient {
  return {
    from(table: string) {
      assert.equal(table, 'event_members');
      const filters: Array<[string, unknown]> = [];
      const q = {
        select: () => q,
        eq: (col: string, v: unknown) => (filters.push([col, v]), q),
        limit: async () => ({ data: rows.filter((r) => filters.every(([c, v]) => (r as Record<string, unknown>)[c] === v)), error: null }),
      };
      return q;
    },
  } as unknown as SupabaseClient;
}
const EVENT = 'e1';
/* `event_members.member_type` is 'couple' | 'coordinator' (the CHECK). A supplier and a
   helper (delegate) hold no couple row at all — they are asked by user id and must come back 'no'. */
const MEMBERS = [
  { event_id: EVENT, user_id: 'u-bride', member_type: 'couple' },
  { event_id: EVENT, user_id: 'u-cohost', member_type: 'couple' },
  { event_id: EVENT, user_id: 'u-coordinator', member_type: 'coordinator' },
];
const ASKERS = [
  ['u-bride', 'yes'],
  ['u-cohost', 'yes'],
  ['u-coordinator', 'no'],
  ['u-supplier', 'no'],
  ['u-helper', 'no'],
] as const;

test('1 · a finalized list blocks guest replies', () => {
  assert.equal(guestListIsClosed({ lockedAt: '2026-10-07T08:00:00Z' }), true);
  assert.equal(guestListIsClosed({ lockedAt: null }), false);
  const reply = read('app/[slug]/actions.ts');
  assert.match(reply, /const replyLocked = guestListIsClosed\(\{\s*lockedAt: evRsvp\?\.guest_count_locked_at,/, 'the reply door stopped asking whether the list is finalized');
});

test('2 · Reopen: allowed for a host, refused for a supplier, the coordinator or a helper', async () => {
  const client = membersClient(MEMBERS);
  const verdicts: string[] = [];
  for (const [who, want] of ASKERS) {
    const v = await callerHostsEvent(client, EVENT, who);
    verdicts.push(`${who}:${v}`);
    assert.equal(v, want, `${who} → ${v}`);
  }
  console.log(`reopen fence: ${verdicts.join(' · ')}`);
  for (const who of ['u-supplier', 'u-coordinator', 'u-helper']) {
    const res = await reopenGuestList(client, EVENT, who);
    assert.deepEqual(res, { ok: false, error: 'Only the hosts can reopen this guest list.' }, `${who} reopened the list`);
  }
  // The write sits behind the fence, and the action calls it for `false`.
  const pax = read('lib/pax.ts');
  const body = pax.slice(pax.indexOf('export async function reopenGuestList'), pax.indexOf('\n}\n', pax.indexOf('export async function reopenGuestList')));
  assert.ok(body.indexOf('callerHostsEvent(') >= 0 && body.indexOf('callerHostsEvent(') < body.indexOf('.update('), 'reopen writes before the host check');
  assert.match(read('app/dashboard/[eventId]/guests/finalize-actions.ts'), /: await reopenGuestList\(supabase, eventId, user\.id\)/);
});

test('3 · the confirm never says "cannot be undone"; the locked card offers Unlock', async () => {
  assert.equal(FINALIZE_SHEET.body(), 'Guests can’t reply after this. You can unlock it any time.');
  assert.doesNotMatch(`${FINALIZE_SHEET.title(7)} ${FINALIZE_SHEET.body()} ${headcountLockedLine(7)}`, /cannot be undone|stays locked/i);
  const html = await renderSetup({ headcount: { locked: true, heads: 120 } });
  const at = html.indexOf('data-setup-row="finalize"');
  const row = html.slice(at, html.indexOf('data-settings-cluster', at));
  assert.match(row, /Guest list locked/);
  assert.ok(row.includes(`aria-label="${REOPEN_LABEL}"`), 'the locked card has no Unlock');
});

/* 🔢 "Lock at 40 heads?" stood over 15 yeses with no reason (a debut a month out, 1 Jan 2027): the plan had set the number. */
test('4 · when the planned count sets the number, the card says so with both numbers — and only then', async () => {
  const line = '15 said yes. You planned 40, and the list locks at the bigger number.';
  assert.equal(plannedCountLine({ heads: 40, attending: 15, planned: 40 }), line);
  assert.equal(plannedCountLine({ heads: 52, attending: 52, planned: 40 }), null, 'the list set the number: nothing to explain');
  assert.equal(plannedCountLine({ heads: 40, attending: 40, planned: 40 }), null, 'both say the same');
  assert.equal(plannedCountLine({ heads: 16, attending: 15, planned: null }), null, 'nobody planned a number');
  assert.equal(plannedCountLine({ heads: 40, attending: null, planned: 40 }), null, 'an unread count is never said');
  assert.match(await renderSetup({ headcount: { locked: true, attending: 15, heads: 40, planned: 40 } }), new RegExp(line.replace(/\./g, '\\.')));
  const rows = read('app/dashboard/[eventId]/_components/guest-setup/guest-setup-rows.tsx');
  assert.match(rows, /FINALIZE_SHEET\.title\(heads\)\}[\s\S]{0,80}\{whyThisMany \?/, 'the confirm asks for a number without its reason');
  assert.equal(LOCK_MOVES_NO_PRICE, 'Locking doesn’t change any price.');
  assert.match(rows, /\{whyThisMany && view\.pricedByTheHead \? [^\n]*LOCK_MOVES_NO_PRICE/, 'said only under that line, and only with a supplier priced by the head');
});

test('5 · a locked list asks nobody for a reply: no Nudge beside "No reply"', () => {
  const page = read('app/dashboard/[eventId]/guests/page.tsx');
  assert.match(page, /GUESTS_EVENT_COLUMNS =\s*'[^']*\bguest_count_locked_at'/);
  assert.match(page, /listLocked=\{guestListIsClosed\(\{ lockedAt: eventRow\.data\?\.guest_count_locked_at \}\)\}/);
  assert.match(read('app/dashboard/[eventId]/guests/_components/guests-screen.tsx'), /nudgeHref=\{writesOff \|\| listLocked \? null :/);
});
