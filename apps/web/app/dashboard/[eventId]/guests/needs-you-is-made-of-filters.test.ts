/**
 * 🔒 "NEEDS YOU" FIRST, MADE ONLY OF THE FILTERS THE LIST ALREADY HAS (owner 1 Dec 2026, "Approve it", DECISION_LOG
 * "SIMPLER EVENT DASHBOARD DRAWING APPROVED"; drawing `prototypes/event_dashboard_simpler_2026-12-01/` frame G1; brief
 * `EVENT_DASHBOARD_SIMPLER_BRIEF_2026-12-01.md` § 3.2).
 *
 *   1. Rendered: To invite · No reply · Asking to join on top of the whole list, each head counting the rows under it;
 *      nobody drawn twice; "Send N invites" rides the To invite head (the summary does not say it again); Nudge opens
 *      the ONE send run on the no-reply guests.
 *   2. Hidden when all three are empty, and under a search, a filter, or Select (it is a summary of the whole list).
 *   3. Source: the groups read the shipped Show filters (`replyFilterMatches` 'toinvite' / 'none'), no new rule.
 *
 * Sabotage (each seen red, then restored): `!isToInvite(g)` dropped from `awaitsReply` → 1 · `!q` dropped from `needsYouOn`
 * → 2 · No reply built from `rsvp_status === 'pending'` instead of the Show filter → 3.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { guestRow, renderGuestsScreen } from './_components/render-guests-screen';

const HERE = dirname(fileURLToPath(import.meta.url));
const SCREEN = stripComments(readFileSync(join(HERE, '_components', 'guests-screen.tsx'), 'utf8'));
const LIB = stripComments(readFileSync(join(HERE, '..', '..', '..', '..', 'lib', 'guest-roster-view.ts'), 'utf8'));
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
const slice = (html: string) => {
  const at = html.indexOf('data-guests-needs-you=""');
  return at < 0 ? '' : html.slice(at, html.indexOf('</section>', at));
};

const LIST = [
  guestRow({ guest_id: 'b', role: 'bride', rsvp_status: 'attending', custom_tags: [] } as never),
  guestRow({ guest_id: 'n1', first_name: 'Nora', invitation_sent_at: null, custom_tags: [] } as never),
  guestRow({ guest_id: 'n2', first_name: 'Nilo', invitation_sent_at: null, custom_tags: [] } as never),
  guestRow({ guest_id: 'w1', first_name: 'Wena', custom_tags: [] } as never),
  guestRow({ guest_id: 'y1', first_name: 'Yna', rsvp_status: 'attending', custom_tags: [] } as never),
];

test('1 · To invite · No reply · Asking to join, on top of the list, nobody twice, the send door on its head', async () => {
  const html = await renderGuestsScreen({ guests: LIST, requests: 2, requestsInPlace: true });
  const needs = slice(html);
  assert.ok(needs, 'the "Needs you" group is not drawn');
  assert.ok(html.indexOf('data-guests-needs-you=""') < html.indexOf('data-guest-section='), '"Needs you" is not above the list');
  assert.match(needs, /data-needs-you-head="toinvite"[^]*?<span[^>]*>2</, 'To invite does not count its two');
  assert.match(needs, /data-needs-you-head="none"[^]*?<span[^>]*>1</, 'No reply does not count its one (the invited, unanswered)');
  // 💌 ONE "no reply" (batch 1 Dec 2026): the head's number IS the count line's "N no reply" — one function, one set.
  const line = /<button[^>]*data-reply-filter="none"[^>]*>([\s\S]*?)<\/button>/.exec(html);
  assert.ok(line, 'the count line has no "no reply" door on the same filter as the head');
  assert.equal(line![1]!.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), '1 no reply', 'the count line and the No reply head disagree');
  assert.equal(count(needs, /data-needs-you-row="n[12]"/g), 2);
  assert.equal(count(needs, /data-needs-you-row="w1"/g), 1);
  assert.equal(count(needs, /data-needs-you-row="(b|y1)"/g), 0, 'someone who answered is in "Needs you"');
  assert.match(needs, /data-needs-you-head="toinvite"[^]*?data-roster-to-invite="door"/, '"Send N invites" does not ride the To invite head');
  assert.equal(count(html, /data-roster-to-invite="door"/g), 1, '"Send N invites" is said twice');
  assert.match(needs, /href="\/dashboard\/e1\/guests\/send\?ids=w1"[^>]*data-needs-you-nudge=""|data-needs-you-nudge=""[^>]*href="\/dashboard\/e1\/guests\/send\?ids=w1"/, 'Nudge does not open the run on the no-reply guests');
  assert.match(needs, /data-needs-you-head="asking"[^]*?2 waiting/, 'Asking to join is not in "Needs you"');
});

test('2 · hidden when nothing needs them, and under a search or Select', async () => {
  const done = [guestRow({ guest_id: 'y1', rsvp_status: 'attending', custom_tags: [] } as never), guestRow({ guest_id: 'y2', rsvp_status: 'declined', custom_tags: [] } as never)];
  assert.equal(slice(await renderGuestsScreen({ guests: done })), '', '"Needs you" is drawn with nothing in it');
  assert.equal(slice(await renderGuestsScreen({ guests: LIST, initialQuery: 'Nora' })), '', '"Needs you" rides over a search');
  assert.equal(slice(await renderGuestsScreen({ guests: LIST, initialSelect: true })), '', '"Needs you" rides over Select');
  // A viewer who may only look: told, never offered a send.
  const look = slice(await renderGuestsScreen({ guests: LIST, viewOnly: true }));
  assert.ok(look, 'a look-only helper is not told what needs doing');
  assert.doesNotMatch(look, /data-needs-you-nudge|data-roster-to-invite="door"/, 'a look-only helper is offered a send');
});

test('2 · after the celebration nobody is asked to invite or nudge; a request to join still waits', async () => {
  const html = await renderGuestsScreen({ guests: LIST, requests: 2, requestsInPlace: true, finished: true });
  const needs = slice(html);
  assert.match(needs, /data-needs-you-head="asking"[^]*?2 waiting/);
  assert.doesNotMatch(needs, /data-needs-you-head="(toinvite|none)"/, 'the day after, the list still asks for invitations');
  assert.doesNotMatch(html, /data-roster-to-invite=/, 'a send door or a "to invite" is still offered');
  assert.doesNotMatch(html, />To invite</);
  assert.match(html, /data-reply="toinvite">Not invited</);
  assert.match(html, /placeholder="Search guests"/, 'somebody who came unannounced can no longer be added');
  assert.equal(slice(await renderGuestsScreen({ guests: LIST, finished: true })), '');
});

test('3 · built from the shipped Show filters — no new rule', () => {
  assert.match(SCREEN, /const needToInvite = needsYouOn \? roster\.filter\(\(g\) => replyFilterMatches\(g, 'toinvite'\)\) : \[\];/);
  assert.match(SCREEN, /const needNoReply = needsYouOn \? roster\.filter\(\(g\) => replyFilterMatches\(g, 'none'\)\) : \[\];/);
  // …and the count line's "no reply" is the SAME filter's count (`rosterStats().none`), not a second rule.
  assert.match(SCREEN, /\{ f: 'none', value: shownStats\.none, id: 'gs-none' \}/, 'the count line counts "no reply" its own way');
  assert.match(LIB, /export function awaitsReply\([^]*?return unanswered\(g\) && !isToInvite\(g\);/, '"no reply" is no longer "not answered, not still to invite"');
  assert.match(LIB, /return f === 'none' \? awaitsReply\(g\) : g\.rsvp_status === f;/);
  assert.match(LIB, /none: guests\.filter\(\(g\) => replyFilterMatches\(g, 'none'\)\)\.length,/);
  assert.match(SCREEN, /const needsYouOn = gview === 'list' && measured && !empty && !q && !filtered && !selectMode && !asking;/);
  assert.match(SCREEN, /onSeeAll=\{pickReply\}/, '"See all" is not the shipped filter door');
});
