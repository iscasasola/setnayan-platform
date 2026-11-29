/**
 * a-saved-reply-lands-on-its-own-page.test.ts — walkthrough 29 Nov (2c3128b), B3: Admin › Problems showed "A
 * personal-link visit did not land on the invitation" ~50 times on one build.
 *
 * The trace: a reply is SAVED as `readReplyIdentityForEvent` — the browser's pass, the account's guest seat, or (for a
 * signed-in host replying as themself) the account's OWN row on the list — and the save sends every reply to
 * `/{slug}/invite/enter?rsvp=…`. That landing asked the narrower `readGuestSessionForEvent` (pass or seat only), so the
 * own-row reply found "no key", was logged as `enter:no-key` and bounced to the Event Hub. One identity, both ends.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '@/lib/strip-comments';
import { resolveReplyIdentity } from '@/lib/guest-one-path';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const code = (f: string) => stripComments(readFileSync(join(WEB, f), 'utf8'));
const EVENT = 'e1';

test('a signed-in host with no pass replies as their own row — so the reply has a key', () => {
  const who = resolveReplyIdentity({
    eventId: EVENT,
    viewer: { kind: 'anonymous' } as Parameters<typeof resolveReplyIdentity>[0]['viewer'],
    signedIn: true,
    ownRows: [{ guestId: 'g-host', qrToken: 't' }],
  });
  assert.ok(who.kind === 'own_row', `a signed-in host's own row is not a reply identity (${who.kind})`);
  assert.equal(who.session.guest_id, 'g-host');
});

test('the save and the landing it sends every reply to ask the SAME identity', () => {
  const save = code('app/[slug]/actions.ts');
  const submit = save.slice(save.indexOf('export async function submitRsvp'));
  assert.match(submit, /const replyAs = await readReplyIdentityForEvent\(eventId\)/, 'the reply is saved as someone else');
  assert.match(submit, /redirect\(`\$\{inviteEnterPath\(ev\.slug\)\}\?rsvp=\$\{outcome\}`\)/, 'a saved reply no longer lands on the landing');

  const enter = code('app/[slug]/invite/enter/page.tsx');
  const body = enter.slice(enter.indexOf('async function inviteEnterPage'));
  assert.match(body, /await readReplyIdentityForEvent\(event\.event_id as string\)/, 'the landing asks a narrower key than the save');
  assert.doesNotMatch(
    body.slice(0, body.indexOf("'enter:no-key'")),
    /const session = canvas \? null : await readGuestSessionForEvent\(/,
    'the landing still decides "no key" by the pass/seat read alone',
  );
});
