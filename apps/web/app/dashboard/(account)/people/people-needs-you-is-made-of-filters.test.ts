/**
 * 🔒 PEOPLE: "NEEDS YOU" ON TOP, MADE ONLY OF WHAT PEOPLE ALREADY READS (owner 2 Dec 2026, "approved", DECISION_LOG
 * "PEOPLE IS ONE LIST: NEEDS YOU ON TOP"; drawing `prototypes/people_list_needs_you_2026-12-02/` frame 2). The twin of
 * `guests/needs-you-is-made-of-filters.test.ts`.
 *
 *   1. Rendered: Asking you · n and Waiting for them · n, each its first three rows then "See all"; Send again on the
 *      Waiting head; a head hides at 0; the whole group hides when both are 0 (no empty state).
 *   2. Source: Asking you is `isRequestForMe` (the `requests` set — connect requests + label asks), Waiting for them is
 *      the `waiting_them` section's rows (`isWaitingOnThem`); "See all" is the shipped `asking` / `waiting` filter.
 *   3. The loose request rows and the "Waiting for them" section are not drawn again under it on the whole list.
 *   4. Send again on the head is the shipped per-row `resendConnectionInvitation`, run on the set — no new action,
 *      cooldown or number (owner 2 Dec: same rules as Guests' Nudge).
 *
 * Sabotage (each seen red, then restored): `asking.slice(0, NEEDS_YOU_ROWS)` → `asking` → 1 · `waiting={waitingRows}` →
 * a `p.state === 'waiting_them'` filter of its own → 2 · `!(needsYouOn && s.key === 'waiting_them')` → `true` → 3.
 *
 * ⚠ RUN IT BY GLOB — the path holds `(account)`: `tsx --test "app/**\/people/*.test.ts"`.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { stripComments } from '@/lib/strip-comments';
import type { RosterPerson } from '@/lib/people-roster';
// The Guests renderer's loader (a CSS module is its class names) — the group imports Guests' own row count.
import '@/app/dashboard/[eventId]/guests/_components/render-guests-screen';

const WEB = join(__dirname, '..', '..', '..', '..');
const ROSTER_VIEW = stripComments(readFileSync(join(WEB, 'app/dashboard/(account)/people/_components/people-roster-view.tsx'), 'utf8'));
const ACTIONS = stripComments(readFileSync(join(WEB, 'app/dashboard/(account)/people/actions.ts'), 'utf8'));
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

const person = (key: string) => ({ key, name: key }) as unknown as RosterPerson;
const draw = async (asking: number, waiting: number, canSend = true) => {
  const { PeopleNeedsYou } = await import('./_components/people-needs-you');
  return renderToStaticMarkup(
    createElement(PeopleNeedsYou, {
      asking: Array.from({ length: asking }, (_, i) => person(`a${i}`)),
      waiting: Array.from({ length: waiting }, (_, i) => person(`w${i}`)),
      askingRow: (p: RosterPerson) => createElement('li', { key: p.key, 'data-row': p.key }),
      waitingRow: (p: RosterPerson) => createElement('div', { key: p.key, 'data-row': p.key }),
      onSendAgain: canSend ? () => {} : null,
      sending: false,
      onSeeAll: () => {},
    }),
  );
};

test('1 · two heads, first three each, See all past three, Send again on Waiting, hidden when empty', async () => {
  const html = await draw(4, 2);
  assert.match(html, /data-people-needs-you=""/);
  assert.match(html, /data-needs-you-head="asking"[^]*?Asking you[^]*?>4</, 'Asking you does not count its four');
  assert.match(html, /data-needs-you-head="waiting"[^]*?Waiting for them[^]*?>2</, 'Waiting for them does not count its two');
  assert.equal(count(html, /data-row="a\d"/g), 3, 'Asking you does not stop at three');
  assert.equal(count(html, /data-row="w\d"/g), 2);
  assert.match(html, /data-needs-you-see-all="asking"/, 'Asking you past three has no See all');
  assert.doesNotMatch(html, /data-needs-you-see-all="waiting"/, 'See all drawn with nothing more to see');
  assert.match(html, /data-needs-you-head="waiting"[^]*?data-needs-you-send-again=""/, 'Send again does not ride the Waiting head');
  assert.ok(html.indexOf('data-needs-you-head="asking"') < html.indexOf('data-needs-you-head="waiting"'), 'Asking you is not first');
  // A head hides at 0; the whole group hides when both are 0 — no empty state.
  assert.doesNotMatch(await draw(0, 2), /data-needs-you-head="asking"/);
  assert.doesNotMatch(await draw(3, 0), /data-needs-you-head="waiting"/);
  assert.equal(await draw(0, 0), '', '"Needs you" is drawn with nothing in it');
  assert.doesNotMatch(await draw(0, 2, false), /data-needs-you-send-again/, 'Send again offered with nobody to send to');
});

test('2 · built from the sets People already reads — no new rule', () => {
  assert.match(ROSTER_VIEW, /const requests = connections\.filter\(isRequestForMe\);/);
  assert.match(ROSTER_VIEW, /\{ key: 'waiting_them', label: 'Waiting for them', icon: Clock, match: waitingOnThem \}/);
  assert.match(ROSTER_VIEW, /const waitingRows = sections\.find\(\(s\) => s\.key === 'waiting_them'\)\?\.rows \?\? \[\];/);
  assert.match(ROSTER_VIEW, /<PeopleNeedsYou\s+asking=\{requests\}\s+waiting=\{waitingRows\}/, 'Needs you is not handed the shipped sets');
  assert.match(ROSTER_VIEW, /onSeeAll=\{setFilter\}/, '"See all" is not the shipped filter');
  assert.match(ROSTER_VIEW, /askingRow=\{\(p\) => <RequestRow /, 'Accept / Decline do not stay on each asking row');
  assert.match(ROSTER_VIEW, /waitingRow=\{rowFor\}/, 'the waiting rows are not the shipped rows (per-row ➤ Send again)');
});

test('3 · on the whole list, the requests and the Waiting section are not drawn a second time', () => {
  assert.match(ROSTER_VIEW, /const needsYouOn = filter === 'all' && !selectMode;/);
  assert.match(ROSTER_VIEW, /\? !\(needsYouOn && s\.key === 'waiting_them'\)/, 'the Waiting for them section is drawn under Needs you too');
  assert.match(ROSTER_VIEW, /const showRequests = \(filter === 'all' && !needsYouOn\) \|\| filter === 'asking';/, 'the loose request rows are drawn under Needs you too');
});

test('4 · Send again on the head is the shipped resend on the set — nothing added', () => {
  const at = ROSTER_VIEW.indexOf('function sendAgainToAll(');
  assert.ok(at >= 0, 'sendAgainToAll is gone — re-anchor this guard');
  const body = ROSTER_VIEW.slice(at, ROSTER_VIEW.indexOf('function askIntoGroup(', at));
  assert.match(body, /await resendConnectionInvitation\(p\.connectionId \?\? ''\)/);
  assert.match(ROSTER_VIEW, /const resendable = waitingRows\.filter\(\(p\) => p\.state === 'waiting_them'\);/);
  assert.equal(count(ACTIONS, /export async function resend/g), 1, 'a second resend action was added');
});
