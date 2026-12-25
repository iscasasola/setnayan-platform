/**
 * 👥 A NO TAKES THE PEOPLE THEY WERE BRINGING WITH IT — guest walk, 24 Dec 2026.
 *
 * A guest named a +1, then answered no. The +1 stayed "coming": seated, counted, on the caterer's number — with nobody
 * bringing them. "Leave this event" already takes them along (`leaveThisEvent`, 3 Dec); the reply now does the same.
 * The card is rendered; the write is read out of `submitRsvp`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, renderReplyCard } from '@/lib/reply-card.fixture';

const src = readFileSync(join(process.cwd(), 'app/[slug]/actions.ts'), 'utf8');
const body = (name: string) => {
  const at = src.indexOf(`async function ${name}(`);
  assert.ok(at > 0, `${name} is gone`);
  return src.slice(at, src.indexOf('\n}\n', at));
};
const submit = body('submitRsvp');

const seat = (over: object) => ({ guest_id: 's1', name: 'Sample Partner', first: 'Sample', last: 'Partner', linked: false, rsvp_status: 'attending', ...over });
const card = (seats: object[], over: object = {}) =>
  renderReplyCard({ ...BASE, guest: { ...(BASE.guest as object), rsvp_status: 'attending', plus_one_allowed: true, plus_one_count: 1, plus_one_seats: seats, ...over } } as never);
const line = (html: string) => html.match(/<p data-rsvp-plus-ones-leave="" class="([^"]*)">([^<]*)/);

test('the card says who leaves with them, on a no only', async () => {
  const said = line(await card([seat({})]));
  assert.ok(said, 'the card does not say the +1 leaves too');
  assert.match(said[1]!, /\bdeclined-reveal\b/, 'a guest who says yes is told their +1 is not coming');
  assert.equal(said[2], 'Sample Partner will be marked as not coming too.');
  assert.equal(line(await card([seat({ linked: true })])), null, 'a +1 with an account answers for themself');
  assert.equal(line(await card([seat({ name: null })])), null, 'an unnamed seat is named');
  assert.equal(line(await card([seat({ rsvp_status: 'declined' })])), null);
});

test('a plus-one with an account of their own: the card says their reply stays, on a no only (25 Dec 2026)', async () => {
  const stay = (html: string) => html.match(/<p data-rsvp-plus-ones-stay="" class="([^"]*)">([^<]*)/);
  const said = stay(await card([seat({ linked: true })]));
  assert.ok(said, 'the card does not say what happens to a +1 with an account');
  assert.match(said[1]!, /\bdeclined-reveal\b/, 'said to a guest who is coming');
  assert.equal(said[2], 'Sample Partner has an account of their own, so their reply stays as it is.');
  assert.equal(stay(await card([seat({})])), null, 'said of a +1 who does leave with them');
  assert.equal(stay(await card([seat({ linked: true, rsvp_status: 'declined' })])), null);
  assert.match(readFileSync(join(process.cwd(), 'app/[slug]/_components/rsvp-widget.tsx'), 'utf8'), /guest\.rsvp_status === 'attending' && keepsReply \? \(/, 'the "Not coming after all?" button does not say it');
});

test('a changed no declines them at the same moment, never a linked one, never on a closed list', () => {
  assert.match(submit, /!replyLocked && status === 'declined' && before\?\.rsvp_status !== 'declined' && !standInToWrite\s*\?\s*await declineTheirPlusOnes\(admin, eventId, guestId, answeredAt\)/);
  assert.match(submit, /: answeredAt\s*: null,/, 'the guest and their +1 no longer share the moment a later yes looks for');
  assert.ok(submit.indexOf('await declineTheirPlusOnes(') > submit.indexOf('await writeReply(null)'), 'the +1 leaves before the guest’s own no is saved');
  assert.match(submit, /if \(status !== 'declined'\) await nameTheSeats\(/, 'the hidden yes boxes call the +1s coming again, right after they left');
  const leave = body('declineTheirPlusOnes');
  assert.match(leave, /if \(linkedErr\) \{[\s\S]*?return 0;/, 'an unread account list is taken for "nobody"');
  assert.match(leave, /ids\.filter\(\(id\) => !linked\.has\(id\)\)/);
  assert.match(leave, /\.eq\('plus_one_of_guest_id', guestId\)\s*\.in\('guest_id', leaving\)/);
});

test('a yes again asks about them afresh, and only the ones who left with that no', () => {
  assert.match(submit, /const backAfterANo = !replyLocked && status === 'attending' && before\?\.rsvp_status === 'declined';/);
  assert.match(submit, /if \(!replyLocked && status !== 'declined' && !backAfterANo\) \{/, 'everyone else is seated before their +1s are back, and can take the chair');
  assert.match(submit, /if \(backAfterANo\) \{\s*await askTheirPlusOnesAgain\([\s\S]*?await applyReconcileForEvent\(admin, eventId, \{ trigger: 'rsvp' \}\);/);
  assert.ok(submit.indexOf('await askTheirPlusOnesAgain(') > submit.indexOf('await nameTheSeats('), 'a +1 ticked again would lose the chair the database kept for them');
  const back = body('askTheirPlusOnesAgain');
  assert.match(back, /rsvp_status: 'pending', rsvp_set_by: null, rsvp_responded_at: null/, 'they are called coming on someone else’s word');
  assert.match(back, /\.eq\('rsvp_responded_at', leftAt\)/, 'a +1’s own no is undone');
});
