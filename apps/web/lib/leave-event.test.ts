/**
 * 🚪 ‹ SETNAYAN AND "LEAVE THIS EVENT" ARE ONLY EVER OFFERED TO WHO THE RULING NAMES, AND THE LEAVE TOUCHES ONLY THE
 * CALLER'S OWN ROWS (owner 3 Dec 2026; DECISION_LOG "A WAY OUT OF THE EVENT HUB, AND "LEAVE THIS EVENT" ON ME").
 *
 * WHAT IS HELD:
 *   (1) The way out shows only when signed in AND a member of this event — a guest with no account sees nothing new.
 *       Its gate reads the session on the server, never on the cached hub, and returns nothing without an account.
 *   (2) Leave is never offered to a host, nor to an account whose own seat is not the one drawn, nor on or after the
 *       day, nor in the Maker's canvas. The page asks the host question from its server-verified capability.
 *   (3) The action cannot touch another user's row: the account comes from the session, the guest id from the
 *       account's OWN seat read — never from the form — and every write is pinned to them. It re-checks host and day.
 *   (4) A fresh, not-no reply un-hides the membership bound to that seat (the invitation link brings them back), and
 *       puts them back in exactly the group chats that leave took them out of — never one they left another way.
 *   (5) The drawn words, word for word.
 *   (6) The leave note (`event_leave_notes`) is readable by its own guest only; `chat_group_leave` admits a guest only
 *       once their own guest membership of that event is hidden, and writes only their own member row.
 *
 * NOT PROVEN HERE: the writes against a real database (`free_seat_on_decline` freeing the seat is the database's own
 * rule, held by its own tests) — walked in the browser for the PR's screenshots.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { readdirSync, statSync } from 'node:fs';
import {
  HOME_FROM_THE_HUB,
  eventCalled,
  homeAfterLeaving,
  leaveEventLead,
  leaveIsOffered,
  leftEventLine,
  replyGoesTo,
  wayOutShows,
} from './leave-event';

const web = join(__dirname, '..');
const read = (p: string) => readFileSync(join(web, p), 'utf8');

const DAY = Date.UTC(2026, 11, 18, 0, 0, 0);
const base = { signedIn: true, ownSeat: true, isHost: false, canvas: false, dayOpensMs: DAY, nowMs: DAY - 86_400_000 };

test('(1) the way out shows only to a signed-in member, never in the canvas', () => {
  assert.equal(wayOutShows({ signedIn: true, member: true, canvas: false }), true);
  assert.equal(wayOutShows({ signedIn: false, member: true, canvas: false }), false);
  assert.equal(wayOutShows({ signedIn: true, member: false, canvas: false }), false);
  assert.equal(wayOutShows({ signedIn: true, member: true, canvas: true }), false);
  assert.equal(HOME_FROM_THE_HUB, '/dashboard?hub=1');
});

test('(1) the gate reads the session on the server, never on the cached hub, nothing without an account', () => {
  const gate = read('app/[slug]/_components/hub-way-out-gate.tsx');
  assert.match(gate, /if \(canvas \|\| onTheCachedHub\(\)\) return null;/);
  assert.match(gate, /const user = await getCurrentUser\(\);\s*if \(!user\) return null;/);
  assert.match(gate, /\.eq\('user_id', user\.id\)/);
  const page = read('app/[slug]/page.tsx');
  assert.match(page, /<HubWayOutGate eventId=\{event\.event_id\}/);
  // It is the only new thing on the page for that person: the top-right stays the music slot.
  const bar = read('app/[slug]/_components/guest-hub-bar.tsx');
  assert.match(bar, /<div id=\{TOP_CORNER_SLOT_ID\} className="contents" \/>/);
  assert.doesNotMatch(bar, /HubWayOut/);
});

test('(2) Leave is never offered to a host, another seat, the day itself or after, or the canvas', () => {
  assert.equal(leaveIsOffered(base), true);
  assert.equal(leaveIsOffered({ ...base, isHost: true }), false);
  assert.equal(leaveIsOffered({ ...base, signedIn: false }), false);
  assert.equal(leaveIsOffered({ ...base, ownSeat: false }), false);
  assert.equal(leaveIsOffered({ ...base, canvas: true }), false);
  assert.equal(leaveIsOffered({ ...base, nowMs: DAY }), false);
  assert.equal(leaveIsOffered({ ...base, nowMs: DAY + 3_600_000 }), false);
  // No date yet = no day yet: before it.
  assert.equal(leaveIsOffered({ ...base, dayOpensMs: Number.NaN }), true);
});

test('(2) the page asks the host question from its server-verified capability, for the account’s own seat', () => {
  const page = read('app/[slug]/page.tsx');
  const at = page.indexOf('leaveSlot={');
  assert.ok(at > 0, 'page.tsx hands Me its leave slot');
  const slot = page.slice(at, at + 900);
  assert.match(slot, /isHost: Boolean\(ownerCapability\)/);
  assert.match(slot, /ownSeat: viewerSeat\?\.guestId === guest\.guest_id/);
  assert.match(slot, /signedIn: Boolean\(viewerAccount\?\.id\)/);
});

test('(3) the action cannot touch another user’s row', () => {
  const src = read('lib/account-autosurface-actions.ts');
  const body = src.slice(src.indexOf('async function leaveThisEvent('));
  // The account is the session's; the guest is the account's own seat — the form gives only the event.
  assert.match(src, /const user = await getCurrentUser\(\);\s*if \(!user\) \{\s*if \(leavingTheEvent\) throw new Error\('leave refused'\);/);
  // It never redirects (a save never re-draws the screen); the box opens Home only after it returned.
  assert.doesNotMatch(src, /\bredirect\(/);
  const box = read('app/[slug]/_components/leave-this-event.tsx');
  assert.match(box, /await leaveEvent\(fd\);\s*\} catch \{[\s\S]*?return;\s*\}[\s\S]*?router\.push\(homeAfterLeaving\(eventId\)\);/);
  assert.match(src, /leaveThisEvent\(eventId, user\.id, leaveNoteFrom\(/);
  assert.match(body, /findGuestSeatForUserMeasured\(eventId, userId\)/);
  assert.match(body, /const guestId = seatRead\.seat\.guestId;/);
  assert.doesNotMatch(body, /formData/);
  // It re-checks host and day on the server.
  assert.match(body, /standingOnEvent\(admin, userId, eventId\)[\s\S]*?isHost: standing !== null/);
  assert.match(body, /leaveIsOffered\(/);
  // Every write is pinned to them.
  assert.match(body, /\.or\(`guest_id\.eq\.\$\{guestId\},plus_one_of_guest_id\.eq\.\$\{guestId\}`\)/);
  const hide = body.slice(body.indexOf(".from('event_members')"));
  assert.match(hide, /\.eq\('user_id', userId\)/);
  assert.match(hide, /\.eq\('guest_id', guestId\)/);
  // The note (and the groups the leave left) is written for them only: pinned to the session's account.
  const note = body.slice(body.indexOf(".from('event_leave_notes')"));
  assert.match(note, /\.upsert\(\{ event_id: eventId, user_id: userId, note, left_at: now, left_thread_ids: leftThreadIds \}/);
  // Only a group the RPC really left is recorded — never one they were already out of.
  assert.match(body, /if \(g\.left_at \|\| /);
  assert.match(body, /if \(!groupErr && said === 'left'\) leftThreadIds\.push\(g\.thread_id\);/);
  // The group chats are left AS THEMSELVES (their own session; the RPC reads auth.uid()), never with the admin client,
  // and only role and made groups (General drops them on the decline).
  assert.match(body, /const own = await createClient\(\);/);
  assert.match(body, /own\.rpc\('chat_group_leave'/);
  assert.doesNotMatch(body, /admin\.rpc\('chat_group_leave'/);
  assert.match(body, /g\.group_kind !== 'role' && g\.group_kind !== 'made'/);
  // ...after the membership is hidden — the arm in chat_group_leave that admits a guest needs that hide.
  assert.ok(body.indexOf("own.rpc('chat_group_leave'") > body.indexOf('.update({ hidden_at: now })'));
  // A refused read refuses — never a leave on a guess.
  assert.match(body, /if \(!seatRead\.measured \|\| eventRes\.error \|\| !eventRes\.data\)/);
});

const MIGRATION = 'supabase/migrations/20271376109018_guests_leave_an_event.sql';
const readRoot = (rel: string) => readFileSync(join(web, '..', '..', rel), 'utf8');

test('(6) the leave note is readable by its own guest only — never the couple, never the public API', () => {
  const sql = readRoot(MIGRATION);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.event_leave_notes/);
  assert.match(sql, /ALTER TABLE public\.event_leave_notes ENABLE ROW LEVEL SECURITY;/);
  // No policy and no grant: no API role (anon, authenticated — so not the couple either) reaches a row.
  assert.doesNotMatch(sql, /CREATE POLICY[^;]*event_leave_notes/);
  assert.doesNotMatch(sql, /GRANT [^;]*event_leave_notes/);
  assert.match(sql, /REVOKE ALL ON public\.event_leave_notes FROM PUBLIC, anon, authenticated;/);
  // The one server reader is pinned to the session's own account.
  const home = read('app/dashboard/(launcher)/_components/left-event-line.tsx');
  assert.match(home, /\.from\('event_leave_notes'\)\.select\('note'\)\.eq\('event_id', eventId\)\.eq\('user_id', userId\)/);
  const homeDash = read('app/(hub)/dashboard/page.tsx');
  assert.match(homeDash, /<LeftEventLine userId=\{userId\}/);
  // Nobody else touches the table: the leave (writer), their Home (reader), the way back (reads and empties the groups
  // list, for the account it just un-hid), and the person's own data export and
  // erasure (both pinned to the subject's id by their own guards).
  assert.deepEqual(leaveNotesReaders().sort(), [
    'app/[slug]/actions.ts',
    'app/dashboard/(launcher)/_components/left-event-line.tsx',
    'lib/account-autosurface-actions.ts',
    'lib/erasure/coverage.ts',
    'lib/export-completeness.ts',
    'lib/personal-data-export.ts',
  ]);
});

test('(6) chat_group_leave admits a guest only once THEIR OWN guest membership of that event is hidden', () => {
  const sql = readRoot(MIGRATION);
  const fn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.chat_group_leave'));
  assert.match(fn, /v_uid\s+UUID := auth\.uid\(\);/);
  assert.match(fn, /v_kind IS DISTINCT FROM 'host'\s+AND NOT \(\s+v_kind = 'guest'/);
  assert.match(fn, /em\.event_id = v_event AND em\.user_id = v_uid\s+AND em\.member_type = 'guest' AND em\.hidden_at IS NOT NULL/);
  // Only the caller's own member row is written.
  assert.match(fn, /INSERT INTO public\.chat_thread_members \(thread_id, user_id, left_at, left_note\)\s+VALUES \(p_thread_id, v_uid,/);
  assert.match(fn, /REVOKE ALL ON FUNCTION public\.chat_group_leave\(UUID, TEXT\) FROM PUBLIC, anon;/);
  // Additive only.
  assert.doesNotMatch(sql, /\bDROP (TABLE|COLUMN|FUNCTION)\b|RENAME/);
});


test('(4) a fresh reply that is not a no un-hides the membership bound to that seat, and its group chats', () => {
  const src = read('app/[slug]/actions.ts');
  const at = src.indexOf('BACK THROUGH THE INVITATION LINK');
  assert.ok(at > 0);
  const block = src.slice(at, src.indexOf('Smart seat-plan Phase 5', at));
  assert.match(block, /if \(!replyLocked && status !== 'declined'\)/);
  assert.match(block, /\.update\(\{ hidden_at: null \}\)/);
  assert.match(block, /\.eq\('guest_id', guestId\)/);
  // …and their role and made group chats come back: only for the account of the membership just un-hidden, and ONLY
  // the groups that leave recorded (`left_thread_ids`) — a group they left some other way stays left. Undone once.
  assert.match(block, /\.not\('hidden_at', 'is', null\)\s*\.select\('user_id'\)/);
  assert.match(block, /\.from\('event_leave_notes'\)\s*\.select\('left_thread_ids'\)\s*\.eq\('event_id', eventId\)\s*\.eq\('user_id', userId\)/);
  assert.match(block, /\.update\(\{ left_at: null, left_note: null, joined_at:/);
  assert.match(block, /\.in\('thread_id', threadIds\)\s*\.eq\('user_id', userId\)\s*\.not\('left_at', 'is', null\)/);
  assert.doesNotMatch(block, /\.from\('chat_threads'\)/); // never "every role/made group of the event"
  assert.match(block, /\.update\(\{ left_thread_ids: \[\] \}\)/);
  // The migration keeps that list beside the note.
  assert.match(readRoot(MIGRATION), /left_thread_ids UUID\[\] NOT NULL DEFAULT '\{\}'/);
});

test('(5) the drawn words', () => {
  const called = eventCalled('Maria & Jose', 'wedding');
  assert.equal(called, 'Maria & Jose’s wedding');
  assert.equal(eventCalled('Paolo’s 30th birthday', 'birthday'), 'Paolo’s 30th birthday');
  assert.equal(leaveEventLead(called), 'You stop being a guest at Maria & Jose’s wedding.');
  assert.equal(replyGoesTo('Maria & Jose', 'wedding'), 'Maria & Jose');
  assert.equal(leftEventLine(called), 'You left Maria & Jose’s wedding.');
  assert.equal(homeAfterLeaving('e1'), '/dashboard?hub=1&left_event=e1');
  const ui = read('app/[slug]/_components/leave-this-event.tsx');
  assert.match(ui, /<span>Leave this event<\/span>/);
  assert.match(ui, /confirmLabel="Leave"/);
  assert.match(ui, /cancelLabel="Not now"/);
  assert.match(ui, /busy=\{pending \? 'Leaving…' : null\}/);
});

/** Every source file under app/ and lib/ that names the note table (tests excluded). */
function leaveNotesReaders(): string[] {
  const root = web;
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      if (name === 'node_modules' || name.startsWith('.')) continue;
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && readFileSync(full, 'utf8').includes("'event_leave_notes'"))
        out.push(relative(root, full));
    }
  };
  walk(join(root, 'app'));
  walk(join(root, 'lib'));
  return out;
}
