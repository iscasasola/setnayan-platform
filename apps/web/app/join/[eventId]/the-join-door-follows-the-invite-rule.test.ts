/**
 * 🔒 `/join/<event>` FOLLOWS THE RULE `/{slug}/invite` ALREADY KEEPS — guest walk, 25 Dec 2026.
 *
 * Two doors open the same ask-to-join form, and one rule decides both. Held here: the rule is asked, through the one resolver, with every column it needs, before
 * anything of the event is drawn; and the people the event already knows still get in.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from '@/lib/strip-comments';

const src = stripComments(readFileSync(join(process.cwd(), 'app/join/[eventId]/page.tsx'), 'utf8'));
const at = src.indexOf("if (resolveEffectiveVisibility(event) === 'private') {");
const gate = src.slice(at, src.indexOf('\n  }\n', at));

test('the door asks the one resolver, with every column it reads', () => {
  assert.ok(at > 0, 'the join page no longer asks whether the event is private');
  for (const c of ['landing_page_visibility', 'scheduled_launch_at', 'std_launched_at']) {
    assert.ok(src.slice(0, at).includes(c), `${c} is not read: the resolver would answer from nothing`);
  }
});

test('before anything of the event is drawn or named', () => {
  for (const drawn of ['<RequestSentScreen', '<JoinFlow', '<DoorShell', 'event.display_name', 'event.venue_name', 'publicEventPath(event.slug)']) {
    const first = src.indexOf(drawn);
    assert.ok(first > at, `${drawn} comes before the private rule`);
  }
});

test('a stranger gets the same screen as for an event that is not there; the event’s own people go on', () => {
  assert.match(gate, /if \(!\(await isMemberHere\(admin, eventId\)\)\) return <InvalidTokenScreen \/>;/);
  assert.match(src.slice(0, at), /if \(!event\) \{\s*return <InvalidTokenScreen \/>;/);
  assert.match(gate, /session\.event_id === eventId && event\.slug\) redirect\(inviteReplyPath\(event\.slug\)\)/, 'a guest holding their link is turned away');
  assert.match(src, /if \(error\) throw new Error\(`join: could not read the membership/, 'a failed read turns a member away');
});
